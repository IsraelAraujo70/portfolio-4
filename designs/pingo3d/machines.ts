// Five set pieces. Each one shows the fault first, then what fixing it looks like.
import { CanvasTexture, Color, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3 } from "three";
import type { Finish, Part } from "./models";
import type { Stage } from "./stage";
import { clamp, ease, move, Player, toward, wait, type Beat } from "./script";

export const PAINT: Record<Finish, MeshStandardMaterial> = {
  bone: new MeshPhysicalMaterial({ color: new Color(0.7, 0.665, 0.58), roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.35 }),
  ink: new MeshStandardMaterial({ color: new Color(0.016, 0.026, 0.024), roughness: 0.48, side: DoubleSide }),
  yuzu: new MeshPhysicalMaterial({ color: new Color(0.92, 0.44, 0.003), roughness: 0.34, clearcoat: 0.3, clearcoatRoughness: 0.3 }),
  steel: new MeshStandardMaterial({ color: new Color(0.62, 0.63, 0.61), roughness: 0.27, metalness: 1 }),
  green: new MeshStandardMaterial({ color: new Color(0.075, 0.155, 0.128), roughness: 0.5 }),
};
export type Target = { at: () => Vector3; r: number; hit: (p: Vector3) => void; drag?: (p: Vector3) => void };
export type Say = (key: string, values?: Record<string, string | number>) => void;

const solid = (part: Part) => { const m = new Mesh(part.geometry, PAINT[part.finish]); m.castShadow = m.receiveShadow = true; part.at.decompose(m.position, m.quaternion, m.scale); m.name = part.name; return m; };

/** Text on a machine: a canvas with the page's own typeface. */
class Label {
  mesh: Mesh; private c = document.createElement("canvas"); private t: CanvasTexture; private last = "";
  private ink: string; private size: number; private align: CanvasTextAlign;
  constructor(w: number, h: number, ink = "#f7b500", size = 0.62, align: CanvasTextAlign = "center") {
    this.ink = ink; this.size = size; this.align = align;
    this.c.width = 512; this.c.height = Math.round((512 * h) / w); this.t = new CanvasTexture(this.c); this.t.colorSpace = SRGBColorSpace; this.t.anisotropy = 4;
    this.mesh = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ map: this.t, transparent: true, toneMapped: false }));
  }
  write(text: string) {
    if (text === this.last) return; this.last = text;
    const g = this.c.getContext("2d")!, { width: w, height: h } = this.c, size = h * this.size, pad = h * 0.16; g.clearRect(0, 0, w, h); g.fillStyle = this.ink; g.font = `700 ${size}px Anybody, sans-serif`; g.textAlign = this.align; g.textBaseline = "middle";
    let shown = text; while (this.align === "left" && shown && g.measureText(shown).width > w - pad * 2) shown = shown.slice(1);
    g.fillText(shown, this.align === "left" ? pad : w / 2, h * 0.53); this.t.needsUpdate = true;
  }
}

abstract class Machine {
  group = new Group(); fixed = false; targets: Target[] = []; protected player = new Player(); still = false;
  protected parts: Part[]; protected stage: Stage; protected say: Say;
  constructor(parts: Part[], stage: Stage, say: Say) { this.parts = parts; this.stage = stage; this.say = say; }
  protected find(name: string) { const p = this.parts.find((q) => q.name === name); if (!p) throw new Error(`no part ${name}`); return p; }
  protected add(name: string, to: Object3D = this.group) { const m = solid(this.find(name)); to.add(m); return m; }
  protected all(name: string, to: Object3D = this.group) { return this.parts.filter((p) => p.name === name).map((p) => { const m = solid(p); to.add(m); return m; }); }
  protected world(o: Object3D) { return () => o.getWorldPosition(new Vector3()); }
  protected pad(x: number, z: number, hx: number, hz: number, turn = 0, spread = 0.45, strength = 0.55) { this.stage.pad(hx, hz, spread, strength)(this.group.position.x + x, this.group.position.z + z, turn); }
  get busy() { return this.player.busy; }
  abstract act(): void;
  set(fixed: boolean) { this.fixed = fixed; }
  update(dt: number, _time: number) { this.player.tick(dt); }
  /** Jump to where the story ends, for visitors who asked for no motion. */
  settle() { this.act(); for (let i = 0; i < 400; i++) this.update(0.05, 10 + i * 0.05); }
}

