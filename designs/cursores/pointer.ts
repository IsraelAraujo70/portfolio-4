import { pointer } from "./marks";

// Distribute the echoes by distance, even when a faraway link stretches the orbit.
type Point = { x: number; y: number };

export function createGuide() {
  const canvas = document.querySelector("canvas")!;
  const tag = document.querySelector<HTMLElement>("#tag")!;
  const capy = document.querySelector<HTMLElement>(".capy")!;
  const ctx = canvas.getContext("2d")!;
  const head = new Path2D(pointer);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let target: Element | null = null;
  let frame = 0;
  let x = 1,
    y = 1,
    tx = 1,
    ty = 1,
    reach = 0,
    active = 0;
  let left = 0,
    top = 0,
    w = 0,
    ratio = 1;
  let small = false;
  let tilt = 0,
    desiredTilt = 0;
  let previous = 0;
  const arrival = performance.now();

  function orbit(theta: number) {
    return {
      x: left + w * (0.485 + Math.cos(theta) * 0.69),
      y:
        top +
        w * (0.23 + Math.sin(theta) * 0.315 - (0.16 + tilt) * Math.cos(theta)),
    };
  }
  function draw(now: number) {
    frame = 0;
    if (document.hidden) return;
    const dt = Math.min(50, now - previous);
    previous = now;
    const k = reduced.matches ? 1 : 1 - Math.exp(-dt / 84);
    x += (tx - x) * k;
    y += (ty - y) * k;
    reach += (active - reach) * k;
    tilt += (desiredTilt - tilt) * k;
    const reveal =
      reduced.matches || target
        ? 1
        : Math.max(0.01, Math.min(1, (now - arrival) / 870));
    const progress = 1 - Math.pow(1 - reveal, 3);
    const joint = orbit(5.06);
    const points: Point[] = [];
    const distances = [0];
    for (let i = 0; i <= 128; i++) {
      const theta = 2.37 + (i / 128) * 4.87;
      const p = orbit(theta);
      if (theta > 5.06) {
        const a = (theta - 5.06) / 2.18,
          b = 1 - a;
        const tail = 1 - b * b;
        const cx = joint.x + (x - joint.x) * tail;
        const cy = joint.y + (y - joint.y) * a * a;
        p.x += (cx - p.x) * reach;
        p.y += (cy - p.y) * reach;
      }
      if (i)
        distances.push(
          distances[i - 1] +
            Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y),
        );
      points.push(p);
    }
    ctx.clearRect(0, 0, canvas.width / ratio, canvas.height / ratio);
    const size = document.body.classList.contains("inner")
      ? small
        ? 13
        : 22
      : small
        ? Math.min(w * 0.11, 25)
        : Math.min(innerWidth * 0.027, 37);
    const length = distances[128] * progress;
    let tip = points[0];
    const count = Math.max(12, Math.round(length / (size * 0.86)));
    let n = 1;
    for (let i = 0; i <= count; i++) {
      const a = i / count,
        d = length * a;
      while (n < 128 && distances[n] < d) n++;
      const prev = points[n - 1],
        next = points[n];
      const f = (d - distances[n - 1]) / (distances[n] - distances[n - 1] || 1);
      const s = i === count ? size * 1.1 : size * (0.24 + 0.62 * a);
      tip = {
        x: prev.x + f * (next.x - prev.x),
        y: prev.y + f * (next.y - prev.y),
      };
      // Leave a clean halo around the fruit and its leaf.
      if (
        Math.hypot(
          tip.x + s * 0.42 - left - w * 0.778,
          tip.y + s * 0.42 - top + w * 0.014,
        ) <
          w * 0.111 + s * 0.43 &&
        i !== count
      )
        continue;
      ctx.save();
      ctx.translate(tip.x, tip.y);
      ctx.scale(s / 40, s / 40);
      ctx.rotate((a - 1) * 0.65);
      ctx.fillStyle = "#ff5000";
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = "#f7f7f4";
      ctx.stroke(head);
      ctx.fill(head);
      ctx.restore();
    }
    tag.style.visibility = reveal > 0.65 ? "visible" : "hidden";
    tag.style.transform = `translate(${tip.x + size * 0.58}px,${tip.y + size * 0.94}px)`;
    if (
      reveal < 1 ||
      Math.abs(x - tx) +
        Math.abs(y - ty) +
        w * (Math.abs(reach - active) + Math.abs(tilt - desiredTilt)) >
        0.35
    )
      frame = requestAnimationFrame(draw);
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function aim() {
    small = window.innerWidth <= 820;
    const r = capy.getBoundingClientRect();
    left = r.left + scrollX;
    top = r.top + scrollY;
    w = r.width;
    active = 0;
    if (tx === 1) {
      tx = x = left + w;
      ty = y = top;
    }
    if (document.body.classList.contains("inner")) reach = 0;
    if (target?.isConnected && !small) {
      const end = target.getBoundingClientRect();
      tx = end.left - tag.offsetWidth - Math.min(innerWidth * 0.017, 24) - 46;
      ty = end.top + end.height / 2 - 25 + scrollY;
      // Avoid crossing the introduction to reach navigation in the header.
      if (
        end.top + scrollY > 120 &&
        tx > left + w * 0.83 &&
        tx > document.querySelector(".intro")!.getBoundingClientRect().right + 2
      )
        active = 1;
    }
    schedule();
  }
  function resize() {
    ratio = Math.min(window.devicePixelRatio, 2);
    const height = Math.max(
      window.innerHeight,
      document.querySelector<HTMLElement>("#app")!.offsetHeight,
    );
    canvas.style.height = height + "px";
    if (canvas.width !== Math.floor(innerWidth * ratio))
      canvas.width = innerWidth * ratio;
    if (canvas.height !== Math.floor(height * ratio))
      canvas.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    aim();
    cancelAnimationFrame(frame);
    draw(performance.now());
  }
  const observer = new ResizeObserver(resize);
  observer.observe(document.querySelector("#app")!);
  observer.observe(capy);
  window.addEventListener("resize", resize);
  window.addEventListener(
    "scroll",
    () => {
      if (!small && document.body.classList.contains("inner")) aim();
    },
    { passive: true },
  );
  window.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse" || small || reduced.matches) return;
    desiredTilt = 0.08 * (event.clientX / innerWidth - 0.5);
    schedule();
  });
  document.addEventListener("visibilitychange", aim);
  reduced.addEventListener("change", aim);
  resize();
  return {
    pointAt(element: Element | null) {
      target = element;
      aim();
    },
  };
}
