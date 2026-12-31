import type { Pixel } from "./field";

const plane = document.createElement("canvas");
const ink = plane.getContext("2d", { willReadFrequently: true })!;
const { sin, cos, min, max, abs, round, PI } = Math;
// Each channel encodes a material and a value for the type compositor.
const dye = (c: number, t = 1) => "rgb(" + c * 7 + "," + round(t * 255) + ",0)";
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
function caption(text: string, x: number, y: number, size: number, c: number) {
  ink.textAlign = "center";
  ink.textBaseline = "middle";
  ink.fillStyle = dye(c);
  ink.font = "900 " + size + "px Arial,sans-serif";
  ink.fillText(text, x, y);
}
function path(points: number[], c: number, d = 1, stroke = 0) {
  ink.beginPath();
  for (let i = 0; i < points.length; i += 2)
    ink.lineTo(points[i], points[i + 1]);
  if (stroke) {
    ink.lineWidth = stroke;
    ink.strokeStyle = dye(c, d);
    ink.stroke();
  } else {
    ink.closePath();
    ink.fillStyle = dye(c, d);
    ink.fill();
  }
}
function coins(t: number, p: number) {
  const separation = 0.934 + 0.59 * (0.5 + 0.5 * cos(t * 2)) ** 2;
  for (const sign of [-1, 1]) {
    ink.save();
    ink.translate(sign * separation, 0);
    ink.rotate(sign * (0.14 + 0.07 * sin(t * 2)));
    ink.scale(0.8 + 0.14 * cos(t * 1.2 + sign) + 0.1 * p, 1);
    for (let j = 5; j >= 0; j--)
      oval(-sign * j * 0.034, 0.008 * j, 0.96, 0.96, 14 + (j % 2));
    for (let j = -8; j <= 8; j++)
      rect(
        -sign * Math.sqrt(0.93 ** 2 - (j * 0.1) ** 2) - 0.09 - sign * 0.068,
        j * 0.1,
        0.16,
        0.033,
        11,
      );
    oval(0, 0, 0.958, 0.958, 19);
    oval(0, 0, 0.885, 0.885, 13);
    oval(0, 0, 0.817, 0.817, 20, 0.84);
    for (let j = 0; j < 32; j++)
      oval(
        0.76 * cos((j * PI) / 16),
        0.76 * sin((j * PI) / 16),
        0.024,
        0.024,
        10,
      );
    caption("$", 0.045, 0.124, 1.59, 16);
    caption("$", -0.025, 0.055, 1.59, 9);
    ink.restore();
    for (let j = 0; j < 4; j++)
      rect(
        sign * (separation + 1.17 + 0.48 * ((t + j * 0.34) % 1)) -
          (sign < 0 ? 1 : 0),
        -0.48 + j * 0.31,
        0.43 + j * 0.19,
        0.039,
        j % 2 ? 4 : 12,
        0.61,
      );
  }
  for (let j = 0; j < 2; j++) {
    const a = j ? 1 : -1;
    path(
      [
        -0.05,
        0.38 * a,
        0.11,
        0.72 * a,
        0.01,
        0.71 * a,
        0.04,
        0.99 * a,
        -0.13,
        0.62 * a,
        -0.05,
        0.62 * a,
      ],
      21,
    );
  }
}

