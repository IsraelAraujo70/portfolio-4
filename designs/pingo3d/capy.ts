// Pingo: bones, breath, walk, gaze and a yuzu.
import { Bone, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, RepeatWrapping, Skeleton, SkinnedMesh, SphereGeometry, SRGBColorSpace, TorusGeometry, Vector3 } from "three";
import { furMaterial, light, strandTexture } from "./light";
import type { Models } from "./models";
import { SOLES, PACE, type Stance } from "./walk";

const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
type BoneName = "body" | "neck" | "head" | "foreL" | "foreR" | "hindL" | "hindR" | "foreL2" | "foreR2" | "hindL2" | "hindR2" | "earL" | "earR" | "foreL3" | "foreR3" | "hindL3" | "hindR3";
/** Hip, knee and ankle bone of each leg, in the order walk.ts plants them. */
const LEGS = [["foreL", "foreL2", "foreL3"], ["foreR", "foreR2", "foreR3"], ["hindL", "hindL2", "hindL3"], ["hindR", "hindR2", "hindR3"]] as const, ANKLE = 0.12;
let peel: CanvasTexture | undefined;
function peelTexture() {
  if (peel) return peel;
  const c = document.createElement("canvas"); c.width = 512; c.height = 256;
  const g = c.getContext("2d")!; g.fillStyle = "#999"; g.fillRect(0, 0, 512, 256);
  let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 5200; i++) {
    const x = rnd() * 512, y = rnd() * 256, r = 1.2 + rnd() * 1.8, stretch = 1 / Math.max(0.2, Math.sin((y / 256) * Math.PI));
    g.fillStyle = rnd() > 0.3 ? "rgba(40,40,40,.5)" : "rgba(230,230,230,.45)"; g.beginPath(); g.ellipse(x, y, r * stretch, r, 0, 0, 7); g.fill();
  }
  peel = new CanvasTexture(c); peel.wrapS = RepeatWrapping; return peel;
}
/** Brown iris, wide soft pupil, darkening to the edge: equirectangular, centred on the gaze. */
function iris() {
  const c = document.createElement("canvas"); c.width = 512; c.height = 256; const g = c.getContext("2d")!; g.fillStyle = "#1a0f0a"; g.fillRect(0, 0, 512, 256); g.translate(256, 124);
  const ring = g.createRadialGradient(0, 0, 14, 0, 0, 74); ring.addColorStop(0, "#5e3518"); ring.addColorStop(0.55, "#472610"); ring.addColorStop(0.9, "#22120a"); ring.addColorStop(1, "#1a0f0a"); g.fillStyle = ring; g.beginPath(); g.arc(0, 0, 74, 0, 7); g.fill();
  g.globalAlpha = 0.14; g.strokeStyle = "#b07a42"; for (let i = 0; i < 90; i++) { const a = i * 2.4; g.beginPath(); g.moveTo(Math.cos(a) * 30, Math.sin(a) * 26); g.lineTo(Math.cos(a) * (46 + (i % 7) * 3), Math.sin(a) * (44 + (i % 5) * 4)); g.stroke(); }
  g.globalAlpha = 1; g.filter = "blur(3px)"; g.fillStyle = "#070403"; g.beginPath(); g.ellipse(0, 0, 42, 34, 0, 0, 7); g.fill(); const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t;
}
export const YUZU = 0.135;
let yuzuParts: [BufferGeometry, MeshPhysicalMaterial, BufferGeometry, MeshStandardMaterial] | undefined;
export function makeYuzu() {
  yuzuParts ??= (() => {
    const g = new SphereGeometry(YUZU, 48, 32), p = g.attributes.position!;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) / YUZU, y = p.getY(i) / YUZU, z = p.getZ(i) / YUZU, a = Math.atan2(z, x);
      // Lumpy, a little flat, puckered at the stem: a yuzu, not a tennis ball.
      const r = 1 + 0.018 * Math.sin(a * 5 + y * 3) + 0.014 * Math.sin(a * 3 - y * 7 + 1) - 0.13 * Math.exp(-(1 - y) * 26) - 0.07 * Math.exp(-(1 + y) * 30);
      p.setXYZ(i, x * r * YUZU * 1.04, y * r * YUZU * 0.93, z * r * YUZU * 1.04);
    }
    g.computeVertexNormals();
    return [g, new MeshPhysicalMaterial({ color: "#f7b500", roughness: 0.42, bumpMap: peelTexture(), bumpScale: 1.6, sheen: 0.4, sheenColor: new Color("#ffcf3a"), sheenRoughness: 0.5 }), new CylinderGeometry(0.011, 0.016, 0.03, 8).translate(0, YUZU * 0.9, 0), new MeshStandardMaterial({ color: "#4c5a2a", roughness: 0.8 })];
  })();
  const g = new Group(), body = new Mesh(yuzuParts[0], yuzuParts[1]), stem = new Mesh(yuzuParts[2], yuzuParts[3]);
  body.castShadow = body.receiveShadow = true; g.add(body, stem); return g;
}

