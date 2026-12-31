// One world, one camera, one capybara walking through it as the page scrolls.
import { CircleGeometry, Group, Mesh, PerspectiveCamera, Raycaster, ShaderMaterial, Vector2, Vector3, Plane } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { Capy, makeYuzu, YUZU } from "./capy";
import { light } from "./light";
import { Desk, Fan, Keys, Line, PAINT, Till, type Say, type Target } from "./machines";
import type { Models } from "./models";
import { clamp, toward } from "./script";
import { Stage } from "./stage";
import { AT, stance, support, TREADS, WATER } from "./walk";

export const PLACES = ["top", "anabasis", "divein", "agents", "auction", "monitor", "experience", "open-source", "contact"] as const;
export type Place = (typeof PLACES)[number];
type Eye = { from: [number, number, number]; to: [number, number, number]; fov?: number };
/** see: the corners of what a phone must show whole, between the title and the words. */
type Box = [[number, number, number], [number, number, number]];
type Shot = { x: number; wide: Eye; tall: Eye; see: Box; look?: [number, number] };
// Offsets are from each station.
const SHOTS: Record<Place, Shot> = {
  top: { x: AT.top, wide: { from: [0.5, 1.3, 7.4], to: [-0.5, 1.12, 0] }, tall: { from: [0.95, 1.7, 13.6], to: [0.46, 0.92, 0] }, see: [[-0.75, 0, -0.5], [1.72, 1.75, 1.1]] },
  anabasis: { x: AT.anabasis, wide: { from: [-1.4, 2.2, 13.9], to: [-0.6, 1.66, 0] }, tall: { from: [0.2, 3.2, 23.5], to: [1.02, -0.25, 0] }, see: [[-1.3, 0, 0], [3.9, 2.35, 1.3]], look: [0.1, 0.05] },
  divein: { x: AT.divein, wide: { from: [0.9, 3.1, 13.8], to: [0.4, 1.5, 0] }, tall: { from: [-1.2, 4.4, 24.5], to: [-0.98, 0.05, 0] }, see: [[-4.3, 0, -0.4], [1.75, 1.7, 0.8]], look: [-0.15, -0.1] },
  agents: { x: AT.agents, wide: { from: [-2.3, 4.7, 11.6], to: [-0.75, 1.1, -0.4] }, tall: { from: [0.2, 8.6, 22.6], to: [0.72, -0.6, 0] }, see: [[-1.9, 0, -1.9], [4.4, 1.7, 1.5]], look: [0.05, -0.15] },
  auction: { x: AT.auction, wide: { from: [7.6, 3.5, 12.4], to: [-0.6, 1.65, -0.4] }, tall: { from: [9.6, 5.0, 20.5], to: [-1.0, -0.25, 0] }, see: [[-3.4, 0, -0.6], [1.4, 2, 0.9]] },
  monitor: { x: AT.monitor, wide: { from: [-1.7, 2.4, 17.6], to: [-1.95, 2.0, 0] }, tall: { from: [0.9, 3.8, 28], to: [-0.2, -0.35, 0] }, see: [[-3.7, 0, -0.6], [3.5, 2.55, 1.4]] },
  experience: { x: AT.experience, wide: { from: [-3.6, 3.2, 18], to: [-1.8, 1.95, 0] }, tall: { from: [-2.4, 4.2, 32], to: [0.75, -2.35, 0] }, see: [[-3.05, 0, 0], [4.55, 2.9, 1.05]] },
  "open-source": { x: AT["open-source"], wide: { from: [-3.4, 4.4, 13.6], to: [-1.3, 1.5, 0] }, tall: { from: [-0.8, 6.2, 23], to: [0.5, -0.95, 0] }, see: [[-2.3, 0, 0], [3.4, 1.75, 1.9]] },
  contact: { x: AT.contact, wide: { from: [-1.6, 3.0, 10.4], to: [-1.3, 1.3, 0] }, tall: { from: [-0.6, 4.6, 21], to: [0.05, 0.35, 0] }, see: [[-2.1, 0, -0.6], [2.1, 1.75, 1.6]] },
};
const smooth = (t: number) => t * t * t * (t * (6 * t - 15) + 10);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const AFLOAT = [[-1.55, 0.33], [-1.3, 0.8], [-1.0, 1.24], [-1.62, -0.14], [-1.5, -0.62], [1.63, -0.3], [1.32, -0.72], [1.22, -1.14], [0.92, -1.4]] as const;
type Fruit = { mesh: Group; p: Vector3; v: Vector3; floor: number; r: number; asleep: boolean; float?: number };

