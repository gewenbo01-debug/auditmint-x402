import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  AUDITMINT_GUIDES,
  CANONICAL_URL,
  PAY_TO_ADDRESS,
  PRICING,
  SERVICE_ID,
  SERVICE_NAME,
  SERVICE_VERSION,
} from "./config.js";
import { buildLlmsTxt, buildMcpManifest, buildOpenApiSpec, buildX402Catalog } from "./discovery.js";
import {
  calculateAuditTco,
  generateAuditFixtures,
  getSampleLint,
  getSampleMint,
  getSampleVerify,
  lintAuditCompliance,
  mintSignedAuditLedger,
  validateAuditInput,
  verifyAuditChain,
} from "./auditEngine.js";
import { MCP_TOOLS, handleMcpRequest } from "./mcp.js";
import { renderBadgeSvg, renderGuidePage, renderHomePage, renderReportPage } from "./pages.js";
import {
  buildSampleZipBuffer,
  buildZipBuffer,
  getKitManifest,
  verifyKitToken,
  verifyOnChainStablecoinOrder,
} from "./txVerifier.js";
import {
  buildCompactPaymentHeader,
  buildPaymentRequiredBody,
  encodeBase64Json,
  extractPaymentHeader,
  verifyAndSettleX402,
} from "./x402.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, "..", "public");

function corsHeaders(extra = {}) {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, HEAD, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, PAYMENT-SIGNATURE, X-PAYMENT, Authorization",
    "Access-Control-Expose-Headers": "PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-PAYMENT-RESPONSE",
    ...extra,
  };
}

function sendRaw(req, res, statusCode, body, headers = {}) {
  res.writeHead(statusCode, corsHeaders(headers));
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  res.end(body);
}

function sendJson(req, res, statusCode, data, extraHeaders = {}) {
  sendRaw(req, res, statusCode, JSON.stringify(data, null, 2), {
    "Content-Type": "application/json; charset=utf-8",
    ...extraHeaders,
  });
}

