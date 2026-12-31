import type { Pixel } from "./field";

// What Pingo balances on his head. Drawn small on a hidden canvas whose pixels
// are the character cells; each colour channel carries a material and a density.
const plane = document.createElement("canvas");
const ink = plane.getContext("2d", { willReadFrequently: true })!;
const { min, max, abs, round, floor, ceil, sin, PI } = Math;
const dye = (c: number, d = 1) => `rgb(${c * 7},${round(d * 255)},0)`;
function rect(x: number, y: number, w: number, h: number, c: number, d = 1) {
  ink.fillStyle = dye(c, d);
  ink.fillRect(x, y, w, h);
}
function oval(x: number, y: number, w: number, h: number, c: number, d = 1) {
  ink.fillStyle = dye(c, d);
  ink.beginPath();
  ink.ellipse(x, y, w, h, 0, 0, 2 * PI);
  ink.fill();
}
function shape(points: number[], c: number, d = 1) {
  ink.fillStyle = dye(c, d);
  ink.beginPath();
  for (let i = 0; i < points.length; i += 2)
    ink.lineTo(points[i], points[i + 1]);
  ink.closePath();
  ink.fill();
}
function sign(text: string, x: number, y: number, size: number, c: number) {
  ink.textAlign = "center";
  ink.textBaseline = "middle";
  ink.fillStyle = dye(c);
  // Canvas text needs whole pixels, so draw it large and scale it down.
  ink.save();
  ink.translate(x, y);
  ink.scale(size / 100, size / 100);
  ink.font = "900 100px Arial,sans-serif";
  ink.fillText(text, 0, 6);
  ink.restore();
}
function coin(x: number, y: number) {
  oval(x + 0.05, y + 0.02, 0.43, 0.43, 14);
  oval(x, y, 0.43, 0.43, 19);
  oval(x, y, 0.35, 0.35, 20, 0.7);
  sign("$", x, y, 0.8, 7);
}
function ball(x: number, y: number, r: number, bright: boolean) {
  oval(x, y, r, r, bright ? 22 : 7);
  oval(x - r * 0.1, y - r * 0.12, r * 0.8, r * 0.78, bright ? 21 : 5);
  oval(x - r * 0.3, y - r * 0.34, r * 0.34, r * 0.3, bright ? 19 : 2);
}
function bubble(x: number, y: number, c: number, side: number) {
  rect(x - 0.52, y - 0.25, 1.04, 0.5, c, 0.95);
  shape(
    [
      x - 0.3 * side,
      y + 0.24,
      x + 0.02 * side,
      y + 0.24,
      x - 0.3 * side,
      y + 0.36,
    ],
    c,
  );
  rect(x - 0.36, y - 0.14, 0.72, 0.11, 25);
  rect(x - 0.36, y + 0.05, 0.44, 0.11, 25);
}
function yuzu(x: number, y: number, r: number) {
  oval(x, y, r, r * 0.94, 22);
  oval(x - r * 0.08, y - r * 0.08, r * 0.86, r * 0.8, 20);
  oval(x - r * 0.28, y - r * 0.3, r * 0.4, r * 0.34, 19);
}
// Origin: the top of his head. Up is negative, one unit is about half his head.
// `v` comes from the demonstration beside him, `age` is how long ago it changed.
const fall = (age: number) => {
  const f = min(1, age / 0.36);
  const hop = age < 0.36 ? 0 : abs(sin((age - 0.36) * 10)) * 0.16;
  return 1.7 * (1 - f * f) + hop * Math.exp((0.36 - age) * 6);
};
const props: Record<string, (t: number, v: number, age: number) => void> = {
  // One coin lands for every refund that leaves.
  refund(t, v, age) {
    for (let k = 0; k < v; k++)
      coin(
        k ? 0.07 * sin(t * 1.7) : 0,
        -0.41 - k * 0.8 - (k === v - 1 ? fall(age) : 0),
      );
  },
  divein(t, v) {
    ink.rotate(0.13);
    shape([-0.18, -0.68, 0.18, -0.68, 0.11, 0.02, -0.11, 0.02], 7);
    const r = 0.42 + (v ? 0.035 * sin(t * 17) : 0);
    oval(0, -1.02, r, r, 6);
    oval(-0.05, -1.07, r * 0.8, r * 0.78, 4);
    oval(-0.13, -1.18, r * 0.38, r * 0.32, 2);
    rect(-0.36, -0.79, 0.72, 0.15, 21);
  },
  agents(t, _, age) {
    // Every key he types shakes it.
    ink.rotate(0.04 * sin(t * 1.4) + 0.16 * Math.exp(-age * 7) * sin(age * 34));
    ink.translate(0.03, -0.62);
    ink.scale(1.2, 1.2);
    const arrow = [
      -0.35, -0.63, 0.49, 0.07, 0.065, 0.099, 0.205, 0.441, -0.023, 0.532,
      -0.166, 0.186, -0.423, 0.48,
    ];
    shape(arrow, 22);
    ink.translate(-0.015, -0.02);
    ink.scale(0.8, 0.8);
    shape(arrow, 21);
  },
  latency(t) {
    bubble(0, -0.3, 4, 1);
    bubble(0.05 * sin(t * 1.9), -0.96, 21, -1);
  },
  monitor(_, v) {
    rect(-0.12, -0.24, 0.24, 0.2, 7);
    rect(-0.36, -0.08, 0.72, 0.09, 7);
    rect(-0.82, -1.28, 1.64, 1.06, 7);
    rect(-0.73, -1.19, 1.46, 0.88, 2, 0.5);
    // Ten or more means the new driver is on; the rest is where the window is.
    const x = ((v % 10) - 0.5) * 0.6;
    rect(x - 0.42, -1.08, 0.84, 0.66, 25);
    oval(x + 0.2, -0.88, 0.12, 0.12, 21);
    shape(
      [
        x - 0.42,
        -0.42,
        x - 0.14,
        -0.8,
        x + 0.06,
        -0.58,
        x + 0.18,
        -0.68,
        x + 0.42,
        -0.42,
      ],
      5,
    );
  },
  // One for each place he has worked would not fit. Three does.
  experience(t) {
    yuzu(0, -0.31, 0.34);
    yuzu(0.03 * sin(t * 1.5), -0.86, 0.29);
    yuzu(0.07 * sin(t * 1.5), -1.32, 0.23);
    shape([0.02, -1.52, 0.3, -1.68, 0.24, -1.5], 24);
    leaf = true;
  },
};
export const hasProp = (id: string) => id in props;

