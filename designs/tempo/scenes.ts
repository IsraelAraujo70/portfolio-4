// Six facts, six behaviours. Every scene owns one pink field (the cost, to scale) and one yuzu (the fix).
import { yuzu } from "./pingo";
import { Ink, clamp, ease, lerpRect, line, measure, mix, span, type Rect } from "./type";

export type Area = { x: number; y: number; w: number; h: number };
export type Moment = { p: number; now: number; pt: boolean; still: boolean; pointer: { x: number; y: number; on: number } };
type Kit = { slot: (name: string) => Area; W: number; H: number; stage: Stage } & Moment;

/** The tallest a line can stand in a width before the letters stop being letters. */
const standing = (text: string, w: number, h: number, slack = 1.18) => Math.min(h, (w / measure(text, 1, 50)) * slack);
const floor = (text: string, a: Area, wght = 900, slack?: number) => { const h = standing(text, a.w, a.h, slack); return line(text, a.x, a.y + a.h - h, a.w, h, { wght }); };
const none = (ch: string, at: Rect): Rect => ({ ...at, ch, w: 0 });
const morph = (a: Rect[], b: Rect[], t: number, lag = 0.25) => b.map((to, i) => lerpRect(a[i] ?? none(to.ch, to), to, ease(clamp(t * (1 + lag) - (lag * i) / b.length))));
const centre = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
/** The reader's pointer makes the letters under it ask for more room. */
const greed = (k: Kit, a: Area) => (k.pointer.on > 0.02 ? (_: number, x: number) => 1 + k.pointer.on * 1.1 * Math.exp(-(((x - k.pointer.x) / (a.w * 0.12)) ** 2)) * Math.exp(-(Math.max(0, Math.abs(k.pointer.y - a.y - a.h / 2) - a.h / 2) / 60)) : undefined);
/** Falls like a thing with weight, then stays where the number needs it. */
function drop(k: Kit, from: number, to: number, target: { x: number; y: number }, r: number, turn: number): Rect[] {
  const t = span(k.p, from, to);
  return t <= 0 ? [] : yuzu(target.x, mix(-3 * r, target.y - (turn === 180 ? r * 0.95 : 0), t * t), r, turn - (1 - t) * 200);
}
const HIT = 0.44, DONE = 0.6;

