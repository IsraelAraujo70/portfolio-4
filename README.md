# Israel Araújo · Portfolio 4

A static portfolio built with TypeScript, Vite and Canvas. The illustration is an interpretation of the lakes in Ouro Fino, Minas Gerais. Fonts are bundled locally.

Use Node 24 and run `npm ci`, then `npm run dev`. Run `npm run build` for a type-checked static build in `dist/`. To test that build on desktop and mobile, run `npx playwright install chromium --only-shell` once and then `npm test`.

The page content lives in `index.html`. Project buttons select case studies in `src/studies.ts`. Keep benchmark scope and environment alongside each result when updating the copy.

The résumé is a local English PDF snapshot with Ouro Fino as the current location. Refresh it from the public résumé source when career details change.
