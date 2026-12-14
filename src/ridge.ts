type Rgb = readonly [number, number, number];

interface PeakSpec {
  readonly x: number;
  readonly height: number;
  readonly leftWidth: number;
  readonly rightWidth: number;
  readonly sharpness: number;
}

interface PlaneConfig {
  readonly id: string;
  readonly parallax: number;
  readonly slices: number;
  readonly baseFillTop: Rgb;
  readonly baseFillBottom: Rgb;
  readonly mistColor: Rgb;
  readonly mistAlpha: number;
  readonly depthDim: number;
  readonly warmthGain: number;
  readonly rimIntensity: number;
  readonly lineWidthMin: number;
  readonly lineWidthMax: number;
  readonly sliceSpan: number;
  readonly peakAnchorX: number;
  readonly fanStrength: number;
  readonly noiseFreqX: number;
  readonly noiseFreqZ: number;
  readonly noiseAmp: number;
  readonly noiseSeed: number;
  readonly baseY: number;
  readonly leftSafeMinY: number;
  readonly peaks: readonly PeakSpec[];
}

interface SliceGeometry {
  readonly xs: Float32Array;
  readonly ys: Float32Array;
  readonly slopeX: Float32Array;
  readonly slopeZ: Float32Array;
  readonly curvature: Float32Array;
  readonly crestFactor: number;
  readonly depthT: number;
  readonly minY: number;
  readonly maxY: number;
}

interface PlaneRuntime {
  readonly config: PlaneConfig;
  readonly slices: readonly SliceGeometry[];
  readonly cropTop: number;
  readonly cropHeight: number;
  readonly offscreen: HTMLCanvasElement;
  readonly offCtx: CanvasRenderingContext2D;
}

interface Star {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly baseAlpha: number;
  readonly color: string;
  readonly glint: boolean;
}

interface SunMetrics {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

interface StrokeBucketStyle {
  readonly strokeStyle: string;
  readonly lineWidth: number;
}

const PAD_X = 32;
const PAD_BOTTOM = 24;
const BUCKET_COUNT = 7;

const activeCleanups = new WeakMap<HTMLCanvasElement, () => void>();

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function softFloor(value: number, floor: number, softness = 0.04): number {
  if (value >= floor + softness) return value;
  const excess = floor + softness - value;
  return floor + softness * Math.exp(-excess / softness);
}

function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  return [
    Math.round(lerp(a[0], b[0], t)),
    Math.round(lerp(a[1], b[1], t)),
    Math.round(lerp(a[2], b[2], t)),
  ];
}

function rgba(color: Rgb, alpha: number): string {
  return `rgba(${color[0]},${color[1]},${color[2]},${alpha.toFixed(3)})`;
}

function rgb(color: Rgb): string {
  return `rgb(${color[0]},${color[1]},${color[2]})`;
}

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Deterministic 2D gradient noise for the hills above the lakes of Ouro Fino.
const GRAD_X = new Float32Array([1, -1, 1, -1, 1, -1, 0, 0]);
const GRAD_Y = new Float32Array([1, 1, -1, -1, 0, 0, 1, -1]);

const PERM = (() => {
  const rand = createMulberry32(0x504f434f);
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    p[i] = i;
  }
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = p[i];
    p[i] = p[j];
    p[j] = tmp;
  }
  const table = new Uint8Array(512);
  for (let i = 0; i < 512; i++) {
    table[i] = p[i & 255];
  }
  return table;
})();

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function gradDot(hash: number, x: number, y: number): number {
  const idx = hash & 7;
  return GRAD_X[idx] * x + GRAD_Y[idx] * y;
}

function noise2(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const x0 = xi & 255;
  const y0 = yi & 255;

  const u = fade(xf);
  const v = fade(yf);

  const aa = PERM[PERM[x0] + y0];
  const ab = PERM[PERM[x0] + y0 + 1];
  const ba = PERM[PERM[x0 + 1] + y0];
  const bb = PERM[PERM[x0 + 1] + y0 + 1];

  const x1 = lerp(gradDot(aa, xf, yf), gradDot(ba, xf - 1, yf), u);
  const x2 = lerp(gradDot(ab, xf, yf - 1), gradDot(bb, xf - 1, yf - 1), u);
  return lerp(x1, x2, v);
}

function fbm2(x: number, y: number, octaves: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise2(x * freq, y * freq) * amp;
    norm += amp;
    freq *= 2.03;
    amp *= 0.5;
  }
  return sum / norm;
}

function ridged2(x: number, y: number, octaves: number): number {
  let sum = 0;
  let amp = 0.55;
  let freq = 1;
  let weight = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    let signal = 1 - Math.abs(noise2(x * freq, y * freq));
    signal *= signal;
    signal *= weight;
    weight = clamp(signal * 1.75, 0, 1);
    sum += signal * amp;
    norm += amp;
    freq *= 2.08;
    amp *= 0.48;
  }
  return sum / norm;
}

function warpedTerrain(x: number, y: number, octaves: number): number {
  const wx = fbm2(x * 0.68 + 3.17, y * 0.68 + 1.43, 2);
  const wy = fbm2(x * 0.68 + 7.91, y * 0.68 + 5.29, 2);
  return ridged2(x + wx * 0.52, y + wy * 0.42, octaves);
}

function asymPeak(
  nx: number,
  center: number,
  leftWidth: number,
  rightWidth: number,
  sharpness: number,
): number {
  const dist =
    nx < center ? (center - nx) / leftWidth : (nx - center) / rightWidth;
  return Math.exp(-Math.pow(dist, sharpness));
}

