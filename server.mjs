// Code Red server: serves public/ and streams builds from Claude. No dependencies.
import http from "node:http";
import { readFile } from "node:fs/promises";
import { createHash, timingSafeEqual } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";

const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), "public");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json" };
const MAX_BODY = 400_000;
const MAX_RUNNING = 3;
const CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline' https://cdnjs.cloudflare.com",
  "style-src 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com",
  "font-src https://fonts.gstatic.com https://cdnjs.cloudflare.com data:",
  "img-src data: blob:", "media-src data: blob:", "connect-src 'self'",
  "frame-src 'self'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'self'",
].join("; ");

const digest = (s) => createHash("sha256").update(s).digest();
const same = (a, b) => timingSafeEqual(digest(a), digest(b));

export function createApp(env = process.env) {
  const apiKey = env.ANTHROPIC_API_KEY || "";
  const code = env.CODE_RED_ACCESS_CODE || "";
  const base = env.ANTHROPIC_BASE_URL || "https://api.anthropic.com";
  const models = { standard: env.CODE_RED_MODEL_STANDARD || "claude-sonnet-5-6", deep: env.CODE_RED_MODEL_DEEP || "claude-opus-5-6" };
  const maxTokens = Number(env.CODE_RED_MAX_TOKENS) || 64000;
  const ready = Boolean(apiKey && code);
  let running = 0;
  let wrong = [];

  const json = (res, status, body) => {
    res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
    res.end(JSON.stringify(body));
  };

  async function readBody(req) {
    const parts = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > MAX_BODY) return null;
      parts.push(chunk);
    }
    return Buffer.concat(parts).toString("utf8");
  }

  async function build(req, res) {
    if (!ready) return json(res, 503, { error: "sampling_disabled" });
    wrong = wrong.filter((t) => Date.now() - t < 15 * 60_000);
    if (wrong.length >= 20) return json(res, 429, { error: "too_many" });
    let given = "";
    try { given = decodeURIComponent(String(req.headers["x-code-red-key"] || "")); } catch { /* counts as wrong */ }
    if (!same(given, code)) { wrong.push(Date.now()); return json(res, 401, { error: "bad_code" }); }
    if (running >= MAX_RUNNING) return json(res, 429, { error: "rate_limited" });

    running++;
    const ctl = new AbortController();
    res.on("close", () => ctl.abort());
    let ping;
    try {
      const raw = await readBody(req);
      if (raw === null) return json(res, 413, { error: "prompt_too_large" });
      let body;
      try { body = JSON.parse(raw); } catch { return json(res, 400, { error: "invalid_request" }); }
      if (typeof body?.input !== "string" || !body.input.trim()) return json(res, 400, { error: "invalid_request" });

      const up = await fetch(`${base}/v1/messages`, {
        method: "POST",
        signal: ctl.signal,
        headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
        body: JSON.stringify({ model: models[body.depth === "deep" ? "deep" : "standard"], max_tokens: maxTokens, stream: true, messages: [{ role: "user", content: body.input }] }),
      });
      if (!up.ok) {
        console.error("Claude API", up.status, (await up.text()).slice(0, 500));
        const error = up.status === 401 || up.status === 403 ? "server_key" : up.status === 429 ? "rate_limited" : up.status === 413 ? "prompt_too_large" : "upstream_error";
        return json(res, 502, { error });
      }
      // one JSON object per line; blank lines keep proxies from closing a quiet stream
      res.writeHead(200, { "content-type": "application/x-ndjson", "cache-control": "no-store", "x-accel-buffering": "no" });
      const send = (o) => res.write(JSON.stringify(o) + "\n");
      res.write("\n");
      ping = setInterval(() => res.write("\n"), 15_000);
      let buf = "", stop = null, ended = false;
      for await (const chunk of up.body.pipeThrough(new TextDecoderStream())) {
        buf += chunk;
        const lines = buf.split("\n");
        buf = lines.pop();
        for (const line of lines) {
          if (!line.startsWith("data:")) continue;
          const ev = JSON.parse(line.slice(5));
          if (ev.type === "content_block_delta" && ev.delta?.type === "text_delta") send({ t: ev.delta.text });
          else if (ev.type === "message_delta") stop = ev.delta?.stop_reason ?? stop;
          else if (ev.type === "message_stop") ended = true;
          else if (ev.type === "error") { console.error("Claude API stream", ev.error?.type); send({ error: "upstream_error" }); return res.end(); }
        }
      }
      send(ended ? { done: true, truncated: stop === "max_tokens", refused: stop === "refusal" } : { error: "upstream_error" });
      res.end();
    } catch (e) {
      if (ctl.signal.aborted) return;
      console.error("Build failed:", e.message);
      if (!res.headersSent) json(res, 502, { error: "upstream_error" });
      else { res.write(JSON.stringify({ error: "upstream_error" }) + "\n"); res.end(); }
    } finally {
      clearInterval(ping);
      running--;
    }
  }

  async function file(req, res, pathname) {
    let rel;
    try { rel = decodeURIComponent(pathname); } catch { return json(res, 400, { error: "invalid_request" }); }
    const full = path.join(PUBLIC, rel.endsWith("/") ? rel + "index.html" : rel);
    if (!full.startsWith(PUBLIC + path.sep)) return json(res, 404, { error: "not_found" });
    try {
      const data = await readFile(full);
      res.writeHead(200, { "content-type": TYPES[path.extname(full)] || "application/octet-stream", "content-security-policy": CSP, "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cache-control": "no-cache" });
      res.end(req.method === "HEAD" ? undefined : data);
    } catch { json(res, 404, { error: "not_found" }); }
  }

  return http.createServer((req, res) => {
    const { pathname } = new URL(req.url, "http://localhost");
    if (pathname === "/api/status" && req.method === "GET") return json(res, 200, { ready });
    if (pathname === "/api/build" && req.method === "POST") return build(req, res);
    if (req.method !== "GET" && req.method !== "HEAD") return json(res, 405, { error: "method_not_allowed" });
    return file(req, res, pathname);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 3000;
  createApp().listen(port, () => {
    console.log(`Code Red on http://localhost:${port}`);
    for (const k of ["ANTHROPIC_API_KEY", "CODE_RED_ACCESS_CODE"]) if (!process.env[k]) console.log(`${k} is not set. Examples work, live builds are off.`);
  });
}