// ---------------------------------------------------------------- the till
const R = 0.285, UP = new Vector3(0, 1, 0);
class Coin {
  mesh: Mesh; busy = false; private x = 0; private z = 0; private h = 0; private v = 0; private lean = 0; private roll = 0; private flat = 0; private phi = 0; private bend = 1; age = 0;
  private axis = new Vector3(); private q = new Quaternion(); private spin = new Quaternion();
  constructor(part: Part) { this.mesh = solid(part); this.mesh.visible = false; }
  launch(x: number, bend: number, v: number) { Object.assign(this, { x, z: 0.42, h: bend * 0.05, v, lean: 0.02, roll: 0, flat: 0, phi: 0, bend, busy: true, age: 0 }); this.mesh.visible = true; this.place(); }
  hold(x: number, z: number, roll: number) { this.x = x; this.z = z; this.h = 0; this.lean = 0; this.roll = roll; this.flat = 0; this.mesh.visible = true; this.place(); }
  tick(dt: number) {
    this.age += dt;
    for (let left = Math.min(dt, 1.5); left > 0 && this.busy; left -= 1 / 120) {
      const s = 1 / 120;
      if (!this.flat) {
        // Rolling on edge. As it slows it leans, and leaning turns it.
        this.v = Math.max(0.12, this.v - 0.62 * s); this.lean += (0.05 + 0.42 * this.lean / this.v) * s;
        this.h += (this.bend * 0.62 * Math.tan(this.lean) / this.v) * 2.1 * s; this.x += Math.sin(this.h) * this.v * s; this.z += Math.cos(this.h) * this.v * s; this.roll += (this.v / R) * s;
        if (this.lean > 1.02) { this.flat = Math.PI / 2 - this.lean; this.phi = this.h; }
      } else {
        // Then it rings down flat, faster and faster, like every dropped coin.
        this.flat -= (0.1 + this.flat * 0.75) * s; this.phi += this.bend * Math.min(46, 6.5 / Math.sqrt(Math.max(this.flat, 0.004))) * s;
        if (this.flat < 0.006) { this.flat = 0.0001; this.busy = false; }
      }
    }
    this.place();
  }
  private place() {
    const m = this.mesh, tilt = this.flat || Math.PI / 2 - this.lean;
    if (this.flat) this.axis.set(Math.cos(this.phi) * this.bend * Math.sin(tilt), Math.cos(tilt), -Math.sin(this.phi) * this.bend * Math.sin(tilt));
    else this.axis.set(Math.cos(this.h) * this.bend * Math.sin(tilt), Math.cos(tilt), -Math.sin(this.h) * this.bend * Math.sin(tilt));
    this.q.setFromUnitVectors(UP, this.axis); this.spin.setFromAxisAngle(UP, this.roll * this.bend); m.quaternion.copy(this.q).multiply(this.spin);
    m.position.set(this.x, R * Math.sin(tilt) + 0.042 * Math.cos(tilt), this.z);
  }
}
export class Till extends Machine {
  private button = this.add("till.button"); private bar = this.add("till.bar"); private coins: Coin[] = []; private shown = new Label(0.94, 0.4); private next = 0; private tip = 0; private kick = 0; private body: Mesh;
  constructor(parts: Part[], stage: Stage, say: Say, x: number) {
    super(parts, stage, say); this.group.position.set(x, 0, 0);
    this.body = this.add("till.body"); for (const n of ["till.foot", "till.window", "till.ring", "till.pivot"]) this.add(n); this.all("till.mouth");
    this.shown.mesh.position.set(0.52, 1.86, 0.673); this.group.add(this.shown.mesh); this.shown.write("$0");
    for (let i = 0; i < 8; i++) { const c = new Coin(this.find("coin")); this.coins.push(c); this.group.add(c.mesh); }
    this.targets.push({ at: this.world(this.button), r: 0.42, hit: () => this.act() }); this.pad(0, 0, 1.05, 0.5);
  }
  private coin() { const c = this.coins[this.next++ % this.coins.length]!; return c; }
  act() { if (!this.player.busy) this.player.play(this.press()); }
  override set(fixed: boolean) { super.set(fixed); if (!this.player.busy) this.shown.write("$0"); this.say(fixed ? "till.ready" : "till.idle"); }
  private *press(): Beat {
    this.shown.write("$0"); yield* move(0.12, (t) => { this.button.position.z = 0.65 - 0.075 * t; }, ease.out);
    this.kick = 1; yield* wait(0.12);
    this.coin().launch(-0.5, -1, 1.45 + Math.random() * 0.2); this.shown.write("$40");
    if (this.fixed) {
      const held = this.coin(); held.busy = false;
      yield* move(0.16, (t) => { this.button.position.z = 0.575 + 0.075 * t; this.tip = t; }, ease.out);
      // The second coin arrives, finds the bar down, and stays inside.
      yield* move(0.32, (t) => held.hold(0.5, 0.3 + 0.16 * t, t * 0.9), ease.out); yield* wait(0.55);
      yield* move(0.5, (t) => held.hold(0.5, 0.46 - 0.4 * t, 0.9 - t)); held.mesh.visible = false; this.say("till.once"); yield* wait(0.7);
      yield* move(0.4, (t) => { this.tip = 1 - t; });
    } else {
      yield* move(0.14, (t) => { this.button.position.z = 0.575 + 0.075 * t; }, ease.out);
      this.coin().launch(0.5, 1, 1.4 + Math.random() * 0.2); this.kick = 1; this.shown.write("$80"); this.say("till.twice"); yield* wait(1.1);
    }
  }
  override update(dt: number, time: number) {
    super.update(dt, time); for (const c of this.coins) if (c.busy) c.tick(dt);
    this.kick = toward(this.kick, 0, 7, dt); this.bar.rotation.z = -this.tip * 0.5; this.body.rotation.x = -this.kick * 0.012 * Math.sin(time * 60);
  }
}

