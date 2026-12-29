export const PORT = Number(process.env.PORT || 3000);
export const SERVICE_ID = "io.github.gewenbo01-debug/auditmint-x402";
export const SERVICE_NAME = "AuditMint x402";
export const SERVICE_VERSION = "1.0.0";
export const CANONICAL_URL = "https://auditmint.psyverse.fun";
export const HUB_URL = "https://sovereign-ai.psyverse.fun";
export const PAYMENT_PORTAL = "https://psyverse.fun/payment";
export const PAYPAL_URL = "https://paypal.me/gewenbo888/19";
export const GITHUB_REPO_URL = "https://github.com/gewenbo01-debug/auditmint-x402";
export const GLAMA_CONNECTOR_URL = "https://glama.ai/mcp/connectors/io.github.gewenbo01-debug/auditmint-x402";
export const GLAMA_BADGE_URL = "https://glama.ai/mcp/connectors/io.github.gewenbo01-debug/auditmint-x402/badges/score.svg";

export const PAY_TO_ADDRESS = "0x240C74A953Fc04Fe8cD713c68b53e94d9b449F8C";
export const BASE_USDC_ADDRESS = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
export const FACILITATOR_URL = process.env.X402_FACILITATOR_URL || "https://facilitator.payai.network";

export const AUDIT_SIGNING_SECRET =
  process.env.AUDIT_SIGNING_SECRET || "auditmint-x402-v1-hmac-signing-key-gewenbo";

export const PRICING = {
  lintUsd: 0.002,
  lintAtomic: "2000",
  mintUsd: 0.003,
  mintAtomic: "3000",
  verifyUsd: 0.002,
  verifyAtomic: "2000",
  fixturesUsd: 0.002,
  fixturesAtomic: "2000",
  kitUsd: 19,
};

