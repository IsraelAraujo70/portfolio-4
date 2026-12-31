// The whole page is set with one primitive: put this glyph, by its ink, exactly in this rectangle.
// The width comes from the font's own wdth axis (50 to 150); only the rounding left over is scaled.
import table from "./ink.json";

export type Rect = { ch: string; x: number; y: number; w: number; h: number; wght?: number; turn?: number; tone?: string };
type Box = [number, number, number, number]; // xMin yMin xMax yMax, in thousandths of an em

const ink = table as Record<string, number[]>;
const BASE = 100, BASELINE = 78; // px: font-size of every glyph, and where line-height 1 puts its baseline
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const span = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
export const ease = (t: number) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2);
export const out = (t: number) => 1 - (1 - t) ** 4;

const known = (ch: string) => (ink[ch] ? ch : ink[ch.toUpperCase()] ? ch.toUpperCase() : "-");
export function boundsOf(ch: string, wdth: number, wght: number): Box {
  const t = ink[known(ch)]!, i = wdth < 100 ? 0 : 1, u = (wdth - 50 - i * 50) / 50, j = wght < 500 ? 0 : 1, v = (wght - 100 - j * 400) / 400;
  const at = (a: number, b: number, k: number) => t[(b * 3 + a) * 4 + k]!;
  return [0, 1, 2, 3].map((k) => mix(mix(at(i, j, k), at(i + 1, j, k), u), mix(at(i, j + 1, k), at(i + 1, j + 1, k), u), v)) as Box;
}
/** Ink width divided by ink height. */
export const aspect = (ch: string, wdth: number, wght: number) => { const b = boundsOf(ch, wdth, wght); return (b[2] - b[0]) / (b[3] - b[1]); };
function wdthFor(ch: string, ratio: number, wght: number) {
  const a = aspect(ch, 50, wght), b = aspect(ch, 100, wght), c = aspect(ch, 150, wght);
  return ratio <= a ? 50 : ratio >= c ? 150 : ratio < b ? 50 + (50 * (ratio - a)) / (b - a) : 100 + (50 * (ratio - b)) / (c - b);
}

export class Glyph {
  el = document.createElement("span");
  private ch = ""; private axes = ""; private matrix = ""; private tone = ""; private hidden = false;
  constructor(parent: Element) { this.el.className = "g"; parent.append(this.el); }
  set(r: Rect | undefined) {
    const off = !r || r.w < 0.4 || r.h < 0.4 || r.ch === " ";
    if (off !== this.hidden) { this.hidden = off; this.el.style.visibility = off ? "hidden" : ""; }
    if (off || !r) return;
    const ch = known(r.ch), wght = Math.round((r.wght ?? 900) / 10) * 10, wdth = Math.round(wdthFor(ch, r.w / r.h, wght));
    const [x0, y0, x1, y1] = boundsOf(ch, wdth, wght), em = BASE / 1000;
    const sx = r.w / ((x1 - x0) * em), sy = r.h / ((y1 - y0) * em);
    const left = -x0 * em * sx, top = -(BASELINE - y1 * em) * sy;
    if (ch !== this.ch) this.el.textContent = this.ch = ch;
    const axes = `"wdth" ${wdth},"wght" ${wght}`;
    if (axes !== this.axes) this.el.style.fontVariationSettings = this.axes = axes;
    const f = (n: number) => n.toFixed(4);
    let m = `translate(${(r.x + left).toFixed(2)}px,${(r.y + top).toFixed(2)}px) scale(${f(sx)},${f(sy)})`;
    if (r.turn) { const cx = r.x + r.w / 2, cy = r.y + r.h / 2; m = `translate(${cx.toFixed(2)}px,${cy.toFixed(2)}px) rotate(${r.turn.toFixed(2)}deg) translate(${(left - r.w / 2).toFixed(2)}px,${(top - r.h / 2).toFixed(2)}px) scale(${f(sx)},${f(sy)})`; }
    if (m !== this.matrix) this.el.style.transform = this.matrix = m;
    const tone = r.tone ?? "";
    if (tone !== this.tone) this.el.style.color = this.tone = tone;
  }
}

