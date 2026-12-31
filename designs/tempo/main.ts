import { answerFrom, askPingo, prepared, type Answer, type Destination, type Lang } from "../shared/pingo";
import { HEIGHT, PERCH, pingo, settle, yuzu, type Setting } from "./pingo";
import { Stage } from "./scenes";
import { Ink, clamp, ease, lerpRect, line, measure, mix, span, type Rect } from "./type";

const $ = <T extends HTMLElement = HTMLElement>(q: string, root: ParentNode = document) => root.querySelector<T>(q)!;
const all = <T extends HTMLElement = HTMLElement>(q: string, root: ParentNode = document) => [...root.querySelectorAll<T>(q)];
const calm = matchMedia("(prefers-reduced-motion: reduce)"), phone = matchMedia("(max-width: 760px)"), upright = matchMedia("(max-width: 760px), (max-width: 1100px) and (max-aspect-ratio: 1/1)");
const doc = document.documentElement;

/* ---------- Language ---------- */
const wanted = new URLSearchParams(location.search).get("lang");
let lang: Lang = wanted === "pt" || wanted === "en" ? wanted : /^pt/i.test(navigator.language) ? "pt" : "en";
const english = new Map<string, string>();
let keys = 0;
function translate() {
  doc.lang = lang === "pt" ? "pt-BR" : "en";
  all("[data-pt]").forEach((el) => {
    const key = (el.dataset.key ??= String(keys++));
    if (!english.has(key)) english.set(key, el.innerHTML);
    el.innerHTML = lang === "pt" ? el.dataset.pt! : english.get(key)!;
  });
  for (const attr of ["aria-label", "placeholder", "lang"]) all(`[data-pt-${attr}]`).forEach((el) => {
    const key = (el.dataset.key ??= String(keys++)) + attr;
    if (!english.has(key)) english.set(key, el.getAttribute(attr) ?? "");
    el.setAttribute(attr, lang === "pt" ? el.getAttribute(`data-pt-${attr}`)! : english.get(key)!);
  });
}

/* ---------- Scenes ---------- */
const STILL_BEFORE = 0.31, HOLD_AFTER = 0.84;
type Pinned = { id: string; section: HTMLElement; stage: Stage; fixed: number | null; p: number; top: number; length: number };
const pinned: Pinned[] = [];
const still = calm.matches;
if (still) doc.classList.add("still");
all<HTMLElement>(".scene").forEach((section) => {
  const root = $(".stage", section), id = section.id;
  if (still && id !== "contact") {
    const was = root.cloneNode(true) as HTMLElement;
    was.classList.add("was"); was.setAttribute("aria-hidden", "true"); was.inert = true; section.prepend(was);
    pinned.push({ id, section, stage: new Stage(was, id), fixed: STILL_BEFORE, p: STILL_BEFORE, top: 0, length: 1 });
  }
  pinned.push({ id, section, stage: new Stage(root, id), fixed: still ? 1 : null, p: 0, top: 0, length: 1 });
});
const sections = all("main > section");
let tops: { el: HTMLElement; top: number; bottom: number }[] = [];
let vw = innerWidth, vh = innerHeight;

