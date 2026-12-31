// Where Pingo walks, and where each foot lands. His whole journey is a function
// of one number (2.5 is halfway from the desk to the keyboards), so scrolling
// back rewinds it, and check.ts can look at every step of it.
import { CatmullRomCurve3, Vector3 } from "three";
import { clamp } from "./script";

export const AT = { top: 0, anabasis: 14, divein: 28, agents: 42, auction: 57, monitor: 74, experience: 88, "open-source": 103, contact: 116 };
export const RISE = 0.24, WATER = 0.92, POOL = 0.28, RIM = 1, TUB = 2.06, WELL = 1.86;
/** Everything he can stand on besides the floor: x and z from and to, and how high. */
export type Tread = { x: [number, number]; z: [number, number]; y: number; hidden?: boolean };
const E = AT.experience, C = AT.contact;
export const TREADS: Tread[] = [
  // Five jobs, five steps up, and a way down round the back.
  ...[0, 1, 2, 3].map((i): Tread => ({ x: [E - 3.01 + i * 1.03, E - 1.98 + i * 1.03], z: [-1.05, 1.05], y: RISE * (i + 1) })),
  { x: [E + 1.11, E + 4.5], z: [-1.05, 1.05], y: RISE * 5 },
  ...[0, 1, 2, 3].map((i): Tread => ({ x: [E + 1.95, E + 3.55], z: [-1.85 - i * 0.8, -1.05 - i * 0.8], y: RISE * (4 - i) })),
  // Up to the rim of the bath from behind, and one step down inside it.
  ...[0, 1, 2, 3].map((i): Tread => ({ x: [C - 0.8, C + 0.8], z: [-6.55 + i * 1.03, i === 3 ? -1.9 : -5.52 + i * 1.03], y: 0.25 * (i + 1) })),
  { x: [C - 0.36, C + 0.7], z: [-1.9, -1.08], y: 0.64, hidden: true },
];
export function support(x: number, z: number) {
  let y = 0; const r = Math.hypot(x - C, z); if (r < WELL) y = POOL; else if (r < TUB) y = RIM;
  for (const t of TREADS) if (x > t.x[0] && x < t.x[1] && z > t.z[0] && z < t.z[1]) y = Math.max(y, t.y);
  return y;
}

// `face` 0 looks right, -90 looks out at the visitor. `via` turns him past an angle, away from what is close.
type Rest = { x: number; z: number; face: number; low?: number };
export const RESTS: Rest[] = [
  { x: 0.3, z: 0, face: -40 }, { x: AT.anabasis + 3.05, z: 0.75, face: -150 }, { x: AT.divein - 3.5, z: 0.35, face: -14 }, { x: AT.agents + 3.75, z: -0.2, face: -152 },
  { x: AT.auction - 8.3, z: -0.46, face: -2 }, { x: AT.monitor + 3.5, z: 1.55, face: -160 }, { x: E + 2.75, z: 0, face: -44 }, { x: AT["open-source"] + 2.7, z: -0.4, face: -146 }, { x: C - 0.12, z: 0.12, face: -48, low: 0.15 },
];
const WAY: [number, number][][] = [
  [[3, 1.6], [7, 3.3], [13, 3.5], [16.6, 3.4], [18.9, 2.3], [18.7, 0.7], [17.8, 0.45]],
  [[18.6, 1.3], [20.4, 1.7], [22.4, 1]],
  [[25.4, 1.5], [26.6, 3], [29.5, 3.5], [38, 3.9], [44, 3.9], [47.4, 2.9], [48, 0.8], [47, -0.7]],
  [[46.6, -0.25], [47.6, -0.46]],
  [[49.6, 0.6], [50.7, 2.3], [53, 3.1], [60, 3.3], [70, 3.4], [77, 3.7], [80.3, 2.9], [80.4, 1.3], [79, 1.05]],
  [[79, 1.7], [81.2, 1.1], [83.6, 0], [85.2, 0], [87, 0], [89, 0]],
  [[E + 2.75, -1.2], [E + 2.75, -2.8], [E + 2.75, -4.4], [E + 3.1, -6], [E + 5, -6.6], [E + 9, -4.4], [E + 13, -2.6], [E + 15.6, -1.4]],
  [[C - 8.4, -1], [C - 5.6, -4.2], [C - 3.6, -8.6], [C - 1.2, -9.2], [C, -8], [C, -6.6], [C, -4.6], [C, -2.2], [C, -0.9]],
];
export const PACE = 0.515;
/** How he takes each stretch: stride, which foot starts, and how much he sinks going up and down. Found by check.mjs --tune. */
export const GAIT = WAY.map(() => ({ pace: PACE, start: 0, up: 0.05, down: 0 }));
Object.assign(GAIT[5]!, { start: 0.125, up: 0 }); Object.assign(GAIT[6]!, { start: 0.125, down: 0.05 }); Object.assign(GAIT[7]!, { start: 0.1875, down: -0.05 });
const TURN = 0.13, DUTY = 0.62;
const legs = WAY.map((way, i) => {
  const a = RESTS[i]!, b = RESTS[i + 1]!, curve = new CatmullRomCurve3([a, ...way.map(([x, z]) => ({ x, z })), b].map((p) => new Vector3(p.x, 0, p.z)), false, "centripetal"); curve.arcLengthDivisions = 600;
  return { curve, length: curve.getLength() };
});
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), D = Math.PI / 180, soft = (t: number) => t * t * (3 - 2 * t);
type Spot = { x: number; z: number; face: number };
function along(i: number, s: number): Spot {
  const { curve, length } = legs[i]!, u = clamp(s / length), p = curve.getPointAt(u), t = curve.getTangentAt(u); return { x: p.x, z: p.z, face: Math.atan2(-t.z, t.x) };
}
/** Body on the ground plan, before height. */
function plan(at: number) {
  const i = clamp(Math.floor(at), 0, legs.length - 1), t = clamp(at - i), leg = legs[i]!, a = RESTS[i]!, b = RESTS[i + 1]!;
  if (t < TURN) { const go = along(i, 0), k = soft(t / TURN), d = turn(a.face * D, go.face); return { i, s: 0, x: a.x, z: a.z, face: a.face * D + d * k, spin: d * k, spun: Math.sin(k * Math.PI), low: (a.low ?? 0) * (1 - k) }; }
  if (t > 1 - TURN) { const go = along(i, leg.length), k = soft((t - 1 + TURN) / TURN), d = turn(go.face, b.face * D); return { i, s: leg.length, x: b.x, z: b.z, face: go.face + d * k, spin: d * k, spun: Math.sin(k * Math.PI), low: (b.low ?? 0) * k }; }
  const s = leg.length * soft((t - TURN) / (1 - 2 * TURN)), p = along(i, s); return { i, s, ...p, spin: 0, spun: 0, low: 0 };
}
/** The short way round, unless that would swing his nose at the machine behind him: then past the visitor. */
function turn(from: number, to: number) { const d = wrap(to - from); return Math.abs(d) > 1.9 && Math.sin(from + d / 2) > 0 ? d - Math.sign(d) * Math.PI * 2 : d; }