const scenes: Record<string, (k: Kit) => void> = {
  bid(k) {
    const { p, slot, stage, W, H, pt } = k, a = slot("n0"), b = slot("n1"), grow = span(p, 0, 0.38);
    const [whole, cents] = (21.6 * grow).toFixed(2).split(".") as [string, string], point = pt ? "," : ".";
    let before: Rect[];
    if (a.w > a.h * 1.1) { const h = mix(0.36, 1, grow) * a.h; before = floor(whole + point + cents, { ...a, y: a.y + a.h - h, h }); }
    else { const h = (mix(0.4, 1, grow) * a.h) / 2 - 8, y = a.y + a.h; before = [...floor(whole, { ...a, y: y - 2 * h - 14, h }), ...floor(point + cents, { ...a, y: y - h, h })]; }
    const t = span(p, HIT, DONE), at = b.h < b.w ? b : { ...b, h: standing("0.69", b.w, b.h, 1.35) };
    const after = line("0.69", at.x, b.y + (b.h - at.h) / 2, at.w, at.h, { want: greed(k, b) }), [zero, dot, six, nine] = after as [Rect, Rect, Rect, Rect];
    const all = t > 0 ? morph(before, [none("2", { ...zero, wght: 900 }), zero, dot, six, nine], t) : before;
    const seed = before.find((r) => r.ch === point)!, d = t > 0 ? all[2]! : seed, c = centre(d);
    if (t > 0) all.splice(2, 1);
    const kept = mix(1, 0.69 / 21.6, ease(t));
    stage.cover({ x: 0, y: 0, w: W * kept, h: H }, all, kept < 0.999);
    stage.show(".before", t < 0.35);
    stage.fruit.draw(drop(k, HIT - 0.12, HIT, c, Math.max(d.w, d.h) * 0.62, pt ? 180 : 0));
  },

  anabasis(k) {
    const { p, slot, stage, W, H } = k, a = slot("r1"), b = slot("r2"), split = ease(span(p, 0.06, 0.24)), t = span(p, HIT, DONE), e = ease(t);
    const room = b.y + b.h - a.y, h1 = mix(standing("$40", a.w, room, 1.3), standing("$40", a.w, a.h, 1.3), split);
    const one = line("$40", a.x, a.y, a.w, h1, { want: t >= 1 ? greed(k, a) : undefined });
    const full = line("$40.", a.x, a.y, a.w, h1, { want: t >= 1 ? greed(k, a) : undefined }), dot = full[3]!;
    const first = t > 0 ? morph(one, full.slice(0, 3), t, 0) : one;
    const h2 = standing("$40", b.w, b.h, 1.3) * split * (1 - e), second = h2 > 1 ? line("$40", b.x, mix(b.y + b.h - h2, b.y, e), b.w, h2) : [];
    stage.cover({ x: 0, y: 0, w: W, h: H * mix(1, 0.5, e) }, [...first, ...second], false);
    stage.show(".two", split > 0.75 && e < 0.4);
    const r = Math.max(dot.w, dot.h) * 0.62, land = { x: Math.min(centre(dot).x, W - r - 4), y: dot.y + dot.h - r };
    stage.fruit.draw(drop(k, HIT - 0.1, HIT + 0.03, land, r, 0));
  },

  divein(k) {
    const { p, slot, stage, pt, W, now, still } = k, s = slot("say");
    const spoken = pt ? ["GASTURA,", "NÚMERO DOZE,", "NOTA NOVE E DOIS,", "QUARENTA DÓLARES."] : ["THE ITCH,", "NUMBER TWELVE,", "GRADE NINE TWO,", "FORTY DOLLARS."];
    const written = [pt ? "GASTURA" : "THE ITCH", "12", pt ? "9,2" : "9.2", "$40"], total = spoken.join("").length, voice = still ? total : span(p, 0.02, 0.4) * (total + 2), talking = p > 0.005 && p < 0.42 && !still;
    const step = s.h / 4, all: Rect[] = []; let n = 0, ball: { x: number; y: number } | null = null;
    let last: Rect | undefined;
    spoken.forEach((text, i) => {
      const first = n; n += text.length;
      const loud = (j: number) => clamp((voice - first - j) / 2.2), bump = (j: number) => (talking ? Math.exp(-(((voice - first - j) / 2) ** 2)) : 0);
      // On a narrow page every phrase takes two lines, so the letters stay tall.
      const cut = s.w < s.h * 0.75 ? text.indexOf(" ") : -1, parts = cut > 0 ? [text.slice(0, cut), text.slice(cut + 1)] : [text], tall = step / parts.length, row: Rect[] = [];
      let skip = 0;
      parts.forEach((part, l) => {
        const h = standing(part, s.w, tall * (cut > 0 ? 0.8 : 0.74), 1.25), y = s.y + step * i + tall * (l + 1) - h - tall * 0.04, base = skip; skip += part.length + 1;
        const want = (j: number) => 1 + bump(base + j) * 0.9, hush = line(part, s.x, y, s.w, h, { wght: 100, want });
        const set = line(part, s.x, y, s.w, h, { want }).map((bold, j) => {
          const r = lerpRect(hush[j]!, bold, loud(base + j)), shout = 1 - 0.24 * bump(base + j) * (0.5 + 0.5 * Math.sin(now / 60 + j));
          return { ...r, y: r.y + r.h * (1 - shout), h: r.h * shout };
        });
        const j = Math.floor(voice - first - base);
        if (talking && j >= 0 && j < part.length) { const r = set[j]!; ball = { x: r.x + r.w / 2, y: y - tall * 0.1 - Math.abs(Math.sin((voice % 1) * Math.PI)) * tall * 0.06 }; }
        row.push(...set);
      });
      const f = slot("f" + i), tf = ease(span(p, HIT + i * 0.04, 0.6 + i * 0.04)), word = written[i]!, fh = Math.min(f.h, standing(word, f.w, f.h, 1)), fw = Math.min(f.w, measure(word, fh, 112));
      const goal = line(word, f.x, f.y + f.h - fh, fw, fh);
      row.forEach((r, j) => { const g = Math.floor((j * goal.length) / row.length), keep = Math.floor(((j + 1) * goal.length) / row.length) > g || j === row.length - 1, to = goal[g]!; all.push(lerpRect(r, keep ? to : { ...to, w: 0 }, tf)); });
      last = goal[goal.length - 1];
      stage.wipe(`.fields div:nth-child(${i + 1})`, tf);
    });
    stage.cover(null, all, true);
    const landed = span(p, 0.42, 0.74), r = Math.min(step * 0.1, 26), end = last ? { x: last.x + last.w + r * 1.4, y: last.y + last.h - r } : { x: 0, y: 0 };
    const from = { x: s.x + s.w - r, y: s.y + step * 3.2 };
    if (ball) stage.fruit.draw(yuzu(clamp((ball as { x: number }).x, r, W - r), (ball as { y: number }).y - r * 0.4, r, now / 14));
    else if (p > 0.4 || still) stage.fruit.draw(yuzu(mix(from.x, end.x, ease(landed)), mix(from.y, end.y, ease(landed)) - Math.sin(landed * Math.PI) * step * 0.5, r, (1 - landed) * 300));
    else stage.fruit.draw([]);
    stage.wipe(".copy", still && p < 0.5 ? 0 : span(p, 0.54, 0.7));
  },

  agents(k) {
    const { p, slot, stage, W, H, pt, now, still } = k, a = slot("n1"), y = slot("yours"), its = slot("its");
    const push = ease(span(p, 0.02, 0.2)), t = ease(span(p, HIT, DONE)), lost = 0.31 * push * (1 - t), n = Math.round(100 - lost * 100), edge = a.x, width = W * (1 - lost) - edge * (lost > 0.01 ? 1.7 : 2);
    const text = n + "%", h = standing(text, width, a.h, 1.3), number = line(text, edge, a.y + a.h - h, width, h, { want: greed(k, { ...a, w: width }) });
    const said = (stage.typed || (pt ? "VOCÊ DIGITA" : "YOU’RE TYPING")).toUpperCase(), verbs = pt ? ["ABRE", "CLICA", "CORRIGE", "FECHA"] : ["OPEN", "CLICK", "FIX", "CLOSE"];
    const barge = push * (1 - t), cut = Math.ceil(said.length * 0.6), wedge = width * 0.3 * barge, rest = width - wedge - (barge > 0.02 ? y.h * 0.24 : 0), left = said.slice(0, cut).trimEnd(), right = said.slice(cut);
    const all = [...number];
    if (barge > 0.02 && right) {
      const lw = (rest * measure(left, 1, 100)) / (measure(left, 1, 100) + measure(right, 1, 100)), g = y.h * 0.12;
      all.push(...line(left, edge, y.y, lw, y.h), ...line(verbs[1]!, edge + lw + g, y.y, wedge, y.h, { tone: "var(--pink)" }), ...line(right, edge + lw + wedge + 2 * g, y.y, rest - lw, y.h));
    } else all.push(...line(said, edge, y.y, Math.min(width, measure(said, y.h, 150)), y.h));
    const seat = width / 4, beat = still ? 1 : (now / 1100) % 4, cursor = { x: 0, y: 0 };
    if (t > 0.05) verbs.forEach((v, i) => {
      const near = clamp(1 - Math.min(Math.abs(beat - i - 0.5), 4 - Math.abs(beat - i - 0.5)) * 1.3), hh = its.h * t, w = Math.min(seat - hh * 1.7, measure(v, hh, mix(80, 125, near)));
      all.push(...line(v, edge + i * seat + hh * 1.35, its.y + its.h - hh, w, hh, { wght: mix(200, 850, near) }));
    });
    const i = Math.floor(beat), hop = ease(clamp((beat - i - 0.75) * 4)), wrap = i === 3 ? 1 - hop : 0;
    cursor.x = edge + its.h * 0.5 + seat * (i === 3 ? 3 * wrap : i + hop); cursor.y = its.y + its.h * 0.5 - Math.sin(hop * Math.PI) * its.h * 0.5;
    const r = its.h * 0.44, strike = { x: edge + width * 0.6, y: y.y };
    stage.cover({ x: W * (1 - lost), y: 0, w: W * lost, h: H }, all, true);
    stage.fruit.draw(p < HIT ? drop(k, HIT - 0.12, HIT, strike, r, 0) : yuzu(mix(strike.x, cursor.x, t), mix(strike.y, cursor.y, t), r, (1 - t) * 200));
    stage.wipe(".copy", t); stage.show(".before", push > 0.8 && t < 0.3); stage.show(".shove", t <= 0);
  },

  monitor(k) {
    const { p, slot, stage, W, H, now, still } = k, a = slot("n0"), b = slot("n1"), load = Math.round(mix(52, 114, ease(span(p, 0, 0.3)))), t = span(p, HIT, DONE), e = ease(t);
    const hum = still ? 0 : (1 - t) * span(load, 60, 114), text = load + "%", width = (W * load) / 100 - a.x, h = standing(text, width, a.h, 1.2) * (1 + hum * 0.012 * Math.sin(now / 23));
    const loud = line(text, a.x + hum * 4 * Math.sin(now / 13), a.y + a.h - h + hum * 3 * Math.sin(now / 17), width, h, { want: hum ? (i) => 1 + hum * 0.1 * Math.sin(now / 31 + i * 2.4) : undefined });
    const quiet = line("8–11%", b.x, b.y, b.w, Math.min(b.h, b.w * 0.6), { wght: 100, want: greed(k, b) });
    const one = loud[0]!, two = loud[1] ?? one, three = loud[2] ?? two, pc = loud[loud.length - 1]!;
    const all = t > 0 ? morph([one, none("–", two), two, three, pc], quiet, t, 0.1) : loud, left = mix(0, 0.905, e), right = mix(Math.min(1, load / 100), 1, e);
    stage.cover({ x: W * left, y: 0, w: W * (right - left), h: H }, all, true);
    const last = all[all.length - 1]!, ring = { x: last.x + last.w * 0.235, y: last.y + last.h * 0.255 }, r = Math.min(last.w * 0.15, last.h * 0.17);
    stage.fruit.draw(drop(k, HIT - 0.12, HIT, ring, r, 0));
    stage.show(".before", load > 100 && e < 0.25); stage.wipe(".copy", e);
  },

  moneria(k) {
    const { p, slot, stage, W, H, pt } = k, a = slot("n0"), b = slot("n1"), wait = mix(48, 105, span(p, 0, 0.36)), t = span(p, HIT, DONE), e = ease(t), level = mix(wait / 105, 1.9 / 105, e);
    const text = String(Math.round(wait)), h = standing(text, a.w, Math.max(a.h * (wait / 105) ** 1.1, 90), 1.25), w = Math.min(a.w, measure(text, h, 150));
    const tall = line(text, a.x, a.y + a.h - h, w, h), bh = standing("1.9", b.w, b.h, 1.2), bw = Math.min(b.w, measure("1.9", bh, 150)), squat = line("1.9", b.x, b.y + b.h - bh, bw, bh, { want: greed(k, b) });
    const all = t > 0 ? morph(tall, squat, t, 0.1) : tall, dot = t > 0 ? all[1]! : tall[1]!, c = t > 0 ? centre(dot) : { x: centre(dot).x, y: dot.y + dot.h * 0.5 }, r = Math.max(squat[1]!.w, squat[1]!.h) * 0.62;
    if (t > 0) all.splice(1, 1);
    stage.cover({ x: 0, y: H * (1 - level), w: W, h: H * level }, all, true);
    stage.fruit.draw(drop(k, HIT - 0.12, HIT, c, r, pt ? 180 : 0));
    stage.show(".before", level > 0.985); stage.wipe(".copy", e);
  },

  contact(k) {
    const { p, slot, stage, W, H } = k, m = slot("mail"), fall = span(p, 0, 0.22), swell = ease(span(p, 0.22, 0.7)), r0 = Math.min(W, H) * 0.07, r = mix(r0, Math.hypot(W, H) * 0.62, swell), c = { x: W * 0.72, y: mix(-r0, H * 0.5, fall * fall) };
    c.x = mix(c.x, W / 2, swell);
    stage.fruit.draw(swell > 0 || p <= 0 ? [] : yuzu(c.x, c.y, r0, (1 - fall) * -200));
    stage.sun(p <= 0 ? 0 : fall < 1 ? 0 : r, c.x, c.y);
    const rows = ["ISRAELARAUJO", "DEOLIVEIRA", "@GMAIL.COM"], gap = Math.min(18, m.h * 0.03), each = Math.min((m.h - 2 * gap) / 3, standing(rows[0]!, m.w, m.h, 1.3)), top = m.y + (m.h - 3 * each - 2 * gap) / 2;
    stage.mail(rows.flatMap((text, i) => { const a = { x: 0, y: top - m.y + i * (each + gap), w: m.w, h: each }; return line(text, a.x, a.y, a.w, a.h, { want: greed({ ...k, pointer: { ...k.pointer, x: k.pointer.x - m.x, y: k.pointer.y - m.y } }, a) }); }));
  },
};

