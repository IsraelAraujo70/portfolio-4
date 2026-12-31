// Small things that happen over time, written as they read: move, wait, ask.
export type Beat = Generator<void, void, number>;
export const ease = { out: (t: number) => 1 - (1 - t) ** 3, inOut: (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2), in: (t: number) => t * t, line: (t: number) => t };
export function* move(seconds: number, draw: (t: number) => void, curve = ease.inOut): Beat {
  let t = 0;
  while (t < seconds) { t += yield; draw(curve(Math.min(1, t / seconds))); }
}
export function* wait(seconds: number): Beat { let t = 0; while (t < seconds) t += yield; }
export class Player {
  private beat: Beat | null = null;
  get busy() { return this.beat !== null; }
  play(beat: Beat) { this.beat = beat; beat.next(); }
  stop() { this.beat = null; }
  tick(dt: number) { if (this.beat && this.beat.next(dt).done) this.beat = null; }
}
export const toward = (from: number, to: number, rate: number, dt: number) => to + (from - to) * Math.exp(-rate * dt);
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
