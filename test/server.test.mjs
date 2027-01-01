import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { createApp } from "../server.mjs";

const listen = (s) => new Promise((r) => s.listen(0, "127.0.0.1", () => r(`http://127.0.0.1:${s.address().port}`)));
async function setup(t, { env = {}, stop = "end_turn", status = 200, cut = false } = {}) {
  const seen = [];
  const claude = http.createServer(async (req, res) => {
    let b = ""; for await (const c of req) b += c;
    seen.push({ headers: req.headers, body: JSON.parse(b) });
    if (status !== 200) { res.writeHead(status); return res.end("{}"); }
    res.writeHead(200, { "content-type": "text/event-stream" });
    const ev = (o) => res.write(`event: ${o.type}\ndata: ${JSON.stringify(o)}\n\n`);
    ev({ type: "content_block_delta", index: 0, delta: { type: "thinking_delta", thinking: "hidden" } });
    ev({ type: "content_block_delta", index: 1, delta: { type: "text_delta", text: "# Tip" } });
    ev({ type: "content_block_delta", index: 1, delta: { type: "text_delta", text: " Split é" } });
    if (!cut) { ev({ type: "message_delta", delta: { stop_reason: stop } }); ev({ type: "message_stop" }); }
    res.end();
  });
  const up = await listen(claude);
  const app = createApp({ ANTHROPIC_API_KEY: "test-key", CODE_RED_ACCESS_CODE: "open sesame", ANTHROPIC_BASE_URL: up, ...env });
  const url = await listen(app);
  t.after(() => { app.close(); claude.close(); });
  const post = (body, key = "open sesame") => fetch(url + "/api/build", { method: "POST", headers: { "x-code-red-key": encodeURIComponent(key) }, body: typeof body === "string" ? body : JSON.stringify(body) });
  return { url, seen, post };
}
const lines = async (r) => (await r.text()).split("\n").filter(Boolean).map((l) => JSON.parse(l));

test("serves the site and blocks paths outside public", async (t) => {
  const { url } = await setup(t);
  const r = await fetch(url + "/");
  assert.equal(r.status, 200);
  assert.match(await r.text(), /Code Red/);
  assert.match(r.headers.get("content-security-policy"), /connect-src 'self'/);
  assert.equal((await fetch(url + "/demos/signal-snake.html")).status, 200);
  assert.equal((await fetch(url + "/..%2fserver.mjs")).status, 404);
});
test("streams text only, and sends the key and model upstream", async (t) => {
  const { post, seen } = await setup(t);
  assert.deepEqual(await lines(await post({ input: "tip splitter", depth: "deep" })), [{ t: "# Tip" }, { t: " Split é" }, { done: true, truncated: false, refused: false }]);
  assert.equal(seen[0].headers["x-api-key"], "test-key");
  assert.equal(seen[0].body.model, "claude-opus-5-6");
});
test("reports a cut-off build and a broken stream", async (t) => {
  const a = await setup(t, { stop: "max_tokens" });
  assert.equal((await lines(await a.post({ input: "x" }))).at(-1).truncated, true);
  const b = await setup(t, { cut: true });
  assert.deepEqual((await lines(await b.post({ input: "x" }))).at(-1), { error: "upstream_error" });
});
test("refuses a wrong code without calling Claude, then locks", async (t) => {
  const { post, seen } = await setup(t);
  for (let i = 0; i < 20; i++) assert.equal((await post({ input: "x" }, "no")).status, 401);
  assert.equal((await post({ input: "x" })).status, 429);
  assert.equal(seen.length, 0);
});
test("stays off until both settings exist", async (t) => {
  const { url, post } = await setup(t, { env: { CODE_RED_ACCESS_CODE: "" } });
  assert.deepEqual(await (await fetch(url + "/api/status")).json(), { ready: false });
  assert.equal((await post({ input: "x" }, "")).status, 503);
});
test("rejects bad input and hides upstream errors", async (t) => {
  const a = await setup(t);
  assert.equal((await a.post("not json")).status, 400);
  assert.equal((await a.post({ input: "x".repeat(500_000) })).status, 413);
  const b = await setup(t, { status: 401 });
  assert.deepEqual(await (await b.post({ input: "x" })).json(), { error: "server_key" });
});