function getPlaneConfigs(isMobile: boolean): readonly PlaneConfig[] {
  if (isMobile) {
    return [
      {
        id: 'far-serra',
        parallax: 0.24,
        slices: 22,
        baseFillTop: [24, 24, 48],
        baseFillBottom: [18, 19, 36],
        mistColor: [84, 78, 138],
        mistAlpha: 0.22,
        depthDim: 0.66,
        warmthGain: 0.92,
        rimIntensity: 0.78,
        lineWidthMin: 0.45,
        lineWidthMax: 0.82,
        sliceSpan: 0.22,
        peakAnchorX: 0.48,
        fanStrength: 0.14,
        noiseFreqX: 4.1,
        noiseFreqZ: 2.2,
        noiseAmp: 0.032,
        noiseSeed: 11.4,
        baseY: 0.78,
        leftSafeMinY: 0.62,
        peaks: [
          { x: 0.44, height: 0.15, leftWidth: 0.28, rightWidth: 0.22, sharpness: 1.55 },
          { x: 0.88, height: 0.13, leftWidth: 0.22, rightWidth: 0.26, sharpness: 1.6 },
        ],
      },
      {
        id: 'dominant-serra',
        parallax: 0.48,
        slices: 46,
        baseFillTop: [22, 23, 46],
        baseFillBottom: [17, 18, 34],
        mistColor: [64, 62, 118],
        mistAlpha: 0.2,
        depthDim: 1.0,
        warmthGain: 1.15,
        rimIntensity: 1.1,
        lineWidthMin: 0.55,
        lineWidthMax: 1.12,
        sliceSpan: 0.34,
        peakAnchorX: 0.68,
        fanStrength: 0.22,
        noiseFreqX: 4.8,
        noiseFreqZ: 3.1,
        noiseAmp: 0.044,
        noiseSeed: 23.7,
        baseY: 0.81,
        leftSafeMinY: 0.67,
        peaks: [
          { x: 0.67, height: 0.245, leftWidth: 0.24, rightWidth: 0.28, sharpness: 1.48 },
          { x: 0.92, height: 0.165, leftWidth: 0.17, rightWidth: 0.25, sharpness: 1.55 },
          { x: 0.42, height: 0.095, leftWidth: 0.2, rightWidth: 0.16, sharpness: 1.6 },
        ],
      },
      {
        id: 'mid-valley',
        parallax: 0.7,
        slices: 38,
        baseFillTop: [19, 20, 41],
        baseFillBottom: [16, 17, 30],
        mistColor: [44, 46, 92],
        mistAlpha: 0.18,
        depthDim: 0.92,
        warmthGain: 0.86,
        rimIntensity: 0.88,
        lineWidthMin: 0.55,
        lineWidthMax: 1.04,
        sliceSpan: 0.28,
        peakAnchorX: 0.32,
        fanStrength: 0.2,
        noiseFreqX: 4.3,
        noiseFreqZ: 2.8,
        noiseAmp: 0.038,
        noiseSeed: 41.2,
        baseY: 0.86,
        leftSafeMinY: 0.69,
        peaks: [
          { x: 0.24, height: 0.155, leftWidth: 0.28, rightWidth: 0.24, sharpness: 1.5 },
          { x: 0.88, height: 0.145, leftWidth: 0.22, rightWidth: 0.24, sharpness: 1.52 },
          { x: 0.56, height: 0.07, leftWidth: 0.16, rightWidth: 0.18, sharpness: 1.7 },
        ],
      },
      {
        id: 'near-escarpment',
        parallax: 0.9,
        slices: 34,
        baseFillTop: [17, 18, 34],
        baseFillBottom: [16, 17, 28],
        mistColor: [26, 28, 56],
        mistAlpha: 0.22,
        depthDim: 0.84,
        warmthGain: 0.64,
        rimIntensity: 0.72,
        lineWidthMin: 0.52,
        lineWidthMax: 0.98,
        sliceSpan: 0.23,
        peakAnchorX: 0.76,
        fanStrength: 0.24,
        noiseFreqX: 3.9,
        noiseFreqZ: 2.6,
        noiseAmp: 0.032,
        noiseSeed: 67.8,
        baseY: 0.91,
        leftSafeMinY: 0.77,
        peaks: [
          { x: 0.76, height: 0.125, leftWidth: 0.26, rightWidth: 0.28, sharpness: 1.55 },
          { x: 0.14, height: 0.095, leftWidth: 0.24, rightWidth: 0.26, sharpness: 1.62 },
        ],
      },
      {
        id: 'foreground-crest',
        parallax: 1.08,
        slices: 22,
        baseFillTop: [16, 17, 29],
        baseFillBottom: [16, 17, 27],
        mistColor: [16, 17, 27],
        mistAlpha: 0.38,
        depthDim: 0.68,
        warmthGain: 0.42,
        rimIntensity: 0.52,
        lineWidthMin: 0.5,
        lineWidthMax: 0.88,
        sliceSpan: 0.16,
        peakAnchorX: 0.42,
        fanStrength: 0.18,
        noiseFreqX: 3.4,
        noiseFreqZ: 2.1,
        noiseAmp: 0.022,
        noiseSeed: 93.1,
        baseY: 0.96,
        leftSafeMinY: 0.86,
        peaks: [
          { x: 0.34, height: 0.075, leftWidth: 0.3, rightWidth: 0.28, sharpness: 1.65 },
          { x: 0.92, height: 0.065, leftWidth: 0.24, rightWidth: 0.26, sharpness: 1.7 },
        ],
      },
    ];
  }

  return [
    {
      id: 'far-serra',
      parallax: 0.24,
      slices: 26,
      baseFillTop: [25, 25, 49],
      baseFillBottom: [19, 20, 38],
      mistColor: [90, 82, 146],
      mistAlpha: 0.22,
      depthDim: 0.68,
      warmthGain: 0.95,
      rimIntensity: 0.78,
      lineWidthMin: 0.45,
      lineWidthMax: 0.82,
      sliceSpan: 0.28,
      peakAnchorX: 0.58,
      fanStrength: 0.14,
      noiseFreqX: 5.2,
      noiseFreqZ: 2.4,
      noiseAmp: 0.04,
      noiseSeed: 11.4,
      baseY: 0.84,
      leftSafeMinY: 0.75,
      peaks: [
        { x: 0.58, height: 0.31, leftWidth: 0.13, rightWidth: 0.17, sharpness: 1.5 },
        { x: 0.94, height: 0.36, leftWidth: 0.16, rightWidth: 0.22, sharpness: 1.55 },
        { x: 0.47, height: 0.15, leftWidth: 0.11, rightWidth: 0.14, sharpness: 1.65 },
      ],
    },
    {
      id: 'dominant-serra',
      parallax: 0.48,
      slices: 58,
      baseFillTop: [22, 23, 47],
      baseFillBottom: [17, 18, 35],
      mistColor: [66, 64, 122],
      mistAlpha: 0.2,
      depthDim: 1.0,
      warmthGain: 1.18,
      rimIntensity: 1.12,
      lineWidthMin: 0.54,
      lineWidthMax: 1.15,
      sliceSpan: 0.56,
      peakAnchorX: 0.72,
      fanStrength: 0.24,
      noiseFreqX: 5.8,
      noiseFreqZ: 3.4,
      noiseAmp: 0.056,
      noiseSeed: 23.7,
      baseY: 0.855,
      leftSafeMinY: 0.725,
      peaks: [
        { x: 0.72, height: 0.51, leftWidth: 0.155, rightWidth: 0.195, sharpness: 1.46 },
        { x: 0.895, height: 0.39, leftWidth: 0.105, rightWidth: 0.19, sharpness: 1.52 },
        { x: 0.585, height: 0.255, leftWidth: 0.115, rightWidth: 0.11, sharpness: 1.58 },
        { x: 0.2, height: 0.085, leftWidth: 0.22, rightWidth: 0.24, sharpness: 1.7 },
      ],
    },
    {
      id: 'mid-valley',
      parallax: 0.68,
      slices: 48,
      baseFillTop: [19, 20, 42],
      baseFillBottom: [16, 17, 32],
      mistColor: [44, 47, 94],
      mistAlpha: 0.18,
      depthDim: 0.92,
      warmthGain: 0.86,
      rimIntensity: 0.88,
      lineWidthMin: 0.54,
      lineWidthMax: 1.05,
      sliceSpan: 0.36,
      peakAnchorX: 0.55,
      fanStrength: 0.2,
      noiseFreqX: 5.1,
      noiseFreqZ: 3.0,
      noiseAmp: 0.044,
      noiseSeed: 41.2,
      baseY: 0.885,
      leftSafeMinY: 0.72,
      peaks: [
        { x: 0.54, height: 0.285, leftWidth: 0.145, rightWidth: 0.15, sharpness: 1.48 },
        { x: 0.91, height: 0.305, leftWidth: 0.14, rightWidth: 0.2, sharpness: 1.52 },
        { x: 0.26, height: 0.14, leftWidth: 0.22, rightWidth: 0.19, sharpness: 1.62 },
        { x: 0.02, height: 0.115, leftWidth: 0.18, rightWidth: 0.19, sharpness: 1.65 },
      ],
    },
    {
      id: 'near-escarpment',
      parallax: 0.88,
      slices: 42,
      baseFillTop: [17, 18, 35],
      baseFillBottom: [16, 17, 29],
      mistColor: [27, 29, 58],
      mistAlpha: 0.22,
      depthDim: 0.84,
      warmthGain: 0.62,
      rimIntensity: 0.72,
      lineWidthMin: 0.52,
      lineWidthMax: 0.98,
      sliceSpan: 0.29,
      peakAnchorX: 0.8,
      fanStrength: 0.24,
      noiseFreqX: 4.5,
      noiseFreqZ: 2.7,
      noiseAmp: 0.036,
      noiseSeed: 67.8,
      baseY: 0.925,
      leftSafeMinY: 0.76,
      peaks: [
        { x: 0.8, height: 0.225, leftWidth: 0.17, rightWidth: 0.21, sharpness: 1.54 },
        { x: 0.18, height: 0.145, leftWidth: 0.21, rightWidth: 0.22, sharpness: 1.6 },
        { x: 0.48, height: 0.11, leftWidth: 0.14, rightWidth: 0.16, sharpness: 1.68 },
      ],
    },
    {
      id: 'foreground-crest',
      parallax: 1.06,
      slices: 28,
      baseFillTop: [16, 17, 29],
      baseFillBottom: [16, 17, 27],
      mistColor: [16, 17, 27],
      mistAlpha: 0.42,
      depthDim: 0.68,
      warmthGain: 0.4,
      rimIntensity: 0.5,
      lineWidthMin: 0.5,
      lineWidthMax: 0.88,
      sliceSpan: 0.18,
      peakAnchorX: 0.36,
      fanStrength: 0.18,
      noiseFreqX: 3.9,
      noiseFreqZ: 2.2,
      noiseAmp: 0.024,
      noiseSeed: 93.1,
      baseY: 0.975,
      leftSafeMinY: 0.85,
      peaks: [
        { x: 0.32, height: 0.095, leftWidth: 0.24, rightWidth: 0.22, sharpness: 1.65 },
        { x: 0.66, height: 0.075, leftWidth: 0.18, rightWidth: 0.19, sharpness: 1.65 },
        { x: 0.94, height: 0.09, leftWidth: 0.18, rightWidth: 0.22, sharpness: 1.68 },
      ],
    },
  ];
}

