import crypto from "node:crypto";

const GENESIS_HASH = "0".repeat(64);

export function canonicalize(value) {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(canonicalize);
  const out = {};
  for (const key of Object.keys(value).sort()) {
    if (value[key] !== undefined) {
      out[key] = canonicalize(value[key]);
    }
  }
  return out;
}

export function canonicalJson(value) {
  return JSON.stringify(canonicalize(value));
}

export function sha256Hex(input) {
  return crypto.createHash("sha256").update(input, "utf8").digest("hex");
}

export function computeEntryHash({ streamId, seq, timestamp, prevHash, actorId, action, resource, outcome, metadata }) {
  const core = {
    streamId: String(streamId || "default"),
    seq: Number(seq),
    timestamp: String(timestamp),
    prevHash: String(prevHash || GENESIS_HASH),
    actorId: String(actorId || ""),
    action: String(action || ""),
    resource: String(resource || ""),
    outcome: String(outcome || "allow"),
    metadata: metadata && typeof metadata === "object" ? metadata : {},
  };
  return sha256Hex(`AM1:${canonicalJson(core)}`);
}

export function computeMerkleRoot(hashes = []) {
  if (!Array.isArray(hashes) || hashes.length === 0) return GENESIS_HASH;
  let layer = hashes.map((h) => sha256Hex(`00:${String(h)}`));
  while (layer.length > 1) {
    const next = [];
    for (let i = 0; i < layer.length; i += 2) {
      const left = layer[i];
      const right = i + 1 < layer.length ? layer[i + 1] : left;
      next.push(sha256Hex(`01:${left}:${right}`));
    }
    layer = next;
  }
  return layer[0];
}

