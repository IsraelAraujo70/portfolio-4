import { sculpt } from "./pingo";
import { drawProject } from "./projects";

const { sin, cos, min, max, round, abs, floor, sqrt } = Math;
const clamp = (v: number) => max(0, min(1, v));
function hash(x: number) {
  const a = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  return ((Math.imul(a ^ (a >>> 16), 0x45d9f3b) >>> 0) % 65536) / 65536;
}
function noise(x: number) {
  const a = floor(x),
    f = x - a;
  return hash(a) + (hash(a + 1) - hash(a)) * f * f * (3 - f * 2);
}
const glyphs = " .:;=+ioxX%MW#@/-|\\~_*'$,^v";
const shades = [
  "#e1f6ff",
  "#9dd1e9",
  "#6ebadd",
  "#439ccd",
  "#247bb5",
  "#185c99",
  "#093f78",
  "#092957",
  "#061736", // blues
  "#fff2c7",
  "#ffcf76",
  "#ffa43f",
  "#f18025",
  "#c4531d",
  "#9a371e",
  "#6b2722",
  "#421c27",
  "#251725", // fur
  "#ffed00",
  "#ffc000",
  "#ff8100",
  "#fb4b00",
  "#d43202",
  "#09653f",
  "#90c228",
  "#ffffff",
  "#0f878a",
  "#36bbb4",
  "#ff4756",
  "#ad2253",
  "#c07de2",
  "#7433ac",
];
const blue = 0,
  copper = 9;
export type Pixel = (
  i: number,
  color: number,
  dense: number,
  symbol?: string,
) => void;