// ---------------------------------------------------------------- the desk
export class Desk extends Machine {
  private panel = new Group(); private sliders: Mesh[] = []; private dial = new Group(); private save: Mesh; private orb: Mesh; private holes: Mesh[]; private voice = 0; private rest = new Vector3(-1.16, 0.24, 0.32); private home = [-0.42, 0.1, -0.2]; answer: ((yes: boolean) => void) | null = null; private yes: boolean | null = null; private glow: MeshStandardMaterial;
  constructor(parts: Part[], stage: Stage, say: Say, x: number) {
    super(parts, stage, say); this.group.position.set(x, 0, 0);
    this.panel.position.set(0, 1.02, 0); this.panel.rotation.x = 0.66; this.group.add(this.panel);
    this.add("desk.panel", this.panel); this.all("desk.track", this.panel); this.holes = this.all("desk.hole", this.panel); this.add("desk.well", this.panel); this.save = this.add("desk.save", this.panel);
    for (const s of [-1, 1]) { const leg = this.add("desk.leg"); leg.position.set(1.32 * s, 0.44, -0.2); leg.scale.set(1, 0.98, 0.42); }
    [-0.36, 0, 0.36].forEach((z, i) => { const s = this.add("desk.slider", this.panel); s.position.set(this.home[i]!, 0.165, z); this.sliders.push(s); });
    this.panel.add(this.dial); for (const n of ["desk.dial", "desk.mark"]) { const m = this.add(n, this.dial); this.dial.position.copy(m.position); m.position.set(0, 0, 0); }
    this.glow = PAINT.yuzu.clone(); this.glow.emissive.set("#f7a800"); this.orb = new Mesh(this.find("line.ball").geometry, this.glow); this.orb.scale.setScalar(0.62); this.orb.castShadow = true; this.orb.position.copy(this.rest); this.panel.add(this.orb);
    this.targets.push({ at: this.world(this.save), r: 0.36, hit: () => (this.answer ? this.answer(true) : this.act()) }, { at: this.world(this.orb), r: 0.4, hit: () => this.act() }); this.pad(0, -0.2, 1.4, 0.35, 0, 0.5, 0.4);
  }
  act() { if (!this.player.busy) this.player.play(this.listen()); }
  private *fly(x: number, y: number, z: number, d: number): Beat { const a = this.orb.position.clone(), b = new Vector3(x, y, z); yield* move(d, (t) => { this.orb.position.lerpVectors(a, b, t); this.orb.position.y += Math.sin(t * Math.PI) * 0.28; }); }
  private *listen(): Beat {
    this.sliders.forEach((s, i) => { s.position.x = this.home[i]!; }); this.dial.rotation.y = 0; this.say("desk.hear"); this.voice = 1; yield* wait(1.5); this.voice = 0; this.say("desk.work");
    const goals = [0.3, -0.35, 0.22];
    for (const [i, s] of this.sliders.entries()) {
      const from = s.position.x, to = goals[i]!, side = to > from ? -0.19 : 0.19; yield* this.fly(from + side, 0.22, s.position.z, 0.5);
      yield* move(0.5, (t) => { s.position.x = from + (to - from) * t; this.orb.position.x = s.position.x + side; });
    }
    yield* this.fly(this.dial.position.x, 0.42, this.dial.position.z + 0.3, 0.5);
    yield* move(0.8, (t) => { const a = -t * 2.3; this.dial.rotation.y = a; this.orb.position.set(this.dial.position.x + Math.sin(a) * 0.3, 0.36, this.dial.position.z + Math.cos(a) * 0.3); });
    yield* this.fly(this.save.position.x, 0.52, this.save.position.z, 0.6);
    // Nothing destructive happens until somebody says so.
    this.yes = null; this.say("desk.ask"); this.answer = (yes) => { this.yes = yes; }; let t = 0;
    while (this.yes === null) { t += yield; this.orb.position.y = 0.5 + Math.sin(t * 3.4) * 0.035; if (this.still) this.yes = true; }
    this.answer = null;
    if (this.yes) { yield* move(0.16, (k) => { this.orb.position.y = 0.5 - 0.17 * k; this.save.position.y = 0.15 - 0.055 * k; }, ease.in); this.say("desk.saved"); yield* move(0.35, (k) => { this.save.position.y = 0.095 + 0.055 * k; this.orb.position.y = 0.33 + 0.1 * k; }, ease.out); }
    else this.say("desk.left");
    yield* this.fly(this.rest.x, this.rest.y, this.rest.z, 0.8);
  }
  override update(dt: number, time: number) {
    super.update(dt, time); this.glow.emissiveIntensity = toward(this.glow.emissiveIntensity, this.player.busy ? 0.55 : 0.12, 6, dt);
    if (!this.player.busy) this.orb.position.y = this.rest.y + Math.sin(time * 1.6) * 0.03;
    this.holes.forEach((h, i) => { const want = this.voice ? 1 + 0.75 * Math.abs(Math.sin(time * 9 + (i % 4) * 1.3) * Math.sin(time * 5.3 + (i >> 2) * 1.7)) : 1; const s = toward(h.scale.x, want, 18, dt); h.scale.set(s, 1, s); h.position.y = 0.104; });
  }
}

