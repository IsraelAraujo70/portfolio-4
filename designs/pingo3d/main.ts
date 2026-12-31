import Lenis from "lenis";
import { answerFrom, askPingo, prepared, type Answer, type Destination, type Lang } from "../shared/pingo";
import type { Say } from "./machines";
import { loadModels } from "./models";
import { PLACES, World, type Place } from "./world";

const $ = <T extends Element = HTMLElement>(q: string, root: ParentNode = document) => root.querySelector<T>(q)!;
const $$ = <T extends Element = HTMLElement>(q: string, root: ParentNode = document) => [...root.querySelectorAll<T>(q)];
const root = document.documentElement, still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

// ---------------------------------------------------------------- language
let lang: Lang = root.lang.startsWith("pt") ? "pt" : "en";
const english = new Map<Element, { html: string; content: string | null }>();
for (const e of $$("[data-pt],[data-pt-content]")) english.set(e, { html: e.innerHTML, content: e.getAttribute("content") });
const LINES: Record<string, [string, string]> = {
  "till.idle": ["It’s waiting for you to press.", "Está esperando você apertar."], "till.ready": ["Now a bar links the two slots.", "Agora uma barra liga as duas saídas."],
  "till.twice": ["You pressed once. It took $80.", "Você apertou uma vez. Ela levou US$ 80."], "till.once": ["The second coin found the bar down.", "A segunda moeda deu de cara com a barra."],
  "desk.hear": ["“Set all three, turn it right up, then save.”", "“Ajusta os três, gira até o fim e salva.”"], "desk.work": ["Working. Your hands are free.", "Trabalhando. Suas mãos estão livres."],
  "desk.ask": ["Everything is set. Can I save it?", "Tudo ajustado. Posso salvar?"], "desk.saved": ["Saved. Nobody touched anything.", "Salvo. Ninguém encostou em nada."], "desk.left": ["Fine. It’s all still there.", "Tudo bem. Continua tudo ali."],
  "keys.fight": ["Type something. The yellow ball is the focus.", "Digite algo. A bola amarela é o foco."], "keys.both": ["Type something. It won’t notice.", "Digite algo. Ele nem percebe."], "keys.typing": ["Those are your keys.", "Essas teclas são suas."], "keys.lost": ["{n} of your letters went nowhere.", "{n} letras suas não foram a lugar nenhum."],
  "line.one": ["One line for bids and for replies.", "Uma fila só, para lances e respostas."], "line.two": ["Bids have their own door now.", "Agora o lance tem porta própria."], "line.wait": ["{n} replies ahead of you. This is real time.", "{n} respostas na sua frente. É em tempo real."], "line.go": ["Off it goes.", "Lá vai."],
  "line.slow": ["21.60 seconds. Pingo waited too.", "21,60 segundos. O Pingo também esperou."], "line.quick": ["0.69 seconds.", "0,69 segundo."],
  "fan.loud": ["Move the window on the screen. Feel the wind.", "Mexa a janela na tela. Sinta o vento."], "fan.quiet": ["Same window, same motion. No wind.", "Mesma janela, mesmo movimento. Sem vento."],
};
const said = new Map<string, [string, Record<string, string | number>]>();
const say: Say = (key, values = {}) => {
  const who = key.split(".")[0]!, [, old] = said.get(who) ?? ["", {}]; if (said.get(who)?.[0] === key && old.n === values.n) return; said.set(who, [key, values]); speak(who);
  if (who === "desk") $(".ask").hidden = key !== "desk.ask";
};
const speak = (who: string) => { const s = said.get(who), at = $(`[data-say="${who}"]`); if (s && at) at.textContent = LINES[s[0]]![lang === "pt" ? 1 : 0].replace("{n}", String(s[1].n ?? "")); };
const number = (v: number, d: number) => v.toLocaleString(lang === "pt" ? "pt-BR" : "en-US", { minimumFractionDigits: d, maximumFractionDigits: d });

