# Israel Araújo · Portfolio 4

A portfolio about things that bugged Israel and what he built about them. Each project is a "room" that bugs the visitor first: a shop that charges twice, a form to fill with both hands busy, an agent that steals the keyboard. **Fix it** shows what he built. A meter counts what is still broken, and "I'm in a hurry, fix it all" skips the game. Built with TypeScript and Vite, no framework. Fonts are bundled locally.

Use Node 24 and run `npm ci`, then `npm run dev`. Run `npm run build` for a type-checked static build in `dist/`. To test that build on desktop and mobile, run `npx playwright install chromium --only-shell` once and then `npm test`.

Rooms live in `src/rooms.ts` and each one has its own link, such as `/#divein`. The facts beside a toy are always visible, fixed or not. Toys are simulations: say so on the page, and use measured numbers with their scope.

The page is in English or Brazilian Portuguese: `?lang=pt` or `?lang=en` wins, then the visitor's last choice, then the browser language. Write every visible string as `t("English", "Português")` (or `data-pt` / `data-pt-<attr>` in `index.html`); Pingo answers in the page language.

Pingo, the guide, has prepared answers that work offline. Use `PINGO_OFFLINE=1 npm run dev` to disable AI locally. For AI answers, provide `OPENROUTER_API_KEY` to the server only. Serve the production build with `npm start` to enable the same-origin Pingo API. Set `TRUST_PROXY=1` only behind a proxy that writes `X-Forwarded-For`, so each visitor gets their own Pingo budget.

Production runs the `Dockerfile` image as the `portfolio4` service on the `israel-core-vm` GCP VM (`/opt/apps`), behind Caddy at portfolio.israeldeveloper.com.br. Build with `gcloud builds submit --project=israel-personal-prod --region=southamerica-east1 --tag=southamerica-east1-docker.pkg.dev/israel-personal-prod/apps/portfolio-4:latest`, then run `docker compose pull portfolio4 && docker compose up -d portfolio4` on the VM.

The page content lives in `index.html`. What Pingo may claim lives in `server/pingo.ts`; keep both in step when a project changes.

The résumé is a local English PDF snapshot with Ouro Fino as the current location. Refresh it from the public résumé source when career details change.