function getSunMetrics(
  width: number,
  height: number,
  sunT: number,
  isMobile: boolean,
): SunMetrics {
  const t = clamp(sunT, 0, 1);
  if (isMobile) {
    const radius = Math.min(width * 0.175, height * 0.105);
    return {
      x: width * 0.725,
      y: height * lerp(0.625, 0.45, t),
      radius,
    };
  }
  const radius = Math.min(height * 0.148, width * 0.088);
  return {
    x: width * 0.775,
    y: height * lerp(0.49, 0.21, t),
    radius,
  };
}

function evaluateMacroProfile(
  nx: number,
  config: PlaneConfig,
  isMobile: boolean,
): number {
  let elevation = 0;
  for (let i = 0; i < config.peaks.length; i++) {
    const peak = config.peaks[i];
    const contribution =
      peak.height *
      asymPeak(nx, peak.x, peak.leftWidth, peak.rightWidth, peak.sharpness);
    // Soft maximum blend preserves distinct saddles instead of over-stacking domes.
    elevation = Math.max(elevation, contribution) + Math.min(elevation, contribution) * 0.24;
  }

  let yNorm = config.baseY - elevation;
  if (!isMobile) {
    // Keep the left side smoothly below 70% height without flat clamping shelves.
    const leftProtection = 1 - smoothstep(0.36, 0.56, nx);
    const minSafeY = lerp(0.24, config.leftSafeMinY, leftProtection);
    yNorm = softFloor(yNorm, minSafeY, 0.035);
  } else {
    yNorm = softFloor(yNorm, 0.555, 0.025);
  }
  return yNorm;
}