/* ---------- First screen ---------- */
const hero = $(".hero"), nameBox = $(".name"), nameInk = new Ink(nameBox), perch = $(".perch"), perchInk = new Ink(perch);
const hello: Record<Lang, string> = {
  en: "I’m Pingo. I know Israel’s work. Ask me something and I’ll walk you there.",
  pt: "Eu sou o Pingo. Conheço o trabalho do Israel. Pergunte e eu te levo até lá.",
};
let heroSetting = settle(hello[lang]), nameArea = { w: 0, h: 0 }, perchArea = { w: 0, h: 0 }, born = 0;
const heroSize = () => Math.min(perchArea.w, (perchArea.h - 6) / (HEIGHT / 100 + 0.155));
const fruit = (size: number, x: number, y: number, t = 0) => yuzu(x + PERCH.x * size, y + (PERCH.y - PERCH.r) * size - Math.abs(Math.sin(t)) * size * 0.012, PERCH.r * size, Math.sin(t) * 5 + 8);
function heroRects(now: number) {
  const size = heroSize(), x = perchArea.w - size, y = perchArea.h - (size * HEIGHT) / 100, breath = still ? 0 : (Math.sin(now / 900) + 1) / 2;
  const local = pointer.on > 0.02 && !still ? { x: pointer.x - perchRect.left - x, y: pointer.y - perchRect.top - y } : null;
  const over = local && local.x > -40 && local.x < size + 40 && local.y > -40 && local.y < size * 0.75;
  const body = pingo(heroSetting, size, { breath, blink: blink(now), ears: listening ? 1 : 0, chew: listening ? 0.4 + 0.4 * Math.sin(now / 90) : 0, pointer: over ? local : null });
  return [...body.map((r) => ({ ...r, x: r.x + x, y: r.y + y, tone: "var(--capy)" })), ...fruit(size, x, y - breath * size * 0.003, listening ? now / 160 : 0)];
}
const blink = (now: number) => (still ? 0 : Math.max(0, 1 - Math.abs(((now + 900) % 4600) - 120) / 110));
let opened = false; // the name has finished its first stretch
let perchRect = { left: 0, top: 0 };
function drawName(now: number) {
  const { w, h } = nameArea, t = still ? 1 : clamp((now - born) / 1700), sweep = t < 1 ? mix(-0.2, 1.25, ease(t)) * w : null, two = w / h < 2.6;
  const near = pointer.on > 0.02 && !still ? pointer : null, box = nameBox.getBoundingClientRect();
  const row = (text: string, y: number, rh: number) => line(text, 0, y, w, rh, {
    want: sweep === null && !near ? undefined : (_, x) => 1 + (sweep === null ? 0 : 3.4 * (1 - t * t) * Math.exp(-(((x - sweep) / (w * 0.13)) ** 2))) + (near ? near.on * 1.3 * Math.exp(-(((x - near.x + box.left) / (w * 0.09)) ** 2)) * Math.exp(-(Math.max(0, Math.abs(near.y - box.top - y - rh / 2) - rh / 2) / 40)) : 0),
  });
  opened = t >= 1;
  nameInk.draw(two ? [...row("ISRAEL", 0, h / 2 - 5), ...row("ARAÚJO", h / 2 + 5, h / 2 - 5)] : row("ISRAEL ARAÚJO", 0, h));
}

/* ---------- Pingo, walking along ---------- */
const dock = $(".dock"), dockBody = $(".body", dock), walk = document.createElement("div");
walk.className = "walk"; walk.setAttribute("aria-hidden", "true"); document.body.append(walk);
const walkInk = new Ink(walk);
let docked = false, dockT = 0, dockGoal = 0, dockFrom: Rect[] = [], dockSetting: Setting = heroSetting, dockTurn = 1, listening = false, anchorY = 0, travelling = false;
const dockSize = () => ({ w: upright.matches ? 0 : clamp(vw * 0.37, 360, 640), h: upright.matches ? Math.min(vh * 0.46, phone.matches ? 400 : 520) : 0 });
function dockRects(now: number) {
  const b = dockBody.getBoundingClientRect(), size = Math.min(b.width, (b.height - 6) / (HEIGHT / 100 + 0.155)), x = b.left + (b.width - size) / 2, y = b.bottom - (size * HEIGHT) / 100, breath = still ? 0 : (Math.sin(now / 900) + 1) / 2;
  const local = !still && pointer.on > 0.02 ? { x: pointer.x - x, y: pointer.y - y } : null;
  const body = pingo(dockSetting, size, { breath, blink: blink(now), ears: listening ? 1 : 0, chew: listening ? 0.5 * Math.sin(now / 90) : 0, pointer: local && local.x > -30 && local.y > -30 ? local : null });
  return [...body.map((r) => ({ ...r, x: r.x + x, y: r.y + y, tone: "var(--capy)" })), ...fruit(size, x, y, listening ? now / 160 : 0)];
}
function drawDock(now: number) {
  if (!docked && dockT <= 0) return;
  const to = dockRects(now), n = Math.max(to.length, dockFrom.length), body = to.length - 2, was = dockFrom.length - 2;
  if (dockTurn >= 1) return walkInk.draw(to);
  // The letters of the last thing he said become the letters of the next.
  const out: Rect[] = [];
  for (let i = 0; i < n - 2; i++) {
    const a = dockFrom[i < was ? i : -1], b = i < body ? to[i] : undefined, t = ease(clamp(dockTurn * 1.5 - (0.5 * i) / n));
    if (a && b) out.push(lerpRect(a, b, t)); else if (b) out.push(lerpRect({ ...b, y: b.y + b.h, h: 0 }, b, t)); else if (a) out.push(lerpRect(a, { ...a, w: 0 }, t));
  }
  const t = ease(dockTurn);
  for (let i = 0; i < 2; i++) { const b = to[body + i]!, a = dockFrom[was + i] ?? { ...b, y: b.y - vh * 0.6 }, r = lerpRect(a, b, t); r.y -= Math.sin(t * Math.PI) * 70; out.push(r); }
  walkInk.draw(out);
}
function setDock(t: number) {
  const { w, h } = dockSize();
  doc.style.setProperty("--dw", w ? w + "px" : "100%"); doc.style.setProperty("--dh", h + "px");
  doc.style.setProperty("--dock-w", w * t + "px"); doc.style.setProperty("--dock-h", h * t + "px");
}
function openDock(text: string, from: Rect[]) {
  dockSetting = settle(text); dockFrom = from; dockTurn = still ? 1 : 0;
  docked = true; dock.hidden = false; doc.classList.add("docked"); dockGoal = 1; if (still) { dockT = 1; setDock(1); measureAll(); }
}
function closeDock() {
  if (!docked) return;
  docked = false; dockGoal = 0; doc.classList.remove("docked"); dock.hidden = true; walkInk.draw([]); hero.classList.remove("away");
  if (still) { dockT = 0; setDock(0); measureAll(); }
}
const nearHero = () => scrollY < vh * 0.5;
const heroOnScreen = () => heroRects(performance.now()).map((r) => ({ ...r, x: r.x + perchRect.left, y: r.y + perchRect.top, tone: r.tone ?? "var(--capy)" }));