export function createField(
  canvas: HTMLCanvasElement,
  pt: boolean,
  reduced: MediaQueryList,
) {
  const ctx = canvas.getContext("2d", {
    alpha: false,
    willReadFrequently: true,
  })!;
  const atlas = document.createElement("canvas"),
    pen = atlas.getContext("2d")!;
  let cols = 0,
    rows = 0,
    cw = 0,
    ch = 0,
    ratio = 1,
    water = 0,
    unit = 0,
    phone = false;
  let colors: Uint8Array,
    marks: Uint8Array,
    tones: Float32Array,
    random: Float32Array;
  let bitmap: ImageData,
    framePixels: Uint32Array,
    tiles: Uint32Array,
    sky: number;
  let from: Uint32Array,
    to: Uint32Array,
    oldMarks: Uint8Array,
    oldColors: Uint8Array;
  let hills: Uint8Array, hillMarks: Uint8Array;
  const pingo = sculpt();
  const waves: { x: number; y: number; t: number }[] = [];
  let xLight = 0.32,
    yLight = 0.31,
    mouseX = xLight,
    mouseY = yLight,
    lastTouch = -1;
  let frame = 0,
    section = 0,
    phase = 0,
    clock = 0;
  const pixel: Pixel = (i, c, d, s) => {
    colors[i] = c;
    marks[i] = s
      ? glyphs.indexOf(s)
      : min(14, max(1, round(d * 13 + random[i] * 2 - 1)));
  };
  function resize() {
    const w = innerWidth,
      h = innerHeight;
    phone = w < 700 && (w < h || h > 520);
    const size = max(
      phone ? 2.38 : 3.8,
      min(w / 270, h / 166),
      sqrt((w * h) / 75000),
    );
    const dpr = min(
      phone ? 2 : 1.5,
      max(phone ? 1.5 : 1, devicePixelRatio),
      Math.sqrt(2800000 / (w * h)),
    );
    cols = round(w / size);
    rows = round(h / (size * 1.37));
    cw = round(size * dpr);
    ch = round(size * 1.37 * dpr);
    canvas.width = cols * cw;
    canvas.height = rows * ch;
    ratio = h / rows / (w / cols);
    water = round(rows * (phone ? 0.639 : 0.71));
    unit = min(
      cols * (phone ? 0.157 : 0.119),
      rows * ratio * (phone ? 0.107 : 0.111),
    );
    const n = cols * rows;
    colors = new Uint8Array(n);
    marks = new Uint8Array(n);
    tones = new Float32Array(n);
    random = new Float32Array(n);
    for (let i = 0; i < n; i++) random[i] = hash(i * 7193);
    atlas.width = glyphs.length * cw;
    atlas.height = shades.length * ch;
    pen.fillStyle = "#def5ff";
    pen.fillRect(0, 0, atlas.width, atlas.height);
    pen.font = "bold " + cw * 1.66 + "px monospace";
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    for (let c = 0; c < shades.length; c++)
      for (let j = 1; j < glyphs.length; j++) {
        const x = j * cw,
          y = c * ch;
        pen.save();
        pen.beginPath();
        pen.rect(x, y, cw, ch);
        pen.clip();
        pen.fillStyle = shades[c];
        pen.globalAlpha =
          c === 8 || c === 17
            ? 0.84
            : c >= copper && c < 25
              ? 0.43
              : c > 25
                ? 0.32
                : max(0, min(9, j - 5)) * 0.012;
        if (c === 25) pen.globalAlpha = 0.66;
        pen.fillRect(x, y, cw, ch);
        pen.globalAlpha = 1;
        if (c >= copper && c < 25)
          pen.fillStyle = shades[c === 17 || c === 22 || c === 23 ? c : c + 1];
        pen.fillText(glyphs[j], x + cw * 0.5, y + ch * 0.53);
        pen.restore();
      }
    bitmap = ctx.createImageData(canvas.width, canvas.height);
    framePixels = new Uint32Array(bitmap.data.buffer);
    tiles = new Uint32Array(
      pen.getImageData(0, 0, atlas.width, atlas.height).data.buffer,
    );
    sky = tiles[0];
    from = new Uint32Array(n);
    to = from.slice();
    oldMarks = marks.slice();
    oldColors = colors.slice();
    landscape();
    paint();
  }

  function landscape() {
    const peaks = [0.212, 0.152, 0.09, 0.038],
      seeds = [90, 516, 73, 176];
    for (let x = 0; x < cols; x++) {
      const u = x / cols,
        edge = abs(u - 0.49) * 2;
      for (let l = 0; l < 4; l++) {
        const t = u * 6 + seeds[l];
        const top =
          water -
          rows *
            (peaks[l] * (0.316 + edge * 0.89) +
              0.086 * (noise(t) - 0.5) +
              0.032 * (noise(t * 3) - 0.5) +
              0.016 * (noise(t * 9) - 0.5) +
              0.009 * (noise(t * 25) - 0.5));
        for (let y = round(top); y < water; y++) {
          const i = y * cols + x;
          const slope = (y - top) / (water - top);
          const a = random[i],
            mist = 1 - slope * 0.67;
          const r = noise(t * 8 + y * 0.04) + 0.6 * noise(t * 18 - y * 0.14);
          let d = (0.28 + l * 0.106) * mist + 0.17 * a + 0.12 * r - 0.13;
          if (l === 3) d += 0.08 * (r + a) - 0.09;
          if (d > 0.138)
            pixel(
              i,
              1 + min(4, round(l * 1.02 + d * 0.87)),
              d,
              y === round(top) && l === 0 ? "-" : undefined,
            );
        }
      }
    }
    hills = colors.slice();
    hillMarks = marks.slice();
  }

  function animal(t: number) {
    const short = innerHeight <= 520 && innerWidth > innerHeight;
    const { w, h, scale, mat, depth, nx, ny, nz, ao } = pingo;
    const breath = sin(t * 1.58);
    const lx = (xLight - 0.5) * 1.65 - 0.27,
      ly = 0.98 - yLight * 0.77,
      lz = 0.51;
    const norm = 1 / sqrt(lx * lx + ly * ly + lz * lz);
    const base = cols * 0.5 + unit * 0.12;
    tones.fill(-1);
    for (let y = water - round((unit * 2.85) / ratio); y < water + 2; y++) {
      const v = ((water - y) * ratio) / unit;
      for (let x = round(base - 2.88 * unit); x < base + 2.75 * unit; x++) {
        const i = y * cols + x;
        const u = (x - base) / unit;
        const lift =
          0.023 * breath + 0.016 * sin(t * 0.92) + 0.016 * breath * clamp(-u);
        const py = round((v - lift + 0.16) * scale),
          px = round((u - 0.012 * cos(t * 1.6) * clamp(v)) * scale) + w / 2;
        const k = py * w + px;
        if (
          py >= h ||
          py < 0 ||
          depth[k] < -3 ||
          v < 0.024 * sin(x * 0.43 + t) + 0.02 * cos(x * 0.74 - t)
        )
          continue;
        const m = mat[k],
          a = nx[k],
          b = ny[k],
          c = nz[k];
        let light =
          clamp(0.32 + norm * (a * lx + b * ly + c * lz) * 0.59) *
          (0.26 + 0.74 * ao[k]);
        light += 0.06 * max(0, -b) + 0.125 * (random[i] - 0.5);
        const fur =
          0.05 * sin(47 * u + 23 * v + depth[k] * 7) +
          0.055 * sin(71 * u - 39 * v);
        if (!m)
          light +=
            fur * 0.67 -
            0.18 * clamp(0.46 - v) -
            0.128 +
            0.18 * clamp((u - 1.55) * 3);
        if (m === 1) light = 0.245 + 0.335 * light;
        if (m === 0 && u > 1.35 && v < 0.95 && v > 0.38) {
          if (random[i] > 0.924) light -= 0.24;
          else light += 0.1;
        }
        if (m === 2) {
          light = 0;
          const blink = clamp((cos(t * 1.09) - 0.992) * 140);
          if (v > 1.25 && abs(v - 1.443) > 0.091 - 0.069 * blink) light = 0.44;
        }
        const shade =
          m === 3
            ? 18 + round(3 * clamp(0.98 - light))
            : m === 4
              ? light > 0.66
                ? 24
                : 23
              : copper + round(8 * clamp(1 - light));
        tones[i] = light;
        pixel(i, shade, 0.99 - 0.72 * light);
        if (
          m === 2 &&
          light === 0 &&
          v > 1.433 &&
          v < 1.49 &&
          u > 0.905 &&
          u < 0.965 &&
          c > 0.42
        )
          pixel(i, 25, 0.85);
      }
    }
    // Quantise the tangent of the local brightness contour, including silhouettes.
    for (let y = water - round((unit * 2.85) / ratio); y <= water; y++) {
      for (let i = y * cols; i < (y + 1) * cols; i++) {
        if (tones[i] < 0) continue;
        const dx = tones[i + 1] - tones[i - 1],
          dy = tones[i + cols] - tones[i - cols];
        if (dx * dx + dy * dy > 0.21 && colors[i] !== 17) {
          marks[i] = glyphs.indexOf(
            abs(dx) > 2 * abs(dy)
              ? "|"
              : abs(dy) > 2 * abs(dx)
                ? "-"
                : dx * dy < 0
                  ? "\\"
                  : "/",
          );
        }
      }
    }
    // A few birds crossing the valley.
    for (let j = 0; j < 5; j++) {
      const x = round(cols * (0.125 + 0.024 * j + sin(t * 0.13) * 0.035)),
        y = round(
          water -
            rows *
              ((phone ? 0.216 : short ? 0.211 : 0.247) +
                0.016 * (j % 3) +
                0.018 * sin(j * 4)) +
            0.7 * cos(t * 0.66 + j),
        );
      const up = sin(t * 2.8 + j * 4) > 0;
      pixel(y * cols + x, 6, 0.85, up ? "\\" : "/");
      pixel(y * cols + x + 1, 6, 0.85, up ? "/" : "\\");
    }
  }
  function lake(t: number) {
    for (let y = water; y < rows; y++) {
      const v = (y - water) / (rows - water);
      const fade = clamp(((phone ? 0.54 : 0.642) - v) * 2.8);
      if (fade <= 0) break;
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        if (tones[i] >= 0) continue;
        const u = x - cols / 2;
        const r = sqrt(0.11 * u * u + (y - water) ** 2 * 3);
        const wake = sin(r * 0.78 - 2.1 * t);
        let ripple = 0;
        for (const wave of waves) {
          const age = t - wave.t;
          const d =
            sqrt((x - wave.x) ** 2 + ((y - wave.y) * 2) ** 2) - age * 34;
          if (abs(d) < 13)
            ripple += cos(d * 0.7) * clamp(1 - age * 0.55) * (1 - abs(d) / 13);
        }
        const shimmer =
          sin(x * 0.19 + y * 91 + 1.6 * t + sin(0.043 * x - 1.3 * t)) * 0.45 +
          sin(x * 0.09 - y * 19 - t) * 0.36 +
          wake * 0.19 +
          ripple;
        const src =
          round(water - (y - water) * 1.39 - 1 + shimmer * (1 + v * 9)) * cols +
          x +
          round(shimmer * (3 + v * 14));
        const reflected = colors[src],
          fur = reflected >= copper && reflected < 25;
        const a = random[i];
        let d = (0.53 + shimmer * 0.34 + 0.17 * a - 0.23 * v) * fade;
        if (fur) d += 0.26 * fade;
        if (d < 0.15 + a * 0.07) continue;
        const glint = shimmer > 0.68 && a > 0.3;
        const color = glint
          ? 25
          : fur && shimmer > -0.19 && v < 0.261
            ? reflected
            : 1 + round(clamp(d * 1.3 - 0.29) * 4);
        pixel(
          i,
          color,
          d,
          glint
            ? "="
            : shimmer < -0.38
              ? "~"
              : a > 0.63
                ? "_"
                : a > 0.27
                  ? "-"
                  : shimmer > 0.17
                    ? "="
                    : ".",
        );
      }
    }
  }
  function render(s: number, t: number) {
    const wide = innerHeight <= 520 && innerWidth > innerHeight;
    if (s === 0 || s === 8) {
      colors.set(hills);
      marks.set(hillMarks);
      animal(t);
      lake(t);
      return;
    }
    colors.fill(blue);
    marks.fill(0);
    // Hold on to the banks of the lake as the centre changes.
    for (let y = 0, i = 0; y < rows; y++)
      for (let x = 0; x < cols; x++, i++) {
        const edge = abs((2 * x) / cols - 1);
        if (!hillMarks[i] || edge < 0.4) continue;
        const shift = s >= 6 ? 0 : round((phone ? 0.243 : 0.212) * rows);
        const density = clamp(
          (edge - (s >= 6 ? 0.84 : phone ? 0.78 : 0.49)) * (s >= 6 ? 6 : 2.6),
        );
        if (random[i] > 0.84 * density || wide || (phone && s >= 6)) continue;
        const dest = i - shift * cols;
        pixel(
          dest,
          min(3, hills[i]),
          density * 0.51,
          random[i] < 0.06 ? "~" : undefined,
        );
      }
    drawProject(
      s,
      cols,
      rows,
      ratio,
      t,
      xLight,
      yLight,
      phone,
      pixel,
      pt,
      wide,
    );
  }

  // The atlas is already composited over the sky. Upload one frame, avoiding
  // thousands of tiny canvas/GPU draw calls and subpixel filtering.
  function stamp(x: number, y: number, mark: number, color: number) {
    if (x < 0 || y < 0 || x + cw > canvas.width || y + ch > canvas.height)
      return;
    let dest = y * canvas.width + x,
      source = color * ch * atlas.width + mark * cw;
    for (let j = 0; j < ch; j++) {
      for (let k = 0; k < cw; k++) framePixels[dest + k] = tiles[source + k];
      dest += canvas.width;
      source += atlas.width;
    }
  }
  function collect(indices: Uint32Array) {
    let n = 0;
    for (let x = 0; x < cols; x++)
      for (let i = x; i < marks.length; i += cols)
        if (marks[i]) indices[n++] = i;
    return n;
  }
  let target: DOMRect | undefined;
  function gather(t: number) {
    if (!target || reduced.matches) return;
    // Stream characters from the illustration to the moving edge of the reply.
    const endX = target.left / innerWidth,
      endY = (target.top + target.height * 0.4) / innerHeight;
    for (let j = 0; j < 84; j++) {
      const r = random[j],
        f = (1.87 * t + r) % 1;
      const startX = 0.5 + (random[300 + j] - 0.5) * 0.58;
      const startY = (phone ? 0.32 : 0.41) + 0.082 * cos(j);
      const x =
        startX * (1 - f) +
        endX * f +
        0.058 * sin(Math.PI * f) * sin(j * 1.36 + 4 * f);
      const y =
        startY * (1 - f) + endY * f + 0.026 * sin(Math.PI * f) * cos(5 * f + j);
      stamp(
        round(x * canvas.width),
        round(y * canvas.height),
        1 + round(11 * f),
        j % 4 ? 2 + round(f * 3) : 20,
      );
    }
  }
  function paint() {
    const t = reduced.matches ? 1.2 : clock;
    const position = max(0, min(8, section + phase)),
      start = floor(position),
      progress = position - start;
    framePixels.fill(sky);
    if (reduced.matches || progress < 0.001 || progress > 0.999) {
      render(section, t);
      for (let i = 0; i < marks.length; i++)
        if (marks[i])
          stamp((i % cols) * cw, floor(i / cols) * ch, marks[i], colors[i]);
    } else {
      // Match characters by column rank. Each follows one continuous path,
      // including on reverse scroll and across the middle of a transition.
      render(start, t);
      const a = collect(from);
      oldMarks.set(marks);
      oldColors.set(colors);
      render(start + 1, t);
      const b = collect(to),
        n = max(a, b),
        sweep = sin(progress * Math.PI);
      for (let j = 0; j < n; j++) {
        const r = random[j],
          q = progress + sweep * (r - 0.5) * 0.22;
        if (r * n > a * (1 - q) + b * q) continue;
        const u = from[floor((j * a) / n)],
          v = to[floor((j * b) / n)];
        const x = (1 - q) * (u % cols) + q * (v % cols),
          y = (1 - q) * floor(u / cols) + q * floor(v / cols);
        const dx =
          sweep * (cos(y * 0.121 + x * 0.03 + q * 4) * 13 + 9 * (r - 0.5));
        const dy = sweep * (sin(x * 0.063 + q * 3) * 7 + 20 * (r - 0.5));
        const old = q < random[n - j - 1];
        stamp(
          round((x + dx) * cw),
          round((y + dy) * ch),
          old ? oldMarks[u] : marks[v],
          old ? oldColors[u] : colors[v],
        );
      }
    }
    gather(t);
    ctx.putImageData(bitmap, 0, 0);
  }

  let last = 0;
  function animate(now: number) {
    frame = 0;
    clock += min(0.06, (now - last) * 0.001);
    last = now;
    while (waves.length && clock - waves[0].t > 1.8) waves.shift();
    xLight += (mouseX - xLight) * 0.064;
    yLight += (mouseY - yLight) * 0.064;
    paint();
    schedule();
  }
  function schedule() {
    if (
      !frame &&
      !document.hidden &&
      !reduced.matches &&
      (!(section === 6 || section === 7) || abs(phase) > 0.001 || target)
    )
      frame = requestAnimationFrame(animate);
  }
  function disturb(e: PointerEvent | Touch) {
    mouseX = e.clientX / innerWidth;
    mouseY = e.clientY / innerHeight;
    if (mouseY > 0.52 && clock - lastTouch > 0.14) {
      waves.push({ x: mouseX * cols, y: mouseY * rows, t: clock });
      lastTouch = clock;
      if (waves.length > 4) waves.shift();
    }
  }
  window.addEventListener("pointermove", disturb);
  window.addEventListener("pointerdown", disturb);
  window.addEventListener("touchmove", (e) => disturb(e.touches[0]), {
    passive: true,
  });
  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", schedule);
  reduced.addEventListener("change", () => {
    paint();
    schedule();
  });
  resize();
  schedule();
  function move(s: number, p: number) {
    section = s;
    phase = p;
    if (reduced.matches || ((s === 6 || s === 7) && abs(phase) < 0.001))
      paint();
    schedule();
  }
  function focus(rect?: DOMRect) {
    target = rect;
    if (!target && (section === 6 || section === 7)) paint();
    schedule();
  }
  return { move, focus };
}