function buildPlaneRuntime(
  config: PlaneConfig,
  width: number,
  height: number,
  dpr: number,
  isMobile: boolean,
): PlaneRuntime | null {
  const totalWidth = width + PAD_X * 2;
  const stepPx = isMobile ? 4.5 : 8.5;
  const cols = Math.max(72, Math.min(220, Math.round(totalWidth / stepPx)));
  const dx = totalWidth / (cols - 1);

  const slices: SliceGeometry[] = [];
  let globalMinY = height;
  let globalMaxY = 0;
  let prevYs: Float32Array | null = null;

  for (let sIdx = 0; sIdx < config.slices; sIdx++) {
    const s = config.slices > 1 ? sIdx / (config.slices - 1) : 0;
    // Denser line spacing near the illuminated ridge crest, gently opening down the slope.
    const depth = Math.pow(s, 1.24);
    const crestFactor = Math.pow(1 - s, 1.85);

    const xs = new Float32Array(cols);
    const ys = new Float32Array(cols);
    const slopeX = new Float32Array(cols);
    const slopeZ = new Float32Array(cols);
    const curvature = new Float32Array(cols);

    let minY = height + PAD_BOTTOM;
    let maxY = -height;

    const descentNorm = depth * config.sliceSpan;
    const flattenFactor = 1 - depth * 0.42;

    for (let c = 0; c < cols; c++) {
      const worldX = -PAD_X + c * dx;
      const nx = worldX / width;
      xs[c] = worldX + PAD_X;

      const macroCrestY = evaluateMacroProfile(nx, config, isMobile);
      const crestRelief = config.baseY - macroCrestY;

      // Fan the 3D domain slightly outward with gentle eroded gully curvature down the flanks.
      const fanOffset = (nx - config.peakAnchorX) * depth * config.fanStrength;
      const gullyDrift =
        fbm2(nx * 2.6 + config.noiseSeed * 0.2, depth * 1.5, 2) * 0.042 * depth;
      const u = (nx + fanOffset + gullyDrift) * config.noiseFreqX + config.noiseSeed;
      const v = depth * config.noiseFreqZ + config.noiseSeed * 0.37;

      const ridgeVal = warpedTerrain(u, v, 4);
      const secondaryTerrace = fbm2(u * 0.55 + 1.9, v * 0.85 - 2.3, 2);

      // Modulate relief noise smoothly by local prominence so flat left foothills stay gentle.
      const prominence = clamp(crestRelief * 2.4 + 0.28, 0.24, 1.15);
      const noiseHeight =
        ((ridgeVal - 0.42) * 0.82 + secondaryTerrace * 0.24) *
        config.noiseAmp *
        prominence *
        (0.88 + 0.24 * Math.sin(s * Math.PI));

      // Blend crest profile down toward valley floor as depth increases.
      let yNorm =
        config.baseY - crestRelief * flattenFactor + descentNorm - noiseHeight;

      if (!isMobile) {
        const leftGuard = 1 - smoothstep(0.38, 0.56, nx);
        const minAllowedY = lerp(0.28, Math.max(0.705, config.leftSafeMinY - 0.01), leftGuard);
        yNorm = softFloor(yNorm, minAllowedY, 0.03);
      } else {
        yNorm = softFloor(yNorm, 0.545, 0.025);
      }

      const yPx = yNorm * height;
      ys[c] = yPx;
      if (yPx < minY) minY = yPx;
      if (yPx > maxY) maxY = yPx;
    }

    for (let c = 0; c < cols; c++) {
      const cPrev = c > 0 ? c - 1 : 0;
      const cNext = c < cols - 1 ? c + 1 : cols - 1;
      const spanX = Math.max(1, (cNext - cPrev) * dx);
      slopeX[c] = (ys[cNext] - ys[cPrev]) / spanX;

      if (prevYs !== null) {
        slopeZ[c] = clamp((ys[c] - prevYs[c]) / Math.max(4, height * 0.014), -2, 2);
      } else {
        slopeZ[c] = 0.25;
      }

      // Positive curvature marks convex local ridge spines that catch grazing light.
      const neighborAvg = 0.5 * (ys[cPrev] + ys[cNext]);
      curvature[c] = clamp((neighborAvg - ys[c]) / 1.9, 0, 1.5);
    }

    if (minY < globalMinY) globalMinY = minY;
    if (maxY > globalMaxY) globalMaxY = maxY;

    slices.push({
      xs,
      ys,
      slopeX,
      slopeZ,
      curvature,
      crestFactor,
      depthT: depth,
      minY,
      maxY,
    });
    prevYs = ys;
  }

  const cropTop = Math.max(0, Math.floor(globalMinY - 18));
  const cropBottom = Math.ceil(Math.max(height + PAD_BOTTOM, globalMaxY + 18));
  const cropHeight = Math.max(1, cropBottom - cropTop);

  const offscreen = document.createElement('canvas');
  offscreen.width = Math.max(1, Math.round(totalWidth * dpr));
  offscreen.height = Math.max(1, Math.round(cropHeight * dpr));
  const offCtx = offscreen.getContext('2d');
  if (!offCtx) {
    return null;
  }

  return {
    config,
    slices,
    cropTop,
    cropHeight,
    offscreen,
    offCtx,
  };
}

function buildStars(width: number, height: number, isMobile: boolean): readonly Star[] {
  const rand = createMulberry32(0x4d494e41);
  const count = isMobile ? 54 : 88;
  const stars: Star[] = [];
  const starPalette: readonly Rgb[] = [
    [232, 236, 255],
    [199, 196, 245],
    [244, 219, 214],
    [176, 190, 244],
  ];

  for (let i = 0; i < count; i++) {
    // Concentrate subtly toward upper sky while scattering naturally across the full width.
    const x = rand() * width;
    const yBias = Math.pow(rand(), 1.38);
    const maxY = isMobile ? height * 0.58 : height * 0.72;
    const y = yBias * maxY;

    const sizeRoll = rand();
    const radius = sizeRoll > 0.93 ? 1.25 : sizeRoll > 0.65 ? 0.85 : 0.55;
    const baseAlpha = 0.14 + rand() * 0.44;
    const tint = starPalette[Math.floor(rand() * starPalette.length)];
    stars.push({
      x,
      y,
      radius,
      baseAlpha,
      color: rgb(tint),
      glint: sizeRoll > 0.945,
    });
  }
  return stars;
}

