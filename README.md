# Israel Araújo · Portfolio 4

A lake made of characters, with Israel's name over it. Scroll and the letters rearrange themselves: the name and Pingo, a capybara, move to the left, and the projects run on the right. Pingo carries something from each project on his head and has his own cursor, which operates a small model of what Israel built. Built with TypeScript and Vite, no framework. Fonts and sounds are bundled locally.

Use Node 24 and run `npm ci`, then `npm run dev`. Run `npm run build` for a type-checked static build in `dist/`. To test that build on desktop and mobile, run `npx playwright install chromium --only-shell` once and then `npm test`.

- `src/content.ts`: every project, job and link, in both languages.
- `src/main.ts`: the page, the crossing between the lake and the projects, and Pingo's manners.
- `src/proofs.ts`: the models beside each project. They are simulations: say so on the page, and use measured numbers with their scope.
- `src/field.ts`, `src/capybara.ts`, `src/props.ts`: the characters. The capybara is a small ray-cast sculpture; the props are drawn on a grid of cells.

The page is in English or Brazilian Portuguese: `?lang=pt` or `?lang=en` wins, then the browser language. Write every visible string as `t("English", "Português")`; Pingo answers in the page language. Each project has its own link, such as `/#divein`.

Pingo has prepared answers in `src/pingo.ts` that work offline. For AI answers, provide `OPENROUTER_API_KEY` to the server only. He asks a free model first and a small paid one only when the free pool is full; without credit, or if both fail, the prepared answers take over. What he may claim lives in `server/pingo.ts`; keep it in step with `src/content.ts` when a project changes. Use `PINGO_OFFLINE=1 npm run dev` to disable AI locally, and `npm start` to serve the production build with the same-origin Pingo API. Set `TRUST_PROXY=1` only behind a proxy that writes `X-Forwarded-For`, so each visitor gets their own Pingo budget.

Production runs the `Dockerfile` image as the `portfolio4` service on the `israel-core-vm` GCP VM (`/opt/apps`), behind Caddy at portfolio.israeldeveloper.com.br. Build with `gcloud builds submit --project=israel-personal-prod --region=southamerica-east1 --tag=southamerica-east1-docker.pkg.dev/israel-personal-prod/apps/portfolio-4:latest`, then run `docker compose pull portfolio4 && docker compose up -d portfolio4` on the VM.

The résumé is a local English PDF snapshot with Ouro Fino as the current location. Refresh it from the public résumé source when career details change.

DM Sans is under the SIL Open Font License (`src/dm-sans-OFL.txt`). The DiveIn sample was synthesised locally with Piper, using the `en_US-ljspeech-medium` (public domain) and `pt_BR-faber-medium` (CC0) voices.

Earlier versions are tagged: `gastura-v7`, and `designs-do-zero` for the five designs this one was chosen from.
