import { sculpt } from "./capybara";
import { drawLane, drawProp, hasProp } from "./props";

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

// Every glyph in every colour, already composited over the sky, so a frame is
// only a memory copy. The lake and the project scenes share it.
type Atlas = { cw: number; ch: number; width: number; tiles: Uint32Array };
const sheets = new Map<string, Atlas>();
function makeAtlas(cw: number, ch: number): Atlas {
  const known = sheets.get(cw + "x" + ch);
  if (known) return known;
  const sheet = document.createElement("canvas"),
    pen = sheet.getContext("2d")!;
  sheet.width = glyphs.length * cw;
  sheet.height = shades.length * ch;
  pen.fillStyle = "#def5ff";
  pen.fillRect(0, 0, sheet.width, sheet.height);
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
  const atlas = {
    cw,
    ch,
    width: sheet.width,
    tiles: new Uint32Array(
      pen.getImageData(0, 0, sheet.width, sheet.height).data.buffer,
    ),
  };
  sheets.set(cw + "x" + ch, atlas);
  return atlas;
}
export function cell() {
  const w = innerWidth,
    h = innerHeight,
    phone = w < 700 && (w < h || h > 520);
  const size = max(
    phone ? 2.38 : 3.4,
    min(w / 330, h / 203),
    sqrt((w * h) / 108000),
  );
  const dpr = min(
    phone ? 2 : 1.5,
    max(1.5, devicePixelRatio),
    sqrt(2800000 / (w * h)),
  );
  return { size, dpr, phone };
}
function copy(
  into: Uint32Array,
  width: number,
  height: number,
  atlas: Atlas,
  x: number,
  y: number,
  mark: number,
  color: number,
) {
  const { cw, ch, tiles } = atlas;
  if (x < 0 || y < 0 || x + cw > width || y + ch > height) return;
  let dest = y * width + x,
    source = color * ch * atlas.width + mark * cw;
  for (let j = 0; j < ch; j++) {
    for (let k = 0; k < cw; k++) into[dest + k] = tiles[source + k];
    dest += width;
    source += atlas.width;
  }
}

// One lane of the auction, in the same characters as the lake.
export function createLane(canvas: HTMLCanvasElement, alone: boolean) {
  const ctx = canvas.getContext("2d", { alpha: false })!;
  let progress = 0,
    at = 0;
  function paint() {
    const box = canvas.parentElement!;
    const { size, phone } = cell();
    const s = size * (phone ? 0.72 : 0.68) * 2;
    const atlas = makeAtlas(round(s), round(s * 1.37));
    const cols = floor((box.clientWidth * 2) / atlas.cw),
      rows = floor((box.clientHeight * 2) / atlas.ch);
    if (!cols || !rows) return;
    const w = cols * atlas.cw,
      h = rows * atlas.ch;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const bitmap = ctx.createImageData(w, h),
      out = new Uint32Array(bitmap.data.buffer).fill(atlas.tiles[0]);
    at = drawLane(
      cols,
      rows,
      atlas.ch / atlas.cw,
      progress,
      alone,
      (i, c, d, m) =>
        copy(
          out,
          w,
          h,
          atlas,
          (i % cols) * atlas.cw,
          floor(i / cols) * atlas.ch,
          m
            ? glyphs.indexOf(m)
            : max(1, min(14, round(d * 12 + hash(i) * 3 - 1))),
          c,
        ),
    );
    ctx.putImageData(bitmap, 0, 0);
  }
  new ResizeObserver(paint).observe(canvas.parentElement!);
  return {
    set(p: number) {
      if (p === progress) return;
      progress = p;
      paint();
    },
    where: () => at,
  };
}