export class Capy {
  root = new Group();
  bones = {} as Record<BoneName, Bone>;
  fur = { wind: { value: 0 }, windDir: { value: new Vector3(1, 0, 0) }, wet: { value: 0 }, density: { value: 12.5 }, swell: { value: 1 }, water: { value: -9 }, spread: { value: 1 }, strands: { value: strandTexture() } };
  shells: SkinnedMesh;
  base: SkinnedMesh;
  crown = new Group();
  gaze = { yaw: 0, pitch: 0 };
  want = { yaw: 0, pitch: 0 };
  phase = 0; pace = 0; blink = 0; nextBlink = 2.2; flick = 0;
  private lids: Group[] = [];
  private tilt = { x: 0, z: 0, vx: 0, vz: 0 };
  private last = { yaw: 0, x: 0, bob: 0 };

  private bodyY = 0; private joints: { hip: Vector3; thigh: Vector3; shin: Vector3; reach: Vector3 }[] = []; private inverse = new Matrix4(); private to = new Vector3();

  constructor({ geometry, bones }: Models["pingo"], layers: number) {
    const list = bones.map((b) => { const bone = new Bone(); bone.position.set(...b.at); this.bones[b.name as BoneName] = bone; return bone; });
    bones.forEach((b, i) => { if (b.up >= 0) list[b.up]!.add(list[i]!); });
    // The sculpt ends at the shin. Ankles let a foot stay flat while the leg swings.
    const where = (b: Bone) => { const p = new Vector3(); for (let o: Bone | null = b; o; o = o.parent as Bone | null) p.add(o.position); return p; };
    LEGS.forEach(([hip, knee, ankle], n) => {
      const h = where(this.bones[hip]), k = where(this.bones[knee]), foot = new Bone(), at = new Vector3(n < 2 ? 0.405 : -0.82, ANKLE, SOLES[n]![1]); foot.position.copy(at).sub(k); this.bones[ankle] = foot; this.bones[knee].add(foot); list.push(foot);
      this.joints.push({ hip: h, thigh: k.sub(h), shin: foot.position.clone(), reach: at.clone().sub(h) });
    });
    const at = geometry.attributes.position!, si = geometry.attributes.skinIndex!, sw = geometry.attributes.skinWeight!;
    for (let v = 0; v < at.count; v++) {
      const y = at.getY(v); if (y > 0.18) continue; const f = LEGS.findIndex(([, knee]) => [0, 1, 2, 3].some((c) => sw.getComponent(v, c) > 0.5 && list[si.getComponent(v, c)] === this.bones[knee])); if (f < 0) continue;
      const c = [0, 1, 2, 3].reduce((a, b) => (sw.getComponent(v, a) < sw.getComponent(v, b) ? a : b)), m = [0, 1, 2, 3].reduce((a, b) => (sw.getComponent(v, a) > sw.getComponent(v, b) ? a : b)), w = sw.getComponent(v, m), k = smooth(0.18, 0.1, y);
      si.setComponent(v, c, bones.length + f); sw.setComponent(v, c, w * k); sw.setComponent(v, m, w * (1 - k));
    }
    this.bodyY = bones[0]!.at[1]; this.root.add(this.bones.body); this.root.updateMatrixWorld(true);
    const skeleton = new Skeleton(list), headAt = this.bones.head.getWorldPosition(new Vector3());
    this.base = new SkinnedMesh(geometry, furMaterial(false, this.fur));
    this.base.castShadow = true;
    const g = new InstancedBufferGeometry(); g.index = geometry.index;
    for (const [k, a] of Object.entries(geometry.attributes)) g.setAttribute(k, a);
    g.setAttribute("layer", new InstancedBufferAttribute(new Float32Array(Array.from({ length: layers }, (_, i) => (i + 1) / layers)), 1));
    g.instanceCount = layers;
    this.shells = new SkinnedMesh(g, furMaterial(true, this.fur));
    for (const m of [this.base, this.shells]) { m.frustumCulled = false; this.root.add(m); m.bind(skeleton); }

    // A wet brown eye: iris and pupil turned out and a little ahead, a rim of lid, one point of light.
    const eye = new MeshPhysicalMaterial({ map: iris(), roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 0.22 }), glint = new MeshBasicMaterial({ color: "#fff6e6", toneMapped: false });
    const lid = new MeshStandardMaterial({ color: "#2b1a11", roughness: 0.9, side: DoubleSide }), R = 0.053;
    for (const s of [1, -1]) {
      const at = new Group(); at.position.set(1.08, 1.35, 0.205 * s).sub(headAt); at.rotation.x = -0.12 * s;
      const ball = new Mesh(new SphereGeometry(R, 32, 24), eye), spark = new Mesh(new SphereGeometry(R * 0.15, 12, 8), glint);
      // The map's centre faces forward; aim it out of his cheek.
      ball.rotation.y = -s * 1.36; spark.position.set(0.36, 0.27, 0.89 * s).multiplyScalar(R * 0.985); spark.scale.set(1, 1, 0.5);
      const upper = new Group(), cap = new Mesh(new SphereGeometry(R * 1.09, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), lid), edge = new Mesh(new TorusGeometry(R * 1.075, R * 0.075, 8, 40).rotateX(Math.PI / 2), lid); upper.add(cap, edge);
      const lower = upper.clone(); lower.rotation.x = Math.PI + s * 0.68; lower.rotation.z = 0.06;
      at.add(ball, spark, upper, lower); this.lids.push(upper); this.bones.head.add(at);
    }
    this.crown.position.set(0.92, 1.485, 0).sub(headAt); this.bones.head.add(this.crown);
  }