const places: Record<Destination, [string, number]> = {
  refund: ["anabasis", 0.3], fix: ["anabasis", HOLD_AFTER], divein: ["divein", 0.9], agents: ["agents", HOLD_AFTER], latency: ["bid", HOLD_AFTER], monitor: ["monitor", HOLD_AFTER],
  work: ["bid", HOLD_AFTER], experience: ["work", 0], "open-source": ["more", 0], contact: ["contact", 1],
};
function placeOf(id: string, p: number) {
  const el = document.getElementById(id)!, scene = pinned.filter((s) => s.id === id).at(-1);
  if (scene && !still) return scene.top + scene.length * p;
  if (scene) return (p < 0.5 ? el : scene.stage.root).getBoundingClientRect().top + scrollY;
  return el.getBoundingClientRect().top + scrollY + (phone.matches ? 0 : 20);
}
let ride = 0;
/** Travel is time in fast forward: every scene on the way plays. */
function travel(id: string, p: number) {
  cancelAnimationFrame(ride);
  const from = scrollY, start = performance.now(), far = Math.abs(placeOf(id, p) - from) / vh, ms = still ? 0 : clamp(700 + far * 110, 800, 2100);
  if (!ms) return void scrollTo({ top: placeOf(id, p), behavior: "instant" });
  travelling = true;
  const go = (now: number) => {
    const t = clamp((now - start) / ms); scrollTo({ top: mix(from, placeOf(id, p), ease(t)), behavior: "instant" });
    if (t < 1) ride = requestAnimationFrame(go); else { travelling = false; anchorY = scrollY; }
  };
  ride = requestAnimationFrame(go);
}
for (const kind of ["wheel", "touchstart"] as const) addEventListener(kind, () => { if (travelling) { cancelAnimationFrame(ride); travelling = false; anchorY = scrollY; } }, { passive: true });