// Left fore, right fore, left hind, right hind: where each sole rests, and its place in the walk.
export const SOLES = [[0.43, 0.235, 0.25], [0.43, -0.235, 0.75], [-0.77, 0.25, 0], [-0.77, -0.25, 0.5]] as const;
const HEEL = [0.12, 0.12, 0.19, 0.19], TOE = [0.21, 0.21, 0.27, 0.27];
export type Foot = { x: number; y: number; z: number; ground: number; lift: number };
function sole(p: Spot, n: number): Foot {
  const [fx, side] = SOLES[n]!, c = Math.cos(p.face), s = Math.sin(p.face);
  // z grows toward the visitor, his left is +z when he walks right.
  let x = p.x + c * fx + s * side, z = p.z - s * fx + c * side;
  // Never across an edge: shuffle to the nearest place the whole foot fits.
  const flat = (d: number) => { const y = support(x + c * d, z - s * d); return [-HEEL[n]!, 0.08, TOE[n]!].every((o) => support(x + c * (d + o), z - s * (d + o)) === y); };
  let d = 0; for (let k = 0; k <= 9 && !flat(d); k++) d = (k % 2 ? 1 : -1) * Math.ceil((k + 1) / 2) * 0.07;
  x += c * d; z -= s * d; const y = support(x, z); return { x, y, z, ground: y, lift: 0 };
}
export type Stance = { x: number; y: number; z: number; face: number; pitch: number; low: number; feet: Foot[]; s: number; leg: number };
export function stance(at: number): Stance {
  const p = plan(at), { length } = legs[p.i]!, gait = GAIT[p.i]!, STRIDE = length / Math.round(length / gait.pace), near = soft(clamp(Math.min(p.s, length - p.s) / 0.3)), feet = SOLES.map(([, , first], n) => {
    const beat = first + gait.start;
    const home = sole(p, n);
    if (p.spun) { const up = Math.max(0, Math.sin((p.spin * 5 + beat * 2) * Math.PI)) * 0.05 * p.spun; home.lift = up; home.y += up; return home; }
    if (!near) return home;
    // Planted while the body passes over it, then carried to the next print.
    const u = p.s / STRIDE - beat, k = Math.floor(u), f = u - k, print = (v: number) => sole(along(p.i, clamp((v + DUTY / 2 + beat) * STRIDE, 0, length)), n), a = print(k);
    if (f > DUTY) {
      // Up: clear the edge first, then go over it. Down: over first, then drop.
      const b = print(k + 1), q = (f - DUTY) / (1 - DUTY), rise = b.y - a.y, step = Math.abs(rise) > 0.02, e = soft(clamp(!step ? q : rise > 0 ? (q - 0.3) / 0.7 : q / 0.7)), climb = soft(clamp(rise > 0 ? q / 0.34 : (q - 0.66) / 0.34)); a.x += (b.x - a.x) * e; a.z += (b.z - a.z) * e; a.lift = Math.sin(q * Math.PI) * 0.075; a.ground += rise * e; a.y += rise * climb + a.lift;
    }
    for (const key of ["x", "z", "y", "ground", "lift"] as const) a[key] = home[key] + (a[key] - home[key]) * near; return a;
  });
  const fore = (feet[0]!.ground + feet[1]!.ground) / 2, hind = (feet[2]!.ground + feet[3]!.ground) / 2, slope = fore - hind;
  return { x: p.x, z: p.z, face: p.face, y: hind + slope * (0.77 / 1.2), pitch: Math.atan2(slope, 1.2), low: p.low + 0.012 + 0.03 * near + (slope > 0 ? slope * gait.up : -slope * gait.down), feet, s: p.s, leg: p.i };
}