// ---------------------------------------------------------------- the keyboards
const ROWS = ["qwertyuiop", "asdfghjkl;", "zxcvbnm,./"];
class Keyboard {
  group = new Group(); caps: InstancedMesh; space: Mesh; screen = new Label(1.72, 0.3, "#efeadb", 0.6, "left"); depth = new Float32Array(31); text = ""; private m = new Matrix4();
  constructor(cap: Part, space: Mesh, base: Mesh, case_: Mesh) {
    this.caps = new InstancedMesh(cap.geometry, PAINT.bone, 30); this.caps.castShadow = this.caps.receiveShadow = true; this.caps.frustumCulled = false; this.space = space;
    base.position.set(0, 0, 0); case_.position.set(0, 0.4, -0.72); case_.scale.set(0.66, 0.29, 1.6); this.screen.mesh.position.set(0, 0.4, -0.701); space.position.set(0, 0.155, 0.36); this.group.add(base, this.caps, space, case_, this.screen.mesh); this.group.rotation.x = 0.1; this.group.position.y = 0.17;
  }
  at(i: number) { return [(i % 10) * 0.225 - 1.0125 + (i >= 20 ? 0.03 : 0), -0.33 + Math.floor(i / 10) * 0.23] as const; }
  hit(letter: string) {
    const k = letter.toLowerCase(), row = ROWS.findIndex((r) => r.includes(k)); this.depth[row < 0 ? 30 : row * 10 + ROWS[row]!.indexOf(k)] = 1;
  }
  tick(dt: number) {
    for (let i = 0; i < 31; i++) { this.depth[i] = toward(this.depth[i]!, 0, 11, dt); const y = 0.155 - this.depth[i]! * 0.062; if (i === 30) this.space.position.y = y; else { const [x, z] = this.at(i); this.m.makeTranslation(x, y, z); this.caps.setMatrixAt(i, this.m); } }
    this.caps.instanceMatrix.needsUpdate = true;
  }
}
export class Keys extends Machine {
  private yours: Keyboard; private its: Keyboard; private ball: Mesh; private cups: Mesh[] = []; private clock = 0; private step = 0; private hop = 0; private from = new Vector3(); private to = new Vector3(); private side = 0; private ghost = 0; private idle = 0;
  job = ""; hello = ""; private typed = ""; private lost = 0;
  constructor(parts: Part[], stage: Stage, say: Say, x: number) {
    super(parts, stage, say); this.group.position.set(x, 0, 0);
    const board = () => new Keyboard(this.find("keys.cap"), this.add("keys.space"), this.add("keys.base"), this.add("screen.glass"));
    this.yours = board(); this.its = board(); this.yours.group.position.set(-0.55, 0.17, 1.0); this.yours.group.rotation.y = 0.1; this.its.group.position.set(0.75, 0.17, -1.75); this.its.group.rotation.y = -0.12; this.group.add(this.yours.group, this.its.group);
    for (const [px, pz] of [[1.1, 1.45], [2.4, -1.3]] as const) { const c = this.add("keys.cup"); c.position.set(px, 0, pz); this.cups.push(c); this.pad(px, pz, 0.16, -0.16, 0, 0.18, 0.5); }
    this.ball = new Mesh(this.find("line.ball").geometry, PAINT.yuzu); this.ball.scale.setScalar(0.78); this.ball.castShadow = true; this.group.add(this.ball); this.focus(0, true);
    this.yours.group.updateMatrixWorld(true);
    this.targets.push({ at: this.world(this.yours.group), r: 1.35, hit: (p) => this.tap(p) }); this.pad(-0.55, 1, 1.15, 0.5, 0.1, 0.3, 0.6); this.pad(0.75, -1.75, 1.15, 0.5, -0.12, 0.3, 0.6);
  }
  private tap(p: Vector3) { const l = this.yours.group.worldToLocal(p.clone()), col = clamp(Math.round((l.x + 1.0125) / 0.225), 0, 9), row = Math.round((l.z + 0.33) / 0.23); this.type(row > 2 ? " " : ROWS[clamp(row, 0, 2)]![col]!); }
  private focus(side: number, now = false) { if (this.side === side && !now) return; this.side = side; this.from.copy(this.ball.position); this.to.copy(this.cups[side]!.position); this.to.y = 0.16; this.hop = now ? 1 : 0; if (now) this.ball.position.copy(this.to); }
  type(letter: string) {
    this.idle = 0; this.yours.hit(letter);
    if (this.fixed || this.side === 0) this.typed = (this.typed + letter).slice(-60); else this.lost++;
    this.yours.screen.write(this.typed + "▏"); this.say(this.lost && !this.fixed ? "keys.lost" : "keys.typing", { n: this.lost });
  }
  act() { this.idle = 9; this.ghost = 0; }
  override set(fixed: boolean) { super.set(fixed); this.typed = ""; this.lost = 0; this.ghost = 0; this.idle = 9; this.yours.screen.write("▏"); this.focus(0); this.say(fixed ? "keys.both" : "keys.fight"); }
  override update(dt: number, time: number) {
    super.update(dt, time); this.clock += dt; this.idle += dt;
    while (this.clock > 0.17) {
      this.clock -= 0.17; this.step++; const n = this.step % (this.job.length + 14);
      if (n < this.job.length) {
        const letter = this.job[n]!; this.its.hit(letter);
        if (!this.fixed && n === 3) this.focus(1); if (!this.fixed && n > 3 && this.side === 1 && n < this.job.length - 1) { this.typed = (this.typed + letter).slice(-60); this.yours.screen.write(this.typed + "▏"); }
        this.its.screen.write(this.job.slice(0, n + 1) + "▏");
      } else if (n === this.job.length) this.focus(0);
      // Somebody has to type, even when nobody is typing.
      if (this.idle > 4 && this.step % 2 && this.hello) { const g = this.ghost++ % (this.hello.length + 12); if (g === 0) this.typed = ""; if (g < this.hello.length) { const c = this.hello[g]!; this.yours.hit(c); if (this.fixed || this.side === 0) this.typed = (this.typed + c).slice(-60); this.yours.screen.write(this.typed + "▏"); } }
    }
    if (this.hop < 1) { this.hop = Math.min(1, this.hop + dt * 2.4); const t = ease.inOut(this.hop); this.ball.position.lerpVectors(this.from, this.to, t); this.ball.position.y += Math.sin(t * Math.PI) * 0.9; }
    this.yours.tick(dt); this.its.tick(dt);
  }
  override settle() {
    const mixed = this.hello.slice(0, 4) + this.job.slice(4, 22); this.focus(this.fixed ? 0 : 1, true); this.yours.screen.write(this.fixed ? this.hello : mixed); this.its.screen.write(this.job); this.yours.tick(1); this.its.tick(1);
  }
}