let asking: AbortController | null = null, last = "";
async function ask(text: string, ready?: Answer) {
  const question = text.trim(); if (!question) return;
  asking?.abort(); const mine = (asking = new AbortController()); listening = true; last = question;
  let answer: Answer;
  try { answer = ready ?? (await askPingo(question, lang, null, mine.signal)); } catch { return; }
  if (mine !== asking) return;
  // Offline, keywords are tried in order and "How do I reach him?" stops at "do". A question we wrote ourselves is matched whole.
  const whole = !answer.live && prepared.find((p) => p.ask.some((a) => a.toLowerCase() === question.toLowerCase()));
  if (whole) answer = answerFrom(whole, lang);
  listening = false;
  const from = docked ? dockRects(performance.now()) : nearHero() ? heroOnScreen() : [];
  if (!docked && nearHero()) hero.classList.add("away");
  $(".asked", dock).textContent = question; $("[role=status]", dock).textContent = answer.reply;
  all<HTMLInputElement>("[data-pingo-input]").forEach((i) => { i.value = ""; fitInput(i); });
  hints(); openDock(answer.reply, from);
  const target = answer.steps[0]?.target;
  anchorY = scrollY;
  if (target) { const [id, p] = places[target]; travel(id, p); }
}
/** What you type is set to fit: the longer the question, the narrower the letters. */
function fitInput(i: HTMLInputElement) { i.style.fontStretch = clamp(130 - i.value.length * 2.6, 50, 130) + "%"; if (!i.value) i.style.fontStretch = ""; }
function hints() {
  const pick = (ids: string[]) => ids.map((id) => prepared.find((p) => p.id === id)!).filter((p) => !p.ask.includes(last));
  all(".hints").forEach((box) => {
    const inDock = !!box.closest(".dock"), list = pick(inDock ? ["auction", "monitor", "bug", "divein"] : ["auction", "bug", "who"]).slice(0, inDock ? (upright.matches ? 1 : 2) : 3);
    box.replaceChildren(...list.map((p) => { const b = document.createElement("button"), i = lang === "pt" ? 1 : 0; b.type = "button"; b.textContent = p.ask[i]; b.onclick = () => void ask(p.ask[i], answerFrom(p, lang)); return b; }));
  });
}
all<HTMLFormElement>(".ask").forEach((form) => {
  const input = $<HTMLInputElement>("input", form);
  form.onsubmit = (e) => { e.preventDefault(); void ask(input.value || prepared.find((p) => p.id === "who")!.ask[lang === "pt" ? 1 : 0]); if (phone.matches) input.blur(); };
  input.oninput = () => { fitInput(input); listening = true; clearTimeout(quiet); quiet = setTimeout(() => (listening = false), 500); };
});
let quiet: ReturnType<typeof setTimeout> | undefined;
function summon() {
  if (nearHero() && !docked) return $<HTMLInputElement>(".hero input").focus({ preventScroll: true });
  if (!docked) { $(".asked", dock).textContent = ""; anchorY = scrollY; last = ""; hints(); openDock(hello[lang], []); }
  $<HTMLInputElement>("input", dock).focus({ preventScroll: true });
}
all("[data-pingo-open]").forEach((b) => (b.onclick = summon));
all("[data-ask]").forEach((b) => (b.onclick = () => { const p = prepared.find((q) => q.id === b.dataset.ask)!; void ask(p.ask[lang === "pt" ? 1 : 0], answerFrom(p, lang)); }));
$(".bye", dock).onclick = closeDock;
perch.onclick = () => $<HTMLInputElement>(".hero input").focus({ preventScroll: true });
addEventListener("keydown", (e) => { if (e.key === "Escape") closeDock(); if (e.key === "/" && !(e.target instanceof HTMLInputElement)) { e.preventDefault(); summon(); } });

/* ---------- Links to pinned scenes land after the change ---------- */
all<HTMLAnchorElement>('a[href^="#"]').forEach((a) => (a.onclick = (e) => {
  const id = a.hash.slice(1); e.preventDefault(); closeDock(); history.replaceState(null, "", a.hash);
  travel(id, id === "contact" ? 1 : id === "bid" ? 0 : 0); if (id === "top") scrollTo({ top: 0, behavior: still ? "instant" : "smooth" });
  document.getElementById(id)?.querySelector<HTMLElement>("h2")?.setAttribute("tabindex", "-1");
}));
addEventListener("focusin", (e) => {
  const el = e.target as HTMLElement, scene = pinned.find((s) => s.fixed === null && s.section.contains(el));
  if (scene && el.matches(":focus-visible") && (scrollY - scene.top) / scene.length < 0.7) scrollTo({ top: scene.top + scene.length * (scene.id === "contact" ? 1 : HOLD_AFTER), behavior: "instant" });
});

/* ---------- The line you can type on ---------- */
all<HTMLInputElement>(".typing").forEach((input) => (input.oninput = () => { pinned.filter((s) => s.id === "agents").forEach((s) => { s.stage.typed = input.value; }); dirty = true; }));

