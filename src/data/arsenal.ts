export interface ArsenalToolMeta {
  id:
    | "llmlingua"
    | "repomix"
    | "markitdown"
    | "browser-use"
    | "awesome-mcp"
    | "awesome-selfhosted"
    | "llama-cpp"
    | "rea"
    | "caveman"
    | "tokensave"
    | "awesome"
  number: string
  name: string
  shortRole: string
  stage: "Pre-Flight" | "Context" | "Reasoning" | "Runtime" | "Post-Build" | "Discovery"
  mode: "Automatic" | "Auto + Adapter" | "Auto + Studio"
  description: string
  howCodeRedUsesIt: string
  githubUrl: string
  websiteUrl?: string
  runtimeNote: string
}

export interface McpServerEntry {
  id: string
  name: string
  category: string
  summary: string
  keywords: string[]
  command: string
  args: string[]
  repoUrl: string
  envKeys?: string[]
}

export interface SelfHostedAlternative {
  id: string
  name: string
  replaces: string
  category: string
  summary: string
  keywords: string[]
  license: string
  url: string
}

export interface AwesomeListEntry {
  id: string
  title: string
  category: string
  summary: string
  keywords: string[]
  repoUrl: string
  promptBoost: string
}

export interface PipelineTelemetry {
  llmlingua: {
    active: boolean
    originalTokensEst: number
    compressedTokensEst: number
    savedPct: number
  }
  tokensave: {
    active: boolean
    indexedFiles: number
    symbolCount: number
    graphChars: number
    rawChars: number
  }
  repomix: {
    active: boolean
    packedFiles: number
    redactedSecrets: number
  }
  markitdown: {
    active: boolean
    convertedSource?: string
    outputChars: number
  }
  browserUse: {
    active: boolean
    urlsFetched: number
    usedDaemon: boolean
  }
  caveman: {
    active: boolean
  }
  rea: {
    active: boolean
    findingsCount: number
    evidenceCount: number
    riskLevel: "clean" | "review" | "high"
  }
  llamaCpp: {
    configured: boolean
    usedLocal: boolean
  }
  matchedMcp: McpServerEntry[]
  matchedSelfHosted: SelfHostedAlternative[]
  matchedAwesome: AwesomeListEntry[]
}