function sendHtml(req, res, statusCode, html) {
  sendRaw(req, res, statusCode, html, {
    "Content-Type": "text/html; charset=utf-8",
  });
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

function getBaseUrl(req) {
  const host = req.headers["x-forwarded-host"] || req.headers.host || "";
  if (host.includes("auditmint.psyverse.fun")) return CANONICAL_URL;
  if (!host) return CANONICAL_URL;
  const proto =
    req.headers["x-forwarded-proto"] ||
    (host.startsWith("127.0.0.1") || host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

async function handlePaidX402Route({
  req,
  res,
  baseUrl,
  amountAtomic,
  description,
  bazaarMeta,
  validateInput,
  runner,
}) {
  const resourceUrl = `${baseUrl}${new URL(req.url, baseUrl).pathname}`;
  const paymentPayload = extractPaymentHeader(req.headers);

  if (!paymentPayload) {
    const body = buildPaymentRequiredBody({ amountAtomic, resourceUrl, description, bazaarMeta });
    const encoded = encodeBase64Json(body);
    return sendJson(req, res, 402, body, {
      "PAYMENT-REQUIRED":
        encoded.length <= 8192 ? encoded : buildCompactPaymentHeader({ amountAtomic, resourceUrl, description }),
    });
  }

  const inputError = validateInput ? validateInput() : null;
  if (inputError) return sendJson(req, res, 400, { error: inputError });

  let settled;
  try {
    settled = await verifyAndSettleX402({ paymentPayload, amountAtomic, resourceUrl, description });
  } catch (err) {
    return sendJson(req, res, 400, { error: err?.message || "Invalid payment payload" });
  }

  if (!settled.ok) {
    const body = {
      ...buildPaymentRequiredBody({ amountAtomic, resourceUrl, description, bazaarMeta }),
      verificationFailedReason: settled.reason,
    };
    const encoded = encodeBase64Json(body);
    return sendJson(req, res, 402, body, {
      "PAYMENT-REQUIRED":
        encoded.length <= 8192 ? encoded : buildCompactPaymentHeader({ amountAtomic, resourceUrl, description }),
    });
  }

  const result = await runner();
  const receiptHeader = encodeBase64Json({
    success: true,
    payer: settled.payer,
    settlement: settled.settlement,
  });
  return sendJson(req, res, 200, { ...result, paymentSettled: true, payer: settled.payer }, {
    "PAYMENT-RESPONSE": receiptHeader,
    "X-PAYMENT-RESPONSE": receiptHeader,
  });
}

function servePublicAsset(req, res, filename, contentType) {
  const filePath = path.join(PUBLIC_DIR, filename);
  if (!fs.existsSync(filePath)) return false;
  const buf = fs.readFileSync(filePath);
  sendRaw(req, res, 200, buf, {
    "Content-Type": contentType,
    "Cache-Control": "public, max-age=3600",
  });
  return true;
}

export async function routeRequest(req, res) {
  try {
    if (req.method === "OPTIONS") {
      res.writeHead(204, corsHeaders());
      res.end();
      return;
    }

    const baseUrl = getBaseUrl(req);
    const parsedUrl = new URL(req.url || "/", baseUrl);
    const pathname = parsedUrl.pathname;

    if (pathname === "/" && (req.method === "GET" || req.method === "HEAD")) {
      return sendHtml(req, res, 200, renderHomePage());
    }
    if (pathname === "/icon.svg" && (req.method === "GET" || req.method === "HEAD")) {
      if (servePublicAsset(req, res, "icon.svg", "image/svg+xml")) return;
    }
    if (pathname === "/og.png" && (req.method === "GET" || req.method === "HEAD")) {
      if (servePublicAsset(req, res, "og.png", "image/png")) return;
    }
    if (pathname === "/robots.txt" && (req.method === "GET" || req.method === "HEAD")) {
      return sendRaw(req, res, 200, `User-agent: *\nAllow: /\nSitemap: ${CANONICAL_URL}/sitemap.xml\n`, {
        "Content-Type": "text/plain; charset=utf-8",
      });
    }
    if (pathname === "/sitemap.xml" && (req.method === "GET" || req.method === "HEAD")) {
      const urls = [`${CANONICAL_URL}/`, ...AUDITMINT_GUIDES.map((g) => `${CANONICAL_URL}/guides/${g.slug}`)];
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
        .map((u) => `  <url><loc>${u}</loc></url>`)
        .join("\n")}\n</urlset>`;
      return sendRaw(req, res, 200, xml, { "Content-Type": "application/xml; charset=utf-8" });
    }
    if (pathname === "/llms.txt" && (req.method === "GET" || req.method === "HEAD")) {
      return sendRaw(req, res, 200, buildLlmsTxt(baseUrl), { "Content-Type": "text/plain; charset=utf-8" });
    }
    if (pathname === "/openapi.json" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, buildOpenApiSpec(baseUrl));
    }
    if ((pathname === "/.well-known/x402" || pathname === "/.well-known/x402.json") && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, buildX402Catalog(baseUrl));
    }
    if ((pathname === "/.well-known/mcp.json" || pathname === "/.well-known/mcp") && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, buildMcpManifest(baseUrl));
    }

    if (pathname.startsWith("/guides/") && (req.method === "GET" || req.method === "HEAD")) {
      const slug = pathname.replace("/guides/", "").replace(/\/+$/, "");
      const guide = AUDITMINT_GUIDES.find((g) => g.slug === slug);
      if (guide) return sendHtml(req, res, 200, renderGuidePage(guide));
    }

    if (pathname === "/report" && (req.method === "GET" || req.method === "HEAD")) {
      const scenario = parsedUrl.searchParams.get("scenario") || "mutable_sql_and_secret_leak";
      return sendHtml(req, res, 200, renderReportPage(scenario, getSampleLint(scenario)));
    }
    if (pathname === "/badge.svg" && (req.method === "GET" || req.method === "HEAD")) {
      const scenario = parsedUrl.searchParams.get("scenario") || "clean_signed_chain";
      return sendRaw(req, res, 200, renderBadgeSvg(getSampleLint(scenario)), {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, max-age=300",
      });
    }

    if (pathname === "/api/health" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, {
        ok: true,
        service: SERVICE_NAME,
        serviceId: SERVICE_ID,
        version: SERVICE_VERSION,
        canonicalUrl: CANONICAL_URL,
        payTo: PAY_TO_ADDRESS,
        network: "eip155:8453",
        pricing: PRICING,
        mcpTools: MCP_TOOLS.length,
        kit: getKitManifest(),
      });
    }
    if (pathname === "/api/sample/lint" && (req.method === "GET" || req.method === "HEAD")) {
      const scenario = parsedUrl.searchParams.get("scenario") || "mutable_sql_and_secret_leak";
      return sendJson(req, res, 200, getSampleLint(scenario));
    }
    if (pathname === "/api/sample/mint" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, getSampleMint());
    }
    if (pathname === "/api/sample/verify" && (req.method === "GET" || req.method === "HEAD")) {
      const scenario = parsedUrl.searchParams.get("scenario") || "clean_signed_chain";
      return sendJson(req, res, 200, getSampleVerify(scenario));
    }
    if (pathname === "/api/sample/tco" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, calculateAuditTco());
    }
    if (pathname === "/api/sample-kit" && (req.method === "GET" || req.method === "HEAD")) {
      const buf = buildSampleZipBuffer();
      return sendRaw(req, res, 200, buf, {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="auditmint-sample-kit.zip"',
      });
    }

    if (pathname === "/api/preview" && req.method === "POST") {
      const body = await readJsonBody(req);
      const mode = body.mode || "lint";
      if (mode === "mint") return sendJson(req, res, 200, mintSignedAuditLedger(body));
      if (mode === "verify") {
        if (body.blocks) return sendJson(req, res, 200, verifyAuditChain(body));
        return sendJson(req, res, 200, getSampleVerify(body.scenario || "clean_signed_chain"));
      }
      if (mode === "tco") return sendJson(req, res, 200, calculateAuditTco(body));
      const err = validateAuditInput(body);
      if (err) return sendJson(req, res, 400, { error: err });
      if (body.codeText || body.entries) return sendJson(req, res, 200, lintAuditCompliance(body));
      return sendJson(req, res, 200, getSampleLint(body.scenario || "mutable_sql_and_secret_leak"));
    }

    if (pathname === "/api/verify-tx" && req.method === "POST") {
      const body = await readJsonBody(req);
      const result = await verifyOnChainStablecoinOrder({ chain: body.chain, txHash: body.txHash });
      return sendJson(req, res, result.status, result);
    }

    if (pathname === "/api/download-kit" && (req.method === "GET" || req.method === "HEAD")) {
      const token = parsedUrl.searchParams.get("token") || "";
      const check = verifyKitToken(token);
      if (!check.valid) return sendJson(req, res, 403, { error: check.reason });
      const zipBuf = buildZipBuffer();
      return sendRaw(req, res, 200, zipBuf, {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="auditmint-compliance-kit-v1.0.zip"',
      });
    }

    if (pathname === "/api/audit/lint" && (req.method === "POST" || req.method === "GET")) {
      const body = req.method === "POST" ? await readJsonBody(req) : {};
      const sampleLint = getSampleLint("mutable_sql_and_secret_leak");
      return handlePaidX402Route({
        req,
        res,
        baseUrl,
        amountAtomic: PRICING.lintAtomic,
        description: "10-Rule SOC2 Audit Pipeline Lint ($0.002 Base USDC)",
        bazaarMeta: {
          method: "POST",
          name: "AuditMint 10-Rule SOC2 Lint",
          bodyParams: {
            codeText: "await db.query('DELETE FROM audit_logs WHERE id = 1');",
            entries: [{ actorId: "agent:ops", action: "export", resource: "db", outcome: "allow" }],
          },
          outputExample: {
            ok: true,
            verdict: sampleLint.verdict,
            riskScore: sampleLint.riskScore,
            readinessScore: sampleLint.readinessScore,
            findingsCount: sampleLint.findingsCount,
          },
        },
        validateInput: () => validateAuditInput(body),
        runner: async () =>
          body.codeText || body.entries
            ? lintAuditCompliance(body)
            : getSampleLint(body.scenario || "mutable_sql_and_secret_leak"),
      });
    }

    if (pathname === "/api/audit/mint" && (req.method === "POST" || req.method === "GET")) {
      const body = req.method === "POST" ? await readJsonBody(req) : {};
      const sampleMint = getSampleMint();
      return handlePaidX402Route({
        req,
        res,
        baseUrl,
        amountAtomic: PRICING.mintAtomic,
        description: "SHA-256 Hash-Chained & Ed25519 Signed Audit Ledger Mint ($0.003 Base USDC)",
        bazaarMeta: {
          method: "POST",
          name: "AuditMint Hash-Chained Ledger Mint",
          bodyParams: {
            streamId: "prod-agent-audit",
            events: [{ actorId: "agent:billing-01", action: "invoice.settled", resource: "ord_9912", outcome: "allow" }],
          },
          outputExample: {
            ok: true,
            algorithm: sampleMint.algorithm,
            count: sampleMint.count,
            merkleRoot: sampleMint.merkleRoot,
            headHash: sampleMint.headHash,
          },
        },
        runner: async () => mintSignedAuditLedger(body),
      });
    }

    if (pathname === "/api/audit/verify" && (req.method === "POST" || req.method === "GET")) {
      const body = req.method === "POST" ? await readJsonBody(req) : {};
      const sampleVerify = getSampleVerify("clean_signed_chain");
      return handlePaidX402Route({
        req,
        res,
        baseUrl,
        amountAtomic: PRICING.verifyAtomic,
        description: "Hash-Chain, Ed25519 & Merkle Root Audit Verifier ($0.002 Base USDC)",
        bazaarMeta: {
          method: "POST",
          name: "AuditMint Hash-Chain Verifier",
          bodyParams: {
            blocks: [{ seq: 1, prevHash: "0".repeat(64), entryHash: "abc", token: "AM1.demo.sig" }],
            publicKeyPem: "-----BEGIN PUBLIC KEY-----...",
          },
          outputExample: {
            ok: true,
            valid: sampleVerify.valid,
            verdict: sampleVerify.verdict,
            blocksChecked: sampleVerify.blocksChecked,
            computedMerkleRoot: sampleVerify.computedMerkleRoot,
          },
        },
        validateInput: () => validateAuditInput(body),
        runner: async () => {
          if (body.blocks) return verifyAuditChain(body);
          return getSampleVerify(body.scenario || "clean_signed_chain");
        },
      });
    }

    if (pathname === "/api/audit/fixtures" && (req.method === "GET" || req.method === "POST")) {
      return handlePaidX402Route({
        req,
        res,
        baseUrl,
        amountAtomic: PRICING.fixturesAtomic,
        description: "Calibrated Audit Ledger & WorkOS TCO Benchmark Fixtures ($0.002 Base USDC)",
        bazaarMeta: {
          method: "GET",
          name: "AuditMint Fixtures & WorkOS TCO Benchmark",
          queryParams: { scenario: "all" },
          outputExample: {
            ok: true,
            fixturesCount: 3,
            sampleVerdict: "BLOCK",
            tcoAnnualSavingsUsd: 1481,
          },
        },
        runner: async () => generateAuditFixtures(),
      });
    }

    if (pathname === "/mcp") {
      if (req.method === "GET" || req.method === "HEAD") {
        return sendJson(req, res, 200, {
          ok: true,
          transport: "streamable-http",
          service: SERVICE_ID,
          version: SERVICE_VERSION,
          tools: MCP_TOOLS,
        });
      }
      if (req.method === "POST") {
        const rpc = await readJsonBody(req);
        const reply = await handleMcpRequest(rpc, { baseUrl, headers: req.headers });
        if (reply === null) {
          res.writeHead(204, corsHeaders());
          res.end();
          return;
        }
        return sendJson(req, res, 200, reply);
      }
    }

    return sendJson(req, res, 404, { error: "Not found", path: pathname });
  } catch (err) {
    return sendJson(req, res, 500, { error: err?.message || "Internal server error" });
  }
}