/* ---------- Since 2023, to scale ---------- */
const START = 2023.42, today = new Date(), NOW = today.getFullYear() + (today.getMonth() * 30.4 + today.getDate()) / 365;
const jobs = all(".jobs li").map((li) => ({ li, h3: $("h3", li), note: $("div", li), name: li.dataset.name!, from: Number(li.dataset.from), to: Number(li.dataset.to ?? NOW), ink: new Ink($("h3", li)), hover: 0, goal: 0 }));
const others = all<HTMLAnchorElement>(".others a").map((a) => ({ a, li: a.parentElement!, name: a.dataset.name!, ink: new Ink(a), hover: 0, goal: 0 }));
for (const it of [...jobs.map((j) => ({ el: j.li, it: j })), ...others.map((o) => ({ el: o.li, it: o }))]) {
  it.el.addEventListener("pointerenter", () => (it.it.goal = 1)); it.el.addEventListener("pointerleave", () => (it.it.goal = 0));
  it.el.addEventListener("focusin", () => (it.it.goal = 1)); it.el.addEventListener("focusout", () => (it.it.goal = 0));
}
function drawFlow() {
  const box = $(".jobs").getBoundingClientRect(), W = box.width, scale = (y: number) => (y - START) / (NOW - START), narrow = phone.matches;
  jobs.forEach((j) => {
    const a = scale(j.from), b = scale(j.to), t = ease(j.hover), least = measure(j.name, 18, 50), w0 = narrow ? W : Math.max(least, (b - a) * W), x0 = narrow ? 0 : Math.min(a * W, W - w0);
    const h = narrow ? 44 : clamp(w0 / measure(j.name, 1, 58), 18, 104), w1 = Math.min(W * 0.56, measure(j.name, h, 150)), right = a > 0.45, w = narrow ? w0 : mix(w0, Math.max(w0, w1), t), x = right && !narrow ? x0 + w0 - w : x0;
    j.h3.style.setProperty("--h", h + "px"); j.h3.style.setProperty("--x", x + "px"); j.h3.style.setProperty("--w", w + "px");
    if (!narrow) j.note.style.setProperty("--tx", (a > 0.38 ? Math.max(0, x - Math.min(W * 0.39, 480) - 40) : x + w + 40) + "px");
    j.ink.draw(line(j.name, 0, 0, w, h, { wght: mix(800, 900, t) }));
  });
  if (!narrow) for (let i = 0; i < others.length; i += 2) {
    const [l, r] = [others[i]!, others[i + 1]!], lean = (ease(l.hover) - ease(r.hover)) * 21; l.li.style.width = 49 + lean + "%"; r.li.style.width = 49 - lean + "%";
  }
  others.forEach((o) => { const w = o.a.clientWidth, h = o.a.clientHeight; if (w) o.ink.draw(line(o.name, 0, 0, w, h)); });
}
const perDay = () => { const W = $(".jobs").getBoundingClientRect().width, px = W / ((NOW - START) * 365); return px; };
function drawYears() { $(".years").replaceChildren(...[2024, 2025, 2026].map((y) => { const li = document.createElement("li"); li.textContent = String(y); li.style.left = ((y - START) / (NOW - START)) * 100 + "%"; return li; })); }