/** A pool of glyphs drawn from a list of rectangles. */
export class Ink {
  private pool: Glyph[] = [];
  constructor(public root: Element) {}
  draw(rects: Rect[]) {
    while (this.pool.length < rects.length) this.pool.push(new Glyph(this.root));
    this.pool.forEach((g, i) => g.set(rects[i]));
  }
}

const TIGHT = 0.045, SPACE = 0.26; // gaps, in cap heights
const flat = (ch: string) => ".,-–—•’'\"“”:;=_+^~".includes(ch);
/** How wide a line is at a given wdth, when capitals are `h` tall. */
export function measure(text: string, h: number, wdth: number, wght = 900) {
  let w = 0;
  [...text].forEach((ch, i) => {
    if (ch === " ") return void (w += SPACE * h);
    const b = boundsOf(ch, wdth, wght);
    w += flat(ch) ? ((b[2] - b[0]) / 675) * h : aspect(ch, wdth, wght) * h;
    if (i < text.length - 1 && text[i + 1] !== " ") w += TIGHT * h;
  });
  return w;
}
/** The wdth that makes a line exactly `w` wide, clamped to what the font can do. */
export function solve(text: string, w: number, h: number, wght = 900) {
  let a = 50, b = 150;
  if (measure(text, h, a, wght) >= w) return a;
  if (measure(text, h, b, wght) <= w) return b;
  for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (measure(text, h, m, wght) < w) a = m; else b = m; }
  return (a + b) / 2;
}
type LineOptions = { wght?: number; tone?: string; /** relative appetite of each glyph for width */ want?: (i: number, x: number) => number };
/** Fill the box with a line of text: every capital is as tall as the box, and together they are as wide. */
export function line(text: string, x: number, y: number, w: number, h: number, { wght = 900, tone, want }: LineOptions = {}): Rect[] {
  const wdth = solve(text, w, h, wght), chars = [...text];
  const raw = chars.map((ch) => { if (ch === " ") return SPACE * h; const b = boundsOf(ch, wdth, wght); return flat(ch) ? ((b[2] - b[0]) / 675) * h : aspect(ch, wdth, wght) * h; });
  const gap = (i: number) => (i < chars.length - 1 && chars[i] !== " " && chars[i + 1] !== " " ? TIGHT * h : 0);
  const gaps = chars.reduce((s, _, i) => s + gap(i), 0), inkWidth = raw.reduce((s, v) => s + v, 0);
  let cursor = x; const mids = raw.map((v, i) => { const m = cursor + v / 2; cursor += v + gap(i); return m; });
  const asked = raw.map((v, i) => v * (want ? want(i, mids[i]!) : 1)), k = (w - gaps) / (want ? asked.reduce((s, v) => s + v, 0) : inkWidth);
  cursor = x;
  return chars.map((ch, i) => {
    const gw = Math.max(0, asked[i]! * k), at = cursor; cursor += gw + gap(i);
    if (!flat(ch)) return { ch, x: at, y, w: gw, h, wght, tone };
    const b = boundsOf(ch, wdth, wght), s = h / 675;
    return { ch, x: at, y: y + h - b[3] * s, w: gw, h: (b[3] - b[1]) * s, wght, tone };
  });
}
export const lerpRect = (a: Rect, b: Rect, t: number): Rect => ({ ch: t < 0.5 ? a.ch : b.ch, x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), w: mix(a.w, b.w, t), h: mix(a.h, b.h, t), wght: mix(a.wght ?? 900, b.wght ?? 900, t), turn: mix(a.turn ?? 0, b.turn ?? 0, t), tone: t < 0.5 ? a.tone : b.tone });
