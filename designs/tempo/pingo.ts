// Pingo is a capybara made only of type. His body is whatever he is saying: the words are broken into
// lines and every line is stretched, on the wdth axis, from his rump to his nose.
import { clamp, line, measure, type Rect } from "./type";

type Curve = [number, number][];
// Outline in units of his own length (100). Facing right. Not a drawing: only the limits the lines must fill.
const BACK: Curve = [[0, 34], [1.2, 28], [4, 23], [9, 19.500], [18, 17.500], [38, 16.800], [56, 17], [57.500, 9], [58.500, 2.500], [60, 0.300], [72, 0], [92, 0.900], [97, 2], [99, 5], [100, 9]];
const BELLY: Curve = [[0, 38], [1.2, 48], [4, 55], [9, 58.500], [40, 59], [62, 58.500], [69, 54], [72.500, 46], [74, 38], [75, 34.500], [95, 34], [98.500, 32], [100, 28]];
const LENGTH = 100;
export const HEIGHT = 70;
const at = (c: Curve, x: number) => { for (let i = 1; i < c.length; i++) if (x <= c[i]![0]) { const [a, b] = c[i - 1]!, [d, e] = c[i]!; return b + ((e - b) * (x - a)) / (d - a); } return c[c.length - 1]![1]; };
const TOP = 0, NAPE = 17, BOTTOM = 59, EYE = { x: 77, y: 9 };

export type Pose = { /** 0 to 1 */ breath?: number; blink?: number; ears?: number; chew?: number; pointer?: { x: number; y: number } | null; tone?: string };
const JOIN = "\u2060", join = (w: string[]) => w.join(" ").replaceAll(" " + JOIN, "").replaceAll(JOIN, ""); // a long word may break without a hyphen
type Slot = { x: number; w: number };
type Row = { y: number; h: number; slots: Slot[]; eye?: boolean };

