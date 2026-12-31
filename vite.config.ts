import { defineConfig, type PreviewServer, type ViteDevServer } from "vite";
import { createPingoHandler } from "./server/api.ts";
import { getLocalKey } from "./server/key.ts";

function connect({ middlewares }: ViteDevServer | PreviewServer) {
  const handler = createPingoHandler(
    process.env.PINGO_OFFLINE === "1" ? undefined : getLocalKey(),
  );
  const offline = createPingoHandler();
  middlewares.use((req, res, next) => {
    if (req.url?.split("?")[0] !== "/api/pingo") return next();
    const loopback = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
      req.socket.remoteAddress ?? "",
    );
    const localHost = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(
      req.headers.host ?? "",
    );
    // PINGO_SHARE lets a preview on a private network use the AI too.
    const trusted = process.env.PINGO_SHARE === "1" || (loopback && localHost);
    void (trusted ? handler : offline)(req, res);
  });
}

export default defineConfig({
  // The production server only allows fonts from its own origin, not data: URLs.
  build: { assetsInlineLimit: 0 },
  plugins: [
    {
      name: "pingo",
      configureServer: connect,
      configurePreviewServer: connect,
    },
  ],
});