function board(w: number, h: number) {
  if (plane.width !== w || plane.height !== h) {
    plane.width = w;
    plane.height = h;
  }
  ink.resetTransform();
  ink.clearRect(0, 0, w, h);
}
export function drawProp(
  id: string,
  v: number,
  age: number,
  x: number,
  y: number,
  unit: number,
  ratio: number,
  t: number,
  cols: number,
  rows: number,
  pixel: Pixel,
) {
  const w = ceil(unit * 2.4),
    h = ceil((unit * 2.3) / ratio);
  board(w, h);
  ink.translate(w / 2, h - (unit * 0.2) / ratio);
  ink.scale(unit, unit / ratio);
  leaf = false;
  props[id](t, v, age);
  print(
    round(x - w / 2),
    floor(y - h + (unit * 0.2) / ratio),
    cols,
    rows,
    pixel,
  );
}

// The queue in front of a bid, as things that take up room. Returns how far
// along the rail the bid is, so that Pingo can point at it.
export function drawLane(
  cols: number,
  rows: number,
  ratio: number,
  progress: number,
  alone: boolean,
  pixel: Pixel,
) {
  const tall = rows * ratio,
    wide = cols / tall;
  board(cols, rows);
  ink.scale(tall, tall / ratio);
  const pitch = 0.7,
    n = floor((wide - 0.8) / pitch);
  let at = 0;
  if (alone) {
    // The replies wait above. The bid has the rail below to itself.
    for (let k = 0; k < n * 2; k++)
      ball(wide - 0.2 - k * 0.3, 0.17, 0.12, false);
    at = 0.34 + progress * (wide - 0.68);
    ball(at, 0.62, 0.29, true);
  } else {
    // They leave one at a time, and everyone takes a step.
    const s = progress * n,
      f = min(1, max(0, (s % 1) * 4 - 3));
    const steps = floor(s) + f * f * (3 - 2 * f);
    for (let k = 0; k <= n; k++) {
      const x = wide - 0.34 - (k - steps) * pitch;
      if (k === n) at = x;
      // Whoever is answered leaves whole, getting smaller, never cut in half.
      const r = 0.33 * min(1, max(0, (wide - x) / 0.34));
      if (r > 0.05) ball(x, 0.91 - r, r, k === n);
    }
  }
  rect(0, 0.94, wide, 0.05, 6);
  print(0, 0, cols, rows, pixel);
  return at / wide;
}

// Where two materials meet, smoothing invents one in between. Only a leaf may
// be green.
let leaf = false;
const colour = (c: number) =>
  !leaf && (c === 23 || c === 24) ? 22 : min(25, c);
function print(
  left: number,
  top: number,
  cols: number,
  rows: number,
  pixel: Pixel,
) {
  const w = plane.width,
    h = plane.height,
    data = ink.getImageData(0, 0, w, h).data;
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const k = (j * w + i) * 4,
        cx = left + i,
        cy = top + j;
      if (data[k + 3] < 110 || cx < 0 || cx >= cols || cy < 0 || cy >= rows)
        continue;
      const dx = (data[k + 7] ?? 0) - (data[k - 1] ?? 0),
        dy = (data[k + w * 4 + 3] ?? 0) - (data[k - w * 4 + 3] ?? 0);
      const edge = max(abs(dx), abs(dy)) > 218;
      pixel(
        cy * cols + cx,
        colour(round(data[k] / 7)),
        data[k + 1] / 255,
        edge ? (abs(dx) > abs(dy) ? "|" : "-") : undefined,
      );
    }
}
