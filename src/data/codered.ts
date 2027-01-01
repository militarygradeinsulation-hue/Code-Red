export interface SecurityTemplate {
  id: string
  title: string
  category: "Auth & IAM" | "Network Edge" | "API Defense"
  author: string
  creditsUsed: number
  summary: string
  code: string
}

export interface VibeFile {
  path: string
  language: string
  content: string
}

export interface AnticipatedSuggestion {
  id: string
  title: string
  description: string
  prompt: string
  category: string
}

export type CodeRedModelId =
  | "cr-bloodcore-r4"
  | "cr-crimson-pulse"
  | "cr-silent-byte"

export interface CreatorPreset {
  id: string
  name: string
  tagline: string
  recommendedModel: CodeRedModelId
  systemInstruction: string
  starterPrompts: string[]
}

export const CODERED_MODELS = [
  {
    id: "cr-bloodcore-r4" as const,
    name: "BloodCore R4",
    badge: "Architect",
    focus: "Deep Vibe Systems & Hardened Architecture",
  },
  {
    id: "cr-crimson-pulse" as const,
    name: "Crimson Pulse",
    badge: "Multimodal",
    focus: "Layered Vectors, Docs, Search & Grounded Intel",
  },
  {
    id: "cr-silent-byte" as const,
    name: "Silent Byte",
    badge: "Ultra-Fast",
    focus: "Instant Idea Anticipation & Rapid Iteration",
  },
] as const

// Backward-compatible export name
export const SECURITY_MODELS = CODERED_MODELS

export const CODERED_SPECIALIST_ENGINES = {
  oracle: { id: "cr-oracle-verdict", name: "Sovereign Oracle", role: "Calibrated Verdict & Rubric" },
  vector: { id: "cr-vector-cipher", name: "Vector Cipher", role: "Semantic & Multimodal Match" },
  voice: { id: "cr-redline-voice", name: "Redline Voice", role: "Bidirectional Live Audio" },
  translate: { id: "cr-babel-wire", name: "Babel Wire", role: "Real-Time 70+ Lang Interpreter" },
  transcribe: { id: "cr-tapwire-stt", name: "TapWire STT", role: "Live & File Transcription" },
  tts: { id: "cr-vox-synth", name: "Vox Synth", role: "Single & Dual-Speaker Audio" },
  svgLayers: { id: "cr-shard-vector", name: "Shard Vector", role: "Editable Layered SVG Engine" },
} as const

export const VIBE_STARTER_IDEAS = [
  {
    label: "Live Cyber SOC Radar",
    prompt:
      "Build an interactive live cybersecurity command radar with simulated packet bursts, clickable node inspection, severity filters, and real-time throughput sparklines.",
  },
  {
    label: "Encrypted Vault & Keygen",
    prompt:
      "Build a WebCrypto client-side vault app with AES-GCM encryption, passphrase strength meter, key generator, and copyable encrypted payloads.",
  },
  {
    label: "Kanban & Sprint Engine",
    prompt:
      "Build a clean dark-mode interactive engineering sprint board with dragless status cycling, priority tags, inline task creation, and local save.",
  },
  {
    label: "Synthwave Audio Lab",
    prompt:
      "Build a browser WebAudio step sequencer and cybernetic waveform visualizer with live tempo slider, preset beats, and mute toggles.",
  },
]

export const CREATOR_PRESETS: CreatorPreset[] = [
  {
    id: "system-architect",
    name: "Blood System Architect",
    tagline: "Turns rough ideas into clean TypeScript modules, schemas, and runnable apps",
    recommendedModel: "cr-bloodcore-r4",
    systemInstruction:
      "You are a senior full-stack and security systems architect inside Code Red. Write clean, modular TypeScript, clear ASCII architecture diagrams when helpful, and zero-fluff production code.",
    starterPrompts: [
      "Design a zero-trust webhook ingestion pipeline with replay defense.",
      "Turn my dashboard idea into a crisp 3-file React + TypeScript architecture.",
      "Generate a strict Zod API contract for a collaborative workspace.",
    ],
  },
  {
    id: "security-auditor",
    name: "RedTeam Security Auditor",
    tagline: "Finds injection vectors, auth flaws, and edge misconfigurations fast",
    recommendedModel: "cr-bloodcore-r4",
    systemInstruction:
      "You are a pragmatic application security auditor. Inspect code or designs for XSS, SSRF, SQL/NoSQL injection, broken access control, and credential leaks, then output exact hardened replacements.",
    starterPrompts: [
      "Audit an Express webhook endpoint for timing and replay vulnerabilities.",
      "Write a strict Content-Security-Policy middleware with per-request nonces.",
      "Review a multi-tenant API design for cross-tenant privilege escalation.",
    ],
  },
  {
    id: "media-director",
    name: "Shard Vector Director",
    tagline: "Crafts layered SVG art specs, Canvas motion shaders, and kinetic storyboards",
    recommendedModel: "cr-crimson-pulse",
    systemInstruction:
      "You are a visual & motion director specializing in cybernetic obsidian aesthetics, halftone shaders, multi-layer SVG illustrations, and 60fps HTML5 Canvas visualizers.",
    starterPrompts: [
      "Write a detailed storyboard and Canvas animation spec for a crimson orbital telemetry intro.",
      "Design a monochrome + crimson vector emblem specification for Code Red.",
      "Plan a 10-second loopable product teaser sequence with kinetic typography.",
    ],
  },
  {
    id: "web-researcher",
    name: "Blackwire Intel Analyst",
    tagline: "Answers using live web grounding and URL citation verification",
    recommendedModel: "cr-crimson-pulse",
    systemInstruction:
      "You are a live intelligence analyst inside Code Red. Ground answers in verifiable sources when live search or URL context is enabled, citing key findings concisely.",
    starterPrompts: [
      "Summarize the latest OWASP API Security Top 10 priorities with mitigations.",
      "Compare Passkeys / WebAuthn best practices for modern web apps.",
      "Outline modern rate-limiting strategies for public AI endpoints.",
    ],
  },
]