export function buildEd25519Keypair() {
  return crypto.generateKeyPairSync("ed25519", {
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
}

export function detectSecretsInObject(obj) {
  const text = typeof obj === "string" ? obj : JSON.stringify(obj || {});
  const hits = [];
  const patterns = [
    { id: "OPENAI_OR_SK", re: /\bsk-(?:proj-|live-|test-)?[A-Za-z0-9_-]{16,}\b/g },
    { id: "GITHUB_PAT", re: /\b(?:ghp|gho|ghu|ghs)_[A-Za-z0-9]{20,}\b/g },
    { id: "AWS_KEY", re: /\bAKIA[0-9A-Z]{16}\b/g },
    { id: "BEARER_JWT", re: /Bearer\s+[A-Za-z0-9._-]{20,}/gi },
    { id: "STRIPE_WEBHOOK", re: /\bwhsec_[A-Za-z0-9]{16,}\b/g },
    { id: "PRIVATE_KEY_PEM", re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g },
  ];
  for (const p of patterns) {
    if (p.re.test(text)) hits.push(p.id);
  }
  return hits;
}

export function mintSignedAuditLedger({
  streamId = "prod-agent-audit",
  events = null,
  privateKeyPem = null,
  publicKeyPem = null,
} = {}) {
  const t0 = performance.now();
  let priv = privateKeyPem;
  let pub = publicKeyPem;
  if (!priv) {
    const kp = buildEd25519Keypair();
    priv = kp.privateKey;
    pub = kp.publicKey;
  } else if (!pub) {
    pub = crypto.createPublicKey(priv).export({ type: "spki", format: "pem" });
  }

  const inputEvents =
    Array.isArray(events) && events.length > 0
      ? events
      : [
          {
            actorId: "agent:billing-worker-01",
            action: "invoice.settled",
            resource: "order:ord_9912",
            outcome: "allow",
            timestamp: "2026-12-29T07:00:00.000Z",
            metadata: { amountUsd: 59, chain: "base", asset: "USDC" },
          },
          {
            actorId: "user:admin_gewenbo",
            action: "rbac.role.updated",
            resource: "member:usr_42",
            outcome: "allow",
            timestamp: "2026-12-29T07:01:15.000Z",
            metadata: { previousRole: "viewer", nextRole: "operator" },
          },
          {
            actorId: "agent:deploy-bot",
            action: "secret.rotation.completed",
            resource: "vault:ed25519-prod",
            outcome: "allow",
            timestamp: "2026-12-29T07:02:30.000Z",
            metadata: { keyVersion: 4, secretCheck: "clean" },
          },
        ];

  const blocks = [];
  let prevHash = GENESIS_HASH;

  inputEvents.forEach((ev, idx) => {
    const seq = Number(ev.seq ?? idx + 1);
    const timestamp = ev.timestamp || new Date(Date.UTC(2026, 11, 29, 7, idx, 0)).toISOString();
    const entry = {
      streamId,
      seq,
      timestamp,
      prevHash,
      actorId: ev.actorId || "system:unknown",
      action: ev.action || "event.recorded",
      resource: ev.resource || "resource:default",
      outcome: ev.outcome || "allow",
      metadata: ev.metadata && typeof ev.metadata === "object" ? ev.metadata : {},
    };
    const entryHash = computeEntryHash(entry);
    const blockPayload = { ...entry, entryHash };
    const encoded = Buffer.from(canonicalJson(blockPayload), "utf8").toString("base64url");
    const sig = crypto.sign(null, Buffer.from(encoded, "utf8"), priv).toString("base64url");
    const token = `AM1.${encoded}.${sig}`;
    blocks.push({ ...blockPayload, signature: sig, token, secretWarnings: detectSecretsInObject(entry.metadata) });
    prevHash = entryHash;
  });

  const merkleRoot = computeMerkleRoot(blocks.map((b) => b.entryHash));
  const mintLatencyMs = Number((performance.now() - t0).toFixed(3));

  return {
    ok: true,
    algorithm: "SHA-256-Chain + Ed25519 + Merkle-DomainSeparated",
    streamId,
    count: blocks.length,
    genesisHash: GENESIS_HASH,
    headHash: prevHash,
    merkleRoot,
    publicKeyPem: pub,
    mintLatencyMs,
    blocks,
    verifierSnippet: `// Zero-dependency offline verification (<0.3ms/block)\nimport crypto from "node:crypto";\nexport function verifyBlock(token, pubPem) {\n  const [p, b64, sig] = token.split(".");\n  if (p !== "AM1" || !crypto.verify(null, Buffer.from(b64), pubPem, Buffer.from(sig, "base64url"))) throw new Error("TAMPERED");\n  return JSON.parse(Buffer.from(b64, "base64url").toString("utf8"));\n}`,
  };
}

export function verifyAuditChain({ blocks = [], publicKeyPem = "", expectedMerkleRoot = "" } = {}) {
  const t0 = performance.now();
  if (!Array.isArray(blocks) || blocks.length === 0) {
    return { ok: false, valid: false, verdict: "BLOCK", error: "blocks array is required", anomalies: [] };
  }

  const anomalies = [];
  let expectedPrev = blocks[0]?.seq === 1 ? GENESIS_HASH : String(blocks[0]?.prevHash || GENESIS_HASH);
  let lastSeq = null;
  let lastTs = null;
  const hashes = [];

  for (let i = 0; i < blocks.length; i += 1) {
    const b = blocks[i] || {};
    const seq = Number(b.seq ?? i + 1);

    if (lastSeq !== null && seq !== lastSeq + 1) {
      anomalies.push({ index: i, seq, code: "SEQ_GAP", detail: `Expected seq ${lastSeq + 1}, got ${seq}` });
    }
    lastSeq = seq;

    if (b.timestamp) {
      const ms = Date.parse(b.timestamp);
      if (Number.isNaN(ms)) {
        anomalies.push({ index: i, seq, code: "INVALID_TIMESTAMP", detail: `Invalid ISO timestamp: ${b.timestamp}` });
      } else if (lastTs !== null && ms < lastTs) {
        anomalies.push({ index: i, seq, code: "TIMESTAMP_REGRESSION", detail: `${b.timestamp} precedes previous block` });
      } else {
        lastTs = ms;
      }
    } else {
      anomalies.push({ index: i, seq, code: "MISSING_TIMESTAMP", detail: "Missing UTC timestamp" });
    }

    if (i === 0 && b.seq === 1 && b.prevHash !== GENESIS_HASH) {
      anomalies.push({ index: i, seq, code: "GENESIS_MISMATCH", detail: "Block #1 prevHash must equal 64 zero hex chars" });
    } else if (i > 0 && b.prevHash !== expectedPrev) {
      anomalies.push({
        index: i,
        seq,
        code: "CHAIN_BREAK",
        detail: `prevHash ${String(b.prevHash).slice(0, 12)}... does not match prior entryHash ${String(expectedPrev).slice(0, 12)}...`,
      });
    }

    const recomputedHash = computeEntryHash({
      streamId: b.streamId,
      seq,
      timestamp: b.timestamp,
      prevHash: b.prevHash,
      actorId: b.actorId,
      action: b.action,
      resource: b.resource,
      outcome: b.outcome,
      metadata: b.metadata,
    });
    if (b.entryHash && b.entryHash !== recomputedHash) {
      anomalies.push({
        index: i,
        seq,
        code: "HASH_MISMATCH",
        detail: `Stored entryHash ${String(b.entryHash).slice(0, 12)}... != computed ${recomputedHash.slice(0, 12)}... (row payload tampered)`,
      });
    }
    hashes.push(recomputedHash);
    expectedPrev = b.entryHash || recomputedHash;

    if (publicKeyPem) {
      let sigOk = false;
      try {
        if (b.token && String(b.token).startsWith("AM1.")) {
          const [, b64, sig] = String(b.token).split(".");
          sigOk = crypto.verify(null, Buffer.from(b64, "utf8"), publicKeyPem, Buffer.from(sig, "base64url"));
          if (sigOk) {
            const decoded = JSON.parse(Buffer.from(b64, "base64url").toString("utf8"));
            if (decoded.entryHash !== recomputedHash) sigOk = false;
          }
        } else if (b.signature) {
          const payload = canonicalJson({
            streamId: b.streamId,
            seq,
            timestamp: b.timestamp,
            prevHash: b.prevHash,
            actorId: b.actorId,
            action: b.action,
            resource: b.resource,
            outcome: b.outcome,
            metadata: b.metadata || {},
            entryHash: b.entryHash || recomputedHash,
          });
          const b64 = Buffer.from(payload, "utf8").toString("base64url");
          sigOk = crypto.verify(null, Buffer.from(b64, "utf8"), publicKeyPem, Buffer.from(b.signature, "base64url"));
        }
      } catch {
        sigOk = false;
      }
      if (!sigOk) {
        anomalies.push({ index: i, seq, code: "INVALID_SIGNATURE", detail: "Ed25519 signature verification failed" });
      }
    }
  }

  const computedMerkleRoot = computeMerkleRoot(hashes);
  if (expectedMerkleRoot && expectedMerkleRoot !== computedMerkleRoot) {
    anomalies.push({
      index: blocks.length - 1,
      seq: lastSeq,
      code: "MERKLE_ROOT_MISMATCH",
      detail: `Expected Merkle root ${expectedMerkleRoot.slice(0, 12)}..., got ${computedMerkleRoot.slice(0, 12)}...`,
    });
  }

  const valid = anomalies.length === 0;
  return {
    ok: true,
    valid,
    verdict: valid ? "ALLOW" : "BLOCK",
    blocksChecked: blocks.length,
    signatureChecked: Boolean(publicKeyPem),
    computedMerkleRoot,
    headHash: expectedPrev,
    anomaliesCount: anomalies.length,
    anomalies,
    verifyLatencyMs: Number((performance.now() - t0).toFixed(3)),
  };
}

export function lintAuditCompliance({ codeText = "", entries = [] } = {}) {
  const findings = [];
  const src = String(codeText || "");
  const list = Array.isArray(entries) ? entries : [];

  const add = (ruleId, severity, points, title, remediation) => {
    findings.push({ ruleId, severity, points, title, remediation });
  };

  if (src) {
    if (/(?:UPDATE|DELETE\s+FROM|TRUNCATE\s+TABLE|DROP\s+TABLE)\s+(?:public\.)?(?:audit_logs?|audit_events?|compliance_logs?)/i.test(src) ||
        /prisma\.auditLog\.(?:update|delete|deleteMany)|db\.(?:update|delete)\([^)]*audit/i.test(src)) {
      add("AUD-01", "CRITICAL", 35, "Mutable UPDATE/DELETE operation targeting audit log table", "Enforce append-only INSERT + REVOKE UPDATE/DELETE on audit tables.");
    }
    if (!/prevHash|prev_hash|previousHash|chainHash|merkle/i.test(src) && /audit|complianceLog/i.test(src)) {
      add("AUD-02", "HIGH", 20, "Audit writer lacks cryptographic prevHash chain linkage", "Compute entryHash = sha256(prevHash + canonicalPayload) before insert.");
    }
    if (!/ed25519|crypto\.sign|hmac|signature/i.test(src) && /audit|complianceLog/i.test(src)) {
      add("AUD-03", "HIGH", 20, "Audit entries are unsigned (no Ed25519 non-repudiation proof)", "Sign each entryHash with an isolated Ed25519 private key into AM1 tokens.");
    }
    if (detectSecretsInObject(src).length > 0 || /metadata\s*:\s*(?:req\.headers|process\.env|headers)/i.test(src)) {
      add("AUD-04", "CRITICAL", 30, "API keys, Bearer tokens, or raw headers/env leaked into audit code", "Strip secrets and Authorization headers before serializing audit metadata.");
    }
    if (/(?:ssn|cardNumber|cvv|password|creditCard)\s*:/i.test(src) || /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/.test(src)) {
      add("AUD-05", "MEDIUM", 10, "Raw PII (email, password, or card field) placed inside audit metadata", "Hash or tokenize PII fields (e.g. sha256(email)) before writing audit entries.");
    }
    if (/Math\.random\s*\(/.test(src) && /audit|seq|id/i.test(src)) {
      add("AUD-08", "MEDIUM", 10, "Non-deterministic Math.random() used in audit ID or ordering", "Use monotonic sequence counters + canonical JSON key sorting.");
    }
    if (/retentionDays\s*[:=]\s*(?:[1-9]|[1-8]\d)\b|immutable\s*:\s*false/i.test(src)) {
      add("AUD-09", "MEDIUM", 10, "Retention under 365 days or immutability disabled", "Set retentionDays >= 365 and WORM/Object-Lock archival.");
    }
    if (/catch\s*\([^)]*\)\s*\{\s*(?:console\.(?:log|warn|error)[^}]*)?\}/.test(src) && /audit/i.test(src)) {
      add("AUD-10", "HIGH", 20, "Silent catch block swallows audit write failures without alerting", "Fail closed or emit high-severity dead-letter alert when audit writes fail.");
    }
  }

  if (list.length > 0) {
    for (let i = 0; i < list.length; i += 1) {
      const e = list[i] || {};
      if (!e.actorId || !e.action || !e.resource || !e.outcome) {
        add("AUD-07", "HIGH", 20, `Entry #${i + 1} missing required SOC2 fields (actorId/action/resource/outcome)`, "Require actorId, action, resource, and outcome on every audit record.");
        break;
      }
    }
    if (list.some((e) => !e?.timestamp || Number.isNaN(Date.parse(String(e.timestamp))) || e?.seq === undefined)) {
      add("AUD-06", "MEDIUM", 12, "Audit entries missing monotonic seq or valid UTC ISO timestamp", "Attach monotonic seq integers and UTC ISO-8601 timestamps.");
    }
    if (list.some((e) => detectSecretsInObject(e?.metadata || e).length > 0)) {
      add("AUD-04", "CRITICAL", 30, "Secret credential pattern detected inside audit entry metadata", "Redact sk-/ghp_/AKIA/Bearer credentials prior to persistence.");
    }
    if (list.some((e) => !e?.prevHash || !e?.entryHash)) {
      add("AUD-02", "HIGH", 20, "Entries missing prevHash/entryHash cryptographic linkage", "Link every entry to prior entryHash via computeEntryHash.");
    }
  }

  const deduped = [];
  const seen = new Set();
  for (const f of findings) {
    if (!seen.has(f.ruleId)) {
      seen.add(f.ruleId);
      deduped.push(f);
    }
  }

  const riskScore = Math.min(100, deduped.reduce((acc, f) => acc + f.points, 0));
  const readinessScore = Math.max(0, 100 - riskScore);
  const verdict = deduped.some((f) => f.severity === "CRITICAL" || f.severity === "HIGH") || riskScore >= 30 ? "BLOCK" : "ALLOW";

  return {
    ok: true,
    verdict,
    riskScore,
    readinessScore,
    rulesChecked: 10,
    findingsCount: deduped.length,
    findings: deduped,
  };
}

export function calculateAuditTco({ eventsPerMonthMillions = 2, seats = 5, retentionMonths = 12 } = {}) {
  const m = Math.max(0.1, Number(eventsPerMonthMillions) || 2);
  const s = Math.max(1, Number(seats) || 5);
  const ret = Math.max(3, Number(retentionMonths) || 12);
  const workosMonthlyUsd = 125 + (ret > 12 ? 75 : 0) + (m > 5 ? Math.ceil(m - 5) * 20 : 0);
  const pangeaMonthlyUsd = Math.round(99 + m * 45 + (s > 3 ? (s - 3) * 15 : 0));
  const datadogMonthlyUsd = Math.round(140 + m * 60);
  const auditMintOneTimeUsd = 19;
  const workosAnnualUsd = workosMonthlyUsd * 12;
  const pangeaAnnualUsd = pangeaMonthlyUsd * 12;
  return {
    ok: true,
    inputs: { eventsPerMonthMillions: m, seats: s, retentionMonths: ret },
    workosMonthlyUsd,
    workosAnnualUsd,
    pangeaMonthlyUsd,
    pangeaAnnualUsd,
    datadogMonthlyUsd,
    auditMintOneTimeUsd,
    auditMintOngoingMonthlyUsd: 0,
    annualSavingsVsWorkosUsd: Math.max(0, workosAnnualUsd - auditMintOneTimeUsd),
    annualSavingsVsPangeaUsd: Math.max(0, pangeaAnnualUsd - auditMintOneTimeUsd),
    paybackDays: Math.max(1, Math.ceil((auditMintOneTimeUsd / workosMonthlyUsd) * 30)),
  };
}

export function validateAuditInput(body = {}) {
  if (body && typeof body !== "object") return "JSON body must be an object";
  if (body.codeText !== undefined && typeof body.codeText !== "string") return "codeText must be a string";
  if (body.codeText && body.codeText.length > 524288) return "codeText exceeds 512KB limit";
  if (body.blocks !== undefined && !Array.isArray(body.blocks)) return "blocks must be an array";
  if (body.entries !== undefined && !Array.isArray(body.entries)) return "entries must be an array";
  return null;
}

export function getSampleLint(scenario = "mutable_sql_and_secret_leak") {
  if (scenario === "clean_signed_chain") {
    return lintAuditCompliance({
      codeText: `
        const entryHash = sha256(prevHash + canonicalJson(entry));
        const signature = crypto.sign(null, Buffer.from(entryHash), privateKeyPem);
        await db.insert(auditLogs).values({ ...entry, prevHash, entryHash, signature });
      `,
      entries: getSampleMint().blocks,
    });
  }
  return lintAuditCompliance({
    codeText: `
      // Anti-pattern: mutable SQL + leaked key + swallowed error
      const sk = "sk-live-99887766554433221100";
      await db.query("DELETE FROM audit_logs WHERE created_at < NOW() - INTERVAL '30 days'");
      try {
        await db.query("INSERT INTO audit_logs(metadata) VALUES($1)", [JSON.stringify({ headers: req.headers, sk })]);
      } catch (err) { console.log(err); }
    `,
    entries: [
      {
        actorId: "agent:ops",
        action: "token.export",
        metadata: { apiKey: "sk-live-99887766554433221100", email: "alice@acme.io" },
      },
    ],
  });
}

export function getSampleMint() {
  return mintSignedAuditLedger({ streamId: "prod-agent-audit" });
}

export function getSampleVerify(scenario = "clean_signed_chain") {
  const minted = getSampleMint();
  if (scenario === "tampered_chain_row") {
    const tampered = minted.blocks.map((b, idx) =>
      idx === 1 ? { ...b, metadata: { ...b.metadata, nextRole: "superadmin" } } : b
    );
    return verifyAuditChain({
      blocks: tampered,
      publicKeyPem: minted.publicKeyPem,
      expectedMerkleRoot: minted.merkleRoot,
    });
  }
  return verifyAuditChain({
    blocks: minted.blocks,
    publicKeyPem: minted.publicKeyPem,
    expectedMerkleRoot: minted.merkleRoot,
  });
}

export function generateAuditFixtures() {
  const clean = getSampleMint();
  const validVerify = verifyAuditChain({
    blocks: clean.blocks,
    publicKeyPem: clean.publicKeyPem,
    expectedMerkleRoot: clean.merkleRoot,
  });
  const tamperedVerify = getSampleVerify("tampered_chain_row");
  const badLint = getSampleLint("mutable_sql_and_secret_leak");
  const tco = calculateAuditTco();
  return {
    ok: true,
    fixtures: [
      { id: "valid_signed_chain", result: validVerify },
      { id: "tampered_chain_row", result: tamperedVerify },
      { id: "mutable_sql_and_secret_leak", result: badLint },
    ],
    tcoBenchmark: tco,
  };
}
