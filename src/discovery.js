import {
  AUDITMINT_GUIDES,
  BASE_USDC_ADDRESS,
  CANONICAL_URL,
  GITHUB_REPO_URL,
  HUB_URL,
  PAYMENT_PORTAL,
  PAY_TO_ADDRESS,
  PRICING,
  SERVICE_ID,
  SERVICE_NAME,
  SERVICE_VERSION,
} from "./config.js";
import { generateAuditFixtures, getSampleLint, getSampleMint, getSampleVerify } from "./auditEngine.js";

function buildAccept(amountAtomic, description, resourceUrl) {
  return [
    {
      scheme: "exact",
      network: "eip155:8453",
      amount: String(amountAtomic),
      asset: BASE_USDC_ADDRESS,
      payTo: PAY_TO_ADDRESS,
      maxTimeoutSeconds: 120,
      extra: {
        name: "USD Coin",
        version: "2",
        resource: resourceUrl,
        description,
      },
    },
  ];
}

export function buildX402Catalog(baseUrl = CANONICAL_URL) {
  const endpoints = [
    {
      method: "POST",
      url: `${baseUrl}/api/audit/lint`,
      pricing: "$0.002 USDC (Base)",
      description:
        "10-rule SOC2 & audit pipeline compliance gate catching mutable UPDATE/DELETE SQL, leaked secrets, missing prevHash & silent catches ($0.002 Base USDC)",
      accepts: buildAccept(
        PRICING.lintAtomic,
        "10-Rule SOC2 Audit Pipeline Compliance Lint ($0.002 Base USDC)",
        `${baseUrl}/api/audit/lint`
      ),
    },
    {
      method: "POST",
      url: `${baseUrl}/api/audit/mint`,
      pricing: "$0.003 USDC (Base)",
      description:
        "Mint SHA-256 hash-chained & Ed25519-signed AM1 audit ledger blocks + domain-separated Merkle root ($0.003 Base USDC)",
      accepts: buildAccept(
        PRICING.mintAtomic,
        "SHA-256 Hash-Chained & Ed25519 Signed Audit Ledger Mint ($0.003 Base USDC)",
        `${baseUrl}/api/audit/mint`
      ),
    },
    {
      method: "POST",
      url: `${baseUrl}/api/audit/verify`,
      pricing: "$0.002 USDC (Base)",
      description:
        "Verify hash-chain linkage, Ed25519 signatures, sequence monotonicity & Merkle root to pinpoint tampered rows in <1ms ($0.002 Base USDC)",
      accepts: buildAccept(
        PRICING.verifyAtomic,
        "Hash-Chain, Ed25519 & Merkle Root Audit Verifier ($0.002 Base USDC)",
        `${baseUrl}/api/audit/verify`
      ),
    },
    {
      method: "GET",
      url: `${baseUrl}/api/audit/fixtures`,
      pricing: "$0.002 USDC (Base)",
      description:
        "Generate calibrated tamper-evidence fixtures, clean signed chains & WorkOS/Pangea TCO benchmark ($0.002 Base USDC)",
      accepts: buildAccept(
        PRICING.fixturesAtomic,
        "Calibrated Audit Ledger & WorkOS TCO Benchmark Fixtures ($0.002 Base USDC)",
        `${baseUrl}/api/audit/fixtures`
      ),
    },
  ];

  return {
    version: "x402/2",
    x402Version: 2,
    service: `${SERVICE_NAME} — Zero-DB Tamper-Evident Hash-Chained & Ed25519 Audit Ledger`,
    payTo: PAY_TO_ADDRESS,
    network: "eip155:8453",
    sampleUrl: `${baseUrl}/api/sample/lint`,
    resources: endpoints.map((e) => e.url),
    accepts: endpoints[0].accepts,
    endpoints,
    discovery: {
      mcp: `${baseUrl}/mcp`,
      mcpManifest: `${baseUrl}/.well-known/mcp.json`,
      openapi: `${baseUrl}/openapi.json`,
      llms: `${baseUrl}/llms.txt`,
    },
    hub: HUB_URL,
  };
}