const bodies = new Map<string, Row[]>();
function rowsFor(head: number, body: number): Row[] {
  const key = head + "/" + body, known = bodies.get(key); if (known) return known;
  const rows: Row[] = [];
  const band = (y0: number, y1: number, n: number) => { for (let r = 0; r < n; r++) {
    const h = (y1 - y0) / n, y = y0 + r * h, mid = y + h * 0.5;
    let a = Infinity, b = -Infinity;
    for (let x = 0; x <= LENGTH; x += 0.25) if (at(BACK, x) <= mid && at(BELLY, x) >= mid) { a = Math.min(a, x); b = Math.max(b, x); }
    rows.push({ y, h, slots: [{ x: a, w: b - a }] });
  } };
  band(TOP, NAPE, head); band(NAPE, BOTTOM, body);
  // The line at eye level opens up and lets him look out.
  const row = rows.find((r) => EYE.y < r.y + r.h)!, { x, w } = row.slots[0]!, gap = clamp(row.h * 0.55, 1.7, 3.1);
  row.eye = true; row.slots = [{ x, w: EYE.x - gap - x }, { x: EYE.x + gap, w: x + w - EYE.x - gap }];
  bodies.set(key, rows);
  return rows;
}
// Widths grow in step with height, so every word is measured once, for capitals one unit tall, at five widths of the font.
const STOPS = [50, 75, 100, 125, 150];
const cost = (ratio: number, at: (k: number) => number) => {
  const slim = at(0), wide = at(4);
  if (slim > ratio) return 40 * (slim / ratio - 1) + 4;
  if (wide < ratio) return 25 * (ratio / wide - 1) + 2;
  let k = 1; while (at(k) < ratio) k++;
  const t = (STOPS[k - 1]! + (25 * (ratio - at(k - 1))) / (at(k) - at(k - 1)) - 88) / 50;
  return t * t;
};
type Measured = { words: string[]; lead: number[]; sums: Float64Array[] };
function measured(words: string[]): Measured {
  const lead = words.map((w, i) => (i === 0 ? 0 : w.startsWith(JOIN) ? measure("II", 1, 50) - 2 * measure("I", 1, 50) : measure("I I", 1, 50) - 2 * measure("I", 1, 50)));
  const sums = STOPS.map((wdth) => { const s = new Float64Array(words.length + 1); words.forEach((w, i) => (s[i + 1] = s[i]! + lead[i]! + measure(w.replace(JOIN, ""), 1, wdth))); return s; });
  return { words, lead, sums };
}
/** Break the words over the slots so no line has to be squeezed or stretched past the font. */
function setText({ words, lead, sums }: Measured, slots: (Slot & { h: number })[]) {
  const n = slots.length, m = words.length, best = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(Infinity)), from = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  best[0]![0] = 0;
  for (let s = 0; s < n; s++) { const ratio = slots[s]!.w / slots[s]!.h; for (let i = 0; i < m; i++) if (best[s]![i]! < Infinity)
    for (let j = i + 1; j <= m - (n - s - 1); j++) {
      const at = (k: number) => sums[k]![j]! - sums[k]![i]! - lead[i]!, c = best[s]![i]! + cost(ratio, at);
      if (c < best[s + 1]![j]!) { best[s + 1]![j] = c; from[s + 1]![j] = i; }
      if (at(0) > ratio * 1.7) break;
    } }
  if (best[n]![m] === Infinity) return null;
  const lines: string[] = [];
  for (let s = n, j = m; s > 0; s--) { const i = from[s]![j]!; lines.unshift(join(words.slice(i, j))); j = i; }
  return { cost: best[n]![m]! / n, lines };
}
export type Setting = { rows: Row[]; lines: string[] };
export function settle(text: string): Setting {
  const words = text.toUpperCase().replace("ISRAELARAUJODEOLIVEIRA@GMAIL.COM", `ISRAEL ${JOIN}ARAUJO ${JOIN}DEOLIVEIRA ${JOIN}@GMAIL ${JOIN}.COM`)
    .replace(/[^\p{L}\p{N}.,:;!?$%&@/()+\-–’'"“”\u2060 ]/gu, " ").split(/\s+/).filter(Boolean);
  const text1 = measured(words);
  let win: { score: number; rows: Row[]; lines: string[] } | null = null;
  for (let body = 3; body <= 26; body++) for (let head = 2; head <= 11; head++) {
    const ratio = NAPE / head / ((BOTTOM - NAPE) / body);
    if (ratio < 0.55 || ratio > 1.15) continue;
    const rows = rowsFor(head, body), slots = rows.flatMap((r) => r.slots.map((s) => ({ ...s, h: r.h * 0.9 })));
    if (words.length < slots.length) continue;
    const set = setText(text1, slots);
    if (set) { const score = set.cost + body * 0.02 + (head === 2 ? 0.05 : 0); if (!win || score < win.score) win = { score, rows, lines: set.lines }; }
  }
  if (!win) return settle(text + " " + text); // a very short answer is said twice
  return win;
}

/** The rectangles of the whole animal, `size` px long, with his feet on y = 0 + HEIGHT. */
export function pingo({ rows, lines }: Setting, size: number, pose: Pose = {}): Rect[] {
  const u = size / LENGTH, { breath = 0, blink = 0, ears = 0, chew = 0, pointer, tone } = pose;
  const lift = (x: number) => (x < 62 ? breath * 0.9 : breath * 0.35), back = (x: number) => at(BACK, x) - lift(x);
  const rects: Rect[] = [];
  let l = 0;
  rows.forEach((row) => row.slots.forEach((slot) => {
    const h = row.h * 0.9;
    const near = pointer ? Math.exp(-(((pointer.y / u - row.y - h / 2) / 9) ** 2)) : 0;
    const want = near > 0.05 || chew ? (i: number, x: number) => 1 + (pointer ? near * 1.5 * Math.exp(-(((x - pointer.x / u) / 8) ** 2)) : 0) + (chew && x > 74 ? chew * 0.5 * Math.sin(i * 2.1) : 0) : undefined;
    for (const r of line(lines[l++] ?? "", slot.x, row.y, slot.w, h, { want })) {
      const xc = r.x + r.w / 2, low = !/[\p{L}\p{N}!?$%&@/()]/u.test(r.ch);
      if (!low) { const t = Math.max(row.y - (row.y <= NAPE + 1 ? lift(xc) : 0), Math.min(back(xc), row.y + h * (row.y < 1 ? 0.12 : 0.5))), b = Math.min(row.y + h, Math.max(at(BELLY, xc), row.y + h * 0.72)); r.y = t; r.h = b - t; }
      else r.y = Math.min(r.y, row.y + h * 1.04 - r.h); // no tails on the line below
      rects.push({ ...r, x: r.x * u, y: r.y * u, w: r.w * u, h: r.h * u, tone });
    }
  }));
  const put = (ch: string, x: number, y: number, w: number, h: number, more: Partial<Rect> = {}) => rects.push({ ch, x: x * u, y: y * u, w: w * u, h: h * u, tone, ...more });
  const up = lift(70), row = rows.find((r) => r.eye)!, size0 = Math.min(row.h * 0.62, 3.6), eh = size0 * (1 - blink * 0.8);
  put("•", EYE.x - size0 / 2, row.y + row.h * 0.42 - eh / 2 - up * 0.5, size0, eh);
  // Ears: a D lying on its back is a small round ear, far behind the eye.
  const ear = (x: number, w: number, h: number) => put("D", x + (w - h) / 2, -0.7 - h - up - ears * 1.4 + (h - w) / 2, h, w, { turn: -90 });
  ear(58.8 - ears, 7.2, 4.6); ear(67.4 + ears * 0.4, 5, 3.6);
  put("L", 7, 59.700, 12, 10.300); put("L", 21, 59.700, 9.500, 9); put("L", 49, 59.700, 9.500, 9); put("L", 60.500, 58.700, 12, 11.300);
  return rects;
}
/** Where the yuzu rests on his head, as a fraction of `size`. */
export const PERCH = { x: 0.835, y: -0.002, r: 0.052 };
/** The yuzu is a bullet with an apostrophe for a leaf. */
export function yuzu(x: number, y: number, r: number, turn = 0, tone = "var(--yuzu)", leaf = "var(--leaf)"): Rect[] {
  const a = (turn * Math.PI) / 180, lx = 0.2 * r, ly = -1.42 * r, w = 0.62 * r, h = 0.95 * r;
  return [{ ch: "•", x: x - r, y: y - r, w: 2 * r, h: 2 * r, tone }, { ch: "’", x: x + lx * Math.cos(a) - ly * Math.sin(a) - w / 2, y: y + lx * Math.sin(a) + ly * Math.cos(a) - h / 2, w, h, turn: turn + 24, tone: leaf }];
}
