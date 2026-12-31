import { createServer } from "node:http";
import sirv from "sirv";
import { createPingoHandler } from "./api.ts";
import { askPingo } from "./pingo.ts";

const pingo = createPingoHandler(
  process.env.OPENROUTER_API_KEY,
  askPingo,
  process.env.TRUST_PROXY === "1",
);
const assets = sirv("dist", {
  etag: true,
  // sirv does not know .ico, and nosniff makes browsers refuse an unnamed type.
  setHeaders: (response, path) => {
    if (path.endsWith(".ico"))
      response.setHeader("Content-Type", "image/x-icon");
  },
});
const port = Number(process.env.PORT || 3000);
const server = createServer((request, response) => {
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  response.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'",
  );
  if (request.url?.split("?")[0] === "/api/pingo") {
    void pingo(request, response);
    return;
  }
  assets(request, response);
});
server.listen(port, process.env.HOST || "0.0.0.0", () =>
  console.log("Portfolio server listening on port " + port),
);