export const ARSENAL_TOOLS: ArsenalToolMeta[] = [
  {
    id: "llmlingua",
    number: "1",
    name: "LLMLingua",
    shortRole: "Prompt compressor",
    stage: "Pre-Flight",
    mode: "Automatic",
    description:
      "Compresses verbose prompts before inference while preserving code, URLs, numbers, and security directives.",
    howCodeRedUsesIt:
      "Runs silently ahead of every build, refine, and creator prompt to cut redundant filler words and maximize useful context window.",
    githubUrl: "https://github.com/microsoft/LLMLingua",
    websiteUrl: "https://www.llmlingua.com/",
    runtimeNote: "Built-in Node compression engine",
  },
  {
    id: "repomix",
    number: "2",
    name: "Repomix",
    shortRole: "Codebase packer",
    stage: "Context",
    mode: "Auto + Studio",
    description:
      "Packs multi-file projects into an AI-friendly XML/Markdown snapshot with directory tree and secret redaction.",
    howCodeRedUsesIt:
      "Automatically packs active workspace files during Refine and Extend runs, and offers 1-click Repomix XML/Markdown export from Live Preview.",
    githubUrl: "https://github.com/yamadashy/repomix",
    websiteUrl: "https://repomix.com/",
    runtimeNote: "Built-in Repomix XML/Markdown packer",
  },
  {
    id: "markitdown",
    number: "3",
    name: "MarkItDown",
    shortRole: "Doc to Markdown",
    stage: "Context",
    mode: "Automatic",
    description:
      "Converts PDF, DOCX, XLSX, PPTX, HTML, CSV, JSON, and XML files into clean, structured Markdown.",
    howCodeRedUsesIt:
      "Runs automatically on any uploaded attachment or fetched web page so the AI receives clean tables, headings, and text instead of raw markup.",
    githubUrl: "https://github.com/microsoft/markitdown",
    websiteUrl: "https://markitdown.online/",
    runtimeNote: "Built-in OOXML/HTML/CSV/JSON converter",
  },
  {
    id: "browser-use",
    number: "4",
    name: "Browser Use",
    shortRole: "Web perception & control",
    stage: "Context",
    mode: "Auto + Adapter",
    description:
      "Extracts structured page content and interactive elements from URLs, or delegates tasks to a Browser Use daemon.",
    howCodeRedUsesIt:
      "Detects public URLs in prompts automatically, safely fetches page DOM into MarkItDown snapshots + interactive element maps, and supports BROWSER_USE_API_URL.",
    githubUrl: "https://github.com/browser-use/browser-use",
    websiteUrl: "https://browser-use.com/",
    runtimeNote: "Safe server fetch built in · optional daemon via env",
  },
  {
    id: "awesome-mcp",
    number: "5",
    name: "Awesome MCP Servers",
    shortRole: "MCP discovery",
    stage: "Discovery",
    mode: "Auto + Studio",
    description:
      "Curated directory of Model Context Protocol servers connecting AI agents to tools, browsers, databases, and repos.",
    howCodeRedUsesIt:
      "Matches relevant MCP integrations directly to every build prompt and exports ready-to-paste mcp.json client configs.",
    githubUrl: "https://github.com/punkpeye/awesome-mcp-servers",
    websiteUrl: "https://glama.ai/mcp/servers",
    runtimeNote: "Curated registry + mcp.json generator",
  },
  {
    id: "awesome-selfhosted",
    number: "6",
    name: "Awesome Self-Hosted",
    shortRole: "Open-source swaps",
    stage: "Discovery",
    mode: "Auto + Studio",
    description:
      "Directory of free, open-source self-hosted replacements for proprietary SaaS services.",
    howCodeRedUsesIt:
      "Automatically detects cloud service needs (auth, DB, analytics, storage, vault, automation) in prompts and surfaces zero-lock-in self-hosted alternatives.",
    githubUrl: "https://github.com/awesome-selfhosted/awesome-selfhosted",
    websiteUrl: "https://awesome-selfhosted.net/",
    runtimeNote: "Built-in alternative matcher",
  },
  {
    id: "llama-cpp",
    number: "7",
    name: "llama.cpp",
    shortRole: "Local model router",
    stage: "Runtime",
    mode: "Auto + Adapter",
    description:
      "High-performance local LLM inference server with an OpenAI-compatible HTTP API.",
    howCodeRedUsesIt:
      "Server router checks LLAMA_CPP_BASE_URL automatically; when configured, Code Red can run prompts locally or fall back to local inference on cloud 503 spikes.",
    githubUrl: "https://github.com/ggml-org/llama.cpp",
    websiteUrl: "https://llama-cpp.com/",
    runtimeNote: "Server adapter · configure LLAMA_CPP_BASE_URL in env",
  },
  {
    id: "rea",
    number: "8",
    name: "REA",
    shortRole: "Reverse engineer anything",
    stage: "Post-Build",
    mode: "Auto + Studio",
    description:
      "Evidence-first static analysis that maps routes, scripts, sinks, storage keys, dependencies, and unknowns.",
    howCodeRedUsesIt:
      "Audits every generated build automatically to produce real evidence-backed checks, and runs on pasted HTML/JS/TS or public URLs inside Arsenal.",
    githubUrl: "https://github.com/morluto/rea",
    websiteUrl: "https://rea.tools/",
    runtimeNote: "Built-in static evidence analyzer",
  },
  {
    id: "caveman",
    number: "9",
    name: "Caveman",
    shortRole: "Shorter AI responses",
    stage: "Reasoning",
    mode: "Automatic",
    description:
      "Cuts fluff and conversational padding from model replies while keeping code, commands, paths, and errors exact.",
    howCodeRedUsesIt:
      "Injects a concise technical output directive into build, creator, and document pipelines automatically to slash latency and output tokens.",
    githubUrl: "https://github.com/juliusbrussee/caveman",
    websiteUrl: "https://caveman.so/",
    runtimeNote: "Built-in terse-output directive (toggleable)",
  },
  {
    id: "tokensave",
    number: "9.1",
    name: "TokenSave",
    shortRole: "Symbol graph index",
    stage: "Context",
    mode: "Automatic",
    description:
      "Indexes source files into a compact semantic symbol graph (exports, functions, routes, imports, hooks).",
    howCodeRedUsesIt:
      "Replaces bloated full-file dumps during Refine and Extend builds with a crisp structural map so edits stay accurate using far fewer tokens.",
    githubUrl: "https://github.com/tokensave-dev/tokensave-cli",
    runtimeNote: "Built-in TS/JS/HTML symbol graph indexer",
  },
  {
    id: "awesome",
    number: "10",
    name: "Awesome",
    shortRole: "Curated dev resources",
    stage: "Discovery",
    mode: "Auto + Studio",
    description:
      "Master directory of curated open-source awesome lists across languages, security, UI, AI, and infrastructure.",
    howCodeRedUsesIt:
      "Matches your active prompt to high-signal resource lists with one-click prompt boosts to apply proven best practices.",
    githubUrl: "https://github.com/sindresorhus/awesome",
    websiteUrl: "https://www.context-awesome.com/browse",
    runtimeNote: "Built-in curated stack matcher",
  },
]

