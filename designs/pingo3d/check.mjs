// node designs/pingo3d/check.mjs http://localhost:5203/designs/pingo3d/ [--tune 5,6,7]
// Walks Pingo through everything and fails if he is ever inside something or off the ground.
import { chromium } from "@playwright/test";
const [url, flag, which = "5,6,7"] = process.argv.slice(2), browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const open = async (options, lang = "en") => { const page = await (await browser.newContext(options)).newPage(); page.on("pageerror", (e) => { console.log("page error:", e.message); process.exitCode = 1; }); await page.goto(`${url}?lang=${lang}`); await page.waitForSelector(".ready", { state: "attached", timeout: 60000 }); return page; };
const DESK = { viewport: { width: 1440, height: 900 } }, PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const report = (name, count, bad) => {
  const groups = new Map(); for (const b of bad) for (const h of b.hits ?? [{ part: "feet", solid: b.feet, deep: 0 }]) { const k = `${Math.floor(parseFloat(b.at))}: ${h.part} in ${h.solid}`, g = groups.get(k) ?? { n: 0, deep: 0, first: b.at }; g.n++; g.deep = Math.max(g.deep, h.deep); groups.set(k, g); }
  console.log(`${bad.length ? "FAIL" : "ok  "} ${name}: ${count} poses, ${bad.length} bad`); for (const [k, g] of [...groups].slice(0, 30)) console.log("     ", k, `×${g.n}, ${g.deep} deep, from ${g.first}`); if (bad.length) process.exitCode = 1;
};
if (flag === "--tune") {
  const page = await open(DESK);
  for (const leg of which.split(",").map(Number)) console.log(leg, JSON.stringify(await page.evaluate(async (leg) => (await import("/designs/pingo3d/check.ts")).tune(window.pingo, leg), leg)));
  await browser.close(); process.exit();
}
const tally = (name, seen, bad) => { console.log(`${bad.size ? "FAIL" : "ok  "} ${name}: ${seen} positions`); for (const [k, v] of [...bad].slice(0, 25)) console.log("     ", k, `×${v.length} at ${v[0]}…${v.at(-1)}`); if (bad.size) process.exitCode = 1; };
if (flag !== "--words") {
  const page = await open(DESK);
  // The checker has to fail when he is put where he used to walk.
  const caught = await page.evaluate(async () => { const c = await import("/designs/pingo3d/check.ts"), w = window.pingo; w.update(0, 0); const p = w.pingo.root.position.clone(); w.pingo.root.position.set(41.6, 0, 1); for (const m of w.machines) m.group.visible = true; const n = c.look(w).hits.length; w.pingo.root.position.copy(p); return n; });
  console.log(caught ? `ok   control: standing in the keyboard is caught (${caught} hits)` : "FAIL control: the checker is blind"); if (!caught) process.exitCode = 1;
  for (const [name, options] of [["desktop", DESK], ["phone", PHONE]]) {
    const p = await open(options), r = await p.evaluate(async () => (await import("/designs/pingo3d/check.ts")).survey(window.pingo, 800)); report(`${name}, every step, both machine states, three head turns`, r.seen, r.bad);
    // The page as people use it: scroll through and back, then questions from the top.
    const roll = p.evaluate(async () => (await import("/designs/pingo3d/check.ts")).follow(window.pingo, 24)), end = Date.now() + 23000; let y = 0, way = 1; const max = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    while (Date.now() < end) { y += way * 70; if (y > max) way = -1; if (y < 0) way = 1; await p.evaluate((v) => scrollTo({ top: v, behavior: "instant" }), y); await p.waitForTimeout(16); } const s = await roll; report(`${name}, scrolling down and back`, s.frames, s.bad);
    for (const ask of ["Show me a double charge", "How fast is a bid?", "Why write a display driver?", "What is DiveIn?", "Can AI use a computer?", "What does Israel do?", "How do I reach him?"]) { const f = p.evaluate(async () => (await import("/designs/pingo3d/check.ts")).follow(window.pingo, 6)); await p.fill("[data-pingo-input]", ask); await p.press("[data-pingo-input]", "Enter"); const a = await f; report(`${name}, asked “${ask}”`, a.frames, a.bad); }
    await p.context().close();
  }
}
for (const lang of ["en", "pt"]) for (const [w, h] of [[1440, 900], [1920, 1080], [1366, 768], [1280, 720], [1024, 768], [390, 844], [360, 740], [430, 932]]) {
  const p = await open({ viewport: { width: w, height: h }, ...(w < h ? { isMobile: true, hasTouch: true } : {}) }, lang), bad = new Map(); let seen = 0;
  await p.evaluate(() => { window.pingo.stage.draw = () => {}; });
  const max = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  for (let k = 0; k <= 72; k++) { await p.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), (k / 72) * max); await p.waitForTimeout(60); const r = await p.evaluate(async () => { const c = await import("/designs/pingo3d/check.ts"); return { ...c.reading(window.pingo), at: window.pingo.at.toFixed(2) }; }); seen++; if (!r.title) r.bad.push("empty screen"); for (const b of r.bad) bad.set(b, [...(bad.get(b) ?? []), r.at]); }
  tally(`${lang} ${w}×${h} words`, seen, bad); await p.context().close();
}
await browser.close();
