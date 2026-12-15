import { once, EventEmitter } from "node:events";
import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createPingoHandler } from "./api.ts";
import { readCards } from "./cards.ts";
import { askPingo } from "./pingo.ts";
import type { Question } from "./protocol.ts";

const question: Question = {
  mode: "ask",
  text: "How does Hail work?",
  lang: "en",
  focus: "hail",
  recent: [],
};
const reply: Awaited<ReturnType<typeof askPingo>> = {
  reply: "Hail fills comic inventory by voice.",
  steps: [{ target: "hail", caption: "See a sample." }],
  cards: [],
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

test("only approved HTML blocks are projected to data, with no executable markup or external targets", () => {
  const markup = `<section><h3>Demo</h3>
    <img src="/unused"><script>ignored()</script>
    <p style="color:red" class="unknown">Good <a href="https://example.org">link</a>text</p>
    <button data-go="fix" onclick="ignored()">Try</button>
    <button data-go="https://example.org">Off-site</button>
    <figure data-plot="bid" data-value="9"></figure><figure data-plot="unknown"></figure>
    <input type="range" aria-label="Amount" value="100" data-factor="2">
    <input type="range" aria-label="Invalid" value="0" data-factor="-1">
    </section>`;
  assert.deepEqual(readCards(markup), [
    {
      title: "Demo",
      blocks: [
        { kind: "p", text: "Good text" },
        { kind: "button", label: "Try", target: "fix" },
        { kind: "figure", plot: "bid" },
        { kind: "range", label: "Amount", value: 100, factor: 2 },
      ],
    },
  ]);
  assert.deepEqual(readCards("no cards"), []);
  assert.deepEqual(readCards(markup.repeat(8)), []);
});

test("card, block and row limits apply even to well-formed HTML", () => {
  const list = "<ol>" + "<li>step</li>".repeat(7) + "</ol>";
  const cards = readCards(
    (
      "<section><h3>Card</h3>" +
      list +
      "<p>x</p>".repeat(6) +
      "</section>"
    ).repeat(5),
  );
  assert.equal(cards.length, 3);
  assert.equal(cards[0].blocks.length, 5);
  const first = cards[0].blocks[0];
  assert.ok(first.kind === "ol");
  assert.equal(first.items.length, 6);
});

test("OpenRouter request pins DeepSeek, validates the reply and omits model HTML from the browser response", async (t) => {
  const controller = new AbortController();
  let response: unknown = {
    reply: reply.reply,
    steps: reply.steps,
    html: "<section><h3>Voice</h3><ol><li>Listen</li><li>Fill</li></ol></section>",
  };
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "https://openrouter.ai/api/v1/chat/completions");
    assert.equal(init.redirect, "error");
    assert.equal(init.signal, controller.signal);
    const body = JSON.parse(String(init.body));
    assert.equal(body.model, "deepseek/deepseek-v4.1-flash-1214");
    assert.equal(body.response_format.type, "json_schema");
    assert.deepEqual(JSON.parse(body.messages[1].content), question);
    return Response.json({
      choices: [{ message: { content: JSON.stringify(response) } }],
    });
  });
  const generate = () => askPingo(question, "testing", controller.signal);
  const plan = await generate();
  assert.ok(!("html" in plan));
  assert.deepEqual(plan.cards, [
    { title: "Voice", blocks: [{ kind: "ol", items: ["Listen", "Fill"] }] },
  ]);
  response = {
    reply: "unsupported",
    steps: [{ target: "unlisted", caption: "Go" }],
    html: "",
  };
  await assert.rejects(generate);
  response = { reply: "extra field", steps: [], html: "", url: "unlisted" };
  await assert.rejects(generate);
});

test("a chart from another project is dropped, and a card left empty goes with it", async (t) => {
  const html =
    '<section><h3>Before and after</h3><figure data-plot="bid"></figure></section>' +
    '<section><h3>Checker</h3><figure data-plot="checker"></figure><p>CI runtime.</p></section>';
  let steps = [{ target: "fix", caption: "Run the atomic claim." }];
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify({ reply: "Fixed.", steps, html }),
          },
        },
      ],
    }),
  );
  const ask = () => askPingo(question, "testing", new AbortController().signal);
  assert.deepEqual(
    (await ask()).cards.map((card) => card.title),
    ["Checker"],
  );
  steps = [{ target: "latency", caption: "See the bids." }];
  assert.deepEqual((await ask()).cards, [
    { title: "Before and after", blocks: [{ kind: "figure", plot: "bid" }] },
    { title: "Checker", blocks: [{ kind: "p", text: "CI runtime." }] },
  ]);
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
