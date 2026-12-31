// Pingo: bones, breath, walk, gaze and a yuzu.
import { Bone, BufferGeometry, CanvasTexture, Color, CylinderGeometry, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, RepeatWrapping, Skeleton, SkinnedMesh, SphereGeometry, Vector3 } from "three";
import { furMaterial, light, strandTexture } from "./light";
import type { Models } from "./models";

const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
type BoneName = "body" | "neck" | "head" | "foreL" | "foreR" | "hindL" | "hindR" | "foreL2" | "foreR2" | "hindL2" | "hindR2" | "earL" | "earR";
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
  private lids: Mesh[] = [];
  private tilt = { x: 0, z: 0, vx: 0, vz: 0 };
  private last = { yaw: 0, x: 0, bob: 0 };

  private bodyY = 0;

  constructor({ geometry, bones }: Models["pingo"], layers: number) {
    const list = bones.map((b) => { const bone = new Bone(); bone.position.set(...b.at); this.bones[b.name as BoneName] = bone; return bone; });
    bones.forEach((b, i) => { if (b.up >= 0) list[b.up]!.add(list[i]!); });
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

    const eye = new MeshPhysicalMaterial({ color: "#0b0705", roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05 });
    const lid = new MeshStandardMaterial({ color: "#3a2013", roughness: 0.85 });
    for (const s of [1, -1]) {
      const at = new Group(); at.position.set(1.082, 1.352, 0.203 * s).sub(headAt); at.rotation.x = -0.22 * s;
      const ball = new Mesh(new SphereGeometry(0.057, 28, 20), eye);
      const cap = new Mesh(new SphereGeometry(0.0615, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), lid);
      at.add(ball, cap); this.lids.push(cap); this.bones.head.add(at);
    }
    this.crown.position.set(0.92, 1.485, 0).sub(headAt); this.bones.head.add(this.crown);
  }

  nudge(x: number, z: number) { this.tilt.vx += x; this.tilt.vz += z; }

  /** speed is in body-heights per second along the ground. */
  update(dt: number, time: number, speed: number, still = false) {
    const b = this.bones, ease = (k: number) => 1 - Math.exp(-k * dt);
    this.pace += (Math.min(1, Math.abs(speed) / 1.1) - this.pace) * ease(7);
    this.phase += Math.min(Math.abs(speed), 4.2) * dt * 5.4 * Math.sign(speed || 1);
    const breath = still ? 0 : Math.sin(time * 1.7), a = this.pace, p = this.phase;
    b.body.scale.set(1, 1 + breath * 0.008, 1 + breath * 0.012);
    const bob = Math.sin(p * 2) * 0.014 * a;
    b.body.position.y = this.bodyY + bob; b.body.rotation.x = Math.sin(p) * 0.022 * a; b.body.rotation.z = Math.sin(p * 2 + 0.6) * 0.012 * a;
    // A capybara's walk: hind foot, then the fore foot on the same side.
    const leg = (upper: Bone, lower: Bone, offset: number, bend: number) => {
      const c = p + offset, lift = Math.max(0, Math.cos(c));
      upper.rotation.z = Math.sin(c) * 0.36 * a; lower.rotation.z = -lift * bend * a;
    };
    leg(b.hindL, b.hindL2, 0, 0.75); leg(b.foreL, b.foreL2, -1.57, 0.95); leg(b.hindR, b.hindR2, Math.PI, 0.75); leg(b.foreR, b.foreR2, Math.PI - 1.57, 0.95);

    this.gaze.yaw += (this.want.yaw - this.gaze.yaw) * ease(3.4); this.gaze.pitch += (this.want.pitch - this.gaze.pitch) * ease(3.4);
    b.neck.rotation.y = this.gaze.yaw * 0.42; b.head.rotation.y = this.gaze.yaw * 0.58;
    b.neck.rotation.z = this.gaze.pitch * 0.35 + breath * 0.006 - bob * 0.8; b.head.rotation.z = this.gaze.pitch * 0.65 - Math.sin(p * 2 + 1) * 0.03 * a;
    b.head.rotation.x = this.gaze.yaw * -0.06;

    if (!still) {
      this.nextBlink -= dt;
      if (this.nextBlink < 0) { this.blink = 1; this.nextBlink = 2.4 + Math.random() * 4.5; if (Math.random() < 0.4) this.flick = 1; }
    }
    this.blink = Math.max(0, this.blink - dt * 5.2); this.flick = Math.max(0, this.flick - dt * 2.6);
    // Half shut is as open as it gets.
    const shut = 0.5 + smooth(0, 0.45, this.blink) * smooth(1, 0.55, this.blink) * 1.15 + this.fur.wind.value * 0.25;
    this.lids.forEach((l, i) => { l.rotation.x = (i ? -1 : 1) * (shut - 0.5) * 1.5; l.rotation.z = 0.15; });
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
