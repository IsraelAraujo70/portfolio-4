import { createLandscape, prng, tint } from "./scenery";

type Point = { x: number; y: number };
type Ripple = Point & { born: number; strength: number };

export function mountLake(header: HTMLElement, onSteer: () => void) {
  const canvas = header.querySelector<HTMLCanvasElement>("#lake")!;
  const scene = canvas.getContext("2d")!;
  const hills = document.createElement("canvas");
  const sky = hills.getContext("2d")!;
  const pier = document.createElement("canvas");
  pier.width = 0;
  const surface = header.querySelector<HTMLCanvasElement>("#surface")!;
  const water = surface.getContext("2d")!;
  const studio = header.querySelector<HTMLButtonElement>(".studio")!;
  const boat = header.querySelector<HTMLButtonElement>(".boat")!;
  const level = header.querySelector<HTMLInputElement>('[type="range"]')!;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const house = new Image();
  const pingo = new Image();
  let w = 0,
    h = 0,
    dpr = 1,
    shore = 0;
  let light = level.valueAsNumber / 100;
  let position: Point = { x: 0.52, y: 0.41 };
  let goal = position;
  let direction = 1;
  let ripples: Ripple[] = [];
  let backdrop: ReturnType<typeof createLandscape>;
  let painted = false;
  let visible = true;
  let frame = 0,
    last = 0;
  let gleams: { x: number; y: number; width: number; brightness: number }[] =
    [];
  const reeds = prng(2958);
  const blades = Array.from({ length: 210 }, () => [
    reeds() ** 2,
    reeds(),
    reeds(),
    reeds(),
  ]);

  function paint() {
    const width = header.clientWidth,
      height = header.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(
      2,
      window.devicePixelRatio,
      Math.sqrt(2_100_000 / (width * height)),
    );
    if (w !== width || h !== height || dpr !== ratio) {
      w = width;
      h = height;
      dpr = ratio;
      for (const layer of [canvas, surface, hills]) {
        layer.width = Math.round(dpr * w);
        layer.height = Math.round(dpr * h);
      }
      backdrop = createLandscape(w, h, dpr);
      scene.setTransform(dpr, 0, 0, dpr, 0, 0);
      sky.setTransform(dpr, 0, 0, dpr, 0, 0);
      water.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    const { horizon, sunX, lights } = backdrop(sky, light);
    // Keep an immutable source for the water. Reading a canvas while painting
    // into it can force a full-size copy for every individual ripple.
    scene.drawImage(hills, 0, 0, w, h);
    shore = horizon;
    header.style.setProperty("--shore", shore + "px");
    const rand = prng(8822);
    const pool = scene.createLinearGradient(0, shore, 0, h);
    pool.addColorStop(0, tint(["#424b89", "#b77270", "#88b0bd"], light));
    pool.addColorStop(0.45, tint(["#192047", "#52385a", "#3c5674"], light));
    pool.addColorStop(1, "#101124");
    scene.fillStyle = pool;
    scene.fillRect(0, shore, w, h - shore);
    // Reflections break into broader bands as they approach the viewer.
    for (let y = 0; y < h - shore; y += 1.5) {
      const depth = y / (h - shore);
      const dx = (rand() - 0.5) * (3 + depth * 52);
      scene.globalAlpha = 0.7 - depth * 0.68;
      scene.drawImage(
        hills,
        0,
        (shore - 2 - y * 1.31) * dpr,
        canvas.width,
        2 * dpr,
        dx - 32,
        shore + y,
        w + 64,
        1.6,
      );
    }
    scene.globalAlpha = 1;
    for (const x of lights) {
      for (let i = 0; i < 10; i++) {
        scene.fillStyle = "rgba(255,192,120," + rand() * 0.45 + ")";
        scene.fillRect(
          x - rand() * 2,
          shore + rand() ** 2 * 24,
          rand() * 5,
          0.85,
        );
      }
    }
    gleams = [];
    const glow = scene.createRadialGradient(
      sunX,
      shore,
      2,
      sunX,
      shore,
      w * 0.22,
    );
    glow.addColorStop(0, tint(["#afbae0", "#ffb978", "#fdf8d6"], light));
    glow.addColorStop(1, "transparent");
    scene.globalAlpha = 0.5;
    scene.fillStyle = glow;
    scene.fillRect(0, shore, w, h - shore);
    for (let i = 0; i < w * 3; i++) {
      const x = rand() * w;
      const depth = rand() ** 1.4;
      const y = shore + depth * (h - shore);
      const hot = Math.exp(-(((x - sunX) / (w * (0.04 + depth * 0.1))) ** 2));
      const width =
        (1 + rand() ** 2 * (depth * 38 + 15)) * (w < 700 ? 0.65 : 1);
      const brightness = (0.22 + 0.72 * hot) * rand() * (1 - depth * 0.9);
      scene.globalAlpha = brightness;
      scene.fillStyle =
        hot > 0.35 ? tint(["#b6d4f5", "#ffce87", "#fff0c2"], light) : "#e3a6ab";
      scene.fillRect(x, y, width, rand() + 0.3);
      if (hot > 0.32 && rand() < 0.5) gleams.push({ x, y, width, brightness });
    }
    scene.globalAlpha = 1;
    const bw = Math.round(Math.min(w * (w <= 700 ? 0.61 : 0.38), h * 0.73));
    const bh = (bw * 360) / 640;
    const base = shore + h * 0.081;
    const bx = w - bw;
    studio.style.cssText =
      "width:" +
      bw * 0.66 +
      "px;top:" +
      (base - bh * 0.87) +
      "px;height:" +
      bh * 0.87 +
      "px";
    if (pier.width) {
      scene.drawImage(pier, bx, base - bh, bw, bh);
      for (let y = 0; y < Math.min(h - base, bh * 0.9); y += 1.35) {
        const depth = y / bh;
        scene.globalAlpha = 0.7 * (1 - depth / 0.9) ** 1.65;
        scene.drawImage(
          pier,
          0,
          Math.max(0, 1 - depth * 1.07 - 3 / bh) * pier.height,
          pier.width,
          5.6,
          (rand() - 0.5) * (3 + depth * 51) + bx,
          base + y,
          bw,
          1.5,
        );
      }
      scene.globalAlpha = 1;
    }
    drawForeground();
    painted = true;
    draw(performance.now(), 0);
  }

  function drawForeground() {
    const shade = scene.createLinearGradient(0, shore, 0, h);
    shade.addColorStop(0, "#10111b00");
    shade.addColorStop(0.52, "#10111b21");
    shade.addColorStop(1, "#0b0e1dfc");
    scene.fillStyle = shade;
    scene.fillRect(0, shore, w, h - shore);
    for (const [offset, lean, size, side] of blades) {
      const edge = side < 0.58 ? 0 : w;
      const sign = edge === 0 ? 1 : -1;
      const wide = Math.min(w * 0.2, 260);
      const x = edge + offset * wide * sign;
      const height =
        (1 - offset) ** 2 * (0.28 + 0.73 * size) * Math.min(h * 0.23, w * 0.21);
      const top = h - height;
      scene.fillStyle = lean < 0.5 ? "#0c1021" : "#0b0c1d";
      const dx = height * (lean - 0.38) * 0.76 * sign;
      scene.beginPath();
      scene.moveTo(x - 4, h + 1);
      scene.quadraticCurveTo(x + dx * 0.28, h - height * 0.74, x + dx, top);
      scene.quadraticCurveTo(x + dx * 0.35, h - height * 0.75, x + 4, h + 1);
      scene.fill();
      if (size > 0.83 && offset < 0.33) {
        scene.beginPath();
        scene.ellipse(x + dx, top, 2.6, 9, dx / height, 0, Math.PI * 2);
        scene.fill();
      }
    }
  }

  function ripple(at: Point, strength = 1) {
    ripples.push({ ...at, strength, born: performance.now() });
    ripples = ripples.slice(-18);
  }

  function draw(now: number, dt: number) {
    const motion = !reduced.matches;
    const time = motion ? now / 1000 : 0;
    const dx = goal.x - position.x,
      dy = goal.y - position.y;
    const distance = Math.hypot(dx * w, dy * (h - shore));
    if (distance > 0.4) {
      if (Math.abs(dx) * w > 1) direction = Math.sign(dx);
      const travel = motion
        ? Math.min(1, dt * Math.min(5, Math.max(w * 0.61, 300) / distance))
        : 1;
      position = { x: position.x + dx * travel, y: position.y + dy * travel };
      if (
        motion &&
        distance > 6 &&
        (!ripples.length || now - ripples[ripples.length - 1].born > 108)
      )
        ripple(position, 0.55);
    }
    const x = position.x * w,
      y = shore + (h - shore) * position.y;
    const bob = 2.6 * Math.sin(time * 1.8);
    boat.style.transform =
      "translate3d(" + x + "px," + (y + bob) + "px,0) translate(-50%,-93%)";
    boat.style.setProperty("--facing", String(direction));
    boat.style.setProperty("--rock", Math.sin(time * 1.4) * 2.2 + "deg");
    water.clearRect(0, 0, w, h);
    water.fillStyle = light < 0.25 ? "#bfd8ff" : "#ffdc95";
    for (const point of gleams) {
      const wave = Math.sin(time * 1.5 + point.y);
      water.globalAlpha = point.brightness * (0.5 + wave * 0.49);
      water.fillRect(point.x + wave * 8, point.y, point.width * 1.3, 1.4);
    }
    ripples = ripples.filter((p) => now - p.born < 1700);
    water.strokeStyle = "#ffdfa8";
    for (const p of ripples) {
      const t = (now - p.born) / 1700;
      water.globalAlpha = 0.67 * (1 - t) ** 2;
      water.beginPath();
      water.ellipse(
        p.x * w,
        shore + p.y * (h - shore),
        6 + 98 * t * p.strength,
        1 + 20 * t * p.strength,
        0,
        0,
        Math.PI * 2,
      );
      water.stroke();
    }
    const width = boat.offsetWidth;
    if (pingo.naturalWidth) {
      water.save();
      water.translate(x, y + bob);
      water.scale(direction, 1);
      for (let j = 0; j < 23; j++) {
        water.globalAlpha = 0.44 * (1 - j / 23);
        water.drawImage(
          pingo,
          0,
          136 - j * 5.8,
          240,
          5,
          -width * 0.5 + Math.sin(j * 2.2 + time * 3) * 6,
          j * width * 0.017,
          width,
          width * 0.018,
        );
      }
      water.restore();
    }
    water.globalAlpha = 1;
  }

  function animate(now: number) {
    frame = 0;
    if (!visible || document.hidden || !painted) return;
    if (now - last >= 1000 / 32 || reduced.matches) {
      draw(now, Math.min(0.065, (now - last) / 1000));
      last = now;
    }
    if (!reduced.matches) frame = requestAnimationFrame(animate);
  }
  function wake() {
    if (!frame) frame = requestAnimationFrame(animate);
  }
  function sail(to: Point) {
    goal = to;
    if (!reduced.matches) ripple(to);
    wake();
  }
  function steer(event: MouseEvent) {
    if (!painted) return;
    const box = header.getBoundingClientRect();
    const y = event.clientY - box.top;
    if (y < shore) return;
    const inset = (boat.offsetWidth * 0.54) / w;
    onSteer();
    sail({
      x: Math.max(inset, Math.min(1 - inset, (event.clientX - box.left) / w)),
      y: Math.max(0.21, Math.min(0.76, (y - shore) / (h - shore))),
    });
  }
  surface.addEventListener("click", steer);
  let repaint = 0;
  function schedule() {
    if (!repaint)
      repaint = requestAnimationFrame(() => {
        repaint = 0;
        paint();
        wake();
      });
  }
  function setLight(value: number) {
    light = value;
    level.value = String(Math.round(value * 100));
    schedule();
  }
  level.oninput = () => setLight(level.valueAsNumber / 100);
  house.onload = () => {
    pier.width = 1280;
    pier.height = 720;
    pier.getContext("2d")!.drawImage(house, 0, 0, pier.width, pier.height);
    schedule();
  };
  pingo.onload = schedule;
  house.src = "/atelier.svg";
  pingo.src = "/pingo.svg";
  new ResizeObserver(schedule).observe(header);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    wake();
  }).observe(header);
  reduced.addEventListener("change", wake);
  document.addEventListener("visibilitychange", wake);
  return { sail, setLight };
}