export const BUILD_PRESETS: Record<
  string,
  {
    label: string
    prompt: string
    previewTitle: string
    checks: string[]
    code: string
  }
> = {
  auth: {
    label: "Zero-Trust Auth Gateway",
    prompt:
      "Build a zero-trust JWT + WebAuthn session gateway with automatic token rotation and CSRF binding.",
    previewTitle: "Zero-Trust Session Middleware",
    checks: [
      "EdDSA signature enforcement verified",
      "HttpOnly + SameSite=Strict cookie policy locked",
      "Replay nonce window bounded to 30s",
    ],
    code: `import { verifyJwt, rotateRefreshToken } from "@codered/shield";

export async function enforceZeroTrustSession(req: Request) {
  const token = req.headers.get("authorization")?.replace("Bearer ", "");
  if (!token) return new Response("Unauthorized", { status: 401 });

  const claims = await verifyJwt(token, {
    algorithms: ["EdDSA"],
    clockToleranceSec: 5,
    requireNonce: true,
  });

  if (claims.exp - Date.now() / 1000 < 120) {
    const nextToken = await rotateRefreshToken(claims.sub, claims.jti);
    return { status: "rotated", session: claims.sub, nextToken };
  }

  return { status: "verified", session: claims.sub };
}`,
  },
  webhook: {
    label: "HMAC Webhook Verifier",
    prompt:
      "Create a constant-time HMAC-SHA256 webhook verifier that blocks replay attacks and malformed payloads.",
    previewTitle: "Constant-Time Webhook Guard",
    checks: [
      "Timing-safe buffer comparison active",
      "Timestamp drift clamped to 300 seconds",
      "Strict Zod schema payload sanitization",
    ],
    code: `import crypto from "node:crypto";

export function verifyWebhookSignature(
  rawBody: string,
  signatureHeader: string,
  timestampHeader: string,
  secret: string,
) {
  const ageSec = Math.abs(Date.now() / 1000 - Number(timestampHeader));
  if (!Number.isFinite(ageSec) || ageSec > 300) {
    throw new Error("ERR_REPLAY_WINDOW_EXCEEDED");
  }

  const expected = crypto
    .createHmac("sha256", secret)
    .update(\`\${timestampHeader}.\${rawBody}\`)
    .digest("hex");

  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signatureHeader, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new Error("ERR_INVALID_SIGNATURE");
  }
  return true;
}`,
  },
  ratelimit: {
    label: "Edge Rate Limiter",
    prompt:
      "Generate an edge sliding-window rate limiter with adaptive IP reputation blocking.",
    previewTitle: "Adaptive Edge Throttle",
    checks: [
      "Sliding window counter per CIDR /24",
      "Automatic tarpit on brute-force burst",
      "Zero external blocking I/O on allow path",
    ],
    code: `export function evaluateEdgeTraffic(
  ipHash: string,
  history: Map<string, number[]>,
  limit = 60,
  windowMs = 60_000,
) {
  const now = Date.now();
  const stamps = (history.get(ipHash) ?? []).filter((t) => now - t < windowMs);

  if (stamps.length >= limit) {
    return { allowed: false, retryAfterSec: Math.ceil((stamps[0] + windowMs - now) / 1000) };
  }

  stamps.push(now);
  history.set(ipHash, stamps);
  return { allowed: true, remaining: limit - stamps.length };
}`,
  },
}

