# AuditMint x402
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-gewenbo01-debug-auditmint-x402-c73f31f4/badge.svg)](https://www.tensorblock.co/mcp/servers/github-gewenbo01-debug-auditmint-x402-c73f31f4)


Zero-DB tamper-evident SHA-256 hash-chained & Ed25519-signed SOC2/AI-agent audit ledger, Merkle proof verifier, WorkOS/Pangea TCO calculator & 10-rule compliance CI gate via Base USDC x402 (`$0.002-$0.003`), Streamable HTTP MCP, and zero-network CLI.

## Links

- **Live:** [auditmint.psyverse.fun](https://auditmint.psyverse.fun)
- **Remote MCP:** `https://auditmint.psyverse.fun/mcp`
- **Glama Connector:** [glama.ai/mcp/connectors/io.github.gewenbo01-debug/auditmint-x402](https://glama.ai/mcp/connectors/io.github.gewenbo01-debug/auditmint-x402)
- **GitHub:** [github.com/gewenbo01-debug/auditmint-x402](https://github.com/gewenbo01-debug/auditmint-x402)
- **All-104-Kit Bundle ($59):** [sovereign-ai.psyverse.fun](https://sovereign-ai.psyverse.fun)
- **Sovereign Payment:** [psyverse.fun/payment](https://psyverse.fun/payment)

## CLI & Local MCP (`npx`)

```bash
npx -y github:gewenbo01-debug/auditmint-x402 --stdio
npx -y github:gewenbo01-debug/auditmint-x402 --scan-dir .
npx -y github:gewenbo01-debug/auditmint-x402 --lint --sample
npx -y github:gewenbo01-debug/auditmint-x402 --mint --sample
```

## Paid x402 Endpoints (Base USDC `eip155:8453`)

- `POST /api/audit/lint` (`$0.002`) — 10-rule SOC2 compliance gate (mutable SQL, leaked secrets, missing `prevHash`, silent catches)
- `POST /api/audit/mint` (`$0.003`) — SHA-256 hash-chained & Ed25519-signed `AM1` audit ledger + Merkle root
- `POST /api/audit/verify` (`$0.002`) — `<1ms` chain, signature & Merkle verification pinpointing tampered rows
- `GET /api/audit/fixtures` (`$0.002`) — calibrated tamper fixtures & WorkOS/Pangea TCO benchmark