export class World {
  stage: Stage; pingo: Capy; till: Till; desk: Desk; keys: Keys; line: Line; fan: Fan;
  /** Where the page is: 2.5 is halfway between the desk and the keyboards. */
  at = 0; walk = 0; private stood: ReturnType<typeof stance> | null = null; private shown = 0; private time = 0; private eye = new Vector3(); private look = new Vector3(); private started = false;
  private here = new Vector3(); private turn = 0; private pointer = new Vector2(0, 0); private seen = 0; private ray = new Raycaster(); private dragging: Target | null = null;
  private crown: Group | null = null; private fruit: Fruit[] = []; private missing = 0; private shade: ReturnType<Stage["pad"]>; private water: ShaderMaterial; private tub = new Group(); private row: Fruit[] = []; attention = 0; lite = false; private nod = 0; private drift = 0; private drop: Fruit | null = null;
  onKnock: () => void = () => {}; onPingo: () => void = () => {};
  private slow = 0; private frames = 0; private still: boolean; tier = 0; tall = false; private canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement, models: Models, say: Say, still: boolean) {
    this.canvas = canvas; this.still = still; this.stage = new Stage(canvas); const { scene } = this.stage, parts = models.parts;
    const phone = matchMedia("(max-width: 700px), (pointer: coarse)").matches;
    this.lite = this.stage.software; this.pingo = new Capy(models.pingo, still ? 26 : this.lite ? 9 : phone ? 12 : 20); scene.add(this.pingo.root); this.shade = this.stage.pad(0.78, 0.26, 0.42, 0.5); this.wear();
    const x = (p: Place) => SHOTS[p].x;
    this.till = new Till(parts, this.stage, say, x("anabasis")); this.desk = new Desk(parts, this.stage, say, x("divein")); this.keys = new Keys(parts, this.stage, say, x("agents")); this.line = new Line(parts, this.stage, say, x("auction")); this.fan = new Fan(parts, this.stage, say, x("monitor"));
    for (const m of this.machines) { m.still = still; scene.add(m.group); }
    // Everything he climbs, drawn from the same list his feet read.
    for (const t of TREADS) { const w = t.x[1] - t.x[0], d = t.z[1] - t.z[0], m = new Mesh(new RoundedBoxGeometry(w - 0.01, t.y, d - 0.01, 3, 0.05), PAINT.bone); m.name = "tread"; m.position.set((t.x[0] + t.x[1]) / 2, t.y / 2, (t.z[0] + t.z[1]) / 2); m.castShadow = m.receiveShadow = !t.hidden; scene.add(m); }
    this.stage.pad(3.76, 1.0, 0.4, 0.5)(AT.experience + 0.75, 0); this.stage.pad(0.75, 1.55, 0.35, 0.45)(AT.experience + 2.75, -2.65); this.stage.pad(0.75, 2.3, 0.35, 0.45)(AT.contact, -4.2);
    // Four smaller things, four yuzus on the floor.
    for (let i = 0; i < 4; i++) { const m = makeYuzu(); m.scale.setScalar(2.1 - i * 0.12); const r = YUZU * m.scale.x * 0.93; const f = { mesh: m, p: new Vector3(x("open-source") - 1.9 + i * 1.05, r, 1.9 - (i % 2) * 0.7), v: new Vector3(), floor: 0, r, asleep: true }; m.rotation.set(0.1 * i, i * 1.7, 0.12 * i); m.position.copy(f.p); scene.add(m); this.row.push(f); this.stage.pad(0.08, -0.08, 0.3, 0.65)(f.p.x, f.p.z); }
    // The bath.
    this.tub.position.x = x("contact"); scene.add(this.tub);
    for (const p of parts.filter((q) => q.name === "bath.tub")) { const m = new Mesh(p.geometry, PAINT[p.finish]); p.at.decompose(m.position, m.quaternion, m.scale); m.name = p.name; m.castShadow = m.receiveShadow = true; this.tub.add(m); }
    this.stage.pad(1.92, -1.92, 0.5, 0.5)(x("contact"), 0);
    this.water = new ShaderMaterial({
      transparent: true, uniforms: { ...light, stir: { value: 0 }, who: { value: new Vector3() } },
      vertexShader: "varying vec3 w;uniform mat4 shadowMatrix;varying vec3 vS;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;vS=(shadowMatrix*p).xyz;gl_Position=projectionMatrix*viewMatrix*p;}",
      fragmentShader: `varying vec3 w,vS;uniform sampler2D shadowMap;uniform float time,stir;uniform vec3 who,sunDir;
        float ring(vec2 p,float k,float s){float d=length(p);return sin(d*k-time*s)*exp(-d*1.1);}
        float h(vec2 p){return ring(p-who.xz,19.,2.6)*(.35+stir)+.22*sin(p.x*5.+time*.9)*sin(p.y*6.-time*.7)+.1*sin(p.x*13.-time*1.3+p.y*9.);}
        void main(){vec2 p=w.xz;float e=.01,a=h(p);vec3 n=normalize(vec3((a-h(p+vec2(e,0.)))*.07/e*.35,1.,(a-h(p+vec2(0.,e)))*.07/e*.35));
        vec3 v=normalize(cameraPosition-w);float f=.03+.97*pow(1.-max(0.,dot(n,v)),5.);float lit=0.;for(int i=0;i<6;i++){float t=float(i)*1.05;lit+=step(vS.z-.002,textureLod(shadowMap,vS.xy+vec2(cos(t),sin(t))*.003,0.).r)/6.;}
        vec3 c=mix(vec3(.035,.13,.105),vec3(.10,.27,.215),clamp(.5+a*.5,0.,1.))*(.45+.75*lit)+f*vec3(.75,.9,.84)*.8;c+=lit*pow(max(0.,dot(n,normalize(v+sunDir))),220.)*vec3(2.2,2.,1.7);
        gl_FragColor=vec4(c,.9);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    });
    const water = new Mesh(new CircleGeometry(1.9, 64).rotateX(-Math.PI / 2), this.water); water.position.y = WATER; this.tub.add(water);
    for (let i = 0; i < 9; i++) { const a = i * 2.4 + 0.5, r = 1.0 + (i % 3) * 0.27, m = makeYuzu(); m.scale.setScalar(0.92 + (i % 4) * 0.07); m.rotation.set(i, i * 2, i * 0.7); scene.add(m); this.fruit.push({ mesh: m, p: new Vector3(x("contact") + Math.cos(a) * r, WATER, Math.sin(a) * r), v: new Vector3(), floor: WATER, r: YUZU * m.scale.x, asleep: false, float: i }); }
    this.resize();
  }
  get machines() { return [this.till, this.desk, this.keys, this.line, this.fan] as const; }
  machine(place: Place) { return ({ anabasis: this.till, divein: this.desk, agents: this.keys, auction: this.line, monitor: this.fan } as Partial<Record<Place, Till | Desk | Keys | Line | Fan>>)[place]; }
  private wear() { this.crown = makeYuzu(); this.crown.position.y = 0.105; this.pingo.crown.add(this.crown); }

  resize() {
    const w = innerWidth, h = this.canvas.clientHeight || innerHeight, cap = this.still ? 2 : [1.75, 1.25, 1, 1][this.tier]!;
    this.tall = w / h < 1; this.fits = []; this.stage.renderer.setPixelRatio(Math.min(devicePixelRatio, cap)); this.stage.renderer.setSize(w, h, false); this.stage.camera.aspect = w / h; this.seen = 0;
  }
  /** Slower machine: fewer pixels first, then a thinner coat. */
  private pace(dt: number) {
    if (this.lite || this.time < 1.5 || dt > 0.4) return; this.slow += dt; this.frames++;
    if (this.frames < 50) return; const mean = this.slow / this.frames; this.slow = this.frames = 0;
    if (mean > 0.0225 && this.tier < 3) { this.tier++; if (this.tier === 3) this.coat(8); this.resize(); }
  }
  coat(layers: number) { const g = this.pingo.shells.geometry as unknown as { instanceCount: number; attributes: { layer: { array: Float32Array; needsUpdate: boolean } } }; const a = g.attributes.layer; layers = Math.min(layers, a.array.length); for (let i = 0; i < layers; i++) a.array[i] = (i + 1) / layers; a.needsUpdate = true; g.instanceCount = layers; }

  private bands: number[][] = []; private fits: Eye[] = []; private scout = new PerspectiveCamera(26, 1, 0.5, 90);
  frameBetween(bands: number[][]) { if (JSON.stringify(bands) !== JSON.stringify(this.bands)) { this.bands = bands; this.fits = []; } }
  private span(to: Vector3, dir: Vector3, far: number, [lo, hi]: Box) {
    const cam = this.scout; cam.position.copy(to).addScaledVector(dir, far); cam.lookAt(to); cam.updateMatrixWorld(); const r = { x0: 9, x1: -9, y0: 9, y1: -9 };
    for (let c = 0; c < 8; c++) { const p = new Vector3(c & 1 ? hi[0] : lo[0], c & 2 ? hi[1] : lo[1], c & 4 ? hi[2] : lo[2]).project(cam); r.x0 = Math.min(r.x0, p.x); r.x1 = Math.max(r.x1, p.x); r.y0 = Math.min(r.y0, p.y); r.y1 = Math.max(r.y1, p.y); } return r;
  }
  /** Beside the words there is a composed shot; a narrower window slides it off them. */
  private desktop(k: number): Eye {
    const have = this.fits[k], shot = SHOTS[PLACES[k]!], band = this.bands[k]; if (have) return have; if (!band) return shot.wide;
    const cam = this.scout, w = innerWidth, to = new Vector3(...shot.wide.to), dir = new Vector3(...shot.wide.from).sub(to), slope = Math.tan((26 * Math.PI) / 360); cam.aspect = this.stage.camera.aspect; cam.updateProjectionMatrix();
    // A window between phone and desktop shapes needs a longer step back.
    let far = dir.length() * Math.max(1, 1.5 / cam.aspect) ** 0.8; dir.normalize(); const left = band[2]! < w * 0.4, edge = ((left ? band[3]! + 46 : band[2]! - 46) / w) * 2 - 1;
    for (let n = 0; n < 14 && k; n++) { const r = this.span(to, dir, far, shot.see), over = left ? edge - r.x0 : r.x1 - edge; if (over < 0.002) break; const m = cam.matrixWorld.elements; to.addScaledVector(new Vector3(m[0], m[1], m[2]), (left ? -over : over) * far * slope * cam.aspect * 0.8); far *= 1 + over * 0.25; }
    const from = to.clone().addScaledVector(dir, far); return (this.fits[k] = { from: from.toArray(), to: to.toArray() });
  }
  /** On a phone the picture gets its own area: step back and shift until what matters fits between title and words. */
  private phone(k: number): Eye {
    const have = this.fits[k], shot = SHOTS[PLACES[k]!], band = this.bands[k]; if (have) return have; if (!band) return shot.tall;
    const cam = this.scout, h = this.canvas.clientHeight, dir = new Vector3(...shot.tall.from).sub(new Vector3(...shot.tall.to)).normalize(), [lo, hi] = shot.see, to = new Vector3(...lo).add(new Vector3(...hi)).multiplyScalar(0.5), slope = Math.tan((26 * Math.PI) / 360);
    const top = 1 - (2 * (band[0]! + 6)) / h, low = Math.min(1 - (2 * (band[1]! - 14)) / h, top - 0.2); let far = 24; cam.aspect = this.stage.camera.aspect; cam.updateProjectionMatrix();
    for (let n = 0; n < 12; n++) {
      const { x0, x1, y0, y1 } = this.span(to, dir, far, shot.see);
      const m = cam.matrixWorld.elements, right = new Vector3(m[0], m[1], m[2]), up = new Vector3(m[4], m[5], m[6]);
      to.addScaledVector(right, ((x0 + x1) / 2) * far * slope * cam.aspect).addScaledVector(up, ((y0 + y1) / 2 - (top + low) / 2) * far * slope); far *= Math.max((x1 - x0) / 1.9, (y1 - y0) / (top - low));
    }
    const from = to.clone().addScaledVector(dir, far); return (this.fits[k] = { from: from.toArray(), to: to.toArray() });
  }
  private frame(at: number) {
    const i = clamp(Math.floor(at), 0, PLACES.length - 1), j = Math.min(i + 1, PLACES.length - 1), t = smooth(clamp((at - i - 0.05) / 0.6)), a = SHOTS[PLACES[i]!], b = SHOTS[PLACES[j]!], e = this.tall ? this.phone(i) : this.desktop(i), f = this.tall ? this.phone(j) : this.desktop(j);
    // Between stations the camera falls back and lets him cross the frame.
    const back = Math.sin(t * Math.PI) * (this.tall ? 0 : 4.2), sway = this.still || this.tall ? 0 : (this.drift - 0.5) * (t === 0 || t === 1 ? 1 : 1 - Math.sin(t * Math.PI));
    const to = new Vector3(lerp(a.x + e.to[0], b.x + f.to[0], t), lerp(e.to[1], f.to[1], t), lerp(e.to[2], f.to[2], t)), from = new Vector3(lerp(a.x + e.from[0], b.x + f.from[0], t) + sway * 0.4, lerp(e.from[1], f.from[1], t) + back * 0.1, lerp(e.from[2], f.from[2], t) + back);
    // On the road the camera keeps him company.
    const company = Math.sin(t * Math.PI) * (this.tall ? 0.92 : 0.5), aside = (stance(this.walk).x + 0.4 - to.x) * company; from.x += aside; to.x += aside; return { from, to };
  }
  // ------------------------------------------------------------ pointer
  point(x: number, y: number) {
    this.pointer.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2); this.seen = 2.6;
    if (this.dragging) { const p = this.touch(this.dragging, true); if (p) this.dragging.drag?.(p); }
  }
  private get targets(): Target[] {
    const out: Target[] = [], near = Math.round(this.shown);
    if (this.crown) out.push({ at: () => this.crown!.getWorldPosition(new Vector3()), r: 0.19, hit: () => this.knock() });
    out.push({ at: () => this.pingo.root.localToWorld(new Vector3(1.05, 1.15, 0)), r: 0.44, hit: () => this.pet() }, { at: () => this.pingo.root.localToWorld(new Vector3(-0.2, 0.75, 0)), r: 0.62, hit: () => this.pet() });
    const m = this.machine(PLACES[clamp(near, 0, PLACES.length - 1)]!); if (m) out.push(...m.targets);
    for (const f of [...this.fruit, ...this.row]) if (Math.abs(f.p.x - this.look.x) < 6) out.push({ at: () => f.p, r: f.r * 1.4, hit: () => this.kick(f) });
    return out;
  }
  private touch(t: Target, loose = false) {
    this.ray.setFromCamera(this.pointer, this.stage.camera); const c = t.at(), o = this.ray.ray, d = o.distanceToPoint(c); if (d > t.r && !loose) return null;
    // Land on the plane through the thing that faces the camera.
    const n = this.stage.camera.getWorldDirection(new Vector3()).negate(); return o.intersectPlane(new Plane().setFromNormalAndCoplanarPoint(n, c), new Vector3());
  }
  over() { return this.targets.some((t) => this.touch(t)); }
  press(x: number, y: number) {
    this.point(x, y); let best: [Target, Vector3, number] | null = null;
    for (const t of this.targets) { const p = this.touch(t); if (!p) continue; const d = p.distanceTo(this.stage.camera.position) + t.r * 2; if (!best || d < best[2]) best = [t, p, d]; }
    if (!best) return false; best[0].hit(best[1]); this.dragging = best[0].drag ? best[0] : null; return true;
  }
  release() { this.dragging = null; }

  pet() { this.nod = 1; this.pingo.blink = 1; this.onPingo(); }
  /** Off it comes. He does not mind. */
  knock(force = 1) {
    if (!this.crown || this.still) return; const m = this.crown, p = m.getWorldPosition(new Vector3()); this.crown = null; this.stage.scene.attach(m); m.scale.setScalar(1);
    const side = this.pointer.x > 0 ? -1 : 1, bath = this.shown > 7.5;
    this.fruit.push({ mesh: m, p, v: new Vector3(side * (0.7 + Math.random() * 0.5) * force, 1.7, bath ? 0.9 : 1.5 + Math.random() * 0.6), floor: 0, r: YUZU, asleep: false }); this.missing = 3.2; this.pingo.nudge(side * 2, 1); this.onKnock();
  }
  private kick(f: Fruit) { f.asleep = false; f.v.add(new Vector3((Math.random() - 0.5) * 1.6, 2.4, -0.7 - Math.random() * 0.5)); this.water.uniforms.stir!.value = 1; }
  /** Make the nth yuzu in the row hop, for the link beside it. */
  hop(i: number) { const f = this.row[i]; if (f && f.p.y < f.r + 0.02) { f.asleep = false; f.v.y = 2.3; } }

  /** Fruit in the bath drifts to where he will not be, before he gets in, and bobs there. */
  private yieldTo(f: Fruit, dt = 9) {
    const x = f.p.x - AT.contact; if (f.float === undefined && Math.hypot(x, f.p.z) < 1.8 && f.p.y < 1.2) f.float = this.fruit.indexOf(f);
    if (f.float === undefined || this.walk < 7.4) return; const [px, pz] = AFLOAT[f.float % AFLOAT.length]!, dx = x - px, dz = f.p.z - pz, d = Math.hypot(dx, dz), free = lerp(4, 0.12, smooth(clamp((this.walk - 7.4) / 0.28)));
    if (d > free) { const k = f.float < 9 ? 1 : 1 - Math.exp(-5 * dt); f.p.x -= dx * (1 - free / d) * k; f.p.z -= dz * (1 - free / d) * k; } f.mesh.position.copy(f.p);
  }
  private roll(f: Fruit, dt: number) {
    if (f.asleep) return; const tub = SHOTS.contact.x;
    for (let left = Math.min(dt, 0.5); left > 0; left -= 1 / 120) {
      const s = 1 / 120, dx = f.p.x - tub, r = Math.hypot(dx, f.p.z), wet = r < 1.86;
      f.v.y -= 9.8 * s;
      if (wet && f.p.y < WATER + f.r) {
        const sunk = clamp((WATER + f.r - f.p.y) / (2 * f.r)); f.v.y += 9.8 * 1.75 * sunk * s; f.v.multiplyScalar(1 - 2.6 * sunk * s); const lim = 1.8 - f.r; if (r > lim) { f.p.x = tub + (dx / r) * lim; f.p.z *= lim / r; f.v.x -= (dx / r) * 0.5 * s; f.v.z -= (f.p.z / r) * 0.5 * s; }
        for (const g of this.fruit) if (g !== f) { const ax = f.p.x - g.p.x, az = f.p.z - g.p.z, ar = Math.hypot(ax, az); if (ar < f.r + g.r && ar > 0.001) { f.v.x += (ax / ar) * 4 * s; f.v.z += (az / ar) * 4 * s; } }
      } else if (f.p.y < f.r * 0.95 + this.under(f)) {
        f.p.y = f.r * 0.95 + this.under(f); if (f.v.y < -0.5) f.v.y *= -0.42; else f.v.y = 0; const k = 1 - 0.85 * s; f.v.x *= k; f.v.z *= k;
      }
      f.p.addScaledVector(f.v, s); f.mesh.rotateOnWorldAxis(new Vector3(0, 0, 1), (-f.v.x / f.r) * s * (wet ? 0.3 : 1)); f.mesh.rotateOnWorldAxis(new Vector3(1, 0, 0), (f.v.z / f.r) * s * (wet ? 0.3 : 1));
      if (!wet && f.v.length() < 0.03 && f.p.y < f.r + this.under(f) + 0.01) { f.asleep = true; break; }
    }
    f.mesh.position.copy(f.p); this.yieldTo(f, dt || 9);
  }
  private under(f: Fruit) { return support(f.p.x, f.p.z); }

  // ------------------------------------------------------------ frame
  /** hold: how far through a station's own scroll we are, 0 to 1. */
  update(dt: number, hold: number) {
    this.time += dt; if (!this.still) this.pace(dt);
    const jump = Math.abs(this.at - this.shown) > 1.6; this.shown = this.still || this.lite || !this.started ? this.at : toward(this.shown, this.at, jump ? 3.2 : 6, dt); this.drift = toward(this.drift, hold, 3, dt);
    // He walks his own path to wherever the page is. If that is far, he is already on his way in.
    if (!this.started || this.still || this.lite) this.walk = this.shown;
    else { if (Math.abs(this.shown - this.walk) > 1) this.walk = this.shown - Math.sign(this.shown - this.walk); this.walk = toward(this.walk, this.shown, 9, dt); if (Math.abs(this.walk - this.shown) < 1e-4) this.walk = this.shown; }
    this.started = true;
    const { from, to } = this.frame(this.shown), cam = this.stage.camera; this.eye.copy(from); this.look.copy(to); cam.position.copy(from); cam.fov = 26; cam.lookAt(to); cam.updateProjectionMatrix(); this.stage.aim(to);
    const step = stance(this.walk), was = this.stood, speed = was && was.leg === step.leg ? Math.abs(step.s - was.s) / Math.max(dt, 1e-3) : 0, pin = this.pingo.root; this.stood = step;
    this.here.set(step.x, step.y, step.z); this.turn = step.face; pin.position.copy(this.here); pin.rotation.set(0, step.face, step.pitch, "YZX");
    this.shade(step.x - Math.cos(step.face) * 0.1, step.z + Math.sin(step.face) * 0.1, step.face, 0.5 * clamp(1 - step.low * 5) * clamp(1 - Math.abs(step.pitch) * 6), step.y);
    this.gaze(dt, SHOTS[PLACES[clamp(Math.round(this.walk), 0, PLACES.length - 1)]!].look);
    const f = this.pingo.fur, windy = this.fan.load * clamp(1 - Math.abs(this.here.x - AT.monitor - 3.7) / 2.2); f.wind.value = this.still ? 0 : windy; f.windDir.value.set(0.82, 0.12, 0.55);
    const bathing = this.shown > 7.8; f.water.value = bathing && Math.hypot(this.here.x - AT.contact, this.here.z) < 1.5 ? WATER - 0.05 : -9; f.wet.value = toward(f.wet.value, 0, 1, dt); this.water.uniforms.who!.value.copy(this.here); this.water.uniforms.stir!.value = toward(this.water.uniforms.stir!.value, this.at > 7.7 && speed > 0.6 ? 1.2 : 0, 1.6, dt);
    this.pingo.update(dt, this.time, speed, step, this.still);

    if (!this.crown && (this.missing -= dt) < 0) {
      // Another one always turns up.
      this.wear(); this.crown!.position.y = 3.2; this.drop = { mesh: this.crown!, p: new Vector3(), v: new Vector3(), floor: 0, r: YUZU, asleep: false };
    }
    if (this.drop && this.crown) { this.drop.v.y -= 9.8 * dt; this.crown.position.y += this.drop.v.y * dt; if (this.crown.position.y < 0.105) { this.crown.position.y = 0.105; if (this.drop.v.y < -1) { this.drop.v.y *= -0.22; this.pingo.nudge(0.6, 1.2); this.pingo.blink = 1; } else this.drop = null; } }
    for (const m of this.machines) { const near = Math.abs(m.group.position.x - to.x) < 13; m.group.visible = near; if (near && !this.still) m.update(dt, this.time); }
    for (const g of [...this.fruit, ...this.row]) { const near = Math.abs(g.p.x - to.x) < 12; g.mesh.visible = near; if (near && !this.still) this.roll(g, dt); else if (this.still) { this.yieldTo(g); g.mesh.position.copy(g.p); if (g.float !== undefined) g.mesh.position.y = WATER + 0.04; } }
    if (this.fruit.length > 15) { const old = this.fruit.splice(9, 1)[0]!; old.mesh.removeFromParent(); }
    this.tub.visible = Math.abs(this.tub.position.x - to.x) < 14; this.stage.draw();
  }
  /** How far he may turn his head here: getting into a bath he watches his step. */
  turnable(yaw: number) { const most = this.walk > 7.6 && this.walk < 8 ? 0.15 : 1.05; return clamp(yaw, -most, most); }
  private gaze(dt: number, look?: [number, number]) {
    this.seen -= dt; this.attention -= dt; this.nod = toward(this.nod, 0, 2.4, dt); const head = this.pingo.root.localToWorld(new Vector3(0.9, 1.2, 0)), w = this.pingo.want; let yaw = look?.[0] ?? 0, pitch = look?.[1] ?? 0;
    if (this.still) { w.yaw = this.shown < 0.5 ? -0.3 : yaw; w.pitch = pitch; this.pingo.gaze = { ...w }; return; }
    if (this.seen > 0 || this.attention > 0) {
      const p = this.attention > 0 ? this.eye.clone() : new Vector3(this.pointer.x, this.pointer.y, 0.5).unproject(this.stage.camera).sub(this.stage.camera.position).normalize().multiplyScalar(this.eye.distanceTo(head) - 2.4).add(this.stage.camera.position);
      const d = p.sub(head), a = Math.atan2(-d.z, d.x) - this.turn; yaw = clamp(Math.atan2(Math.sin(a), Math.cos(a)), -1.05, 1.05); pitch = clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), -0.42, 0.5);
    } else { yaw += Math.sin(this.time * 0.31) * 0.22 + Math.sin(this.time * 0.17 + 2) * 0.15; pitch += Math.sin(this.time * 0.23) * 0.06; }
    // Eyes on the sides of his head: a capybara looks at you with one of them, never square on.
    const lens = Math.atan2(-(this.eye.z - head.z), this.eye.x - head.x), off = Math.atan2(Math.sin(this.turn + yaw - lens), Math.cos(this.turn + yaw - lens)), side = Math.atan2(Math.sin(this.turn - lens), Math.cos(this.turn - lens)) < 0 ? -1 : 1, shy = 0.62;
    if (off * side < shy) yaw = clamp(yaw + (side * shy - off), -1.05, 1.05);
    w.yaw = this.turnable(yaw); w.pitch = pitch - Math.sin(this.nod * Math.PI * 2) * 0.22 * this.nod;
  }
}