export const MCP_SERVER_CATALOG: McpServerEntry[] = [
  {
    id: "mcp-browser-use",
    name: "browser-use",
    category: "Browser",
    summary: "Automate headless Chromium navigation, form fills, and DOM extraction.",
    keywords: ["browser", "scrape", "crawl", "click", "url", "website", "web", "form", "test", "playwright"],
    command: "uvx",
    args: ["browser-use-mcp-server"],
    repoUrl: "https://github.com/browser-use/browser-use",
  },
  {
    id: "mcp-repomix",
    name: "repomix",
    category: "Codebase",
    summary: "Pack local or remote Git repositories into AI-friendly XML/Markdown context.",
    keywords: ["repo", "repository", "codebase", "pack", "bundle", "project", "git", "context", "monorepo"],
    command: "npx",
    args: ["-y", "repomix", "--mcp"],
    repoUrl: "https://github.com/yamadashy/repomix",
  },
  {
    id: "mcp-markitdown",
    name: "markitdown",
    category: "Documents",
    summary: "Convert PDFs, Office docs, HTML, audio transcripts, and spreadsheets into Markdown.",
    keywords: ["pdf", "doc", "docx", "excel", "xlsx", "pptx", "document", "markdown", "table", "report", "file"],
    command: "uvx",
    args: ["markitdown-mcp"],
    repoUrl: "https://github.com/microsoft/markitdown",
  },
  {
    id: "mcp-rea",
    name: "rea-agents",
    category: "Security & RE",
    summary: "Inspect JS bundles, Electron ASAR archives, and native binaries with evidence-first graphs.",
    keywords: ["reverse", "audit", "security", "binary", "decompile", "inspect", "bundle", "exploit", "vulnerability"],
    command: "npx",
    args: ["-y", "rea-agents", "mcp"],
    repoUrl: "https://github.com/morluto/rea",
  },
  {
    id: "mcp-tokensave",
    name: "tokensave",
    category: "Codebase",
    summary: "Query persistent semantic code symbol graphs instead of re-reading raw files.",
    keywords: ["token", "graph", "symbol", "index", "ast", "search", "refactor", "compress", "architecture"],
    command: "tokensave",
    args: ["mcp"],
    repoUrl: "https://github.com/tokensave-dev/tokensave-cli",
  },
  {
    id: "mcp-filesystem",
    name: "filesystem",
    category: "Core",
    summary: "Read, search, and edit scoped workspace files with explicit allowlist directories.",
    keywords: ["file", "folder", "read", "write", "disk", "workspace", "local", "save"],
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-filesystem", "./workspace"],
    repoUrl: "https://github.com/modelcontextprotocol/servers",
  },
  {
    id: "mcp-github",
    name: "github",
    category: "Developer",
    summary: "Manage pull requests, issues, code search, and repository workflows.",
    keywords: ["github", "git", "pr", "issue", "commit", "ci", "deploy", "repo"],
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-github"],
    envKeys: ["GITHUB_PERSONAL_ACCESS_TOKEN"],
    repoUrl: "https://github.com/punkpeye/awesome-mcp-servers",
  },
  {
    id: "mcp-postgres",
    name: "postgres",
    category: "Data",
    summary: "Inspect database schemas and execute read-only SQL queries.",
    keywords: ["sql", "postgres", "database", "db", "schema", "query", "analytics", "table"],
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-postgres", "postgresql://localhost/app"],
    repoUrl: "https://github.com/punkpeye/awesome-mcp-servers",
  },
  {
    id: "mcp-fetch",
    name: "fetch",
    category: "Web",
    summary: "Retrieve web pages cleanly and convert HTML payloads into concise Markdown.",
    keywords: ["fetch", "http", "api", "webhook", "url", "docs", "scrape", "web"],
    command: "uvx",
    args: ["mcp-server-fetch"],
    repoUrl: "https://github.com/modelcontextprotocol/servers",
  },
  {
    id: "mcp-memory",
    name: "memory",
    category: "Agent",
    summary: "Persist structured knowledge graph memories across coding sessions.",
    keywords: ["memory", "remember", "agent", "chat", "history", "notes", "knowledge"],
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-memory"],
    repoUrl: "https://github.com/modelcontextprotocol/servers",
  },
  {
    id: "mcp-sequential",
    name: "sequential-thinking",
    category: "Reasoning",
    summary: "Dynamic step-by-step hypothesis decomposition for hard debugging and planning.",
    keywords: ["think", "plan", "debug", "reason", "architecture", "design", "audit", "complex"],
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-sequential-thinking"],
    repoUrl: "https://github.com/modelcontextprotocol/servers",
  },
  {
    id: "mcp-sentry",
    name: "sentry",
    category: "Observability",
    summary: "Pull stack traces, error regressions, and performance issues straight into your agent.",
    keywords: ["error", "crash", "monitor", "log", "alert", "radar", "bug", "trace", "incident"],
    command: "uvx",
    args: ["mcp-server-sentry"],
    envKeys: ["SENTRY_AUTH_TOKEN"],
    repoUrl: "https://github.com/punkpeye/awesome-mcp-servers",
  },
  {
    id: "mcp-home-assistant",
    name: "home-assistant",
    category: "Smart Home",
    summary: "Control devices and build automations in your own Home Assistant.",
    keywords: ["smart home", "home assistant", "thermostat", "iot", "lights"],
    command: "uvx",
    args: ["ha-mcp@latest"],
    envKeys: ["HOMEASSISTANT_URL", "HOMEASSISTANT_TOKEN"],
    repoUrl: "https://github.com/homeassistant-ai/ha-mcp",
  },
]