export const EVM_PAYMENT_CHAINS = {
  base: {
    id: "base",
    chainId: 8453,
    name: "Base Mainnet",
    rpc: process.env.BASE_RPC_URL || "https://base-rpc.publicnode.com",
    tokens: { USDC: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" },
    decimals: 6,
    explorer: "https://basescan.org/tx/",
  },
  arbitrum: {
    id: "arbitrum",
    chainId: 42161,
    name: "Arbitrum One",
    rpc: process.env.ARBITRUM_RPC_URL || "https://arbitrum-one-rpc.publicnode.com",
    tokens: {
      USDC: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831",
      USDT: "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9",
    },
    decimals: 6,
    explorer: "https://arbiscan.io/tx/",
  },
  polygon: {
    id: "polygon",
    chainId: 137,
    name: "Polygon PoS",
    rpc: process.env.POLYGON_RPC_URL || "https://polygon-bor-rpc.publicnode.com",
    tokens: {
      USDC: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359",
      USDT: "0xc2132D05D31c914a87C6611C10748AEb04B58e8F",
    },
    decimals: 6,
    explorer: "https://polygonscan.com/tx/",
  },
  ethereum: {
    id: "ethereum",
    chainId: 1,
    name: "Ethereum Mainnet",
    rpc: process.env.ETH_RPC_URL || "https://ethereum-rpc.publicnode.com",
    tokens: {
      USDC: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
      USDT: "0xdAC17F958D2ee523a2206206994597C13D831ec7",
    },
    decimals: 6,
    explorer: "https://etherscan.io/tx/",
  },
  optimism: {
    id: "optimism",
    chainId: 10,
    name: "Optimism",
    rpc: process.env.OPTIMISM_RPC_URL || "https://mainnet.optimism.io",
    tokens: {
      USDC: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85",
      USDT: "0x94b008aA00579c1307B0EF2c499aD98a8ce58e58",
    },
    decimals: 6,
    explorer: "https://optimistic.etherscan.io/tx/",
  },
};

export const SAMPLE_SCENARIOS = [
  { mode: "lint", scenario: "mutable_sql_and_secret_leak", label: "Mutable UPDATE/DELETE SQL + Secret Leak + Missing prevHash (BLOCK)" },
  { mode: "verify", scenario: "tampered_chain_row", label: "Tampered Seq #2 Payload & Broken SHA-256 Chain Detection (BLOCK)" },
  { mode: "mint", scenario: "ed25519_hash_chain", label: "Mint Real SHA-256 Hash-Chained & Ed25519 Signed Audit Ledger" },
  { mode: "verify", scenario: "clean_signed_chain", label: "Verify 3-Block Ed25519 Hash Chain + Merkle Root in <1ms (ALLOW)" },
  { mode: "tco", scenario: "workos_pangea_3_envs", label: "WorkOS Audit Logs ($125/mo) & Pangea vs AuditMint TCO Savings" },
];

export const AUDITMINT_GUIDES = [
  {
    slug: "workos-audit-logs-alternative",
    title: "WorkOS Audit Logs Alternative: Zero-DB Hash-Chained SOC2 Ledger",
    description:
      "Replace $125+/mo WorkOS Audit Logs and $150-$450/mo Pangea audit fees with self-hosted SHA-256 hash-chained & Ed25519-signed compliance ledgers.",
    summary:
      "SaaS compliance vendors charge $1,500-$5,400+/year per app for immutable audit trails while locking compliance evidence in third-party clouds; AuditMint builds cryptographic tamper-evidence directly into 60 lines of native node:crypto.",
    competitor: "WorkOS Audit Logs / Pangea Audit Log ($125-$450+/mo SaaS)",
    competitorRule:
      "Choose WorkOS if your enterprise buyers already mandate WorkOS SSO + Directory Sync UI portals; choose AuditMint whenever you want $0/mo fixed costs, verifiable SHA-256 + Ed25519 chain proofs, and data sovereignty inside your own Postgres/S3 WORM bucket.",
    pitfalls: [
      "Storing plain mutable Postgres audit_logs rows without prevHash linkage so any DBA or compromised app role can UPDATE/DELETE history silently.",
      "Logging raw Bearer tokens, sk- API keys, or customer PII inside audit metadata JSON blobs.",
      "Swallowing audit write errors in empty catch blocks so critical permission changes leave zero trace.",
    ],
    rows: [
      ["Monthly SaaS Cost", "$0/mo self-hosted ($19 MIT kit or $0.002/call)", "$125-$450+/mo plus retention & seat add-ons"],
      ["Tamper Evidence", "SHA-256 prevHash chain + Ed25519 sig + Merkle root", "Vendor-trust API logs without local cryptographic proof"],
      ["Data Residency", "100% inside your Postgres / S3 Object Lock / CLI", "Exported to external US/EU multi-tenant SaaS"],
    ],
    faqs: [
      {
        q: "Does a SHA-256 hash chain satisfy SOC 2 and ISO 27001 tamper-evidence audits?",
        a: "Yes — when combined with Ed25519 asymmetric signatures and periodic Merkle root anchoring to S3 Object Lock or a public log, auditors can mathematically verify zero rows were altered, reordered, or deleted.",
      },
      {
        q: "How fast is AuditMint verification compared to calling a remote compliance API?",
        a: "Canonical SHA-256 hashing and Ed25519 signature verification run locally in node:crypto in under 0.3ms per entry with zero external network hops.",
      },
    ],
  },
  {
    slug: "tamper-evident-hash-chain-audit-log",
    title: "How to Build a Tamper-Evident SHA-256 Hash-Chained Audit Log in Node.js",
    description:
      "Implement deterministic canonical JSON hashing, prevHash linking, and sequence monotonicity checks to detect row tampering or deletion.",
    summary:
      "A standard auto-increment audit table proves nothing after a database breach because attackers can rewrite timestamps or delete rows; linking each record's entryHash to the previous record's hash exposes any 1-byte mutation immediately.",
    competitor: "Plain Append-Only SQL Table / Unchained JSON Logs",
    competitorRule:
      "Choose plain logs for ephemeral debug telemetry; choose hash-chained ledgers with canonical key sorting whenever tracking billing changes, AI agent tool executions, RBAC grants, or financial transfers.",
    pitfalls: [
      "Hashing raw JSON.stringify(obj) without recursive key sorting, causing false hash mismatches across Node/Python serializers.",
      "Allowing sequence gaps (seq 1 -> 3) or backward timestamps so deleted audit records go unnoticed.",
      "Using shared HMAC secrets inside untrusted worker nodes instead of asymmetric Ed25519 keys.",
    ],
    rows: [
      ["Mutation Detection", "Pinpoints exact tampered seq & field in <0.3ms", "Undetected if DB row is updated directly"],
      ["Deletion Detection", "Broken prevHash + seq gap triggers CHAIN_BREAK", "Silent missing row if ID sequence skips"],
      ["Dependencies", "0 npm packages (pure node:crypto)", "Heavy blockchain nodes or paid SaaS SDKs"],
    ],
    faqs: [
      {
        q: "Why does AuditMint sort object keys before computing SHA-256?",
        a: "Canonical JSON serialization guarantees identical SHA-256 digests whether an event is serialized by JavaScript, Python, Go, or Postgres jsonb.",
      },
      {
        q: "What happens if an attacker deletes row #2 and recomputes row #3?",
        a: "They cannot forge the Ed25519 signature or match an anchored Merkle root checkpoint, so verifyAuditChain rejects the chain immediately.",
      },
    ],
  },
  {
    slug: "soc2-ai-agent-audit-trail-checklist",
    title: "SOC 2 & EU AI Act Audit Trail Checklist for Autonomous AI Agents",
    description:
      "Capture immutable actorId, action, resource, outcome, and tool-call provenance without leaking API keys or customer PII into compliance logs.",
    summary:
      "Autonomous AI agents invoke payment APIs, shell commands, and customer CRMs unattended; without an immutable, secret-scrubbed audit trail, teams fail enterprise security reviews and cannot prove what an agent executed.",
    competitor: "Generic App Logging (Console / Winston / Datadog Raw Logs)",
    competitorRule:
      "Choose plain Winston/Pino logs for HTTP latency debugging; choose structured Ed25519 audit blocks whenever AI agents move funds, modify IAM permissions, or touch regulated tenant records.",
    pitfalls: [
      "Logging raw agent prompts containing sk-live API keys or user emails into compliance archives.",
      "Omitting actorId / delegatedBy / outcome fields so auditors cannot distinguish human vs agent actions.",
      "Continuing execution silently after an audit log write fails instead of failing closed.",
    ],
    rows: [
      ["Agent Provenance", "Enforces actorId, action, resource, outcome & Ed25519 sig", "Unstructured strings without actor attribution"],
      ["Secret & PII Hygiene", "AUD-04 & AUD-05 block sk-/ghp_/AKIA/raw PANs", "Raw request dumps leak credentials in log stores"],
      ["CI Enforcement", "npx auditmint-x402 --scan-dir . exits non-zero on risk", "Manual code review misses mutable SQL"],
    ],
    faqs: [
      {
        q: "What fields does SOC 2 expect on every AI agent audit event?",
        a: "At minimum: monotonic seq, UTC timestamp, actorId (agent or user), action verb, target resource, outcome (allow/deny/error), and cryptographic integrity proof.",
      },
      {
        q: "Can AuditMint run inside Claude Code or Cursor via MCP?",
        a: "Yes — connect https://auditmint.psyverse.fun/mcp or run npx -y github:gewenbo01-debug/auditmint-x402 --stdio offline.",
      },
    ],
  },
  {
    slug: "ed25519-merkle-audit-log-verification",
    title: "Ed25519 Signatures & Merkle Root Proofs for Portable Compliance Bundles",
    description:
      "Export portable AM1.<payload>.<sig> audit proofs and SHA-256 Merkle inclusion proofs that customers and regulators can verify offline.",
    summary:
      "Enterprise customers increasingly demand downloadable proof that a specific export or approval occurred at a given time without exposing your entire multi-tenant database; Merkle roots plus Ed25519 signatures solve this cleanly.",
    competitor: "Screenshot Evidence / Manual CSV Exports",
    competitorRule:
      "Choose CSV exports for ad-hoc internal reporting; choose AM1 Ed25519 blocks and Merkle inclusion proofs for customer-verifiable compliance artifacts and non-repudiation.",
    pitfalls: [
      "Shipping unsigned JSON exports that anyone can edit in a text editor before sending to an auditor.",
      "Re-using one symmetric HMAC secret for both signing and customer verification.",
      "Failing to separate domain tags between leaf hashes and internal Merkle nodes.",
    ],
    rows: [
      ["Customer Verification", "Verify single entry + Merkle proof with publicKeyPem", "Requires trusting an editable CSV"],
      ["Key Isolation", "Private key signs in writer; public key verifies anywhere", "Symmetric key cannot be shared safely"],
      ["Token Format", "Compact AM1.<base64url>.<sig> portable block", "Proprietary vendor JSON schemas"],
    ],
    faqs: [
      {
        q: "Can an external auditor verify an AuditMint batch without database access?",
        a: "Yes — share the JSON block array, publicKeyPem, and anchored Merkle root; verification takes <1ms offline.",
      },
      {
        q: "Does AuditMint prevent second-preimage Merkle tree attacks?",
        a: "Yes — leaf hashes and internal Merkle nodes use distinct 0x00 and 0x01 SHA-256 domain prefixes.",
      },
    ],
  },
  {
    slug: "prevent-pii-leaks-in-audit-logs",
    title: "10-Rule Audit Pipeline CI Gate: Stop Mutable SQL & Secret Leaks",
    description:
      "Scan Node.js, TypeScript, SQL, and Python repositories for UPDATE/DELETE on audit tables, silent catch blocks, and credential leaks in audit metadata.",
    summary:
      "An audit log containing leaked sk- API keys or mutable SQL UPDATE triggers creates a worse breach than having no log at all; AuditMint's 10 deterministic rules catch all 10 failure modes in CI before merge.",
    competitor: "Manual Security Reviews / Generic Linters",
    competitorRule:
      "Choose ESLint for syntax style; add AuditMint's 10-rule compliance gate (AUD-01 through AUD-10) in GitHub Actions to enforce audit immutability and secret hygiene on every PR.",
    pitfalls: [
      "Running DELETE FROM audit_logs WHERE created_at < ... in cleanup cron jobs without archiving signed Merkle checkpoints.",
      "Writing catch (err) { console.log(err); } around audit inserts, dropping compliance events under DB load.",
      "Dumping full req.headers or req.body into audit metadata, exposing Authorization Bearer tokens.",
    ],
    rows: [
      ["Mutable SQL Detection", "AUD-01 flags UPDATE/DELETE on audit tables immediately", "Missed by standard JS/TS linters"],
      ["Secret & PII Checks", "AUD-04 & AUD-05 detect keys, Bearer tokens & PANs", "Discovered months later during breach audit"],
      ["Zero-Network Execution", "Runs 100% offline in CI via npx CLI", "Requires external cloud SaaS tokens"],
    ],
    faqs: [
      {
        q: "Does AuditMint upload my source code or logs to external servers?",
        a: "No — the CLI (--scan-dir . or --lint) runs completely offline on your machine or GitHub Actions runner.",
      },
      {
        q: "How do I enforce AuditMint in pull requests?",
        a: "Use the included github-action-audit-gate.yml workflow from the $19 MIT kit or invoke npx -y github:gewenbo01-debug/auditmint-x402 --scan-dir . directly.",
      },
    ],
  },
];
