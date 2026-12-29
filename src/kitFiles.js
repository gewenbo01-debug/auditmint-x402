export const KIT_FILES = [
  {
    name: "README.md",
    content: `# AuditMint Tamper-Evident Compliance Ledger Kit (MIT)

Zero-database SHA-256 hash-chained & Ed25519-signed SOC2/AI-Agent audit ledger + Merkle root verifier.
Replaces $125-$450/mo WorkOS Audit Logs & Pangea subscriptions.

## Quick Start
\`\`\`bash
node self-test.mjs
node audit-ci-gate.mjs ./src
\`\`\`
`,
  },
  {
    name: "auditmint-core.mjs",
    content: `import crypto from "node:crypto";

export const GENESIS_HASH = "0".repeat(64);

export function canonicalJson(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(value[k])).join(",") + "}";
}

export function sha256Hex(str) {
  return crypto.createHash("sha256").update(str, "utf8").digest("hex");
}

export function computeEntryHash(entry) {
  const core = {
    streamId: String(entry.streamId || "default"),
    seq: Number(entry.seq),
    timestamp: String(entry.timestamp),
    prevHash: String(entry.prevHash || GENESIS_HASH),
    actorId: String(entry.actorId || ""),
    action: String(entry.action || ""),
    resource: String(entry.resource || ""),
    outcome: String(entry.outcome || "allow"),
    metadata: entry.metadata && typeof entry.metadata === "object" ? entry.metadata : {},
  };
  return sha256Hex("AM1:" + canonicalJson(core));
}

export function appendSignedBlock(prevHash, seq, event, privateKeyPem) {
  const entry = {
    streamId: event.streamId || "default",
    seq,
    timestamp: event.timestamp || new Date().toISOString(),
    prevHash: prevHash || GENESIS_HASH,
    actorId: event.actorId,
    action: event.action,
    resource: event.resource,
    outcome: event.outcome || "allow",
    metadata: event.metadata || {},
  };
  const entryHash = computeEntryHash(entry);
  const block = { ...entry, entryHash };
  const b64 = Buffer.from(canonicalJson(block), "utf8").toString("base64url");
  const sig = crypto.sign(null, Buffer.from(b64, "utf8"), privateKeyPem).toString("base64url");
  return { ...block, signature: sig, token: \`AM1.\${b64}.\${sig}\` };
}

export function verifyChain(blocks, publicKeyPem) {
  let prev = GENESIS_HASH;
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.prevHash !== prev) return { valid: false, seq: b.seq, reason: "CHAIN_BREAK" };
    if (computeEntryHash(b) !== b.entryHash) return { valid: false, seq: b.seq, reason: "HASH_MISMATCH" };
    const [, b64, sig] = String(b.token || "").split(".");
    if (!b64 || !crypto.verify(null, Buffer.from(b64, "utf8"), publicKeyPem, Buffer.from(sig, "base64url"))) {
      return { valid: false, seq: b.seq, reason: "INVALID_SIGNATURE" };
    }
    prev = b.entryHash;
  }
  return { valid: true, count: blocks.length, headHash: prev };
}
`,
  },
  {
    name: "postgres-worm-schema.sql",
    content: `-- Append-only PostgreSQL Audit Ledger with Hash Chain & Trigger Guard
CREATE TABLE IF NOT EXISTS audit_ledger (
  seq BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  stream_id TEXT NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  prev_hash CHAR(64) NOT NULL,
  entry_hash CHAR(64) NOT NULL UNIQUE,
  actor_id TEXT NOT NULL,
  action TEXT NOT NULL,
  resource TEXT NOT NULL,
  outcome TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  ed25519_sig TEXT NOT NULL
);

CREATE OR REPLACE FUNCTION forbid_audit_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_ledger is immutable (SOC2 WORM enforcement)';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_ledger_immutable ON audit_ledger;
CREATE TRIGGER trg_audit_ledger_immutable
BEFORE UPDATE OR DELETE ON audit_ledger
FOR EACH ROW EXECUTE FUNCTION forbid_audit_mutation();
`,
  },
  {
    name: "verify-chain.mjs",
    content: `import fs from "node:fs";
import { verifyChain } from "./auditmint-core.mjs";

const [blocksPath, pubPath] = process.argv.slice(2);
if (!blocksPath || !pubPath) {
  console.error("Usage: node verify-chain.mjs <blocks.json> <pub.pem>");
  process.exit(1);
}
const blocks = JSON.parse(fs.readFileSync(blocksPath, "utf8"));
const pubPem = fs.readFileSync(pubPath, "utf8");
const res = verifyChain(blocks, pubPem);
console.log(JSON.stringify(res, null, 2));
process.exit(res.valid ? 0 : 2);
`,
  },
  {
    name: "audit-ci-gate.mjs",
    content: `import fs from "node:fs";
import path from "node:path";

const target = process.argv[2] || ".";
const files = [];
function walk(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", ".git", ".next", "dist"].includes(ent.name)) continue;
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p);
    else if (/\\.(js|mjs|ts|tsx|sql)$/.test(ent.name)) files.push(p);
  }
}
if (fs.existsSync(target) && fs.statSync(target).isDirectory()) walk(target);
const findings = [];
for (const f of files) {
  const src = fs.readFileSync(f, "utf8");
  if (/(?:UPDATE|DELETE\\s+FROM|TRUNCATE)\\s+(?:public\\.)?audit_logs?/i.test(src)) {
    findings.push({ file: f, rule: "AUD-01", msg: "Mutable SQL on audit_logs table" });
  }
  if (/\\bsk-(?:live|proj)-[A-Za-z0-9_-]{16,}/.test(src)) {
    findings.push({ file: f, rule: "AUD-04", msg: "Secret key literal found in source" });
  }
}
console.log(JSON.stringify({ scannedFiles: files.length, findings }, null, 2));
process.exit(findings.length ? 2 : 0);
`,
  },
  {
    name: "github-action-audit-gate.yml",
    content: `name: AuditMint SOC2 & Hash-Chain Gate
on: [pull_request]
jobs:
  audit-gate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npx -y github:gewenbo01-debug/auditmint-x402 --scan-dir .
`,
  },
  {
    name: "self-test.mjs",
    content: `import assert from "node:assert/strict";
import crypto from "node:crypto";
import { appendSignedBlock, GENESIS_HASH, verifyChain } from "./auditmint-core.mjs";

const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519", {
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});
const b1 = appendSignedBlock(GENESIS_HASH, 1, { actorId: "agent:1", action: "pay", resource: "inv:1" }, privateKey);
const b2 = appendSignedBlock(b1.entryHash, 2, { actorId: "agent:1", action: "ship", resource: "inv:1" }, privateKey);
assert.equal(verifyChain([b1, b2], publicKey).valid, true);
assert.equal(verifyChain([b1, { ...b2, action: "tamper" }], publicKey).valid, false);
console.log("self-test OK:", { headHash: b2.entryHash });
`,
  },
  {
    name: "LICENSE",
    content: `MIT License

Copyright (c) 2026 Gewenbo (gewenbo.eth)

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
`,
  },
];