export const COMMUNITY_TEMPLATES: SecurityTemplate[] = [
  {
    id: "rbac-policy-engine",
    title: "Multi-Tenant RBAC Policy Guard",
    category: "Auth & IAM",
    author: "Maren Lindqvist · Oslo",
    creditsUsed: 4,
    summary:
      "Enforces tenant isolation and hierarchical role permissions before any database query executes.",
    code: `export function assertTenantAccess(actor: { orgId: string; role: string }, targetOrgId: string) {
  if (actor.orgId !== targetOrgId) {
    throw new Error("ERR_CROSS_TENANT_DENIED");
  }
  const allowed = new Set(["owner", "secops", "engineer"]);
  if (!allowed.has(actor.role)) {
    throw new Error("ERR_INSUFFICIENT_PRIVILEGE");
  }
  return { granted: true, scope: targetOrgId };
}`,
  },
  {
    id: "edge-csp-headers",
    title: "Strict CSP & Nonce Response Shield",
    category: "Network Edge",
    author: "Devon Patel · Toronto",
    creditsUsed: 3,
    summary:
      "Injects per-request cryptographic nonces, HSTS preloading, and frame-ancestors lockdowns.",
    code: `export function buildSecurityHeaders(nonce: string) {
  return {
    "Content-Security-Policy": \`default-src 'self'; script-src 'self' 'nonce-\${nonce}'; frame-ancestors 'none';\`,
    "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
  };
}`,
  },
  {
    id: "ssrf-egress-filter",
    title: "SSRF Private-CIDR Egress Firewall",
    category: "API Defense",
    author: "Kenji Takahashi · Tokyo",
    creditsUsed: 5,
    summary:
      "Blocks outbound fetches targeting loopback, link-local metadata endpoints, and RFC1918 ranges.",
    code: `const BLOCKED_PREFIXES = ["127.", "10.", "169.254.", "192.168.", "::1", "fc00:"];

export function validateOutboundTarget(rawUrl: string) {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== "https:") {
    throw new Error("ERR_HTTPS_REQUIRED");
  }
  if (BLOCKED_PREFIXES.some((prefix) => parsed.hostname.startsWith(prefix))) {
    throw new Error("ERR_PRIVATE_NETWORK_BLOCKED");
  }
  return parsed.toString();
}`,
  },
  {
    id: "scim-audit-sink",
    title: "SCIM Directory Sync & Audit Sink",
    category: "Auth & IAM",
    author: "Soraia Mendes · Lisbon",
    creditsUsed: 6,
    summary:
      "Provisions enterprise SSO seats with signed immutable audit trails and instant deprovisioning.",
    code: `export async function syncScimUser(event: { userId: string; active: boolean; group: string }) {
  const entry = {
    actor: "scim-daemon",
    target: event.userId,
    action: event.active ? "PROVISION_ACCESS" : "REVOKE_ALL_TOKENS",
    timestamp: new Date().toISOString(),
  };
  return { synchronized: true, auditRecord: entry };
}`,
  },
]

export const CREDIT_COMPARISON = [
  { name: "Code Red Core / Pro", credits: 750, price: "$25/mo", highlight: true },
  { name: "Lovable Pro", credits: 100, price: "$25/mo", highlight: false },
  { name: "Hercules Pro", credits: 75, price: "$25/mo", highlight: false },
]

export const FAQ_ITEMS = [
  {
    q: "How do Code Red flat credits work compared to other builders?",
    a: "Every monthly plan includes a predictable flat credit pool—300 credits on Code Red Core ($10/mo) and 750 credits on Code Red Pro ($25/mo). At the $25 budget tier, that gives you 7.5x the build volume of Lovable Pro (100 credits) and 10x Hercules Pro (75 credits) with zero hidden token multipliers.",
  },
  {
    q: "What happens if my internet or VPN drops mid-build?",
    a: "Code Red checkpoints every generation frame to your encrypted workspace state. If your connection drops or your browser closes, you never lose work or credits—the session automatically reconnects and resumes from the exact verified frame.",
  },
  {
    q: "Can I export the hardened code and ship into GitHub or production?",
    a: "Yes. You own 100% of the generated TypeScript, React, and security middleware. Copy any module with one click or download clean single-file and multi-file bundles straight into your CI/CD pipeline.",
  },
  {
    q: "How does the self-healing Breach & Rebuild recovery work?",
    a: "When an edge node detects an integrity mismatch or runtime fault, Code Red isolates the corrupted frame, rolls back to the last signed snapshot, and rehydrates your interface without dropping user state.",
  },
  {
    q: "What is included in Business Defense (Tailored)?",
    a: "Business Defense provides custom seat and credit volume alongside SAML SSO, SCIM provisioning, granular role-based access control (RBAC), private VPC model routing with zero data retention, dedicated security engineering partners, and contractual SLAs.",
  },
]
