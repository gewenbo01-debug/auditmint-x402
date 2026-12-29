import { CANONICAL_URL, PRICING, SERVICE_ID, SERVICE_NAME, SERVICE_VERSION } from "./config.js";
import {
  calculateAuditTco,
  getSampleLint,
  getSampleMint,
  getSampleVerify,
  lintAuditCompliance,
  mintSignedAuditLedger,
  validateAuditInput,
  verifyAuditChain,
} from "./auditEngine.js";
import { buildPaymentRequiredBody, extractPaymentHeader, verifyAndSettleX402 } from "./x402.js";

const TOOL_LIST = [
  {
    name: "lint_audit_pipeline",
    description:
      "Deterministic 10-rule SOC2 & AI-agent audit compliance gate catching mutable UPDATE/DELETE SQL on audit tables, leaked secrets/PII, missing prevHash chains & silent catch blocks.",
    annotations: {
      title: "10-Rule SOC2 Audit Pipeline Lint",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        codeText: { type: "string", maxLength: 524288, description: "Source code or SQL migration snippet for audit logging" },
        entries: { type: "array", description: "Audit log JSON entries to inspect for SOC2 fields & secret leaks" },
        sample: { type: "boolean", description: "Return calibrated audit compliance failure sample" },
      },
    },
  },
  {
    name: "mint_signed_audit_ledger",
    description:
      "Mint SHA-256 hash-chained & Ed25519-signed AM1 audit ledger blocks with domain-separated Merkle root & <0.3ms offline verifier snippet.",
    annotations: {
      title: "Hash-Chained & Ed25519 Audit Ledger Mint",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        streamId: { type: "string", maxLength: 120, description: "Audit stream identifier" },
        events: { type: "array", description: "Array of audit events with actorId, action, resource, outcome, metadata" },
        sample: { type: "boolean", description: "Return calibrated sample signed audit ledger" },
      },
    },
  },
  {
    name: "verify_audit_chain",
    description:
      "Verify SHA-256 prevHash linkage, sequence monotonicity, Ed25519 signatures & Merkle root to pinpoint tampered or deleted audit rows, or compute WorkOS/Pangea TCO savings.",
    annotations: {
      title: "Audit Chain Verifier & WorkOS TCO",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        blocks: { type: "array", description: "Array of minted AM1 audit blocks" },
        publicKeyPem: { type: "string", maxLength: 16384, description: "Ed25519 SPKI public key PEM" },
        expectedMerkleRoot: { type: "string", maxLength: 128, description: "Optional anchored Merkle root hex" },
        eventsPerMonthMillions: { type: "number", minimum: 0.1, maximum: 500, description: "Monthly audit events (millions) for TCO calculator" },
        seats: { type: "number", minimum: 1, maximum: 1000, description: "Team seats for TCO calculator" },
        sample: { type: "boolean", description: "Return calibrated chain verification sample" },
      },
    },
  },
  {
    name: "get_auditmint_health",
    description: "Check AuditMint x402 service health, Base USDC treasury address & Ed25519 hash-chain ledger status.",
    annotations: {
      title: "AuditMint Service Health",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {},
    },
  },
];

export const MCP_TOOLS = TOOL_LIST;

function jsonRpcResult(id, result) {
  return { jsonrpc: "2.0", id: id ?? null, result };
}

function jsonRpcError(id, code, message) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}

async function runWithOptionalX402({ headers, baseUrl, pathname, amountAtomic, description, runner }) {
  const paymentPayload = extractPaymentHeader(headers);
  if (paymentPayload) {
    const resourceUrl = `${baseUrl}${pathname}`;
    const settled = await verifyAndSettleX402({ paymentPayload, amountAtomic, resourceUrl, description });
    if (!settled.ok) {
      return {
        isError: true,
        content: [{ type: "text", text: JSON.stringify(buildPaymentRequiredBody({ amountAtomic, resourceUrl, description })) }],
      };
    }
  }
  const out = await runner();
  return { content: [{ type: "text", text: JSON.stringify(out, null, 2) }] };
}

export async function handleMcpRequest(rpc, { baseUrl = CANONICAL_URL, headers = {} } = {}) {
  if (!rpc || typeof rpc !== "object") return jsonRpcError(null, -32600, "Invalid JSON-RPC request");
  const { id, method, params } = rpc;

  if (method === "notifications/initialized" || method === "notifications/cancelled") return null;
  if (method === "initialize") {
    return jsonRpcResult(id, {
      protocolVersion: "2024-11-05",
      capabilities: { tools: {} },
      serverInfo: { name: SERVICE_ID, title: SERVICE_NAME, version: SERVICE_VERSION },
    });
  }
  if (method === "ping") return jsonRpcResult(id, {});
  if (method === "tools/list") return jsonRpcResult(id, { tools: TOOL_LIST });

  if (method === "tools/call") {
    const name = params?.name;
    const args = params?.arguments || {};

    if (name === "get_auditmint_health") {
      return jsonRpcResult(id, {
        content: [{ type: "text", text: JSON.stringify({ ok: true, service: SERVICE_ID, version: SERVICE_VERSION, canonicalUrl: CANONICAL_URL, tools: TOOL_LIST.length }, null, 2) }],
      });
    }

    if (name === "lint_audit_pipeline") {
      const err = validateAuditInput(args);
      if (err) return jsonRpcError(id, -32602, err);
      const result = await runWithOptionalX402({
        headers,
        baseUrl,
        pathname: "/api/audit/lint",
        amountAtomic: PRICING.lintAtomic,
        description: "10-Rule SOC2 Audit Pipeline Lint ($0.002 Base USDC)",
        runner: async () =>
          args.sample || (!args.codeText && !args.entries)
            ? getSampleLint("mutable_sql_and_secret_leak")
            : lintAuditCompliance(args),
      });
      return jsonRpcResult(id, result);
    }

    if (name === "mint_signed_audit_ledger") {
      const result = await runWithOptionalX402({
        headers,
        baseUrl,
        pathname: "/api/audit/mint",
        amountAtomic: PRICING.mintAtomic,
        description: "SHA-256 Hash-Chained & Ed25519 Signed Audit Ledger Mint ($0.003 Base USDC)",
        runner: async () => (args.sample ? getSampleMint() : mintSignedAuditLedger(args)),
      });
      return jsonRpcResult(id, result);
    }

    if (name === "verify_audit_chain") {
      const result = await runWithOptionalX402({
        headers,
        baseUrl,
        pathname: "/api/audit/verify",
        amountAtomic: PRICING.verifyAtomic,
        description: "Hash-Chain & Ed25519 Audit Verifier ($0.002 Base USDC)",
        runner: async () => {
          if (args.eventsPerMonthMillions || args.seats) {
            return calculateAuditTco(args);
          }
          if (args.sample || !args.blocks) {
            return getSampleVerify("clean_signed_chain");
          }
          return verifyAuditChain(args);
        },
      });
      return jsonRpcResult(id, result);
    }

    return jsonRpcError(id, -32601, `Unknown tool: ${name}`);
  }

  return jsonRpcError(id, -32601, `Method not found: ${method}`);
}