function voice(t: number, p: number) {
  const progress = (t * 0.72) % 3;
  for (let j = -48; j < 2; j++) {
    const x = j * 0.068;
    const wave =
      0.035 +
      abs(
        0.32 +
          0.27 * sin(x * 3 - 0.5 + t) +
          0.28 * cos(t * 3 + x * 7) +
          0.16 * cos(x * 1.4),
      ) *
        (0.61 + 0.39 * sin(x * 2 + t * 1.7) ** 2);
    rect(
      x,
      -wave,
      0.052,
      wave * 2,
      4 + round(2 * wave) + Number(j % 3 === 0),
      0.86,
    );
  }
  for (let j = 0; j < 3; j++) {
    const y = (j - 1) * 0.616,
      v = min(1, max(0, (progress - j) * 1.33));
    const orange = j === Math.floor(progress);
    rect(0.68, y - 0.19, 2.21, 0.39, 2, 0.47);
    if (v) {
      rect(0.72, y - 0.11, v * 1.85, 0.22, orange ? 21 : 6);
      for (let k = 0; k < 3; k++)
        rect(0.72 + v * (k * 0.45 + 0.35), y - 0.11, 0.048, 0.22, 2);
    }
    if (orange) {
      const points = [];
      for (let k = 0; k <= 20; k++)
        points.push(
          0.14 + k * 0.024,
          (y * k) / 20 + 0.1 * (1 - k / 20) * sin(k + t * 5),
        );
      path(points, 20, 1, 0.07);
    }
  }
  const sx = -0.27 + 0.18 * p;
  oval(sx, 0, 0.345, 0.345, 21);
  oval(sx - 0.03, -0.04, 0.269, 0.269, 20);
  oval(sx - 0.1, -0.109, 0.139, 0.139, 18);
}
function pointers(t: number, p: number, q: number) {
  for (let j = 0; j < 2; j++) {
    const sign = j ? -1 : 1;
    const pos = (tick: number) => [
      sign * 1.29 + sin(tick * 1.1 + 2 * j) * 0.77 + (j ? p * 0.67 : 0),
      0.31 * sin(tick * 1.74 + j) + (j ? q * 0.29 : 0),
    ];
    for (let k = 0; k < 56; k++) {
      const [x, y] = pos(t - k * 0.072);
      if (k % 3 !== 0) oval(x, y, 0.058, 0.058, j ? 4 : 21, 1 - k / 65);
    }
    ink.save();
    const [x, y] = pos(t);
    ink.translate(x, y);
    ink.rotate(-sign * 0.38);
    ink.scale(sign * 1.28, 1.28);
    const shape = [
      -0.35, -0.63, 0.49, 0.07, 0.065, 0.099, 0.205, 0.441, -0.023, 0.532,
      -0.166, 0.186, -0.423, 0.48,
    ];
    path(shape, j ? 7 : 14);
    ink.translate(-0.04, -0.076);
    path(shape, j ? 5 : 21);
    ink.scale(0.76, 0.76);
    path(shape, j ? 3 : 19, 0.89);
    ink.restore();
  }
}
function bids(t: number, pt: boolean) {
  // Two streams of messages separate, shortening the path to a reply.
  const gap = 0.25 + 0.29 * sin(t * 1.65) + 0.32;
  for (let j = 0; j < 2; j++) {
    const sign = j ? -1 : 1;
    for (let k = 0; k < 19; k++) {
      const v = ((k + t * (j ? 5 : 1.4)) % 19) / 19;
      const x = (v - 0.5) * 8,
        y = sign * (0.55 + gap * (1 - v) * 0.463);
      rect(x, y, 0.26, 0.145, j ? 4 : 21, 0.72);
      path(
        [x + 0.04, y + 0.13, x + 0.13, y + 0.13, x + 0.04, y + 0.22],
        j ? 4 : 21,
      );
    }
  }
  caption(pt ? "21,6" : "21.6", -1.66, 0.03, 1.14, 6);
  path(
    [
      -0.43, -0.098, 0.061, -0.098, 0.061, -0.29, 0.46, 0, 0.061, 0.29, 0.061,
      0.098, -0.43, 0.098,
    ],
    5,
  );
  caption(pt ? "0,69" : "0.69", 1.66, 0.03, 1.14, 21);
}
function display(t: number, p: number) {
  rect(-1.8, -1, 3.6, 1.82, 7);
  rect(-1.69, -0.9, 3.38, 1.59, 2, 0.46);
  rect(-0.19, 0.813, 0.38, 0.194, 7);
  rect(-0.72, 0.96, 1.44, 0.082, 6);
  for (let j = 0; j < 4; j++) {
    const dir = j % 2 ? -1 : 1;
    rect(
      dir * (2 + 0.5 * sin(t * 1.3 + j)),
      j * 0.343 - 0.66,
      dir * (0.47 + 0.36 * sin(t + j)),
      0.044,
      j % 2 ? 4 : 21,
      0.87,
    );
  }
  ink.save();
  ink.beginPath();
  ink.rect(-1.68, -0.89, 3.36, 1.57);
  ink.clip();
  const x = sin(t * 1.5) * 0.71 + p * 0.93;
  rect(x - 0.87, -0.66, 1.74, 1.13, 25);
  oval(x + 0.37, -0.27, 0.26, 0.26, 20);
  path(
    [
      x - 0.83,
      0.428,
      x - 0.83,
      0.165,
      x - 0.43,
      -0.33,
      x - 0.025,
      0.044,
      x + 0.25,
      -0.125,
      x + 0.833,
      0.27,
      x + 0.833,
      0.428,
    ],
    4,
    0.85,
  );
  path(
    [
      x - 0.83,
      0.428,
      x - 0.229,
      -0.02,
      x + 0.05,
      0.086,
      x + 0.335,
      -0.039,
      x + 0.833,
      0.428,
    ],
    7,
  );
  ink.restore();
}
export function drawProject(
  s: number,
  cols: number,
  rows: number,
  ratio: number,
  t: number,
  mx: number,
  my: number,
  phone: boolean,
  pixel: Pixel,
  pt: boolean,
  wide: boolean,
) {
  if (s > 5) return;
  if (plane.width !== cols || plane.height !== rows) {
    plane.width = cols;
    plane.height = rows;
  }
  const unit = min(
    cols / (wide ? 18 : phone ? 7.4 : 8.2),
    rows * ratio * (wide ? 0.204 : phone ? 0.094 : 0.136),
  );
  ink.resetTransform();
  ink.clearRect(0, 0, cols, rows);
  ink.translate(
    cols * (wide ? 0.254 : 0.5),
    rows * (wide ? 0.526 : phone ? 0.321 : 0.423),
  );
  ink.scale(unit, unit / ratio);
  const p = mx - 0.5,
    q = my - 0.5;
  if (s === 1) coins(t, p);
  if (s === 2) voice(t, p);
  if (s === 3) pointers(t, p, q);
  if (s === 4) bids(t, pt);
  if (s === 5) display(t, p);
  const data = ink.getImageData(0, 0, cols, rows).data;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 86) continue;
    const dx = data[i + 7] - data[i - 1],
      dy = data[i + cols * 4 + 3] - data[i - cols * 4 + 3];
    const edge = abs(dx) + abs(dy) > 218;
    const glyph = edge
      ? abs(dx) > 2 * abs(dy)
        ? "|"
        : abs(dy) > 2 * abs(dx)
          ? "-"
          : dx * dy > 0
            ? "/"
            : "\\"
      : undefined;
    pixel(
      i / 4,
      round(data[i] / 7),
      (data[i + 1] * data[i + 3]) / 65025,
      glyph,
    );
  }
}
