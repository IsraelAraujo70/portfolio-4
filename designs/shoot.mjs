// node designs/shoot.mjs <url> <outdir> [hash,hash] — what the judges see: scroll strip on desktop and phone, plus Pingo.
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
const [url, out, stops = ""] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const errors = [];
for (const [name, options] of [["desktop", { viewport: { width: 1440, height: 900 } }], ["mobile", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }]]) {
  const page = await (await browser.newContext(options)).newPage();
  page.on("pageerror", (e) => errors.push(name + ": " + e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(name + ": " + m.text()));
  await page.goto(url, { waitUntil: "load" });
  await page.waitForTimeout(5000);
  const { height, wide } = await page.evaluate(() => ({ height: document.documentElement.scrollHeight, wide: document.documentElement.scrollWidth - innerWidth }));
  if (wide > 0) errors.push(`${name}: ${wide}px of sideways scroll`);
  const step = options.viewport.height * 0.9, shots = Math.min(16, Math.ceil((height - options.viewport.height) / step) + 1);
  const stride = shots > 1 ? (height - options.viewport.height) / (shots - 1) : 0;
  for (let i = 0; i < shots; i++) {
    await page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), i * stride);
    await page.waitForTimeout(1600);
    await page.screenshot({ path: `${out}/${name}-${String(i).padStart(2, "0")}.png`, timeout: 60000 });
  }
  for (const stop of stops.split(",").filter(Boolean)) {
    await page.evaluate((hash) => { location.hash = hash; }, stop);
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${out}/${name}-stop-${stop}.png`, timeout: 60000 });
  }
  if (stops) { await page.goto(url, { waitUntil: "load" }); await page.waitForTimeout(3000); }
  // Contract: [data-pingo-open] opens Pingo, [data-pingo-input] takes the question.
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await page.waitForTimeout(1200);
  try {
    const input = page.locator("[data-pingo-input]:visible").first();
    if (!(await input.count())) await page.locator("[data-pingo-open]:visible").first().click({ timeout: 8000 });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${out}/${name}-pingo-open.png`, timeout: 60000 });
    await input.fill("How fast is a bid?"); await input.press("Enter");
    await page.waitForTimeout(4500);
    await page.screenshot({ path: `${out}/${name}-pingo-answer.png`, timeout: 60000 });
  } catch (e) { errors.push(`${name}: Pingo: ${e.message.split("\n")[0]}`); }
}
await browser.close();
console.log(errors.length ? [...new Set(errors)].join("\n") : "clean");
