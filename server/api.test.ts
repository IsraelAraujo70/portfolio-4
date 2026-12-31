import { once, EventEmitter } from "node:events";
import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createPingoHandler } from "./api.ts";
import { askPingo, models } from "./pingo.ts";
import type { Question } from "./protocol.ts";

const question: Question = {
  text: "How does DiveIn work?",
  lang: "en",
  focus: "divein",
  recent: [],
};
const reply: Awaited<ReturnType<typeof askPingo>> = {
  reply: "DiveIn fills forms by voice.",
  steps: [{ target: "divein", caption: "See a sample." }],
};
const basic: typeof askPingo = async () => reply;
async function listen(
  t: TestContext,
  handler: ReturnType<typeof createPingoHandler>,
) {
  const server = createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const origin = "http://127.0.0.1:" + address.port;
  const url = origin + "/api/pingo";
  const post = (
    body: unknown = question,
    headers: Record<string, string> = {},
    signal?: AbortSignal,
  ) =>
    fetch(url, {
      method: "POST",
      headers: { origin, "content-type": "application/json", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
      signal,
    });
  return { url, post };
}

test("offline configuration exposes no paid route or environment data", async (t) => {
  const { url, post } = await listen(t, createPingoHandler());
  assert.deepEqual(await (await fetch(url)).json(), { enabled: false });
  assert.equal((await post()).status, 503);
  assert.equal((await fetch(url, { method: "DELETE" })).status, 405);
});

test("origin, byte limits and shape are enforced before the provider is called", async (t) => {
  let calls = 0;
  const { url, post } = await listen(
    t,
    createPingoHandler("testing", async (...args) => {
      calls++;
      return basic(...args);
    }),
  );
  const status = await fetch(url);
  assert.equal(status.headers.get("cache-control"), "no-store");
  assert.deepEqual(await status.json(), { enabled: true });
  assert.equal(
    (await post(question, { origin: "https://example.org" })).status,
    403,
  );
  assert.equal((await post(question, { origin: "null" })).status, 403);
  assert.equal(
    (await post(question, { "sec-fetch-site": "cross-site" })).status,
    403,
  );
  assert.equal(
    (await post(question, { "content-type": "text/plain" })).status,
    415,
  );
  assert.equal((await post("not valid json")).status, 400);
  assert.equal(
    (await post({ ...question, text: "🙂".repeat(4200) })).status,
    413,
  );
  for (const extra of [
    { text: " " },
    { text: "x".repeat(601) },
    { model: "other" },
    { focus: "somewhere" },
    { recent: Array(5).fill({ question: "q", answer: "a" }) },
  ]) {
    assert.equal((await post({ ...question, ...extra })).status, 400);
  }
  assert.equal(calls, 0);
  const response = await post();
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), reply);
  assert.equal(calls, 1);
});

test("upstream failures return a generic error without details", async (t) => {
  const { post } = await listen(
    t,
    createPingoHandler("testing", async () => {
      throw Error("private upstream detail");
    }),
  );
  const response = await post();
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), { error: "unavailable" });
});

test("the visitor budget is bounded even with different forwarded headers", async (t) => {
  let calls = 0;
  const { post } = await listen(
    t,
    createPingoHandler("testing", async (...args) => {
      calls++;
      return basic(...args);
    }),
  );
  for (let i = 0; i < 12; i++) assert.equal((await post()).status, 200);
  assert.equal(
    (await post(question, { "x-forwarded-for": "192.0.2.1" })).status,
    429,
  );
  assert.equal(calls, 12);
});

test("behind the production proxy each visitor gets their own budget, which a forged entry can't escape", async (t) => {
  const { post } = await listen(t, createPingoHandler("testing", basic, true));
  const from = (forwarded: string) =>
    post(question, { "x-forwarded-for": forwarded });
  for (let i = 0; i < 12; i++)
    assert.equal((await from("192.0.2.1")).status, 200);
  assert.equal((await from("192.0.2.1")).status, 429);
  assert.equal((await from("198.51.100.7, 192.0.2.1")).status, 429);
  assert.equal((await from("192.0.2.2")).status, 200);
});

test(
  "disconnecting the visitor cancels outstanding provider work",
  { timeout: 3000 },
  async (t) => {
    const events = new EventEmitter();
    const started = once(events, "started");
    const stopped = once(events, "stopped");
    const { post } = await listen(
      t,
      createPingoHandler("testing", async (q, key, signal) => {
        events.emit("started");
        signal.addEventListener("abort", () => events.emit("stopped"), {
          once: true,
        });
        await stopped;
        return basic(q, key, signal);
      }),
    );
    const controller = new AbortController();
    const result = post(question, {}, controller.signal);
    await started;
    controller.abort();
    await assert.rejects(result, { name: "AbortError" });
    await stopped;
  },
);

// Answers each model in turn, and records who was asked.
function provider(t: TestContext, answer: (model: string) => Response) {
  const asked: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "https://openrouter.ai/api/v1/chat/completions");
    assert.equal(init.redirect, "error");
    const body = JSON.parse(String(init.body));
    assert.equal(body.response_format.type, "json_schema");
    assert.deepEqual(JSON.parse(body.messages[1].content), question);
    asked.push(body.model);
    return answer(body.model);
  });
  return asked;
}
const says = (content: unknown) =>
  Response.json({
    choices: [{ message: { content: JSON.stringify(content) } }],
  });
const generate = () =>
  askPingo(question, "testing", new AbortController().signal);

test("the free model answers alone when it can, and its reply is validated", async (t) => {
  let content: unknown = reply;
  const asked = provider(t, () => says(content));
  assert.deepEqual(await generate(), reply);
  assert.deepEqual(asked, [models.free]);
  content = { reply: "unsupported", steps: [{ target: "x", caption: "Go" }] };
  await assert.rejects(generate);
  content = { reply: "extra field", steps: [], url: "unlisted" };
  await assert.rejects(generate);
});

test("the paid model is asked only when the free one is full", async (t) => {
  const asked = provider(t, (model) =>
    model === models.free ? new Response(null, { status: 429 }) : says(reply),
  );
  assert.deepEqual(await generate(), reply);
  assert.deepEqual(asked, [models.free, models.paid]);
});

test("without credit the free model gets a second chance, then it gives up", async (t) => {
  const asked = provider(
    t,
    (model) =>
      new Response(null, { status: model === models.free ? 429 : 402 }),
  );
  await assert.rejects(generate, /429/);
  assert.deepEqual(asked, [models.free, models.paid, models.free]);
});

test("a failure that is not about room is never sent to the paid model", async (t) => {
  const asked = provider(t, () => new Response(null, { status: 500 }));
  await assert.rejects(generate, /500/);
  assert.deepEqual(asked, [models.free]);
});

test("the page language reaches the model, whatever language the question is in", async (t) => {
  const seen: string[] = [];
  const { post } = await listen(
    t,
    createPingoHandler("testing", async (q) => {
      seen.push(q.lang);
      return reply;
    }),
  );
  assert.equal(
    (await post({ ...question, text: "How does it work?", lang: "pt" })).status,
    200,
  );
  const { lang: _, ...older } = question;
  assert.equal((await post(older)).status, 200);
  assert.equal((await post({ ...question, lang: "es" })).status, 400);
  assert.deepEqual(seen, ["pt", "en"]);
});
