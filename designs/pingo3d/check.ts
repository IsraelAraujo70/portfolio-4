// Dev only, run by check.mjs. Measures the live scene: is any part of Pingo inside
// anything, are his feet on something, and does anything cover the words?
import { InstancedMesh, Matrix4, Mesh, Vector3, type Bone, type Object3D } from "three";
import { AT, GAIT, POOL, RIM, support, TUB, WELL } from "./walk";
import { PLACES, type World } from "./world";

type P = [number, number, number];
/** Capsules in the resting sculpt's space, each carried by one bone. */
const BODY: [string, string, P, P, number][] = [
  ["torso", "body", [-0.64, 0.8, 0], [0.42, 0.8, 0], 0.45], ["belly", "body", [-0.5, 0.62, 0], [0.3, 0.62, 0], 0.34], ["neck", "neck", [0.5, 0.95, 0], [0.9, 1.14, 0], 0.28], ["head", "head", [0.93, 1.22, 0], [1.4, 1.16, 0], 0.21],
  ...(["L", "R"] as const).flatMap((s): [string, string, P, P, number][] => { const z = s === "L" ? 1 : -1; return [
    [`fore thigh ${s}`, `fore${s}`, [0.41, 0.62, 0.21 * z], [0.4, 0.34, 0.235 * z], 0.13], [`fore shin ${s}`, `fore${s}2`, [0.4, 0.3, 0.235 * z], [0.405, 0.14, 0.235 * z], 0.085], [`fore foot ${s}`, `fore${s}3`, [0.38, 0.06, 0.235 * z], [0.55, 0.05, 0.235 * z], 0.045],
    // Radii from shape.py: the thigh narrows to 0.135 at the knee.
    [`hind thigh ${s}`, `hind${s}`, [-0.68, 0.6, 0.22 * z], [-0.7, 0.5, 0.23 * z], 0.17], [`hind knee ${s}`, `hind${s}`, [-0.71, 0.44, 0.24 * z], [-0.76, 0.31, 0.25 * z], 0.13], [`hind shin ${s}`, `hind${s}2`, [-0.79, 0.26, 0.25 * z], [-0.82, 0.14, 0.25 * z], 0.085], [`hind foot ${s}`, `hind${s}3`, [-0.88, 0.06, 0.25 * z], [-0.6, 0.05, 0.25 * z], 0.045]]; }),
];
const rests = new Map<string, Vector3>();
function rest(world: World, name: string) {
  let p = rests.get(name); if (p) return p; p = new Vector3(); const bones = world.pingo.bones as Record<string, Bone>;
  for (let o: Object3D | null = bones[name]!; o && o !== world.pingo.root; o = o.parent) p.add(o === bones.body ? new Vector3(-0.1, 0.8, 0) : o.position); rests.set(name, p); return p;
}
type Solid = { name: string; box: [Vector3, Vector3]; m: Matrix4; inv: Matrix4; ring?: boolean };
function solids(world: World) {
  const out: Solid[] = [], own = world.pingo.root;
  world.stage.scene.traverseVisible((o) => {
    if (!(o instanceof Mesh) || o.name === "ghost") return; for (let p: Object3D | null = o; p; p = p.parent) if (p === own) return; const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox!; if (g.type === "PlaneGeometry" || g.type === "CircleGeometry") return;
    const add = (m: Matrix4) => out.push({ name: o.name || o.parent?.name || g.type, box: [b.min, b.max], m, inv: m.clone().invert(), ...(o.name === "bath.tub" ? { ring: true } : {}) });
    if (o instanceof InstancedMesh) for (let i = 0; i < o.count; i++) { const m = new Matrix4(); o.getMatrixAt(i, m); add(m.premultiply(o.matrixWorld)); } else add(o.matrixWorld.clone());
  });
  return out;
}
const q = new Vector3(), c = new Vector3();
function gap(s: Solid, p: Vector3) {
  if (s.ring) { const r = Math.hypot(p.x - AT.contact, p.z), wall = Math.hypot(Math.max(WELL - r, r - TUB, 0), Math.max(p.y - RIM, 0)); return r < WELL ? Math.min(wall, p.y - POOL) : wall; }
  q.copy(p).applyMatrix4(s.inv); c.copy(q).clamp(s.box[0], s.box[1]); if (c.equals(q)) return -0.001; return c.applyMatrix4(s.m).distanceTo(p);
}
export type Look = { hits: { part: string; solid: string; deep: number }[]; planted: number; under: number; over: number };
export function look(world: World, list = solids(world)): Look {
  world.stage.scene.updateMatrixWorld(true); const bones = world.pingo.bones as Record<string, Bone>, hits: Look["hits"] = [], near = list.filter((s) => s.ring || new Vector3().setFromMatrixPosition(s.m).distanceTo(world.pingo.root.position) < 9);
  for (const [part, bone, a, b, r] of BODY) {
    const from = rest(world, bone), m = bones[bone]!.matrixWorld, A = new Vector3(...a).sub(from).applyMatrix4(m), B = new Vector3(...b).sub(from).applyMatrix4(m), n = Math.max(1, Math.ceil(A.distanceTo(B) / 0.04));
    for (let i = 0; i <= n; i++) { const p = A.clone().lerp(B, i / n), sink = r - p.y; if (sink > 0.012) hits.push({ part, solid: "floor", deep: sink }); for (const s of near) { const deep = r - gap(s, p); if (deep > 0.012) hits.push({ part, solid: s.name, deep }); } }
  }
  const worst = new Map<string, Look["hits"][0]>(); for (const h of hits) { const k = h.part + h.solid, o = worst.get(k); if (!o || o.deep < h.deep) worst.set(k, h); }
  let planted = 0, under = 0, over = 9;
  for (const [n, x, z] of [["foreL3", 0.43, 0.235], ["foreR3", 0.43, -0.235], ["hindL3", -0.77, 0.25], ["hindR3", -0.77, -0.25]] as const) { const p = new Vector3(x, 0, z).sub(rest(world, n)).applyMatrix4(bones[n]!.matrixWorld), d = p.y - support(p.x, p.z); if (Math.abs(d) < 0.03) planted++; under = Math.min(under, d); over = Math.min(over, d); }
  return { hits: [...worst.values()].map((h) => ({ ...h, deep: +h.deep.toFixed(3) })), planted, under: +under.toFixed(3), over: +over.toFixed(3) };
}
type Bad = { at: string; hits?: Look["hits"]; feet?: string };
/** Stop drawing, keep everything else, and put him at every step of the way with his head in every direction. */
export function survey(world: World, steps = 400) {
  const draw = world.stage.draw; world.stage.draw = () => {}; const bad: Bad[] = []; let seen = 0; const inner = world as unknown as { shown: number };
  for (const fixed of [false, true]) {
    for (const m of world.machines) { m.set(fixed); m.act(); }
    for (let k = 0; k <= steps; k++) {
      const at = (k / steps) * (PLACES.length - 1); world.at = inner.shown = world.walk = at;
      for (const [yaw, pitch] of [[0, 0], [-1.05, -0.4], [1.05, 0.4]] as const) {
        world.pingo.gaze = { yaw: world.turnable(yaw), pitch }; world.pingo.pace = at % 1 ? 1 : 0; world.update(0, 0.5); for (const m of world.machines) if (m.group.visible) m.update(0.11, seen * 0.11); const l = look(world); seen++;
        if (l.hits.length) bad.push({ at: `${at.toFixed(3)} fixed=${fixed} yaw=${yaw}`, hits: l.hits }); if (l.planted < 2 || l.under < -0.025 || (!(at % 1) && l.planted < 4)) bad.push({ at: at.toFixed(3), feet: `planted ${l.planted}, lowest ${l.under}, nearest ${l.over}` });
      }
    }
  }
  world.stage.draw = draw; return { seen, bad };
}
/** Everything he meets while the page really runs, frame by frame, for `seconds`. */
export async function follow(world: World, seconds: number) {
  const draw = world.stage.draw, lite = world.lite; world.stage.draw = () => {}; world.lite = false; const bad: Bad[] = []; let frames = 0; const until = performance.now() + seconds * 1000;
  while (performance.now() < until) { await new Promise((r) => requestAnimationFrame(r)); const l = look(world); frames++; if (l.hits.length) bad.push({ at: world.walk.toFixed(3), hits: l.hits }); if (l.planted < 2 || l.under < -0.025) bad.push({ at: world.walk.toFixed(3), feet: `planted ${l.planted}, lowest ${l.under}` }); }
  world.stage.draw = draw; world.lite = lite; return { frames, bad };
}
/** On-screen rectangles of every solid, in pixels. */
export function outlines(world: World) {
  world.stage.scene.updateMatrixWorld(true); const cam = world.stage.camera, h = document.querySelector("canvas")!.clientHeight, out: { name: string; x0: number; x1: number; y0: number; y1: number }[] = [];
  const add = (name: string, points: Vector3[]) => { const r = { name, x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 }; for (const p of points) { p.project(cam); if (p.z > 1) return; const x = ((p.x + 1) / 2) * innerWidth, y = ((1 - p.y) / 2) * h; r.x0 = Math.min(r.x0, x); r.x1 = Math.max(r.x1, x); r.y0 = Math.min(r.y0, y); r.y1 = Math.max(r.y1, y); } if (r.x1 > 0 && r.x0 < innerWidth) out.push(r); };
  for (const s of solids(world)) add(s.name, [0, 1, 2, 3, 4, 5, 6, 7].map((c) => new Vector3(s.box[c & 1 ? 1 : 0].x, s.box[c & 2 ? 1 : 0].y, s.box[c & 4 ? 1 : 0].z).applyMatrix4(s.m)));
  const bones = world.pingo.bones as Record<string, Bone>; for (const [part, bone, a, b, r] of BODY) { const from = rest(world, bone), m = bones[bone]!.matrixWorld; add(`Pingo ${part}`, [a, b].flatMap((p) => { const w = new Vector3(...p).sub(from).applyMatrix4(m); return [[r, 0], [-r, 0], [0, r], [0, -r]].map(([x, y]) => w.clone().add(new Vector3(x!, y!, 0))); })); }
  return out;
}
const hold = (world: World, at: number) => { world.at = (world as unknown as { shown: number }).shown = world.walk = at; world.pingo.gaze = { yaw: 0, pitch: 0 }; world.pingo.pace = at % 1 ? 1 : 0; world.update(0, 0.5); };
/** Try strides until one takes a whole stretch without touching anything. */
export function tune(world: World, leg: number) {
  const draw = world.stage.draw; world.stage.draw = () => {}; let best = { cost: 1e9, gait: { ...GAIT[leg]! } }, tried = 0; const why = new Set<string>(); const cost = (n: number, cap: number) => { let sum = 0; for (let k = 0; k <= n && sum < cap; k++) { hold(world, leg + k / n); const l = look(world); for (const h of l.hits) sum += 1 + h.deep * 40; if (l.planted < 2) sum += 1; } return sum; };
  hold(world, leg + 0.5);
  search: for (const pace of [0.515, 0.48, 0.55, 0.44, 0.6]) for (const start of Array.from({ length: 16 }, (_, i) => i / 16)) for (const up of [0.05, 0, 0.12, 0.2]) for (const down of [0, -0.05, 0.05, 0.1]) {
    Object.assign(GAIT[leg]!, { pace, start, up, down }); tried++; let c = cost(60, best.cost); if (c < best.cost) c += cost(997, best.cost - c); if (c < best.cost) { best = { cost: c, gait: { ...GAIT[leg]! } }; if (!c) break search; }
  }
  Object.assign(GAIT[leg]!, best.gait); for (let k = 0; k <= 997; k++) { hold(world, leg + k / 997); const l = look(world); for (const h of l.hits) why.add(`${(leg + k / 997).toFixed(3)} ${h.part}×${h.solid} ${h.deep}`); if (l.planted < 2) why.add(`${(leg + k / 997).toFixed(3)} planted ${l.planted}`); } world.stage.draw = draw; return { ...best, tried, why: [...why] };
}
type Rect = { x0: number; x1: number; y0: number; y1: number };
const rect = (r: DOMRect): Rect => ({ x0: r.left, x1: r.right, y0: r.top, y1: r.bottom }), meet = (a: Rect, b: Rect, slack = 2) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > slack && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > slack;
/** Lines of real text, tight to the letters' own box. */
function lines(e: Element, cap = 0) { const r = document.createRange(); r.selectNodeContents(e); return [...r.getClientRects()].filter((q) => q.width > 1 && q.height > 1).map((q) => { const o = rect(q as DOMRect), trim = cap * (o.y1 - o.y0); return { ...o, y0: o.y0 + trim, y1: o.y1 - trim }; }); }
/** What is on screen now: do words run into the bar, the menu, each other or the picture? */
export function reading(world: World) {
  const bad: string[] = [], title = document.querySelector(".titled h1, .titled h2"), copy = document.querySelector(".told .copy"), bar = rect(document.querySelector(".talk form")!.getBoundingClientRect()), menu = [...document.querySelectorAll("header a")].filter((a) => getComputedStyle(a).display !== "none" && getComputedStyle(a).opacity !== "0").flatMap((a) => lines(a)), things = outlines(world), phone = innerWidth < innerHeight;
  // The font's line box is taller than its letters; a sixth off each end is still outside the ink.
  const visible = title ? [...title.querySelectorAll("output, small")].length ? [...title.querySelectorAll("output, small")] : [title] : [], head = visible.flatMap((e) => lines(e, 0.12)).filter((r) => r.x1 - r.x0 > 3), number = title?.matches(".number") ? lines(title.querySelector("output")!, 0.12) : [];
  const words = copy && !document.documentElement.classList.contains("speaking") ? [...copy.children].filter((c) => (c as HTMLElement).offsetHeight).flatMap((c) => (c.matches(".play") ? [...c.children].map((b) => rect(b.getBoundingClientRect())) : c.matches(".foot") ? [...c.querySelectorAll("summary, .links a, details[open] p")].flatMap((e) => lines(e)) : lines(c))) : [];
  for (const [what, rs] of [["title", head], ["words", words]] as const) for (const r of rs) { if (meet(r, bar)) bad.push(`${what} under the bar`); if (menu.some((m) => meet(r, m))) bad.push(`${what} over the menu`); if (r.x0 < 0 || r.x1 > innerWidth + 1 || r.y0 < 0 || r.y1 > innerHeight) bad.push(`${what} off screen`); }
  for (const w of words) if (head.some((h) => meet(w, h))) bad.push("words over the title");
  for (const t of things) { const him = t.name.startsWith("Pingo"); for (const r of number) if (!him && meet(r, t)) bad.push(`${t.name} hides the number`); for (const r of words) if (meet(r, t, 5)) bad.push(`${t.name} behind the words`); if (phone && !him) for (const r of head) if (meet(r, t, 5)) bad.push(`${t.name} over the title`); }
  for (const e of [title, copy, ...(copy?.children ?? [])]) if (e && +getComputedStyle(e).opacity < 1 && !document.documentElement.classList.contains("speaking")) bad.push("faded words");
  return { title: !!title || things.some((t) => Math.min(t.x1, innerWidth) - Math.max(t.x0, 0) > innerWidth * 0.12), words: !!copy, bad: [...new Set(bad)] };
}
