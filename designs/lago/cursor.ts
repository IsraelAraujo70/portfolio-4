// Pingo's own cursor. There is only one: it rests by his nose and leaves to work.
export type Cursor = ReturnType<typeof createCursor>;
type Point = { x: number; y: number };

export function createCursor(
  el: HTMLElement,
  rest: () => Point,
  trace: (x: number, y: number) => void,
  reduced: MediaQueryList,
) {
  let goal: Point | undefined,
    x = 0,
    y = 0,
    vx = 0,
    vy = 0,
    frame = 0,
    quiet = false,
    last = 0;
  function place() {
    el.style.transform = `translate(${x}px,${y}px)`;
  }
  function step(now: number) {
    frame = 0;
    const dt = Math.min(0.032, (now - last) / 1000);
    last = now;
    const end = goal ?? rest();
    // A spring just short of critical damping: it arrives with a little weight.
    vx += ((end.x - x) * 120 - vx * 19) * dt;
    vy += ((end.y - y) * 120 - vy * 19) * dt;
    x += vx * dt;
    y += vy * dt;
    if (Math.hypot(vx, vy) > 90) trace(x, y);
    place();
    const base = rest();
    el.classList.toggle(
      "working",
      quiet && Math.hypot(base.x - x, base.y - y) > 40,
    );
    if (Math.hypot(end.x - x, end.y - y) > 0.3 || Math.hypot(vx, vy) > 2)
      schedule();
  }
  function schedule() {
    if (frame) return;
    if (reduced.matches) return settle();
    last = performance.now();
    frame = requestAnimationFrame(step);
  }
  function settle() {
    ({ x, y } = rest());
    vx = vy = 0;
    place();
  }
  return {
    to(px: number, py: number, working = false) {
      quiet = working;
      goal = { x: px, y: py };
      schedule();
    },
    home() {
      goal = undefined;
      schedule();
    },
    settle,
  };
}