export const SELF_HOSTED_CATALOG: SelfHostedAlternative[] = [
  {
    id: "sh-authentik",
    name: "Authentik",
    replaces: "Auth0 / Okta",
    category: "Auth & IAM",
    summary: "Open-source identity provider with SSO, WebAuthn/Passkeys, OAuth2, and SCIM.",
    keywords: ["auth", "login", "sso", "jwt", "oauth", "webauthn", "passkey", "iam", "rbac", "session"],
    license: "MIT",
    url: "https://github.com/goauthentik/authentik",
  },
  {
    id: "sh-vaultwarden",
    name: "Vaultwarden",
    replaces: "1Password / LastPass",
    category: "Security",
    summary: "Lightweight Rust-based Bitwarden-compatible encrypted password and secret vault.",
    keywords: ["vault", "password", "encrypt", "secret", "key", "aes", "keygen", "credential", "security"],
    license: "AGPL-3.0",
    url: "https://github.com/dani-garcia/vaultwarden",
  },
  {
    id: "sh-umami",
    name: "Umami",
    replaces: "Google Analytics / Mixpanel",
    category: "Analytics",
    summary: "Privacy-first, cookie-free web analytics dashboard with clean SQL storage.",
    keywords: ["analytics", "metrics", "dashboard", "traffic", "chart", "sparkline", "telemetry", "tracker"],
    license: "MIT",
    url: "https://github.com/umami-software/umami",
  },
  {
    id: "sh-n8n",
    name: "n8n",
    replaces: "Zapier / Make",
    category: "Automation",
    summary: "Fair-code workflow automation engine with webhooks, cron jobs, and AI nodes.",
    keywords: ["webhook", "automation", "workflow", "cron", "agent", "pipeline", "trigger", "sync"],
    license: "Sustainable Use",
    url: "https://github.com/n8n-io/n8n",
  },
  {
    id: "sh-plane",
    name: "Plane",
    replaces: "Linear / Jira",
    category: "Project Management",
    summary: "Modern issue tracker, sprint planner, and Kanban board for software teams.",
    keywords: ["kanban", "sprint", "task", "board", "project", "issue", "todo", "roadmap"],
    license: "AGPL-3.0",
    url: "https://github.com/makeplane/plane",
  },
  {
    id: "sh-minio",
    name: "MinIO",
    replaces: "AWS S3",
    category: "Storage",
    summary: "High-performance S3-compatible object storage for documents, media, and backups.",
    keywords: ["storage", "upload", "file", "s3", "bucket", "media", "video", "image", "backup"],
    license: "AGPL-3.0",
    url: "https://github.com/minio/minio",
  },
  {
    id: "sh-uptime-kuma",
    name: "Uptime Kuma",
    replaces: "Pingdom / Statuspage",
    category: "Monitoring",
    summary: "Self-hosted uptime monitoring, radar alerts, SSL expiry checks, and status pages.",
    keywords: ["radar", "monitor", "uptime", "alert", "soc", "threat", "status", "ping", "incident", "health"],
    license: "MIT",
    url: "https://github.com/louislam/uptime-kuma",
  },
  {
    id: "sh-meilisearch",
    name: "Meilisearch",
    replaces: "Algolia",
    category: "Search",
    summary: "Fast typo-tolerant full-text and semantic vector search engine.",
    keywords: ["search", "vector", "embedding", "index", "filter", "match", "query"],
    license: "MIT",
    url: "https://github.com/meilisearch/meilisearch",
  },
  {
    id: "sh-llamacpp",
    name: "llama.cpp",
    replaces: "Proprietary LLM APIs",
    category: "AI Runtime",
    summary: "Run quantized open-weight LLMs locally on CPU, Metal, or CUDA with OpenAI-compatible HTTP.",
    keywords: ["llm", "ai", "model", "local", "offline", "private", "chat", "inference", "token", "gpu"],
    license: "MIT",
    url: "https://github.com/ggml-org/llama.cpp",
  },
  {
    id: "sh-pocketbase",
    name: "PocketBase",
    replaces: "Firebase / Backend SaaS",
    category: "Backend",
    summary: "Single-file Go backend with embedded SQLite, realtime subscriptions, auth, and file storage.",
    keywords: ["database", "backend", "api", "realtime", "crud", "auth", "save", "app", "store"],
    license: "MIT",
    url: "https://github.com/pocketbase/pocketbase",
  },
]

