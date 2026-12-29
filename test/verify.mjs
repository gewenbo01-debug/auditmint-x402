import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  calculateAuditTco,
  computeMerkleRoot,
  generateAuditFixtures,
  getSampleLint,
  getSampleMint,
  getSampleVerify,
  lintAuditCompliance,
  mintSignedAuditLedger,
  validateAuditInput,
  verifyAuditChain,
} from "../src/auditEngine.js";
import { routeRequest } from "../src/router.js";
import { buildZipBuffer, evaluateTransferReceipt, signKitToken, verifyKitToken } from "../src/txVerifier.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

// 1. Hash-chain mint + Ed25519 + Merkle verification + tamper pinpoint
const minted = mintSignedAuditLedger({ streamId: "test-soc2-stream" });
assert.equal(minted.ok, true);
assert.equal(minted.blocks.length, 3);
assert.ok(minted.blocks[0].token.startsWith("AM1."));
assert.equal(computeMerkleRoot(minted.blocks.map((b) => b.entryHash)), minted.merkleRoot);

const okChain = verifyAuditChain({
  blocks: minted.blocks,
  publicKeyPem: minted.publicKeyPem,
  expectedMerkleRoot: minted.merkleRoot,
});
assert.equal(okChain.valid, true);
assert.equal(okChain.verdict, "ALLOW");
assert.equal(okChain.anomaliesCount, 0);

const tamperedVerify = getSampleVerify("tampered_chain_row");
assert.equal(tamperedVerify.valid, false);
assert.equal(tamperedVerify.verdict, "BLOCK");
assert.ok(tamperedVerify.anomalies.some((a) => a.code === "HASH_MISMATCH"));
assert.ok(tamperedVerify.anomalies.some((a) => a.code === "INVALID_SIGNATURE"));

// 2. 10-rule SOC2 compliance lint + TCO calculator
const badLint = getSampleLint("mutable_sql_and_secret_leak");
assert.equal(badLint.verdict, "BLOCK");
assert.ok(badLint.findings.some((f) => f.ruleId === "AUD-01"));
assert.ok(badLint.findings.some((f) => f.ruleId === "AUD-04"));
assert.ok(badLint.findings.some((f) => f.ruleId === "AUD-10"));

const cleanLint = getSampleLint("clean_signed_chain");
assert.equal(cleanLint.verdict, "ALLOW");
assert.equal(cleanLint.riskScore, 0);

const tco = calculateAuditTco({ eventsPerMonthMillions: 2, seats: 5, retentionMonths: 12 });
assert.equal(tco.ok, true);
assert.ok(tco.annualSavingsVsWorkosUsd > 1000);
assert.equal(validateAuditInput({ codeText: "ok" }), null);

// 3. ZIP extraction & self-test + multi-chain ERC-20 receipt checks
const zipBuf = buildZipBuffer();
assert.equal(zipBuf.readUInt32LE(0), 0x04034b50);
const tmpZipDir = fs.mkdtempSync(path.join(os.tmpdir(), "auditmint-zip-"));
const zipPath = path.join(tmpZipDir, "kit.zip");
fs.writeFileSync(zipPath, zipBuf);
const unzipRes = spawnSync("unzip", ["-oq", zipPath, "-d", tmpZipDir], { encoding: "utf8" });
assert.equal(unzipRes.status, 0);
const selfTestRes = spawnSync(process.execPath, [path.join(tmpZipDir, "auditmint-compliance-kit/self-test.mjs")], {
  encoding: "utf8",
});
assert.equal(selfTestRes.status, 0);
assert.ok(selfTestRes.stdout.includes("self-test OK"));
fs.rmSync(tmpZipDir, { recursive: true, force: true });

const tok = signKitToken({ txHash: "0x" + "d".repeat(64), chain: "base", symbol: "USDC", amountUsd: 19 });
assert.equal(verifyKitToken(tok).valid, true);
assert.equal(verifyKitToken(tok + "x").valid, false);

const arbReceipt = {
  status: "0x1",
  logs: [
    {
      address: "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9",
      topics: [
        "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef",
        "0x" + "0".repeat(64),
        "0x000000000000000000000000240c74a953fc04fe8cd713c68b53e94d9b449f8c",
      ],
      data: "0x" + (19000000).toString(16).padStart(64, "0"),
    },
  ],
};
assert.equal(evaluateTransferReceipt({ receipt: arbReceipt, chainKey: "arbitrum", minUsd: 19 }).ok, true);

// 4. Live HTTP + 402-first + MCP + CLI checks
const server = http.createServer((req, res) => routeRequest(req, res));
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}`;

try {
  const homeRes = await fetch(`${baseUrl}/`);
  assert.equal(homeRes.status, 200);
  const homeHtml = await homeRes.text();
  assert.ok(homeHtml.includes("dashboard.psyverse.fun/tracker.js"));

  const x402Lint = await fetch(`${baseUrl}/api/audit/lint`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sample: true }),
  });
  assert.equal(x402Lint.status, 402);
  assert.ok(x402Lint.headers.get("payment-required"));

  const x402Mint = await fetch(`${baseUrl}/api/audit/mint`, { method: "POST" });
  assert.equal(x402Mint.status, 402);

  const x402Fixtures = await fetch(`${baseUrl}/api/audit/fixtures`);
  assert.equal(x402Fixtures.status, 402);

  const previewRes = await fetch(`${baseUrl}/api/preview`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode: "mint", streamId: "demo-stream" }),
  });
  assert.equal(previewRes.status, 200);
  const previewJson = await previewRes.json();
  assert.ok(previewJson.merkleRoot);

  const mcpRes = await fetch(`${baseUrl}/mcp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
  });
  assert.equal(mcpRes.status, 200);
  const mcpJson = await mcpRes.json();
  assert.equal(mcpJson.result.tools.length, 4);
  assert.ok(mcpJson.result.tools.every((t) => t.annotations?.readOnlyHint === true));

  const cliStdio = spawnSync(process.execPath, [path.join(ROOT, "bin/cli.mjs"), "--stdio"], {
    input: JSON.stringify({ jsonrpc: "2.0", id: 9, method: "tools/list" }) + "\n",
    encoding: "utf8",
  });
  assert.equal(cliStdio.status, 0);
  assert.ok(cliStdio.stdout.includes("mint_signed_audit_ledger"));

  const cliLint = spawnSync(process.execPath, [path.join(ROOT, "bin/cli.mjs"), "--lint", "--sample"], {
    encoding: "utf8",
  });
  assert.equal(cliLint.status, 1);
  assert.ok(cliLint.stdout.includes("AUD-01"));

  const fx = generateAuditFixtures();
  assert.equal(fx.fixtures.length, 3);
  console.log("All AuditMint x402 tests passed!");
} finally {
  server.close();
}