function buildPlaneBuckets(
  config: PlaneConfig,
  sunT: number,
): readonly StrokeBucketStyle[] {
  const warmShift = clamp(sunT, 0, 1);

  // Palette progression from twilight deep indigo -> periwinkle -> lavender -> luminous lilac -> sunlit peach.
  const c0: Rgb = mixRgb([28, 31, 66], [38, 41, 82], warmShift * 0.45);
  const c1: Rgb = mixRgb([50, 58, 114], [64, 70, 130], warmShift * 0.55);
  const c2: Rgb = mixRgb([84, 98, 174], [104, 114, 192], warmShift * 0.6);
  const c3: Rgb = mixRgb([124, 134, 222], [146, 146, 232], warmShift * 0.6);
  const c4: Rgb = mixRgb([164, 146, 234], [186, 158, 240], warmShift * 0.65);
  const c5: Rgb = mixRgb([204, 168, 244], [228, 182, 234], warmShift * 0.7);
  const c6: Rgb = mixRgb([238, 166, 152], [255, 206, 174], warmShift * 0.92);

  const stops: readonly Rgb[] = [c0, c1, c2, c3, c4, c5, c6];
  const baseAlphas = [0.34, 0.5, 0.66, 0.78, 0.88, 0.94, 0.98];

  const buckets: StrokeBucketStyle[] = [];
  for (let i = 0; i < BUCKET_COUNT; i++) {
    const frac = i / (BUCKET_COUNT - 1);
    const alpha = clamp(
      baseAlphas[i] * (0.74 + config.depthDim * 0.28),
      0.18,
      0.99,
    );
    const lineWidth = lerp(
      config.lineWidthMin,
      config.lineWidthMax,
      Math.pow(frac, 1.15),
    );
    buckets.push({
      strokeStyle: rgba(stops[i], alpha),
      lineWidth,
    });
  }
  return buckets;
}