/* ---------- Header reads the ground it is on ---------- */
const labels = all(".top > a, .top > .meter, .top nav > *"), meter = $(".meter");
let spots: { el: HTMLElement; a: number; b: number; y: number }[] = [];
const top = $(".top");
function groundAt(x: number, y: number) {
  const s = tops.find((t) => y >= t.top - scrollY && y < t.bottom - scrollY); if (!s) return "";
  for (const scene of pinned) if (scene.section === s.el) {
    const b = scene.stage.root.getBoundingClientRect(), k = scene.stage.pink, lx = x - b.left, ly = y - b.top;
    if (ly < 0 || ly > b.height || lx > scene.stage.W || ly > scene.stage.H) continue;
    if (scene.stage.disc.r > 0 && Math.hypot(lx - scene.stage.disc.x, ly - scene.stage.disc.y) < scene.stage.disc.r) return "var(--on-pink)";
    if (k.w > 0.5 && lx >= k.x && lx <= k.x + k.w && ly >= k.y && ly <= k.y + k.h) return "var(--on-pink)";
  }
  return getComputedStyle(s.el).getPropertyValue("--ink");
}
function drawHeader() {
  let pink = clamp((vh - scrollY) / vh) * vw * vh; // of the space Pingo is not standing in
  for (const s of pinned) { const b = s.stage.root.getBoundingClientRect(), k = s.stage.pink; if (b.bottom < 0 || b.top > vh) continue; pink += Math.max(0, Math.min(vw, k.x + k.w) - Math.max(0, k.x)) * Math.max(0, Math.min(vh, b.top + k.y + k.h) - Math.max(0, b.top + k.y)); }
  const room = (vw - dockSize().w * ease(dockT)) * (vh - dockSize().h * ease(dockT)), share = Math.min(100, (pink / room) * 100), text = `${lang === "pt" ? "rosa" : "pink"} ${share > 0 && share < 9.95 ? share.toFixed(1).replace(".", lang === "pt" ? "," : ".") : Math.round(share)}%`;
  if (meter.textContent !== text) meter.textContent = text;
  // It shows on settled screens and steps aside while one screen gives way to the next.
  const flow = tops.find((t) => t.el.classList.contains("flow") && scrollY >= t.top - 1 && scrollY < t.bottom - 70);
  const settled = scrollY < 12 || !!flow || top.contains(document.activeElement) || pinned.some((s) => Math.abs(s.stage.root.getBoundingClientRect().top) < 2);
  top.classList.toggle("aside", !settled); top.classList.toggle("solid", !!flow);
  for (const s of spots) {
    const l = groundAt(s.a, s.y), r = groundAt(s.b, s.y); if (!l || !r) continue;
    let paint = l;
    if (l !== r) { let a = s.a, b = s.b; for (let i = 0; i < 9; i++) { const m = (a + b) / 2; if (groundAt(m, s.y) === l) a = m; else b = m; } paint = `linear-gradient(90deg,${l} ${(a - s.a + 1).toFixed(1)}px,${r} ${(a - s.a + 1).toFixed(1)}px)`; }
    if (s.el.dataset.c === paint) continue;
    s.el.dataset.c = paint; s.el.style.color = l === r ? l : "transparent"; s.el.style.backgroundImage = l === r ? "" : paint;
  }
  if (docked) {
    const mid = tops.find((t) => vh * 0.75 >= t.top - scrollY && vh * 0.75 < t.bottom - scrollY)?.el, sunny = mid?.id === "contact" && pinned.at(-1)!.stage.disc.r > vw * 0.4, ground = sunny && upright.matches ? "yuzu" : mid?.dataset.ground;
    if (ground && dock.dataset.ground !== ground) { dock.dataset.ground = ground; walk.dataset.ground = ground; }
  }
}