// ---------------------------------------------------------------- the line
const GAP = 0.337, WAITING = 17;
export class Line extends Machine {
  private balls: { mesh: Mesh; s: number; lane: number }[] = []; private lanes = [new Group(), new Group()]; private bid: { mesh: Mesh; s: number; lane: number; t: number } | null = null; private gate = 0; private wheel: Mesh; private turn = 0; private open = 0; private frontRail: Mesh[] = [];
  private shown = new Label(0.7, 0.42, "#f7b500", 0.8);
  override get busy() { return this.bid !== null; }
  onClock: (seconds: number, done: boolean) => void = () => {}; private slope = 0.055;
  constructor(parts: Part[], stage: Stage, say: Say, x: number) {
    super(parts, stage, say); this.group.position.set(x, 0, 0); for (const n of ["line.desk", "line.foot"]) this.add(n);
    this.lanes.forEach((lane, k) => {
      lane.position.set(0.16, 0.83, k ? 0.5 : -0.46); lane.rotation.z = -this.slope; this.group.add(lane); const rail = this.add("line.rail", lane); rail.scale.x = k ? 0.93 : 1.16;
      const door = this.add("line.door"); door.position.z = lane.position.z; const posts = (k ? [-0.9, -2.9, -4.9] : [-0.9, -2.7, -4.5, -6.2]).map((px) => { const p = this.add("line.post"); p.position.set(px, 0.8 - px * this.slope, lane.position.z); p.scale.y = p.position.y; return p; });
      if (k) this.frontRail = [rail, door, ...posts];
    });
    for (let i = 0; i < WAITING; i++) { const mesh = this.add("line.ball", this.lanes[0]!); this.balls.push({ mesh, s: 0.35 + i * GAP, lane: 0 }); }
    // The clerk's display: how many are in front of you.
    const glass = this.add("till.window"); glass.position.set(0.75, 1.42, 0.945); glass.scale.set(0.78, 1, 1); this.shown.mesh.position.set(0.75, 1.42, 0.98); this.group.add(this.shown.mesh); this.shown.write("17");
    this.wheel = this.add("line.wheel"); this.wheel.position.set(0.02, 1.36, -0.46); this.wheel.scale.setScalar(0.8);
    this.targets.push({ at: () => this.group.localToWorld(new Vector3(0.7, 1.1, 0.3)), r: 1.2, hit: () => this.act() }); this.pad(0.75, 0, 0.5, 0.85); this.pad(-3.0, -0.46, 3.1, 0.02, 0, 0.16, 0.25);
  }
  act() {
    if (this.bid) return; const mesh = solid({ ...this.find("line.ball"), finish: "yuzu" }), lane = this.fixed ? 1 : 0; this.lanes[lane]!.add(mesh);
    this.bid = { mesh, s: this.fixed ? 5.05 : 6.35, lane, t: 0 }; this.gate = 0; this.say(this.fixed ? "line.go" : "line.wait", { n: WAITING }); this.onClock(0, false);
  }
  override set(fixed: boolean) { super.set(fixed); if (this.bid) { this.bid.mesh.removeFromParent(); this.bid = null; } this.balls.forEach((b, i) => { b.s = 0.35 + i * GAP; }); this.shown.write(fixed ? "0" : "17"); this.onClock(fixed ? 0.69 : 21.6, true); this.say(fixed ? "line.two" : "line.one"); }
  private place(b: { mesh: Mesh; s: number }) { b.mesh.position.set(-b.s, 0.173, 0); b.mesh.rotation.z = b.s / 0.165; b.mesh.visible = b.s > -0.12 && b.s < 6.42; }
  override update(dt: number, time: number) {
    super.update(dt, time); this.open = toward(this.open, this.fixed ? 1 : 0, 6, dt); this.frontRail.forEach((m) => { m.visible = this.open > 0.02; }); this.lanes[1]!.scale.setScalar(Math.max(0.001, this.open));
    // One reply leaves every 1.2 s, so the bid behind seventeen of them takes 21.6.
    const each = 1.2, bid = this.bid; this.gate += dt;
    while (this.gate >= each) {
      this.gate -= each; const first = this.balls.reduce((a, b) => (a.s < b.s ? a : b)); this.turn += Math.PI / 2;
      const inLine = bid && !bid.lane ? bid : null; if (inLine && inLine.s < first.s) continue; // its turn at last
      first.s = Math.max(...this.balls.map((b) => b.s), inLine?.s ?? 0, 0.35 + WAITING * GAP) + GAP;
    }
    this.wheel.rotation.y = toward(this.wheel.rotation.y, this.turn, 9, dt);
    const order = [...this.balls, ...(bid && !bid.lane ? [bid] : [])].sort((a, b) => a.s - b.s), lead = this.gate / each;
    order.forEach((b, i) => { const slot = i === 0 ? 0.35 - Math.max(0, lead - 0.72) * 1.8 : 0.35 + i * GAP; b.s = Math.abs(b.s - slot) < 0.6 ? toward(b.s, slot, 8, dt) : Math.max(slot, b.s - dt * 2.4); this.place(b); });
    if (bid) {
      bid.t += dt; const total = bid.lane ? 0.69 : 21.6;
      if (bid.lane) { bid.s = 5.05 * (1 - ease.in(clamp(bid.t / 0.69)) * 1.03); this.place(bid); }
      this.onClock(Math.min(bid.t, total), bid.t >= total); this.shown.write(String(bid.lane ? 0 : Math.max(0, WAITING - Math.floor(bid.t / each))));
      if (bid.t >= total) { bid.mesh.removeFromParent(); this.bid = null; this.say(bid.lane ? "line.quick" : "line.slow"); }
    }
  }
  private ghost: Mesh | null = null;
  /** Without motion: the bid where it waits, or the bid on its own rail. */
  override settle() {
    const quick = this.fixed; this.ghost?.removeFromParent(); this.set(quick); this.open = quick ? 1 : 0; this.act(); this.update(quick ? 0.35 : 0.8, 0); this.ghost = this.bid!.mesh; this.bid = null; this.onClock(quick ? 0.69 : 21.6, true); this.say(quick ? "line.quick" : "line.slow");
  }
}