function translate() {
  root.lang = lang === "pt" ? "pt-BR" : "en"; root.classList.remove("translating");
  for (const [e, en] of english) {
    if (e.hasAttribute("data-pt")) { const next = lang === "pt" ? e.getAttribute("data-pt")! : en.html; if (e.innerHTML !== next) e.innerHTML = next; }
    if (e.hasAttribute("data-pt-content")) e.setAttribute("content", lang === "pt" ? e.getAttribute("data-pt-content")! : en.content!);
  }
  const s = $<HTMLAnchorElement>("[data-lang]"), pt = lang === "pt"; s.textContent = pt ? "EN" : "PT"; s.href = `?lang=${pt ? "en" : "pt"}`; s.lang = s.hreflang = pt ? "en" : "pt-BR"; s.setAttribute("aria-label", pt ? "View in English" : "Ver em português");
  for (const who of said.keys()) speak(who);
  if (world) { world.keys.job = pt ? "corrigir o total da linha 40" : "fix the total in row 40"; world.keys.hello = pt ? "oi mãe, tudo bem por aqui" : "hi mum, all fine over here"; }
  clock(lastClock); loadText(lastLoad); reply.textContent = ""; root.classList.remove("speaking"); suggest();
}
$("[data-lang]").addEventListener("click", (e) => {
  e.preventDefault(); lang = lang === "pt" ? "en" : "pt"; try { localStorage.setItem("lang", lang); } catch { /* private window */ }
  const u = new URL(location.href); u.searchParams.set("lang", lang); history.replaceState(null, "", u); const keep = progress(); translate(); measure(); scrollTo({ top: position(keep), behavior: "instant" });
});

// ---------------------------------------------------------------- scroll
const sections = PLACES.map((p) => document.getElementById(p)!); let tops: number[] = [], holds: number[] = [];
const box = (e: Element) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); };
const measure = () => {
  tops = sections.map((s) => s.getBoundingClientRect().top + scrollY); holds = sections.map((s, i) => (i === sections.length - 1 ? 0 : s.clientHeight));
  // What a phone has left for the picture: under the title, over the words.
  world?.frameBetween(sections.map((s) => [box($("h1,h2", s)).bottom, Math.min(...[...$(".copy", s).children].map((c) => c.getBoundingClientRect()).filter((r) => r.height).map((r) => r.top)), $(".copy", s).getBoundingClientRect().left, $(".copy", s).getBoundingClientRect().right]));
};
/** Section index plus how far we are between it and the next. */
function progress() { const y = scrollY; for (let i = sections.length - 1; i >= 0; i--) if (y >= tops[i]!) { const end = tops[i]! + holds[i]!; return y <= end || i === sections.length - 1 ? i : i + clamp((y - end) / (tops[i + 1]! - end)); } return 0; }
const position = (at: number) => { const i = Math.floor(at), end = tops[i]! + holds[i]!; return at === i ? tops[i]! + (i ? holds[i]! * 0.3 : 0) : end + (at - i) * ((tops[i + 1] ?? end) - end); };
/**
 * Words keep their place on the screen and are either there or not: never faded, never sliding under
 * the bar, the menu or a machine. The next title goes up while he is on his way to it;
 * a number waits until its machine has settled.
 */
root.classList.add("staged");
function part(at: number) { const i = Math.floor(at), t = at - i, fact = sections[i + 1]?.querySelector(".number"), title = t < 0.4 ? i : t > (fact ? (PLACES[i + 1] === "auction" ? 0.59 : 0.48) : 0.4) ? i + 1 : -1, [off, on] = innerWidth < innerHeight ? [0.3, 0.73] : [0.07, 0.73], words = t < off! ? i : t > on! ? i + 1 : -1; sections.forEach((s, k) => { s.classList.toggle("titled", k === title); s.classList.toggle("told", k === words); }); }
sections.forEach((s, i) => s.addEventListener("focusin", () => { if (!s.classList.contains("told")) go(PLACES[i]!); }));
const lenis = still ? null : new Lenis({ lerp: 0.11, anchors: false });
function go(place: Place) { const y = position(PLACES.indexOf(place)), far = Math.abs(y - scrollY) / innerHeight; if (lenis) lenis.scrollTo(y, { duration: clamp(0.9 + far * 0.16, 1, 3), easing: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2), force: true }); else scrollTo({ top: y, behavior: "instant" }); }
document.addEventListener("click", (e) => {
  const a = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#"]'); if (!a) return; const place = a.hash.slice(1) as Place; if (!PLACES.includes(place)) return;
  e.preventDefault(); go(place); history.replaceState(null, "", a.hash); const h = $("h1,h2", document.getElementById(place)!); h.tabIndex = -1; h.focus({ preventScroll: true });
});

