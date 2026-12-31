// Builds every direction plus a page to compare them: npx vite build -c designs/vite.config.ts
import { defineConfig } from "vite";
import base from "../vite.config.ts";
const root = new URL("..", import.meta.url).pathname;
export default defineConfig({
  ...base,
  root,
  build: {
    assetsInlineLimit: 0,
    outDir: "dist-designs",
    rolldownOptions: {
      input: ["index", "lago/index", "cursores/index", "livre/index", "ascii/index", "tempo/index", "pingo3d/index"].map((p) => `${root}designs/${p}.html`),
    },
  },
});