function renderPlaneToOffscreen(
  plane: PlaneRuntime,
  width: number,
  height: number,
  dpr: number,
  sun: SunMetrics,
  sunT: number,
): void {
  const { config, slices, cropTop, cropHeight, offCtx } = plane;
  const totalWidth = width + PAD_X * 2;
  const localBottom = cropHeight;

  offCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  offCtx.clearRect(0, 0, totalWidth, cropHeight);
  offCtx.lineCap = 'round';
  offCtx.lineJoin = 'round';

  const buckets = buildPlaneBuckets(config, sunT);
  const warmLift = lerp(0.56, 1.36, sunT) * config.warmthGain;
  const sunLocalX = sun.x + PAD_X;
  const sunLocalY = sun.y - cropTop;
  const glowRadiusX = Math.max(width * 0.46, sun.radius * 4.4);
  const glowRadiusY = Math.max(height * 0.42, sun.radius * 3.8);

  // Subtle vertical fill gradient inside each mountain massif for rich depth.
  const bodyFillGrad = offCtx.createLinearGradient(0, 0, 0, localBottom);
  const topTint = mixRgb(config.baseFillTop, [34, 30, 62], sunT * 0.35);
  bodyFillGrad.addColorStop(0, rgb(topTint));
  bodyFillGrad.addColorStop(0.55, rgb(config.baseFillTop));
  bodyFillGrad.addColorStop(1, rgb(config.baseFillBottom));

  // Reusable bucket index buffer per slice avoids per-frame allocations.
  const firstSlice = slices[0];
  if (!firstSlice) return;
  const pointBuckets = new Uint8Array(firstSlice.xs.length);

  for (let sIdx = 0; sIdx < slices.length; sIdx++) {
    const slice = slices[sIdx];
    const { xs, ys, slopeX, slopeZ, curvature, crestFactor, depthT } = slice;
    const len = xs.length;

    // 1. Occlusion polygon below this contour line (exact hidden-line removal!).
    // Slice 0 fills all the way to the bottom to occlude the sun and distant ranges.
    // Interior slices only need to cover down to the plane's lowest slice envelope.
    const fillFloor =
      sIdx === 0
        ? localBottom
        : Math.min(localBottom, slice.maxY - cropTop + height * 0.19);

    offCtx.beginPath();
    offCtx.moveTo(xs[0], ys[0] - cropTop);
    for (let i = 1; i < len; i++) {
      offCtx.lineTo(xs[i], ys[i] - cropTop);
    }
    offCtx.lineTo(xs[len - 1], fillFloor);
    offCtx.lineTo(xs[0], fillFloor);
    offCtx.closePath();
    offCtx.fillStyle = bodyFillGrad;
    offCtx.fill();

    // 2. Compute directional twilight illumination per vertex -> quantized tonal bucket.
    // Every 5th stratum gets a tiny engraved cadence accent like copperplate relief.
    const cadenceBoost = sIdx % 5 === 0 ? 0.055 : 0;

    for (let i = 0; i < len; i++) {
      const px = xs[i];
      const py = ys[i] - cropTop;

      const dxSun = sunLocalX - px;
      const dySun = sunLocalY - py;
      const dist = Math.hypot(dxSun, dySun) + 1;
      const dirX = dxSun / dist;
      const dirY = dySun / dist;

      // Normalized proximity to the sun's twilight radiance.
      const ndx = dxSun / glowRadiusX;
      const ndy = dySun / glowRadiusY;
      const sunProx = Math.exp(-(ndx * ndx + ndy * ndy * 1.15));

      // Surface normal alignment along screen-X slope and escarpment pitch.
      // When slopeX > 0 the slope descends to the right (normal points up-right, toward right sun).
      const nx = slopeX[i];
      const normLen = Math.hypot(nx, 1);
      const normalX = nx / normLen;
      const normalY = -1 / normLen;

      const lambert = clamp(normalX * dirX + normalY * dirY * 0.65 + 0.25, 0, 1);
      const steepShadow = clamp(1 - Math.max(0, slopeZ[i]) * 0.24, 0.45, 1.05);
      const spineCatch = curvature[i] * (0.28 + 0.52 * sunProx);

      // Combine grazing sun light, crest backlight, and convex ridge-spine highlights.
      const depthFade = 1 - depthT * 0.56;
      const rimGlow = crestFactor * (0.34 + 0.66 * sunProx) * warmLift;
      const diffuse =
        (0.16 + lambert * 0.54 * (0.48 + 0.72 * sunProx)) *
        depthFade *
        steepShadow *
        lerp(0.72, 1.22, sunT);

      const light = clamp(
        diffuse + spineCatch * depthFade + rimGlow * 0.52 + cadenceBoost,
        0,
        1,
      );

      // Push high-exposure crests near the sun into the warm peach bucket (6).
      let bucketIdx = Math.floor(light * (BUCKET_COUNT - 0.001));
      if (bucketIdx === BUCKET_COUNT - 1 && (sunProx < 0.28 || depthT > 0.58)) {
        bucketIdx = BUCKET_COUNT - 2;
      }
      pointBuckets[i] = clamp(bucketIdx, 0, BUCKET_COUNT - 1);
    }

    // 3. Stroke contiguous tonal runs with 1-vertex overlap for smooth joins and high speed.
    let runStart = 0;
    while (runStart < len - 1) {
      const bucketIdx = pointBuckets[runStart];
      let runEnd = runStart + 1;
      while (runEnd < len - 1 && pointBuckets[runEnd] === bucketIdx) {
        runEnd++;
      }

      const style = buckets[bucketIdx];
      offCtx.beginPath();
      offCtx.moveTo(xs[runStart], ys[runStart] - cropTop);
      for (let k = runStart + 1; k <= runEnd; k++) {
        offCtx.lineTo(xs[k], ys[k] - cropTop);
      }
      offCtx.strokeStyle = style.strokeStyle;
      offCtx.lineWidth = style.lineWidth;
      offCtx.stroke();

      runStart = runEnd;
    }
  }

  // 4. Dedicated backlit crest rim highlight along the silhouette ridge (slice 0).
  const crest = slices[0];
  const rimGrad = offCtx.createLinearGradient(0, 0, totalWidth, 0);
  const sunStop = clamp(sunLocalX / totalWidth, 0.15, 0.92);
  const leftRimStop = clamp(sunStop - 0.34, 0.0, sunStop - 0.05);
  const rightRimStop = clamp(sunStop + 0.26, sunStop + 0.05, 1.0);

  const coolRim: Rgb = mixRgb([120, 132, 218], [160, 150, 236], sunT * 0.6);
  const lilacRim: Rgb = mixRgb([196, 166, 245], [228, 186, 240], sunT * 0.7);
  const peachRim: Rgb = mixRgb([244, 162, 146], [255, 216, 186], sunT * 0.9);

  rimGrad.addColorStop(0, rgba(coolRim, 0.32 * config.rimIntensity));
  rimGrad.addColorStop(leftRimStop, rgba(lilacRim, 0.66 * config.rimIntensity));
  rimGrad.addColorStop(sunStop, rgba(peachRim, Math.min(1, 0.96 * config.rimIntensity)));
  rimGrad.addColorStop(rightRimStop, rgba(lilacRim, 0.72 * config.rimIntensity));
  rimGrad.addColorStop(1, rgba(coolRim, 0.42 * config.rimIntensity));

  offCtx.beginPath();
  offCtx.moveTo(crest.xs[0], crest.ys[0] - cropTop);
  for (let i = 1; i < crest.xs.length; i++) {
    offCtx.lineTo(crest.xs[i], crest.ys[i] - cropTop);
  }
  // Soft backlit halo pass.
  offCtx.save();
  offCtx.strokeStyle = rimGrad;
  offCtx.lineWidth = 3.2;
  offCtx.globalAlpha = clamp(0.18 + sunT * 0.12, 0.14, 0.32);
  offCtx.stroke();
  // Razor-crisp engraved summit edge.
  offCtx.lineWidth = 1.15;
  offCtx.globalAlpha = 0.92;
  offCtx.stroke();
  offCtx.restore();

  // 5. Atmospheric mist & subtle backlit twilight bloom clipped strictly inside the mountain mass.
  offCtx.save();
  offCtx.globalCompositeOperation = 'source-atop';

  // Soft warm rim scatter kissing upper slopes closest to the coral sun.
  const scatterR = Math.max(sun.radius * 3.1, width * 0.24);
  const scatter = offCtx.createRadialGradient(
    sunLocalX,
    sunLocalY,
    sun.radius * 0.25,
    sunLocalX,
    sunLocalY,
    scatterR,
  );
  const scatterColor = mixRgb([214, 126, 152], [255, 174, 142], sunT);
  scatter.addColorStop(0, rgba(scatterColor, 0.16 * config.warmthGain));
  scatter.addColorStop(0.45, rgba([166, 134, 224], 0.08 * config.warmthGain));
  scatter.addColorStop(1, rgba([16, 17, 27], 0));
  offCtx.fillStyle = scatter;
  offCtx.fillRect(0, 0, totalWidth, cropHeight);

  // Lower-valley aerial perspective mist separates overlapping mountain planes cleanly.
  const mistTop = Math.max(0, cropHeight * 0.42);
  const mistGrad = offCtx.createLinearGradient(0, mistTop, 0, localBottom);
  const mistTint = mixRgb(config.mistColor, [118, 92, 152], sunT * 0.28);
  mistGrad.addColorStop(0, rgba(mistTint, 0));
  mistGrad.addColorStop(0.68, rgba(mistTint, config.mistAlpha));
  mistGrad.addColorStop(1, rgba([16, 17, 27], Math.min(0.68, config.mistAlpha * 1.85)));
  offCtx.fillStyle = mistGrad;
  offCtx.fillRect(0, mistTop, totalWidth, cropHeight - mistTop);

  offCtx.restore();
}

