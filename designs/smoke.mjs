// node designs/smoke.mjs <base> — every built direction opens, answers and fits, on desktop and phone.
import { chromium } from "@playwright/test";
const base = process.argv[2];
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
let bad = 0;
for (const name of ["lago", "cursores", "pingo3d", "ascii", "tempo", "livre"])
  for (const size of [{ width: 1440, height: 900 }, { width: 360, height: 760 }]) {
    const page = await browser.newPage({ viewport: size });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    page.on("requestfailed", (r) => errors.push("failed " + r.url()));
    page.on("request", (r) => { if (!r.url().startsWith(base) && !/^(data|blob):/.test(r.url())) errors.push("external " + r.url()); });
    await page.goto(`${base}/designs/${name}/?lang=pt`);
    await page.waitForTimeout(4000);
    const input = page.locator("[data-pingo-input]:visible").first();
    if (!(await input.count())) await page.locator("[data-pingo-open]:visible").first().click();
    await input.fill("Quão rápido é um lance?");
    await input.press("Enter");
    const answered = await page.waitForFunction(() => /0,69/.test(document.body.innerText), null, { timeout: 20000 }).then(() => true, () => false);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (!answered) errors.push("no answer");
    if (wide > 0) errors.push(`${wide}px too wide`);
    bad += errors.length;
    console.log(name, size.width, errors.length ? [...new Set(errors)].join(" | ") : "ok");
    await page.close();
  }
await browser.close();
process.exit(bad ? 1 : 0);