// ---------------------------------------------------------------- the world
let world: World | null = null; let lastClock = 21.6, lastLoad = 1;
const clock = (s: number) => { lastClock = s; $("[data-clock]").textContent = number(s, 2); };
const loadText = (l: number) => { lastLoad = l; $("[data-load]").textContent = l < 0.02 ? (lang === "pt" ? "8–11%" : "8–11%") : `${Math.round(11 + 103 * l)}%`; };
const machines = () => ({ till: world!.till, desk: world!.desk, keys: world!.keys, line: world!.line, fan: world!.fan });
type Name = keyof ReturnType<typeof machines>;
function fix(name: Name, on: boolean) { $(`[data-fix="${name}"]`)?.setAttribute("aria-checked", String(on)); $(`[data-swap="${name}"]`)?.classList.toggle("fixed", on); if (!world) { if (name === "line") clock(on ? 0.69 : 21.6); if (name === "fan") loadText(on ? 0 : 1); return; } const m = machines()[name]; m.set(on); if (still) { m.settle(); paint(); } }
for (const b of $$("[data-fix]")) b.addEventListener("click", () => fix(b.dataset.fix as Name, b.getAttribute("aria-checked") !== "true"));
const act = (name: Name) => { if (!world) return; const m = machines()[name]; if (still) { m.settle(); paint(); } else m.act(); };
for (const b of $$("[data-act]")) b.addEventListener("click", () => act(b.dataset.act as Name));
$("[data-yes]").addEventListener("click", () => world?.desk.answer?.(true)); $("[data-no]").addEventListener("click", () => world?.desk.answer?.(false));
$$(".small li").forEach((li, i) => { for (const e of ["pointerenter", "focusin"]) li.addEventListener(e, () => world?.hop(i)); });

const paint = () => world?.update(1, 0);
let last = 0, drawn = 0, dwell = 0; const met = new Set<Place>();
/** The first time you arrive, the machine shows you its trick by itself. */
function greet(at: number, dt: number) {
  const i = Math.round(at), place = PLACES[i]!; dwell = Math.abs(at - i) < 0.004 ? dwell + dt : 0; if (dwell < 0.7 || met.has(place)) return; met.add(place);
  if (place === "anabasis") act("till"); if (place === "divein") act("desk"); if (place === "auction") act("line");
}
function frame(now: number) {
  requestAnimationFrame(frame); lenis?.raf(now); if (document.hidden) { last = now; return; } const at = progress(), i = Math.floor(at); part(at);
  const away = at > 0.12, facing = sections[Math.round(at)]!; $(".talk").classList.toggle("flip", away && !facing.classList.contains("right")); root.classList.toggle("home", !away); root.classList.toggle("away", away);
  if (!world) { last = now; return; }
  const dt = Math.min(1, (now - last) / 1000 || 0.016); last = now;
  if (!still) {
    // Without a GPU every frame is dear: draw when something changed, breathe now and then.
    if (world.lite && Math.abs(at - world.at) < 0.001 && now - drawn < (world.machine(PLACES[Math.round(at)]!)?.busy ? 350 : 1500)) { last = now - dt * 1000; return; }
    greet(at, dt); drawn = now; world.at = at; world.update(dt, clamp((scrollY - tops[i]!) / (holds[i]! || 1))); drawn = performance.now();
  } else if (Math.round(at) !== world.at) { world.at = Math.round(at); paint(); }
}
async function start() {
  measure(); root.classList.toggle("home", scrollY < innerHeight * 0.3);
  try {
    const [models] = await Promise.all([loadModels(), document.fonts.load("700 40px Anybody")]);
    world = new World($<HTMLCanvasElement>("#world"), models, say, still); Object.assign(window, { pingo: world }); world.line.onClock = (s) => clock(s); world.fan.onLoad = (l) => { if (Math.abs(l - lastLoad) > 0.004 || (l < 0.02 && lastLoad >= 0.02)) loadText(l); };
    world.onPingo = () => { if (!matchMedia("(pointer: coarse)").matches) input.focus({ preventScroll: true }); };
    translate(); measure(); for (const n of ["till", "keys", "line", "fan"] as const) fix(n, false); if (still) machines().desk.settle();
    world.at = progress(); if (still) world.at = Math.round(world.at); world.update(0.016, 0); world.update(0.016, 0); root.classList.add("ready");
  } catch (e) { console.warn("The page works without its 3D scene.", e); root.classList.add("flat"); }
}
const free = (e: Event) => !(e.target as Element).closest?.("a,button,input,summary,.talk");
addEventListener("pointermove", (e) => { world?.point(e.clientX, e.clientY); if (e.pointerType === "mouse" && world) document.body.style.cursor = free(e) && world.over() ? "pointer" : ""; }, { passive: true });
addEventListener("pointerdown", (e) => { if (!world || !free(e)) return; if (world.press(e.clientX, e.clientY)) { if (e.pointerType === "mouse") e.preventDefault(); if (still) paint(); } });
for (const e of ["pointerup", "pointercancel"]) addEventListener(e, () => world?.release());
addEventListener("keydown", (e) => {
  if (e.key === "Escape") hush(); if (!world || e.ctrlKey || e.metaKey || e.altKey || (e.target as Element).closest?.("input,textarea")) return;
  // Your keys land on the keyboard in the scene while it is in front of you.
  if (Math.round(progress()) === PLACES.indexOf("agents") && e.key.length === 1 && e.key !== " ") { world.keys.type(e.key); if (still) paint(); }
});
let wide = innerWidth; addEventListener("resize", () => { const keep = progress(); world?.resize(); measure(); if (innerWidth !== wide) { wide = innerWidth; scrollTo({ top: position(keep), behavior: "instant" }); } if (still) paint(); });