function drawStars(
  ctx: CanvasRenderingContext2D,
  stars: readonly Star[],
  sun: SunMetrics,
  sunT: number,
  offsetX: number,
  offsetY: number,
): void {
  // Stars brighten softly as the sun dips lower into dusk.
  const visibility = lerp(1.05, 0.52, sunT);
  const clearRadius = sun.radius * 2.85;
  const clearRadiusSq = clearRadius * clearRadius;

  ctx.save();
  for (let i = 0; i < stars.length; i++) {
    const star = stars[i];
    const sx = star.x + offsetX;
    const sy = star.y + offsetY;

    const dx = sx - sun.x;
    const dy = sy - sun.y;
    const distSq = dx * dx + dy * dy;
    const sunSuppress =
      distSq < clearRadiusSq
        ? smoothstep(0.18, 1, Math.sqrt(distSq) / clearRadius)
        : 1;

    const alpha = star.baseAlpha * visibility * sunSuppress;
    if (alpha < 0.03) continue;

    ctx.fillStyle = star.color;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(sx, sy, star.radius, 0, Math.PI * 2);
    ctx.fill();

    if (star.glint) {
      const arm = star.radius * 3.1;
      ctx.strokeStyle = star.color;
      ctx.lineWidth = 0.6;
      ctx.globalAlpha = alpha * 0.48;
      ctx.beginPath();
      ctx.moveTo(sx - arm, sy);
      ctx.lineTo(sx + arm, sy);
      ctx.moveTo(sx, sy - arm);
      ctx.lineTo(sx, sy + arm);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawSunAndGlow(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  sun: SunMetrics,
  sunT: number,
  offsetX: number,
  offsetY: number,
): void {
  const cx = sun.x + offsetX;
  const cy = sun.y + offsetY;
  const r = sun.radius;

  ctx.save();

  // 1. Wide atmospheric twilight bloom that fades seamlessly to 0 before touching left copy.
  const outerHaloR = Math.min(r * 3.9, width * 0.36);
  const outerHalo = ctx.createRadialGradient(cx, cy, r * 0.55, cx, cy, outerHaloR);
  const haloInner = mixRgb([214, 96, 102], [248, 148, 120], sunT);
  const haloMid = mixRgb([122, 82, 168], [164, 112, 198], sunT);
  outerHalo.addColorStop(0, rgba(haloInner, lerp(0.24, 0.34, sunT)));
  outerHalo.addColorStop(0.38, rgba(haloMid, lerp(0.12, 0.16, sunT)));
  outerHalo.addColorStop(0.75, rgba([56, 50, 112], 0.04));
  outerHalo.addColorStop(1, 'rgba(16,17,27,0)');
  ctx.fillStyle = outerHalo;
  ctx.fillRect(0, 0, width, height);

  // 2. Crisp tight corona right around the coral solar limb.
  const corona = ctx.createRadialGradient(cx, cy, r * 0.92, cx, cy, r * 1.48);
  const coronaColor = mixRgb([240, 120, 106], [255, 178, 144], sunT);
  corona.addColorStop(0, rgba(coronaColor, lerp(0.28, 0.42, sunT)));
  corona.addColorStop(0.5, rgba(coronaColor, 0.09));
  corona.addColorStop(1, 'rgba(240,120,106,0)');
  ctx.fillStyle = corona;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.48, 0, Math.PI * 2);
  ctx.fill();

  // 3. Solid graphic coral sun disc (iconic clean edge with whisper-subtle vertical warmth).
  const discGrad = ctx.createLinearGradient(cx, cy - r, cx, cy + r);
  const sunTop = mixRgb([238, 120, 104], [255, 166, 130], sunT);
  const sunMid = mixRgb([224, 98, 92], [244, 124, 104], sunT);
  const sunBot = mixRgb([196, 74, 84], [226, 94, 88], sunT);
  discGrad.addColorStop(0, rgb(sunTop));
  discGrad.addColorStop(0.55, rgb(sunMid));
  discGrad.addColorStop(1, rgb(sunBot));

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = discGrad;
  ctx.fill();

  // Delicate luminous rim stroke makes the solid disc feel like fine silkscreen ink.
  ctx.strokeStyle = rgba(mixRgb([255, 184, 158], [255, 224, 198], sunT), 0.32);
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.restore();
}

function readRidgeDetail(event: Event): number | null {
  if (!(event instanceof CustomEvent)) {
    return null;
  }
  const detail: unknown = event.detail;
  if (typeof detail === 'number' && Number.isFinite(detail)) {
    return clamp(detail, 0, 1);
  }
  return null;
}

function findPointerHost(canvas: HTMLCanvasElement): HTMLElement {
  const header = canvas.closest('header');
  if (header instanceof HTMLElement) {
    return header;
  }
  let current: HTMLElement | null = canvas.parentElement;
  while (current !== null) {
    const pointerEvents = window.getComputedStyle(current).pointerEvents;
    if (pointerEvents !== 'none') {
      return current;
    }
    if (current.parentElement === null) {
      return current;
    }
    current = current.parentElement;
  }
  return canvas;
}

export function mountRidge(canvas: HTMLCanvasElement, reflect: (light: number, sunX: number) => void): void {
  const existingCleanup = activeCleanups.get(canvas);
  if (existingCleanup) {
    existingCleanup();
    activeCleanups.delete(canvas);
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }

  let cssWidth = 0;
  let cssHeight = 0;
  let dpr = 1;
  let isMobile = false;

  let planes: PlaneRuntime[] = [];
  let stars: readonly Star[] = [];

  let targetSunT = 0.5;
  let currentSunT = 0.5;
  let bakedSunT = -1;

  let pointerTargetX = 0;
  let pointerTargetY = 0;
  let pointerX = 0;
  let pointerY = 0;

  let rafId: number | null = null;
  let lastFrameMs = 0;
  let disposed = false;

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reducedMotion = motionQuery.matches;

  const parentHost = canvas.parentElement;
  const interactiveHost = findPointerHost(canvas);

  function bakePlanesIfNeeded(): void {
    if (planes.length === 0) return;
    if (Math.abs(currentSunT - bakedSunT) < 0.0012) return;

    const sun = getSunMetrics(cssWidth, cssHeight, currentSunT, isMobile);
    for (let i = 0; i < planes.length; i++) {
      renderPlaneToOffscreen(
        planes[i],
        cssWidth,
        cssHeight,
        dpr,
        sun,
        currentSunT,
      );
    }
    bakedSunT = currentSunT;
  }

  let reflectedLight = -1;
  function renderFrame(): void {
    if (disposed || cssWidth <= 0 || cssHeight <= 0 || !ctx) return;

    bakePlanesIfNeeded();

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssWidth, cssHeight);

    const maxShiftX = reducedMotion ? 0 : isMobile ? 8 : 17;
    const maxShiftY = reducedMotion ? 0 : isMobile ? 4 : 7.5;
    const px = pointerX * maxShiftX;
    const py = pointerY * maxShiftY;

    const sun = getSunMetrics(cssWidth, cssHeight, currentSunT, isMobile);

    drawStars(ctx, stars, sun, currentSunT, px * 0.08, py * 0.08);
    drawSunAndGlow(
      ctx,
      cssWidth,
      cssHeight,
      sun,
      currentSunT,
      px * 0.16,
      py * 0.16,
    );

    const totalWidth = cssWidth + PAD_X * 2;
    for (let i = 0; i < planes.length; i++) {
      const plane = planes[i];
      const depth = plane.config.parallax;
      ctx.drawImage(
        plane.offscreen,
        -PAD_X + px * depth,
        plane.cropTop + py * depth,
        totalWidth,
        plane.cropHeight,
      );
    }
    if (currentSunT === targetSunT && reflectedLight !== currentSunT) {
      reflect(currentSunT, sun.x / cssWidth)
      reflectedLight = currentSunT
    }
  }

  function stepAnimation(nowMs: number): void {
    rafId = null;
    if (disposed) return;

    const dtSec =
      lastFrameMs > 0 ? clamp((nowMs - lastFrameMs) / 1000, 0.001, 0.08) : 0.016;
    lastFrameMs = nowMs;

    if (reducedMotion) {
      currentSunT = targetSunT;
      pointerX = 0;
      pointerY = 0;
      renderFrame();
      return;
    }

    const sunEase = 1 - Math.exp(-dtSec / 0.075);
    const ptrEase = 1 - Math.exp(-dtSec / 0.13);

    currentSunT += (targetSunT - currentSunT) * sunEase;
    pointerX += (pointerTargetX - pointerX) * ptrEase;
    pointerY += (pointerTargetY - pointerY) * ptrEase;

    const sunDone = Math.abs(targetSunT - currentSunT) < 0.0006;
    const ptrDone =
      Math.abs(pointerTargetX - pointerX) < 0.001 &&
      Math.abs(pointerTargetY - pointerY) < 0.001;

    if (sunDone) currentSunT = targetSunT;
    if (ptrDone) {
      pointerX = pointerTargetX;
      pointerY = pointerTargetY;
    }

    renderFrame();

    if (!sunDone || !ptrDone) {
      rafId = window.requestAnimationFrame(stepAnimation);
    } else {
      lastFrameMs = 0;
    }
  }

  function scheduleRender(): void {
    if (disposed) return;
    if (reducedMotion) {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      currentSunT = targetSunT;
      pointerX = 0;
      pointerY = 0;
      renderFrame();
      return;
    }
    if (rafId === null) {
      lastFrameMs = 0;
      rafId = window.requestAnimationFrame(stepAnimation);
    }
  }

  function rebuildScene(): void {
    const rect = canvas.getBoundingClientRect();
    const nextWidth = Math.round(rect.width || canvas.clientWidth || parentHost?.clientWidth || 0);
    const nextHeight = Math.round(rect.height || canvas.clientHeight || parentHost?.clientHeight || 0);
    const nextDpr = Math.min(window.devicePixelRatio || 1, 2);

    if (nextWidth <= 0 || nextHeight <= 0) {
      return;
    }
    if (
      nextWidth === cssWidth &&
      nextHeight === cssHeight &&
      nextDpr === dpr &&
      planes.length > 0
    ) {
      return;
    }

    cssWidth = nextWidth;
    cssHeight = nextHeight;
    dpr = nextDpr;
    isMobile = cssWidth <= 700 || cssHeight > cssWidth * 1.05;

    canvas.width = Math.max(1, Math.round(cssWidth * dpr));
    canvas.height = Math.max(1, Math.round(cssHeight * dpr));

    const configs = getPlaneConfigs(isMobile);
    const nextPlanes: PlaneRuntime[] = [];
    for (let i = 0; i < configs.length; i++) {
      const built = buildPlaneRuntime(configs[i], cssWidth, cssHeight, dpr, isMobile);
      if (built) {
        nextPlanes.push(built);
      }
    }
    planes = nextPlanes;
    stars = buildStars(cssWidth, cssHeight, isMobile);
    bakedSunT = reflectedLight = -1;

    renderFrame();
  }

  function onRidgeChange(event: Event): void {
    const detail = readRidgeDetail(event);
    if (detail === null) return;
    targetSunT = detail;
    scheduleRender();
  }

  function onPointerMove(event: PointerEvent): void {
    if (reducedMotion || cssWidth <= 0 || cssHeight <= 0) return;
    const rect = interactiveHost.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const normX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const normY = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    pointerTargetX = clamp(-normX, -1, 1);
    pointerTargetY = clamp(-normY, -1, 1);
    scheduleRender();
  }

  function onPointerLeave(): void {
    if (reducedMotion) return;
    pointerTargetX = 0;
    pointerTargetY = 0;
    scheduleRender();
  }

  function onMotionChange(event: MediaQueryListEvent): void {
    reducedMotion = event.matches;
    if (reducedMotion) {
      pointerTargetX = 0;
      pointerTargetY = 0;
      pointerX = 0;
      pointerY = 0;
      currentSunT = targetSunT;
    }
    scheduleRender();
  }

  function onWindowResize(): void {
    rebuildScene();
  }

  canvas.addEventListener('ridgechange', onRidgeChange);
  interactiveHost.addEventListener('pointermove', onPointerMove, { passive: true });
  interactiveHost.addEventListener('pointerleave', onPointerLeave, { passive: true });
  if (parentHost !== null && parentHost !== interactiveHost) {
    parentHost.addEventListener('pointermove', onPointerMove, { passive: true });
    parentHost.addEventListener('pointerleave', onPointerLeave, { passive: true });
  }
  motionQuery.addEventListener('change', onMotionChange);
  window.addEventListener('resize', onWindowResize, { passive: true });

  const resizeObserver = new ResizeObserver(() => {
    rebuildScene();
  });
  resizeObserver.observe(canvas);
  if (parentHost !== null) {
    resizeObserver.observe(parentHost);
  }

  rebuildScene();

  activeCleanups.set(canvas, () => {
    disposed = true;
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    canvas.removeEventListener('ridgechange', onRidgeChange);
    interactiveHost.removeEventListener('pointermove', onPointerMove);
    interactiveHost.removeEventListener('pointerleave', onPointerLeave);
    if (parentHost !== null && parentHost !== interactiveHost) {
      parentHost.removeEventListener('pointermove', onPointerMove);
      parentHost.removeEventListener('pointerleave', onPointerLeave);
    }
    motionQuery.removeEventListener('change', onMotionChange);
    window.removeEventListener('resize', onWindowResize);
    resizeObserver.disconnect();
  });
}