// ---------------------------------------------------------------- the adapter
export class Fan extends Machine {
  private block = new Group(); private rotor: Mesh; private pane = new Group(); private speed = 0; load = 1; private held = 0; private want = new Vector3(-0.5, 0, 0); private hot: MeshStandardMaterial; onLoad: (load: number) => void = () => {}; private angle = 0;
  constructor(parts: Part[], stage: Stage, say: Say, x: number) {
    super(parts, stage, say); this.group.position.set(x, 0, 0);
    this.block.position.set(0.35, 0, 0); this.block.rotation.y = 0.82; this.group.add(this.block); for (const n of ["fan.shell", "fan.guard", "fan.foot"]) this.add(n, this.block);
    this.rotor = this.add("fan.rotor", this.block); const fins = this.add("fan.fins", this.block); this.hot = PAINT.steel.clone(); this.hot.emissive.set("#ff4a06"); this.hot.emissiveIntensity = 0; fins.material = this.hot;
    const desk = new Group(); desk.position.set(0.35, 0, -0.5); this.group.add(desk); for (const n of ["screen.case", "screen.glass", "screen.neck", "screen.foot"]) this.add(n, desk);
    const pane = this.add("screen.pane", this.pane), title = this.add("screen.title", this.pane); pane.position.set(0, 0, 0); title.position.set(0, 0.26, 0.001); this.pane.position.set(-2.9, 1.64, -0.19); desk.add(this.pane);
    const cable = this.add("screen.cable"); cable.position.set(0.4, 0, -0.55);
    this.targets.push({ at: () => desk.localToWorld(new Vector3(-2.9, 1.6, -0.2)), r: 1.25, hit: (p) => this.grab(p), drag: (p) => this.grab(p) }, { at: this.world(this.block), r: 1.2, hit: () => this.say(this.fixed ? "fan.quiet" : "fan.loud") });
    this.pad(0.35, 0, 0.62, 0.62, 0.82); this.pad(-2.55, -0.86, 0.5, -0.5, 0, 0.3, 0.5);
  }
  private grab(p: Vector3) { this.held = 2.5; this.want.set(clamp(p.x - this.group.position.x + 2.55, -0.9, 0.9), clamp(p.y - 1.64, -0.42, 0.42), 0); }
  act() { this.held = 0; }
  override set(fixed: boolean) { super.set(fixed); this.say(fixed ? "fan.quiet" : "fan.loud"); }
  override update(dt: number, time: number) {
    super.update(dt, time); this.held -= dt; if (this.held < 0) this.want.set(Math.sin(time * 1.7) * 0.85, Math.sin(time * 2.6 + 1) * 0.3, 0);
    this.pane.position.x = toward(this.pane.position.x, -2.9 + this.want.x, 9, dt); this.pane.position.y = toward(this.pane.position.y, 1.64 + this.want.y, 9, dt);
    this.load = toward(this.load, this.fixed ? 0 : 1, this.fixed ? 1.5 : 2.6, dt); this.speed = this.load * this.load * 31; this.angle += this.speed * dt; this.rotor.rotation.set(Math.PI / 2, 0, 0); this.rotor.rotateY(-this.angle);
    const shake = this.load ** 3 * 0.011; this.block.position.set(0.35 + Math.sin(time * 71) * shake, Math.abs(Math.sin(time * 53)) * shake, Math.sin(time * 87) * shake); this.hot.emissiveIntensity = this.load ** 3 * 0.26; this.hot.color.setRGB(0.62 - 0.5 * this.load, 0.63 - 0.59 * this.load, 0.61 - 0.59 * this.load); this.onLoad(this.load);
  }
  override settle() { this.load = this.fixed ? 0 : 1; this.update(0, 0); }
}