export function buildMcpManifest(baseUrl = CANONICAL_URL) {
  return {
    name: SERVICE_ID,
    displayName: SERVICE_NAME,
    version: SERVICE_VERSION,
    description:
      "Zero-DB tamper-evident SHA-256 hash-chained & Ed25519-signed SOC2 audit ledger, Merkle verifier, WorkOS TCO calculator & 10-rule compliance gate via x402 ($0.002), Streamable HTTP MCP & CLI.",
    url: baseUrl,
    remotes: [{ type: "streamable-http", url: `${baseUrl}/mcp` }],
    x402: {
      network: "eip155:8453",
      asset: BASE_USDC_ADDRESS,
      payTo: PAY_TO_ADDRESS,
      endpoints: [
        { path: "/api/audit/lint", method: "POST", priceUsd: "0.002", amountAtomic: PRICING.lintAtomic },
        { path: "/api/audit/mint", method: "POST", priceUsd: "0.003", amountAtomic: PRICING.mintAtomic },
        { path: "/api/audit/verify", method: "POST", priceUsd: "0.002", amountAtomic: PRICING.verifyAtomic },
        { path: "/api/audit/fixtures", method: "GET", priceUsd: "0.002", amountAtomic: PRICING.fixturesAtomic },
      ],
    },
    repository: GITHUB_REPO_URL,
  };
}

export function buildOpenApiSpec(baseUrl = CANONICAL_URL) {
  const sampleLint = getSampleLint("mutable_sql_and_secret_leak");
  const sampleMint = getSampleMint();
  const sampleVerify = getSampleVerify("clean_signed_chain");
  const sampleFixtures = generateAuditFixtures();

  return {
    openapi: "3.1.0",
    info: {
      title: SERVICE_NAME,
      version: SERVICE_VERSION,
      description:
        "Zero-DB Tamper-Evident SHA-256 Hash-Chained & Ed25519 Audit Ledger, Merkle Verifier & WorkOS/Pangea TCO Calculator via x402 ($0.002) & MCP.",
      contact: { name: "Psyverse", url: PAYMENT_PORTAL },
      "x-guidance": `1. Test FREE /api/health, /api/sample/lint, /api/sample/mint, /api/sample/verify, /api/sample/tco, or /mcp first. 2. Paid x402 routes require EIP-3009 Base USDC to ${PAY_TO_ADDRESS} via PAYMENT-SIGNATURE ($0.002-$0.003). 3. Self-host the $19 AuditMint Kit via POST /api/verify-tx.`,
    },
    servers: [{ url: baseUrl }],
    paths: {
      "/api/health": {
        get: {
          operationId: "getHealth",
          summary: "Service health and endpoint pricing",
          security: [],
          responses: { "200": { description: "Healthy service status JSON" } },
        },
      },
      "/api/sample/lint": {
        get: {
          operationId: "getSampleAuditLint",
          summary: "Free calibrated 10-rule SOC2 audit pipeline lint sample",
          security: [],
          responses: { "200": { description: "Deterministic audit lint JSON" } },
        },
      },
      "/api/sample/mint": {
        get: {
          operationId: "getSampleAuditMint",
          summary: "Free sample SHA-256 hash-chained & Ed25519 signed AM1 audit ledger",
          security: [],
          responses: { "200": { description: "Signed audit ledger JSON" } },
        },
      },
      "/api/sample/verify": {
        get: {
          operationId: "getSampleAuditVerify",
          summary: "Free sample <1ms hash-chain & Ed25519 Merkle verification result",
          security: [],
          responses: { "200": { description: "Chain verification result JSON" } },
        },
      },
      "/api/sample/tco": {
        get: {
          operationId: "getSampleAuditTco",
          summary: "Free WorkOS Audit Logs vs Pangea vs Datadog vs AuditMint TCO comparison",
          security: [],
          responses: { "200": { description: "TCO & annual savings JSON" } },
        },
      },
      "/api/audit/lint": {
        post: {
          operationId: "lintAuditPipeline",
          summary: "10-rule audit pipeline compliance check for mutable SQL, secret leaks & missing hash chains ($0.002 Base USDC)",
          "x-payment-info": {
            protocols: ["x402"],
            pricingMode: "fixed",
            price: "0.002",
            currency: "USDC",
            network: "eip155:8453",
          },
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    codeText: { type: "string" },
                    entries: { type: "array" },
                  },
                },
                example: {
                  codeText: "await db.query('DELETE FROM audit_logs WHERE id = 1');",
                  entries: [{ actorId: "agent:ops", action: "export", resource: "db", outcome: "allow" }],
                },
              },
            },
          },
          responses: {
            "200": {
              description: "Deterministic compliance lint JSON",
              content: { "application/json": { example: sampleLint } },
            },
            "402": { description: "Payment Required (x402 EIP-3009 Base USDC)" },
          },
        },
      },
      "/api/audit/mint": {
        post: {
          operationId: "mintSignedAuditLedger",
          summary: "Mint a hash-chained & Ed25519 signed AM1 audit ledger with Merkle root ($0.003 Base USDC)",
          "x-payment-info": {
            protocols: ["x402"],
            pricingMode: "fixed",
            price: "0.003",
            currency: "USDC",
            network: "eip155:8453",
          },
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    streamId: { type: "string" },
                    events: { type: "array" },
                  },
                },
                example: {
                  streamId: "prod-agent-audit",
                  events: [{ actorId: "agent:billing-01", action: "invoice.settled", resource: "ord_9912", outcome: "allow" }],
                },
              },
            },
          },
          responses: {
            "200": {
              description: "Signed hash-chained ledger JSON",
              content: { "application/json": { example: { ok: true, merkleRoot: sampleMint.merkleRoot, headHash: sampleMint.headHash } } },
            },
            "402": { description: "Payment Required (x402 EIP-3009 Base USDC)" },
          },
        },
      },
      "/api/audit/verify": {
        post: {
          operationId: "verifyAuditChain",
          summary: "Verify hash-chain integrity, Ed25519 signatures & Merkle root in <1ms ($0.002 Base USDC)",
          "x-payment-info": {
            protocols: ["x402"],
            pricingMode: "fixed",
            price: "0.002",
            currency: "USDC",
            network: "eip155:8453",
          },
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    blocks: { type: "array" },
                    publicKeyPem: { type: "string" },
                    expectedMerkleRoot: { type: "string" },
                  },
                },
                example: {
                  blocks: sampleMint.blocks.slice(0, 2),
                  publicKeyPem: sampleMint.publicKeyPem,
                },
              },
            },
          },
          responses: {
            "200": {
              description: "Verification & tamper pinpoint result",
              content: { "application/json": { example: sampleVerify } },
            },
            "402": { description: "Payment Required (x402 EIP-3009 Base USDC)" },
          },
        },
      },
      "/api/audit/fixtures": {
        get: {
          operationId: "getAuditFixtures",
          summary: "Calibrated tamper-evidence fixtures & WorkOS TCO benchmark ($0.002 Base USDC)",
          parameters: [
            {
              name: "scenario",
              in: "query",
              required: false,
              schema: { type: "string", default: "all" },
              description: "Fixture scenario key or 'all'",
            },
          ],
          "x-payment-info": {
            protocols: ["x402"],
            pricingMode: "fixed",
            price: "0.002",
            currency: "USDC",
            network: "eip155:8453",
          },
          responses: {
            "200": {
              description: "Calibrated fixtures and TCO JSON",
              content: { "application/json": { example: sampleFixtures } },
            },
            "402": { description: "Payment Required (x402 EIP-3009 Base USDC)" },
          },
        },
      },
    },
  };
}