export class Stage {
  box: HTMLElement; pink: Area = { x: 0, y: 0, w: 0, h: 0 }; disc = { x: 0, y: 0, r: 0 }; typed = "";
  W = 0; H = 0;
  fruit: Ink;
  private deep: Ink; private on: Ink | null = null; private field: HTMLElement | null; private letters: Ink | null = null;
  private slots = new Map<string, Area>(); private parts = new Map<string, HTMLElement | null>(); private styles = new Map<string, string>();
  constructor(public root: HTMLElement, private id: string) {
    this.box = root.querySelector(".box")!; this.field = root.querySelector(".cover");
    const layer = (name: string, into: Element) => { const el = document.createElement("div"); el.className = "ink " + name; el.setAttribute("aria-hidden", "true"); into.append(el); return new Ink(el); };
    this.deep = layer("deep", this.box); if (this.field) this.on = layer("", this.field); this.fruit = layer("yuzu", this.box);
    const mail = root.querySelector(".mail"); if (mail) this.letters = layer("", mail);
  }
  measure() {
    const b = this.box.getBoundingClientRect(); this.W = b.width; this.H = b.height; this.slots.clear();
    this.box.querySelectorAll<HTMLElement>("[data-slot]").forEach((el) => { const r = el.getBoundingClientRect(); this.slots.set(el.dataset.slot!, { x: r.left - b.left, y: r.top - b.top, w: r.width, h: r.height }); });
  }
  draw(m: Moment) { scenes[this.id]!({ ...m, W: this.W, H: this.H, stage: this, slot: (n) => this.slots.get(n) ?? { x: 0, y: 0, w: 1, h: 1 } }); }
  /** Pink over the ground, and the same letters set twice: dark on the pink, pale off it. */
  cover(pink: Area | null, letters: Rect[], both: boolean) {
    this.deep.draw(both ? letters : []);
    if (!pink || !this.field) return void (this.pink = { x: 0, y: 0, w: 0, h: 0 });
    this.pink = pink; this.on!.draw(pink.w > 0.5 ? letters : []);
    this.style(this.field, "clipPath", `inset(${pink.y.toFixed(1)}px ${Math.max(0, this.W - pink.x - pink.w).toFixed(1)}px ${Math.max(0, this.H - pink.y - pink.h).toFixed(1)}px ${pink.x.toFixed(1)}px)`);
  }
  private part(q: string) { if (!this.parts.has(q)) this.parts.set(q, this.box.querySelector(q)); return this.parts.get(q)!; }
  private style(el: HTMLElement, key: "clipPath" | "visibility", value: string) { const id = key + (el.className || el.parentElement?.className) + [...(el.parentElement?.children ?? [])].indexOf(el); if (this.styles.get(id) !== value) { this.styles.set(id, value); el.style[key] = value; } }
  show(q: string, on: boolean) { const el = this.part(q); if (el) this.style(el, "visibility", on ? "" : "hidden"); }
  wipe(q: string, t: number) { const el = this.part(q); if (el) this.style(el, "clipPath", t >= 1 ? "none" : `inset(-20px ${((1 - t) * 100).toFixed(2)}% -20px 0)`); }
  sun(r: number, x: number, y: number) { this.disc = { x, y, r }; this.style(this.part(".sun")!, "clipPath", r > Math.hypot(this.W, this.H) * 0.6 ? "none" : `circle(${r.toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px)`); }
  mail(r: Rect[]) { this.letters?.draw(r); }
}