  nudge(x: number, z: number) { this.tilt.vx += x; this.tilt.vz += z; }

  /** The root is already in place. `step` says where each foot is; the legs reach for it. */
  update(dt: number, time: number, speed: number, step: Stance, still = false) {
    const b = this.bones, ease = (k: number) => 1 - Math.exp(-k * dt);
    this.pace += (Math.min(1, Math.abs(speed) / 1.1) - this.pace) * ease(7);
    const p = this.phase = (step.s / PACE) * Math.PI * 2, breath = still ? 0 : Math.sin(time * 1.7), a = this.pace, bob = Math.sin(p * 2) * 0.01 * a;
    b.body.scale.set(1, 1 + breath * 0.008, 1 + breath * 0.012); b.body.position.y = this.bodyY - step.low + bob; b.body.rotation.x = Math.sin(p) * 0.022 * a; b.body.rotation.z = Math.sin(p * 2 + 0.6) * 0.01 * a;
    this.root.updateMatrixWorld(true); this.inverse.copy(b.body.matrixWorld).invert(); const base = b.body.position, origin = new Vector3(0, this.bodyY, 0).setX(base.x);
    LEGS.forEach(([hip, knee, ankle], n) => {
      // Two bones and a target: the law of cosines, knees forward.
      const j = this.joints[n]!, f = step.feet[n]!, v = this.to.set(f.x, f.y + ANKLE, f.z).applyMatrix4(this.inverse).sub(j.hip).add(origin), side = (q: Vector3) => Math.atan2(q.z, -q.y), lean = side(j.reach) - side(v);
      // A leg at full reach gives a little, as a shoulder does.
      const down = Math.hypot(v.y, v.z), give = Math.min(1.2, Math.max(1, Math.hypot(v.x, down) / (Math.hypot(j.thigh.x, j.thigh.y) + Math.hypot(j.shin.x, j.shin.y) - 0.002))), l1 = Math.hypot(j.thigh.x, j.thigh.y) * give, l2 = Math.hypot(j.shin.x, j.shin.y) * give, d = Math.min(Math.max(Math.hypot(v.x, down), Math.abs(l1 - l2) + 0.01), l1 + l2 - 0.0005), dir = Math.atan2(v.x, down), arc = (o: number, s: number, t: number) => Math.acos(Math.min(1, Math.max(-1, (o * o + s * s - t * t) / (2 * o * s))));
      const thigh = dir + arc(l1, d, l2) - Math.atan2(j.thigh.x, -j.thigh.y), shin = dir - arc(l2, d, l1) - Math.atan2(j.shin.x, -j.shin.y);
      b[knee].position.copy(j.thigh).multiplyScalar(give); b[ankle].position.copy(j.shin).multiplyScalar(give); b[hip].rotation.set(lean, 0, thigh); b[knee].rotation.z = shin - thigh; b[ankle].rotation.z = -shin - this.root.rotation.z - f.lift * 1.6;
    });

    this.gaze.yaw += (this.want.yaw - this.gaze.yaw) * ease(3.4); this.gaze.pitch += (this.want.pitch - this.gaze.pitch) * ease(3.4);
    b.neck.rotation.y = this.gaze.yaw * 0.42; b.head.rotation.y = this.gaze.yaw * 0.58;
    b.neck.rotation.z = this.gaze.pitch * 0.35 + breath * 0.006 - bob * 0.8; b.head.rotation.z = this.gaze.pitch * 0.65 - Math.sin(p * 2 + 1) * 0.03 * a;
    b.head.rotation.x = this.gaze.yaw * -0.06;

    if (!still) {
      this.nextBlink -= dt;
      if (this.nextBlink < 0) { this.blink = 1; this.nextBlink = 2.4 + Math.random() * 4.5; if (Math.random() < 0.4) this.flick = 1; }
    }
    this.blink = Math.max(0, this.blink - dt * 5.2); this.flick = Math.max(0, this.flick - dt * 2.6);
    // Heavy lids, never wide open: calm, but looking.
    const shut = smooth(0, 0.45, this.blink) * smooth(1, 0.55, this.blink) + this.fur.wind.value * 0.22;
    this.lids.forEach((l, i) => { l.rotation.x = (i ? -1 : 1) * (Math.min(shut, 1) * 1.15 - 0.44); l.rotation.z = 0.1; });
    const f = Math.sin(this.flick * 19) * this.flick * 0.4; b.earL.rotation.z = f; b.earR.rotation.z = -f * 0.4;

    // The yuzu is a loose spring sitting on that head.
    const turn = (this.gaze.yaw - this.last.yaw) / Math.max(dt, 1e-3), t = this.tilt; this.last.yaw = this.gaze.yaw;
    for (let left = Math.min(dt, 0.25); left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      t.vx += (-t.x * 70 - t.vx * 3.2 + turn * 0.5 + a * Math.sin(p * 2) * 3) * h; t.vz += (-t.z * 70 - t.vz * 3.2 + a * Math.cos(p * 2) * 3) * h;
      t.x += t.vx * h; t.z += t.vz * h;
    }
    this.crown.rotation.set(t.x * 0.5, 0, t.z * 0.5);
    light.time.value = time;
  }
}