// ---------------------------------------------------------------- Pingo
const input = $<HTMLInputElement>("[data-pingo-input]"), ghost = $(".ghost"), form = $<HTMLFormElement>(".talk form"), reply = $(".reply");
const WHERE: Record<Destination, Place> = { refund: "anabasis", fix: "anabasis", divein: "divein", agents: "agents", latency: "auction", monitor: "monitor", work: "anabasis", experience: "experience", "open-source": "open-source", contact: "contact" };
let hint = 1, pending: AbortController | null = null, timers: number[] = [];
const lower = (s: string) => (/^(AI|IA)\b/.test(s) ? s : s[0]!.toLowerCase() + s.slice(1));
function suggest() { ghost.textContent = lower(prepared[hint % prepared.length]!.ask[lang === "pt" ? 1 : 0]); input.setAttribute("aria-label", lang === "pt" ? "Pergunte ao Pingo" : "Ask Pingo"); }
setInterval(() => { if (document.activeElement !== input && !input.value && !still) { hint++; suggest(); } }, 4200);
input.addEventListener("input", () => form.classList.toggle("typed", !!input.value));
input.addEventListener("focus", () => { if (world) world.attention = 6; });
const later = (f: () => void, ms: number) => timers.push(window.setTimeout(f, ms));
function hush() { timers.forEach(clearTimeout); timers = []; reply.textContent = ""; root.classList.remove("speaking"); }
/** Subtitles: one word after another, at the pace he would say them. */
function subtitle(text: string) {
  const line = document.createElement("span"), words = text.split(/(\s+)/).map((w) => { const i = document.createElement("i"); i.textContent = w; line.append(i); return i; }); reply.replaceChildren(line); root.classList.add("speaking");
  words.forEach((w, i) => (still ? w.classList.add("said") : later(() => w.classList.add("said"), i * 34)));
}
/** What the machine at the end of the trip should be doing when you get there. */
function show(target: Destination) {
  if (target === "refund") { fix("till", false); act("till"); } if (target === "fix") { fix("till", true); act("till"); } if (target === "divein") act("desk"); if (target === "agents") fix("keys", true);
  if (target === "latency") { fix("line", true); act("line"); } if (target === "monitor") later(() => fix("fan", true), still ? 0 : 1500);
}
function perform(answer: Answer) {
  hush(); subtitle(answer.reply); if (world) world.attention = 1.1;
  const steps = answer.steps.length ? answer.steps : [];
  steps.forEach((s, i) => later(() => { if (s.caption && i) subtitle(s.caption); go(WHERE[s.target]); if (still) show(s.target); else later(() => show(s.target), 2100); }, still ? i * 5000 : 700 + i * 6500));
  later(() => { reply.textContent = ""; root.classList.remove("speaking"); }, Math.max(9000, 4200 + answer.reply.length * 60) + Math.max(0, steps.length - 1) * 6500);
}
form.addEventListener("submit", async (e) => {
  e.preventDefault(); const typed = input.value.trim(), asked = prepared[hint % prepared.length]!; pending?.abort(); const mine = (pending = new AbortController());
  if (world) world.attention = 4; input.value = ""; form.classList.remove("typed"); if (matchMedia("(pointer: coarse)").matches) input.blur();
  if (!typed) { perform(answerFrom(asked, lang)); return; }
  form.setAttribute("aria-busy", "true");
  try { const answer = await askPingo(typed, lang, null, mine.signal); if (!mine.signal.aborted) perform(answer); } catch (error) { if (!mine.signal.aborted) throw error; } finally { if (pending === mine) form.removeAttribute("aria-busy"); }
});

translate(); void start(); requestAnimationFrame(frame);
document.fonts.ready.then(measure); { const watch = new ResizeObserver(() => { measure(); if (still) paint(); }); for (const s of sections) for (const c of $(".copy", s).children) watch.observe(c); }
if (location.hash && PLACES.includes(location.hash.slice(1) as Place)) requestAnimationFrame(() => { measure(); scrollTo({ top: position(PLACES.indexOf(location.hash.slice(1) as Place)), behavior: "instant" }); });
