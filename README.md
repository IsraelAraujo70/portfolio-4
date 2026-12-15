# Israel Araújo · Portfolio 4

An interactive portfolio built with TypeScript, Vite and Canvas. The illustration is an interpretation of the lakes in Ouro Fino, Minas Gerais. Fonts are bundled locally.

Use Node 24 and run `npm ci`, then `npm run dev`. Run `npm run build` for a type-checked static build in `dist/`. To test that build on desktop and mobile, run `npx playwright install chromium --only-shell` once and then `npm test`.

Open `/?view=desktop` for a windowed workspace or `/?view=iphone` for an app grid. Phones only offer the iPhone view and larger screens only the desktop view; asking for the other one opens the device's own. Both share the same lake, project views and in-progress challenge. Solve the four challenges to earn a downloadable postcard. Completed stamps persist locally in the browser.

The page is in English or Brazilian Portuguese: `?lang=pt` or `?lang=en` wins, then the visitor's last choice, then the browser language. Write every visible string as `t("English", "Português")` (or `data-pt` / `data-pt-<attr>` in `index.html`); Pingo answers in the page language.

The guided tour and challenges work offline. Use `PINGO_OFFLINE=1 npm run dev` to disable AI locally. For AI answers, provide `OPENROUTER_API_KEY` to the server only. Serve the production build with `npm start` to enable the same-origin Pingo API. Set `TRUST_PROXY=1` only behind a proxy that writes `X-Forwarded-For`, so each visitor gets their own Pingo budget.

Production runs the `Dockerfile` image as the `portfolio4` service on the `israel-core-vm` GCP VM (`/opt/apps`), behind Caddy at portfolio.israeldeveloper.com.br. Build with `gcloud builds submit --project=israel-personal-prod --region=southamerica-east1 --tag=southamerica-east1-docker.pkg.dev/israel-personal-prod/apps/portfolio-4:latest`, then run `docker compose pull portfolio4 && docker compose up -d portfolio4` on the VM.

The page content lives in `index.html`. Project buttons select case studies in `src/studies.ts`. Keep benchmark scope and environment alongside each result when updating the copy.

The résumé is a local English PDF snapshot with Ouro Fino as the current location. Refresh it from the public résumé source when career details change.