export function buildLlmsTxt(baseUrl = CANONICAL_URL) {
  const guideLines = AUDITMINT_GUIDES.map((g) => `- ${baseUrl}/guides/${g.slug}: ${g.title}`).join("\n");
  return `# ${SERVICE_NAME}
> Zero-DB tamper-evident SHA-256 hash-chained & Ed25519-signed SOC2/AI-agent audit ledger, Merkle verifier, WorkOS/Pangea TCO calculator & 10-rule compliance firewall via x402 ($0.002 Base USDC), Streamable HTTP MCP & zero-network CLI.

## Free Verification & Playground Endpoints
- GET ${baseUrl}/api/health
- GET ${baseUrl}/api/sample/lint
- GET ${baseUrl}/api/sample/mint
- GET ${baseUrl}/api/sample/verify
- GET ${baseUrl}/api/sample/tco
- POST ${baseUrl}/api/preview
- POST ${baseUrl}/mcp (Streamable HTTP JSON-RPC; 4 readOnlyHint tools)

## Paid x402 Endpoints (Base Mainnet USDC -> ${PAY_TO_ADDRESS})
- POST ${baseUrl}/api/audit/lint ($0.002 Base USDC)
- POST ${baseUrl}/api/audit/mint ($0.003 Base USDC)
- POST ${baseUrl}/api/audit/verify ($0.002 Base USDC)
- GET ${baseUrl}/api/audit/fixtures ($0.002 Base USDC)

## Self-Host MIT Kit ($19) & Bundle ($59)
- POST ${baseUrl}/api/verify-tx (5-chain USDC/USDT verification for $19 AuditMint Compliance Kit ZIP)
- Full All-104-Kit Bundle: ${HUB_URL}
- Payment Portal: ${PAYMENT_PORTAL}
- GitHub & CLI: ${GITHUB_REPO_URL} (npx -y github:gewenbo01-debug/auditmint-x402 --stdio)

## Guides
${guideLines}
`;
}