/* ---------- One clock for everything ---------- */
const pointer = { x: 0, y: 0, on: 0, goal: 0 };
addEventListener("pointermove", (e) => { if (e.pointerType === "touch") return; pointer.goal = 1; if (pointer.on < 0.02) { pointer.x = e.clientX; pointer.y = e.clientY; } aim.x = e.clientX; aim.y = e.clientY; dirty = true; });
doc.addEventListener("pointerleave", () => (pointer.goal = 0));
const aim = { x: 0, y: 0 };
let dirty = true, before = 0, seenY = -1;
function measureAll() {
  vw = doc.clientWidth; vh = innerHeight;
  pinned.forEach((s) => { s.stage.measure(); s.top = s.section.getBoundingClientRect().top + scrollY; s.length = s.section.offsetHeight - s.stage.root.offsetHeight || 1; });
  tops = sections.map((el) => { const b = el.getBoundingClientRect(); return { el, top: b.top + scrollY, bottom: b.bottom + scrollY }; });
  nameArea = { w: nameBox.clientWidth, h: nameBox.clientHeight }; perchArea = { w: perch.clientWidth, h: perch.clientHeight };
  const vhead = top.offsetHeight;
  spots = labels.map((el) => { const b = el.getBoundingClientRect(); return { el, a: b.left + 1, b: b.right - 1, y: vhead / 2 }; });
  drawFlow(); dirty = true;
}
let slow = false;
function frame(now: number) {
  requestAnimationFrame(frame);
  const real = Math.min(400, now - before), dt = Math.min(50, real); before = now;
  const y = scrollY, moved = y !== seenY; seenY = y;
  const k = 1 - Math.exp(-dt / 110), busy = Math.abs(pointer.goal - pointer.on) > 0.01 || Math.abs(aim.x - pointer.x) + Math.abs(aim.y - pointer.y) > 0.5;
  pointer.on += (pointer.goal - pointer.on) * k; pointer.x += (aim.x - pointer.x) * k; pointer.y += (aim.y - pointer.y) * k;
  let sizing = false;
  if (Math.abs(dockGoal - dockT) > 0.001) { dockT = clamp(dockT + Math.sign(dockGoal - dockT) * (real / 750)); setDock(ease(dockT)); sizing = true; pinned.forEach((s) => { const b = s.stage.root.getBoundingClientRect(); if (b.bottom > -vh && b.top < 2 * vh) s.stage.measure(); }); if (dockT === dockGoal) measureAll(); }
  slow = !slow;
  const ambient = !still && slow; // breathing and humming are fine at half rate
  if (y < vh && !hero.classList.contains("away") && (dirty || moved || busy || ambient || !opened)) {
    const b = perch.getBoundingClientRect(); perchRect = { left: b.left, top: b.top }; perchInk.draw(heroRects(now));
    if (dirty || busy || !opened) drawName(now);
  } else if (y < vh && (dirty || busy)) drawName(now);
  for (const s of pinned) {
    const b = s.section.getBoundingClientRect(); if (b.bottom < -40 || b.top > vh + 40) { if (s.fixed === null) s.p = b.top > 0 ? 0 : 1; if (!dirty) continue; }
    const goal = s.fixed ?? clamp(-b.top / s.length), was = s.p; s.p += (goal - s.p) * (still ? 1 : 1 - Math.exp(-dt / 90)); if (Math.abs(goal - s.p) < 0.0004) s.p = goal;
    const alive = ambient && ((s.id === "monitor" && s.p < 0.6) || (s.id === "divein" && s.p < 0.45) || (s.id === "agents" && s.p > 0.4));
    if (dirty || sizing || was !== s.p || busy || alive) { const root = s.stage.root.getBoundingClientRect(); s.stage.draw({ p: s.p, now, pt: lang === "pt", still, pointer: { x: pointer.x - root.left, y: pointer.y - root.top, on: still ? 0 : pointer.on * span(s.p, 0.6, 0.7) } }); }
  }
  let flowing = false; for (const it of [...jobs, ...others]) if (Math.abs(it.goal - it.hover) > 0.002) { it.hover = still ? it.goal : clamp(it.hover + Math.sign(it.goal - it.hover) * (dt / 380)); flowing = true; }
  if (flowing) drawFlow();
  if (docked) {
    if (dockTurn < 1) dockTurn = clamp(dockTurn + real / 1250);
    if (dockTurn < 1 || sizing || dirty || busy || ambient) drawDock(now);
    if (!travelling && dockTurn >= 1 && !dock.contains(document.activeElement) && Math.abs(y - anchorY) > vh * 1.1) closeDock();
  }
  if (hero.classList.contains("away") && y > vh) hero.classList.remove("away");
  if (dirty || moved || sizing || docked) drawHeader();
  for (const s of pinned) if (s.p > 0 && s.p < 1) { drawHeader(); break; }
  dirty = false;
}

function setLanguage(next: Lang) {
  lang = next; translate(); last = ""; hints(); closeDock(); heroSetting = settle(hello[lang]);
  const px = perDay(), grows = $(".grows"); if (px > 0.5) grows.textContent = lang === "pt" ? `A menor palavra é o emprego mais novo. Cresce ${px.toFixed(1).replace(".", ",")} pixel por dia.` : `The smallest word is the newest job. It grows ${px.toFixed(1)} pixels a day.`;
  measureAll();
}
$(".lang").onclick = () => { const next = lang === "pt" ? "en" : "pt", url = new URL(location.href); url.searchParams.set("lang", next); history.replaceState(null, "", url); setLanguage(next); };
void Promise.all([document.fonts.load("900 100px Anybody"), document.fonts.ready]).then(() => {
  setDock(0); drawYears(); setLanguage(lang); born = performance.now();
  let wait: ReturnType<typeof setTimeout>; new ResizeObserver(() => { clearTimeout(wait); wait = setTimeout(() => { setDock(ease(dockT)); measureAll(); }, 60); }).observe(document.body);
  addEventListener("resize", () => { setDock(ease(dockT)); measureAll(); });
  requestAnimationFrame(frame);
  if (location.hash && document.getElementById(location.hash.slice(1))) requestAnimationFrame(() => scrollTo({ top: placeOf(location.hash.slice(1), location.hash === "#contact" ? 1 : 0), behavior: "instant" }));
});
