import type { IncomingMessage, ServerResponse } from "node:http";
import { askPingo } from "./pingo.ts";
import { requestSchema } from "./protocol.ts";

const maxBytes = 16_384;

function sameSite(req: IncomingMessage) {
  const origin = req.headers.origin;
  if (!origin || !req.headers.host) return false;
  if (
    req.headers["sec-fetch-site"] &&
    req.headers["sec-fetch-site"] !== "same-origin"
  )
    return false;
  try {
    const url = new URL(origin);
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      url.host === req.headers.host
    );
  } catch {
    return false;
  }
}

// Process-local limits. The dedicated OpenRouter key sets the budget across restarts.
function quota() {
  const visitors = new Map<string, number>();
  let minute = 0,
    day = 0,
    recent = 0,
    total = 0;
  return (ip: string) => {
    const now = Date.now();
    if (now - minute >= 60_000) {
      minute = now;
      recent = 0;
      visitors.clear();
    }
    if (now - day >= 86_400_000) {
      day = now;
      total = 0;
    }
    const count = visitors.get(ip) ?? 0;
    if (count >= 12 || recent >= 48 || total >= 480) return false;
    visitors.set(ip, count + 1);
    recent++;
    total++;
    return true;
  };
}

// Only behind a proxy that writes X-Forwarded-For (Caddy in production). Its rightmost
// entry is the address the proxy saw, so a visitor can't pick their own budget.
function visitor(req: IncomingMessage, trustProxy: boolean) {
  const forwarded = String(req.headers["x-forwarded-for"] ?? "");
  return (
    (trustProxy && forwarded.split(",").at(-1)?.trim()) ||
    req.socket.remoteAddress ||
    "unknown"
  );
}

export function createPingoHandler(
  key?: string,
  generate = askPingo,
  trustProxy = false,
) {
  const admit = quota();
  let pending = 0;
  return async (req: IncomingMessage, res: ServerResponse) => {
    const respond = (status: number, body: unknown) => {
      if (res.destroyed || res.writableEnded) return;
      res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      });
      res.end(JSON.stringify(body));
    };
    if (req.method === "GET") return respond(200, { enabled: Boolean(key) });
    if (req.method !== "POST") return respond(405, { error: "method" });
    if (!key) return respond(503, { error: "offline" });
    if (!sameSite(req)) return respond(403, { error: "origin" });
    if (
      req.headers["content-type"]?.split(";")[0].trim() !== "application/json"
    )
      return respond(415, { error: "type" });
    if (Number(req.headers["content-length"]) > maxBytes)
      return respond(413, { error: "size" });
    let bytes = 0;
    const chunks: Buffer[] = [];
    let data: unknown;
    try {
      for await (const chunk of req) {
        bytes += chunk.length;
        if (bytes > maxBytes) return respond(413, { error: "size" });
        chunks.push(chunk);
      }
      data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
      return respond(400, { error: "json" });
    }
    const question = requestSchema.safeParse(data);
    if (!question.success) return respond(400, { error: "question" });
    if (pending >= 5 || !admit(visitor(req, trustProxy)))
      return respond(429, { error: "busy" });
    const disconnected = new AbortController();
    const stop = () => disconnected.abort();
    res.once("close", stop);
    pending++;
    try {
      const signal = AbortSignal.any([
        disconnected.signal,
        AbortSignal.timeout(15_000),
      ]);
      const plan = await generate(question.data, key, signal);
      respond(200, plan);
    } catch {
      respond(502, { error: "unavailable" });
    } finally {
      res.off("close", stop);
      pending--;
    }
  };
}
