// Orthographic ray cast of a small signed distance field. The surface stays in
// object space, so the breathing, waterline and lighting can change every frame.
const { abs, max, min, sqrt, hypot } = Math;
function blend(a: number, b: number, k: number) {
  const h = max(k - abs(a - b), 0);
  return min(a, b) - (h * h * 0.25) / k;
}

function oval(
  x: number,
  y: number,
  z: number,
  a: number,
  b: number,
  c: number,
) {
  x /= a;
  y /= b;
  z /= c;
  return (sqrt(x * x + y * y + z * z) - 1) * min(a, b, c);
}
function box(
  x: number,
  y: number,
  z: number,
  a: number,
  b: number,
  c: number,
  r: number,
) {
  x = abs(x) - a + r;
  y = abs(y) - b + r;
  z = abs(z) - c + r;
  return (
    min(0, max(x, y, z)) +
    sqrt(max(0, x) ** 2 + max(0, y) ** 2 + max(0, z) ** 2) -
    r
  );
}
let material = 0;
function scene(x: number, y: number, z: number) {
  const u = 0.865 * x + 0.502 * z,
    v = abs(0.865 * z - 0.502 * x);
  let d = blend(
    oval(u + 1.05, y + 0.36, v, 2, 1.36, 1.22),
    oval(u - 0.18, y - 0.32, v, 1.03, 1.15, 1),
    0.48,
  );
  let head = oval(u - 0.97, y - 1.07, v, 1.04, 0.92, 0.88);
  // A sloping bridge and a deep, nearly square muzzle.
  const f = (u - 1.68) * 0.935 - (y - 0.94) * 0.355,
    g = (y - 0.94) * 0.935 + (u - 1.68) * 0.355;
  head = blend(head, box(f, g, v, 0.89, 0.655, 0.695, 0.42), 0.37);
  head = blend(head, oval(u - 1.4, y - 0.54, v, 1.04, 0.61, 0.825), 0.34);
  head = blend(
    head,
    oval(u - 1.49, y - 1.49, v - 0.676, 0.235, 0.12, 0.115),
    0.09,
  );
  const ear = oval(
    u - 0.48 - (y - 1.8) * -0.32,
    y - 1.79,
    v - 0.644,
    0.204,
    0.255,
    0.155,
  );
  head = blend(
    head,
    max(ear, -oval(u - 0.53, y - 1.808, v - 0.759, 0.131, 0.174, 0.102)),
    0.055,
  );
  d = blend(d, head, 0.31);
  material = 0;
  const eye = oval(
    u - 1.536,
    y - 1.44 + (u - 1.53) * 0.12,
    v - 0.74,
    0.136,
    0.088,
    0.103,
  );
  const snout = box(f - 0.822, g - 0.18, v, 0.105, 0.2, 0.49, 0.104);
  const nostril = oval(
    f - 0.91,
    g - 0.21 + (v - 0.352) * 0.5,
    v - 0.352,
    0.048,
    0.084,
    0.117,
  );
  const lip =
    hypot(max(0, 0.33 - f), g + 0.235 + (f - 0.6) * 0.21, max(0, v - 0.664)) -
    0.046;
  if (snout < d) {
    material = 1;
    d = snout;
  }
  if (nostril < d || eye < d || (lip < d && f > 0.33 && f < 0.91)) {
    material = 2;
    d = min(d, eye, nostril, lip);
  }
  if (v > 0.68 && ear < -0.017 && y > 1.69) material = 1;
  if (y > 1.9) {
    const fruit = oval(x - 0.78, y - 2.268, z - 0.436, 0.345, 0.327, 0.342);
    // Thin, tilted leaf and stem on the yuzu.
    const leaf = oval(
      x - 0.596,
      y - 2.625 + (x - 0.596) * 0.41,
      z - 0.46,
      0.216,
      0.079,
      0.077,
    );
    const stem = oval(
      x - 0.767 + (y - 2.6) * 0.21,
      y - 2.58,
      z - 0.422,
      0.027,
      0.103,
      0.03,
    );
    if (fruit < d) {
      d = fruit;
      material = 3;
    }
    if (min(leaf, stem) < d) {
      d = min(leaf, stem);
      material = 4;
    }
  }
  return d;
}

export function sculpt() {
  const scale = 52,
    w = scale * 6,
    h = scale * 3;
  const depth = new Float32Array(w * h).fill(-5),
    mat = new Uint8Array(w * h);
  const nx = new Float32Array(w * h),
    ny = nx.slice(),
    nz = nx.slice(),
    ao = nx.slice();
  for (let j = 0; j < h; j++) {
    const y = j / scale - 0.16;
    for (let i = 0; i < w; i++) {
      const x = i / scale - 3,
        k = j * w + i;
      if ((y > 2.08 && (x < 0.3 || x > 1.16)) || (y > 1.06 && x < -0.75))
        continue;
      let z = 2.33;
      for (let s = 0; s < 50 && z > -1.5; s++) {
        const d = scene(x, y, z);
        if (d < 0.002) {
          depth[k] = z;
          mat[k] = material;
          const e = 0.004;
          const a = scene(x + e, y, z) - d,
            b = scene(x, y + e, z) - d,
            c = scene(x, y, z + e) - d;
          const m = 1 / (hypot(a, b, c) || 1);
          nx[k] = a * m;
          ny[k] = b * m;
          nz[k] = c * m;
          ao[k] = max(
            0.22,
            min(1, 0.45 + scene(x - 0.13, y + 0.25, z + 0.105) * 2.6),
          );
          break;
        }
        z -= d * 0.88;
      }
    }
  }
  return { scale, w, h, depth, mat, nx, ny, nz, ao };
}