export type Box = { left: number; top: number; width: number; height: number };
// The same lake at two sizes: the whole window, or a pond beside the projects.
// The pond has its own canvas with a finer grain, so that Pingo keeps his face.
type Lake = {
  whole: boolean;
  water: number;
  unit: number;
  base: number;
  k: number;
  end: number;
  bed: number;
  tall: number;
  wide: number;
  hills: Uint8Array;
  hillMarks: Uint8Array;
};
type Options = {
  reduced: MediaQueryList;
  // Where the pond sits in the window. The big lake needs it to land there.
  slot?: () => Box;
  prop?: string;
};
let model: ReturnType<typeof sculpt> | undefined;
export function createField(canvas: HTMLCanvasElement, options: Options) {
  const { reduced, slot } = options;
  const ctx = canvas.getContext("2d", {
    alpha: false,
    willReadFrequently: true,
  })!;
  let atlas: Atlas;
  let cols = 0,
    rows = 0,
    cw = 0,
    ch = 0,
    ratio = 1,
    phone = false;
  let full: Lake, pond: Lake;
  let colors: Uint8Array,
    marks: Uint8Array,
    tones: Float32Array,
    random: Float32Array;
  let bitmap: ImageData, framePixels: Uint32Array, sky: number;
  let from: Uint32Array,
    to: Uint32Array,
    oldMarks: Uint8Array,
    oldColors: Uint8Array;
  const pingo = (model ??= sculpt());
  let prop = options.prop ?? "",
    dropped = -9,
    value = 0,
    since = -9,
    gust = 0,
    awake = false,
    visible = !!slot;
  const values = new Map<string, number>();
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
    const w = slot ? innerWidth : canvas.parentElement!.clientWidth,
      h = slot ? innerHeight : canvas.parentElement!.clientHeight;
    if (!w || !h) return;
    const grain = cell();
    phone = grain.phone;
    const size = grain.size * (slot ? 1 : phone ? 0.72 : 0.68),
      dpr = slot ? grain.dpr : 2;
    cols = round(w / size);
    rows = round(h / (size * 1.37));
    cw = round(size * dpr);
    ch = round(size * 1.37 * dpr);
    canvas.width = cols * cw;
    canvas.height = rows * ch;
    ratio = h / rows / (w / cols);
    const n = cols * rows;
    colors = new Uint8Array(n);
    marks = new Uint8Array(n);
    tones = new Float32Array(n);
    random = new Float32Array(n);
    for (let i = 0; i < n; i++) random[i] = hash(i * 7193);
    atlas = makeAtlas(cw, ch);
    bitmap = ctx.createImageData(canvas.width, canvas.height);
    framePixels = new Uint32Array(bitmap.data.buffer);
    sky = atlas.tiles[0];
    from = new Uint32Array(n);
    to = from.slice();
    oldMarks = marks.slice();
    oldColors = colors.slice();
    const px = w / cols;
    if (slot) {
      const unit = min(
          cols * (phone ? 0.157 : 0.119),
          rows * ratio * (phone ? 0.107 : 0.111),
        ),
        water = round(rows * (phone ? 0.655 : 0.735));
      full = landscape({
        whole: true,
        water,
        unit,
        base: cols * 0.5 + unit * 0.12,
        k: 1,
        end: cols,
        bed: rows - water,
        tall: rows,
        wide: cols,
      });
    }
    // The pond is measured in pixels, so both canvases draw it in one place.
    const box = slot?.() ?? { left: 0, top: 0, width: w, height: h };
    const unit = min(box.width / 6.2, box.height / 4.85) / px,
      water = round((box.top / px + unit * 3.68) / ratio);
    pond = landscape({
      whole: false,
      water,
      unit,
      base: box.left / px + unit * 3.15,
      k: unit / 19,
      end: (box.left + box.width) / px,
      bed: ((box.top + box.height) / px / ratio - water) / 0.62,
      tall: unit / 0.111 / ratio,
      wide: (unit / 0.111) * 1.6,
    });
    paint();
  }

  // The pond has no frame: its letters thin out before they reach the text.
  const bank = (
    x: number,
    { whole, end, unit }: Omit<Lake, "hills" | "hillMarks">,
  ) => (whole ? 1 : clamp((end - x) / (unit * 1.2)));
  function landscape(shape: Omit<Lake, "hills" | "hillMarks">): Lake {
    const { water, whole, end, base, tall, wide } = shape;
    colors.fill(blue);
    marks.fill(0);
    const peaks = [0.212, 0.152, 0.09, 0.038],
      seeds = [90, 516, 73, 176];
    for (let x = 0; x < min(cols, end); x++) {
      const u = whole ? x / cols : 0.49 + (x - base) / wide,
        edge = abs(u - 0.49) * 2,
        shore = bank(x, shape);
      for (let l = 0; l < 4; l++) {
        const t = u * 6 + seeds[l];
        const top =
          water -
          tall *
            (peaks[l] * (0.316 + edge * 0.89) +
              0.086 * (noise(t) - 0.5) +
              0.032 * (noise(t * 3) - 0.5) +
              0.016 * (noise(t * 9) - 0.5) +
              0.009 * (noise(t * 25) - 0.5));
        for (let y = max(0, round(top)); y < water; y++) {
          const i = y * cols + x;
          const slope = (y - top) / (water - top);
          const a = random[i],
            mist = 1 - slope * 0.67;
          const r = noise(t * 8 + y * 0.04) + 0.6 * noise(t * 18 - y * 0.14);
          if (random[i] > shore) continue;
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
    return { ...shape, hills: colors.slice(), hillMarks: marks.slice() };
  }

  function animal(
    t: number,
    { water, unit, base, whole }: Lake,
    asleep: boolean,
  ) {
    const short = innerHeight <= 520 && innerWidth > innerHeight;
    const { w, h, scale, mat, depth, nx, ny, nz, ao } = pingo;
    const breath = sin(t * 1.58);
    const lx = (xLight - 0.5) * 1.65 - 0.27,
      ly = 0.98 - yLight * 0.77,
      lz = 0.51;
    const norm = 1 / sqrt(lx * lx + ly * ly + lz * lz);
    tones.fill(-1);
    for (
      let y = max(1, water - round((unit * 2.85) / ratio));
      y < min(rows, water + 2);
      y++
    ) {
      const v = ((water - y) * ratio) / unit;
      for (
        let x = max(0, round(base - 2.88 * unit));
        x < min(cols, base + 2.75 * unit);
        x++
      ) {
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
        const m = mat[k];
        if (m > 2 && !whole && hasProp(prop)) continue;
        const a = nx[k],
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
        // Whatever he carries rests on him: a little shade where it touches.
        if (!m && !whole && v > 1.84 && abs(u - 0.74) < 0.3 && hasProp(prop))
          light -= 0.26;
        if (m === 1) light = 0.245 + 0.335 * light;
        if (m === 0 && u > 1.35 && v < 0.95 && v > 0.38) {
          if (random[i] > 0.924) light -= 0.24;
          else light += 0.1;
        }
        if (m === 2) {
          light = 0;
          const blink = asleep ? 1 : clamp((cos(t * 1.09) - 0.992) * 140);
          if (v > 1.25 && abs(v - 1.443) > 0.091 - 0.069 * blink) light = 0.44;
        }
        const shade =
          m === 3
            ? 18 + round(3 * clamp(0.98 - light))
            : m === 4
              ? light > 0.66
                ? 24
                : 23
              : copper + min(m ? 8 : 6, round(8 * clamp(1 - light)));
        tones[i] = light;
        pixel(i, shade, 0.99 - 0.72 * light);
        if (
          m === 2 &&
          !asleep &&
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
    for (
      let y = max(1, water - round((unit * 2.85) / ratio));
      y <= water;
      y++
    ) {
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
    if (!whole) {
      if (!hasProp(prop)) return;
      // A new thing to balance falls from above and settles.
      const age = t - dropped,
        fall = clamp(age / 0.42),
        bounce = age < 0.42 ? 0 : abs(sin((age - 0.42) * 9)) * 0.2;
      const up =
        1.9 * (1 - fall * fall) + bounce * Math.exp(-(age - 0.42) * 4.5);
      const lift = 0.023 * breath + 0.016 * sin(t * 0.92);
      drawProp(
        prop,
        value,
        reduced.matches ? 9 : t - since,
        base + unit * 0.74,
        water - (unit * (1.92 + lift + up)) / ratio,
        unit,
        ratio,
        t,
        cols,
        rows,
        pixel,
      );
      return;
    }
    if (asleep) snore(t, base, unit, water);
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
  // Three letters leave his nose, growing as they go.
  function snore(t: number, base: number, unit: number, water: number) {
    for (let j = 0; j < 3; j++) {
      const f = (t * 0.16 + j / 3) % 1,
        n = 3 + floor(f * 4);
      const x = round(
          base +
            unit *
              ((phone ? 1.75 : 2.5) +
                f * (phone ? 0.7 : 1.5) +
                0.12 * sin(f * 9)),
        ),
        y = round(water - (unit * ((phone ? 1.9 : 1.25) + f * 1.6)) / ratio);
      for (let i = 0; i < n; i++) {
        for (const row of [0, n - 1]) {
          const at = (y + row) * cols + x + i;
          if (x + i < cols && y + row > 0) pixel(at, 6, 1 - f * 0.6, "#");
        }
        if (x + n - 1 - i < cols && y + i > 0)
          pixel((y + i) * cols + x + n - 1 - i, 6, 1 - f * 0.6, "#");
      }
    }
  }
  // The vendor's driver keeps a whole core busy, and it blows on the lake.
  function wind(t: number, { water, unit, base, end }: Lake) {
    const n = round(26 * gust);
    for (let j = 0; j < n; j++) {
      const r = random[j * 7],
        f = (t * (0.55 + 0.5 * r) + random[j * 13]) % 1;
      const y = round(water - (unit * (0.15 + 2.9 * random[j * 29])) / ratio),
        head = base + unit * (3.4 - 7 * f),
        long = unit * (0.5 + r);
      for (let k = 0; k < long; k++) {
        const x = round(head + k);
        const i = (y + round(sin(x * 0.16 + j) * 0.8)) * cols + x;
        if (x < 0 || x >= min(cols, end) || i < 0 || i >= marks.length)
          continue;
        // Over his fur it only ruffles; over the sky it shows.
        if (tones[i] >= 0) {
          if (random[i] > 0.6) marks[i] = glyphs.indexOf("~");
        } else pixel(i, k < 3 ? 5 : 3, 0.5, k < long * 0.6 ? "-" : "~");
      }
    }
  }
  function lake(t: number, place: Lake) {
    const { water, base, k, end, bed, whole } = place;
    for (let y = water; y < rows; y++) {
      const v = (y - water) / bed;
      const fade = clamp(((phone && whole ? 0.54 : 0.642) - v) * 2.8);
      if (fade <= 0) break;
      for (let x = 0; x < min(cols, end); x++) {
        const i = y * cols + x;
        if (tones[i] >= 0 || random[i] > bank(x, place)) continue;
        const u = (whole ? x - cols / 2 : x - base) / k;
        const r = sqrt(0.11 * u * u + ((y - water) / k) ** 2 * 3);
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
          (whole ? 0 : gust * 0.75 * sin(x * 0.31 + y * 1.7 + t * 11)) +
          ripple;
        const src =
          round(water - (y - water) * 1.39 - 1 + shimmer * (1 + v * 9) * k) *
            cols +
          x +
          round(shimmer * (3 + v * 14) * k);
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
    const place = slot && s !== 1 ? full : pond;
    colors.set(place.hills);
    marks.set(place.hillMarks);
    animal(t, place, s === 2 && !awake);
    lake(t, place);
    if (!place.whole && gust > 0.02) wind(t, place);
  }

  const stamp = (x: number, y: number, mark: number, color: number) =>
    copy(framePixels, canvas.width, canvas.height, atlas, x, y, mark, color);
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
    // The reply is made of letters that leave Pingo's mouth.
    const { base, unit, water } = section === 1 ? pond : full;
    const endX = target.left / innerWidth,
      endY = (target.top + target.height * 0.4) / innerHeight;
    for (let j = 0; j < 84; j++) {
      const r = random[j],
        f = (1.87 * t + r) % 1;
      const startX = (base + unit * (1.9 + 0.5 * random[300 + j])) / cols;
      const startY = (water - (unit * (0.5 + 0.4 * cos(j))) / ratio) / rows;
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
  const resting = () => section === 1 && abs(phase) < 0.001;
  function paint() {
    const t = reduced.matches ? 1.2 : clock;
    if (!cols) return;
    const position = max(0, min(2, section + phase)),
      start = floor(position),
      progress = position - start;
    framePixels.fill(sky);
    if (slot && resting()) {
      // The pond has taken over. Only a reply still crosses this canvas.
    } else if (reduced.matches || progress < 0.001 || progress > 0.999) {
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
    const blowing = prop === "monitor" && value < 10 ? 1 : 0;
    gust += (blowing - gust) * (blowing ? 0.05 : 0.14);
    xLight += (mouseX - xLight) * 0.064;
    yLight += (mouseY - yLight) * 0.064;
    paint();
    settled = resting() && !target;
    schedule();
  }
  let settled = false;
  function schedule() {
    if (slot && resting() && !target && settled) return;
    if (!frame && visible && !document.hidden && !reduced.matches)
      frame = requestAnimationFrame(animate);
  }
  function disturb(e: PointerEvent | Touch) {
    mouseX = e.clientX / innerWidth;
    mouseY = e.clientY / innerHeight;
    if (!visible || clock - lastTouch < 0.14) return;
    const box = canvas.getBoundingClientRect(),
      y = ((e.clientY - box.top) / box.height) * rows;
    if (y < (slot ? full : pond)?.water) return;
    waves.push({ x: ((e.clientX - box.left) / box.width) * cols, y, t: clock });
    lastTouch = clock;
    if (waves.length > 4) waves.shift();
  }
  window.addEventListener("pointermove", disturb);
  window.addEventListener("pointerdown", disturb);
  window.addEventListener("touchmove", (e) => disturb(e.touches[0]), {
    passive: true,
  });
  document.addEventListener("visibilitychange", schedule);
  reduced.addEventListener("change", () => {
    paint();
    schedule();
  });
  if (!slot) {
    section = 1;
    new ResizeObserver(resize).observe(canvas.parentElement!);
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      schedule();
    }).observe(canvas);
  }
  resize();
  schedule();
  function move(s: number, p: number) {
    section = s;
    phase = p;
    if (!resting()) settled = false;
    if (reduced.matches) paint();
    schedule();
  }
  return {
    move,
    resize,
    focus(rect?: DOMRect) {
      target = rect;
      settled = false;
      schedule();
    },
    wake(on: boolean) {
      awake = on;
    },
    balance(id: string) {
      if (id === prop) return;
      prop = id;
      value = values.get(id) ?? 0;
      dropped = clock;
      if (reduced.matches) {
        dropped = -9;
        paint();
      }
    },
    // What the demonstration is doing, so that he can carry it.
    carry(id: string, v: number) {
      if (values.get(id) === v) return;
      values.set(id, v);
      if (id !== prop) return;
      value = v;
      since = clock;
      if (reduced.matches) paint();
    },
    // Where Pingo's cursor rests: just in front of his nose, beside the pond.
    snout() {
      const box = canvas.getBoundingClientRect();
      return {
        x: box.left + ((pond?.base + pond?.unit * 2.56) / cols) * box.width,
        y:
          box.top +
          ((pond?.water - (pond?.unit * 0.34) / ratio) / rows) * box.height,
      };
    },
  };
}
export type Field = ReturnType<typeof createField>;