export const AWESOME_LIST_CATALOG: AwesomeListEntry[] = [
  {
    id: "aw-security",
    title: "awesome-security",
    category: "Security",
    summary: "Hardened software engineering, threat modeling, cryptography, and defensive tools.",
    keywords: ["security", "cyber", "threat", "radar", "soc", "auth", "vault", "encrypt", "audit", "csp", "ssrf", "firewall"],
    repoUrl: "https://github.com/sbilly/awesome-security",
    promptBoost: "Apply strict input validation, zero-unsafe DOM updates, CSP-friendly markup, and explicit threat checks.",
  },
  {
    id: "aw-mcp",
    title: "awesome-mcp-servers",
    category: "AI Agents",
    summary: "Curated Model Context Protocol servers for tool-using AI assistants.",
    keywords: ["mcp", "agent", "tool", "automation", "workflow", "ai", "llm", "connector"],
    repoUrl: "https://github.com/punkpeye/awesome-mcp-servers",
    promptBoost: "Design modular tool boundaries with explicit typed input/output JSON schemas.",
  },
  {
    id: "aw-selfhosted",
    title: "awesome-selfhosted",
    category: "Infrastructure",
    summary: "Free software network services and web apps you can run on your own hardware.",
    keywords: ["selfhosted", "self-hosted", "docker", "local", "offline", "private", "open-source", "server"],
    repoUrl: "https://github.com/awesome-selfhosted/awesome-selfhosted",
    promptBoost: "Favor zero-vendor-lock-in browser/local persistence and clean import/export JSON flows.",
  },
  {
    id: "aw-web-audio",
    title: "awesome-webaudio",
    category: "Audio",
    summary: "Synthesizers, sequencers, visualizers, and DSP libraries for the Web Audio API.",
    keywords: ["audio", "sound", "synth", "music", "beat", "sequencer", "waveform", "voice", "mic", "tts"],
    repoUrl: "https://github.com/notthetup/awesome-webaudio",
    promptBoost: "Use native WebAudio oscillators/analysers with safe user-gesture AudioContext unlock and clean mute toggles.",
  },
  {
    id: "aw-canvas-3d",
    title: "awesome-threejs",
    category: "Graphics & 3D",
    summary: "Shaders, geometry tooling, lighting rigs, and interactive 3D/Canvas techniques.",
    keywords: ["3d", "three", "webgl", "canvas", "shader", "motion", "svg", "visual", "game", "arena", "particle"],
    repoUrl: "https://github.com/mrdoob/three.js",
    promptBoost: "Maintain 60fps requestAnimationFrame loops with devicePixelRatio scaling and reduced-motion guards.",
  },
  {
    id: "aw-re",
    title: "awesome-reverse-engineering",
    category: "Analysis",
    summary: "Static/dynamic analysis frameworks, decompilers, and binary inspection resources.",
    keywords: ["reverse", "rea", "inspect", "decompile", "binary", "ast", "bundle", "trace", "packet"],
    repoUrl: "https://github.com/alphaSeclab/awesome-reverse-engineering",
    promptBoost: "Separate verified observed evidence from inferred hypotheses and surface explicit unknowns.",
  },
  {
    id: "aw-react-ts",
    title: "awesome-typescript",
    category: "Engineering",
    summary: "Strict typing patterns, validation libraries, and modular frontend architecture.",
    keywords: ["dashboard", "board", "app", "ui", "tracker", "table", "chart", "tool", "builder", "workspace"],
    repoUrl: "https://github.com/dzharii/awesome-typescript",
    promptBoost: "Organize state cleanly with strict typed defaults, accessible keyboard focus, and instant filtering.",
  },
  {
    id: "aw-hallmark",
    title: "hallmark",
    category: "Design",
    summary: "Design review skill that removes the AI-generated look from pages.",
    keywords: ["landing", "website", "homepage", "portfolio", "redesign", "brand"],
    repoUrl: "https://github.com/nutlope/hallmark",
    promptBoost: "Pick one distinct visual direction with deliberate type and spacing. Avoid generic gradients, identical card grids, and filler copy.",
  },
  {
    id: "aw-diagram-design",
    title: "diagram-design",
    category: "Diagrams",
    summary: "Editorial diagrams as self-contained HTML and SVG.",
    keywords: ["diagram", "flowchart", "architecture", "org chart", "timeline", "sankey", "gantt"],
    repoUrl: "https://github.com/cathrynlavery/diagram-design",
    promptBoost: "Draw diagrams as inline SVG with one accent color, readable labels, and no crossed connectors.",
  },
  {
    id: "aw-seo",
    title: "claude-seo",
    category: "SEO",
    summary: "Technical SEO, schema, and AI search audits.",
    keywords: ["seo", "schema", "search ranking", "sitemap"],
    repoUrl: "https://github.com/AgriciDaniel/claude-seo",
    promptBoost: "Include one H1, a real title and meta description, semantic landmarks, and valid JSON-LD that matches the visible content.",
  },
  {
    id: "aw-game-studio",
    title: "claude-code-game-studios",
    category: "Games",
    summary: "A template of 49 agents that plans, builds, and tests games.",
    keywords: ["game", "playable", "level", "enemy", "boss", "arcade"],
    repoUrl: "https://github.com/Donchitos/Claude-Code-Game-Studios",
    promptBoost: "Build one complete playable loop first: clear goal, win and lose states, instant restart, and touch and keyboard controls.",
  },
]
