// Coordinates are CSS pixels. The still illustration is painted only when the
// light or the size changes. The lake can then sample it without redrawing it.
type Brush = CanvasRenderingContext2D;
type Palette = readonly [string, string, string];
const sky: Palette[] = [
  ["#060d24", "#10152e", "#144671"],
  ["#192454", "#473b73", "#539ac5"],
  ["#504572", "#dc766d", "#ffcb96"],
  ["#7872ac", "#ffb76d", "#ffedbe"],
];
const hills: Palette[] = [
  ["#3e4477", "#cf686b", "#dca388"],
  ["#303564", "#994e68", "#9c7990"],
  ["#252958", "#67365c", "#6c6683"],
  ["#181e42", "#3b2951", "#424663"],
  ["#12192e", "#211e3b", "#21344f"],
];

export function prng(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

export function tint([night, dusk, day]: Palette, light: number) {
  const start = light < 0.5 ? night : dusk;
  const end = light < 0.5 ? dusk : day;
  const ratio = light < 0.5 ? light * 2 : light * 2 - 1;
  const channel = (i: number) =>
    Math.round(
      parseInt(start.slice(i, i + 2), 16) * (1 - ratio) +
        parseInt(end.slice(i, i + 2), 16) * ratio,
    );
  return "rgb(" + channel(1) + "," + channel(3) + "," + channel(5) + ")";
}

function glow(ctx: Brush, x: number, y: number, r: number, shade: string) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, shade);
  g.addColorStop(1, "transparent");
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}
function circle(ctx: Brush, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 2 * Math.PI);
  ctx.fill();
}

// Rounded ridgelines at several scales, broken up with fine irregularities.
function profile(seed: number) {
  const rand = prng(seed);
  const knots = Array.from({ length: 512 }, () => rand() - 0.5);
  return (x: number) => {
    const i = Math.floor(x);
    const t = x - i;
    return (
      knots[i % 512] +
      (knots[(i + 1) % 512] - knots[i % 512]) * t * t * (3 - 2 * t)
    );
  };
}

export function createLandscape(w: number, h: number, scale: number) {
  const compact = w <= 700;
  const horizon = Math.round(h * (compact ? 0.68 : 0.643));
  const sunX = w * (compact ? 0.34 : 0.64);

  // Contours are fixed for the lifetime of this viewport. Blend the three
  // inks instead of tracing the same topography while the sun moves.
  const layers = new Map<number, HTMLCanvasElement>();
  const crop = Math.floor(h * (compact ? 0.425 : 0.17));
  function layer(light: number) {
    const existing = layers.get(light);
    if (existing) return existing;
    const image = document.createElement("canvas");
    image.width = Math.round(w * scale);
    image.height = Math.round((horizon - crop) * scale);
    const ctx = image.getContext("2d")!;
    ctx.scale(scale, scale);
    ctx.translate(0, -crop);
    const rand = prng(71);
    const radius =
      Math.min(w * 0.081, h * 0.122) *
      (compact ? 1.65 : 1) *
      (1 - 0.34 * Math.abs(2 * light - 1));
    for (let i = 0; i < hills.length; i++) {
      const noise = profile(140 + i * 317);
      const wave = (x: number) => {
        const t = x / w;
        const j = t * (compact ? 4 : 7) + i * 12;
        const slope =
          noise(j) +
          0.35 * noise(j * 3) +
          0.14 * noise(j * 8) +
          0.065 * noise(j * 19) +
          0.028 * noise(j * 47);
        const valley = Math.exp(-((t - sunX / w) ** 2) / 0.032);
        const relief = compact ? 0.165 : 0.324;
        const depth =
          0.81 - i * 0.155 + slope * 0.53 - valley * (0.3 - i * 0.047);
        return Math.min(horizon - 2, horizon - h * relief * depth);
      };
      const top = tint(hills[i], light);
      const gradient = ctx.createLinearGradient(
        0,
        wave(w * 0.5) - h * 0.12,
        0,
        horizon,
      );
      gradient.addColorStop(0, top);
      gradient.addColorStop(1, tint(hills[Math.min(i + 1, 4)], light));
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.moveTo(0, horizon + 1);
      for (let x = 0; x < w + 2; x += 2) ctx.lineTo(x, wave(x));
      ctx.lineTo(w, horizon + 1);
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.globalAlpha = (0.65 - i * 0.145) * Math.min(1, 2 * light);
      glow(ctx, sunX, horizon - h * 0.09, radius * 2.9, "#ff9159");
      ctx.globalAlpha = 0.13;
      ctx.strokeStyle = light < 0.25 ? "#908fcb" : "#ffba89";
      ctx.lineWidth = 0.65;
      // Engraved ridges roll across the shaded face, fading towards the valley.
      for (let line = 0; line < 25; line++) {
        ctx.beginPath();
        for (let x = 0; x < w + 4; x += 4) {
          const d = line * 3.5;
          const y =
            wave(x + d * 0.36) + d * (1.24 + noise(x / 81 + 45) * 0.51) + 0.6;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.restore();
      if (i >= 2) {
        for (let x = 0; x < w; x += 0.9 + rand() * 2) {
          const size =
            (i - 1) * (0.75 + rand() ** 3 * 3.6) * (0.8 + noise((8 * x) / w));
          const y = wave(x);
          ctx.fillStyle = gradient;
          circle(ctx, x, y - size * 0.22, size * 0.76);
          if (i === 4 && rand() > 0.855) {
            ctx.fillRect(x, y - size * 2, 0.9, size * 2);
            circle(ctx, x, y - size * 2, size * 0.5);
          }
        }
      }
    }

    layers.set(light, image);
    return image;
  }

  return (ctx: Brush, light: number) => {
    const sunY = h * (compact ? 0.574 - 0.111 * light : 0.431 - 0.2 * light);
    const radius =
      Math.min(w * 0.081, h * 0.122) *
      (compact ? 1.65 : 1) *
      (1 - 0.34 * Math.abs(2 * light - 1));
    const rand = prng(1329);
    const fill = ctx.createLinearGradient(0, 0, 0, horizon);
    const stops = compact ? [0, 0.52, 0.84, 1] : [0, 0.36, 0.765, 1];
    sky.forEach((trio, i) => fill.addColorStop(stops[i], tint(trio, light)));
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, w, horizon + 1);
    ctx.save();
    ctx.globalAlpha = (1 - light) * 0.95;
    for (let i = 0; i < w * 0.36; i++) {
      const x = rand() * w,
        y = rand() * horizon * 0.8;
      ctx.fillStyle = "rgba(249,238,224," + (0.22 + rand() * 0.78) + ")";
      const r = rand() ** 3 * 1.25 + 0.19;
      circle(ctx, x, y, r);
      if (i % 33 === 0) {
        ctx.fillRect(x - 0.5, y - 4, 1, 8);
        ctx.fillRect(x - 3, y - 0.5, 6, 1);
      }
    }
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    const warmth = Math.min(1, light * 2);
    ctx.globalAlpha = 0.32 + 0.55 * warmth;
    glow(ctx, sunX, sunY, radius * 3.65, light < 0.22 ? "#889dff" : "#ff7353");
    glow(ctx, sunX, sunY, radius * 1.65, "#ff7a3e");
    ctx.restore();
    const solar = ctx.createLinearGradient(0, sunY - radius, 0, sunY + radius);
    solar.addColorStop(0, tint(["#e2f7fe", "#ffedaf", "#fffddd"], light));
    solar.addColorStop(1, tint(["#8597ca", "#ff9454", "#ffda99"], light));
    ctx.fillStyle = solar;
    circle(ctx, sunX, sunY, radius);
    // Long ragged bands of cloud catch the low sun.
    const rough = profile(988);
    for (let band = 0; band < 38; band++) {
      const x = (rand() - 0.14) * w;
      const y = sunY + radius * (rand() * 2.65 - 0.65);
      const length = w * (0.025 + rand() * 0.24);
      const height = 1 + rand() * h * 0.012;
      ctx.fillStyle = band % 4 === 0 ? "#ffdda0" : "#f4977e";
      ctx.globalAlpha = (0.12 + rand() * 0.42) * warmth;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let dx = 0; dx <= length; dx += 2) {
        const t = dx / length;
        const fray = rough(7 * t + band) + rough(30 * t + band) * 0.23;
        ctx.lineTo(x + dx, y - height * (0.51 + fray) * Math.sin(Math.PI * t));
      }
      ctx.fill();
      ctx.fillRect(x + length * 0.31, y + 2, length * 0.8, 0.6);
    }
    ctx.globalAlpha = 1;

    ctx.drawImage(layer(0.5), 0, crop, w, horizon - crop);
    if (light !== 0.5) {
      ctx.globalAlpha = Math.abs(light * 2 - 1);
      ctx.drawImage(layer(light < 0.5 ? 0 : 1), 0, crop, w, horizon - crop);
      ctx.globalAlpha = 1;
    }
    // Window lights and roofs along the far bank.
    const lights: number[] = [];
    for (let x = 0; x < w; x += 1 + rand() * 6) {
      const y = horizon - 3 - rand() * 6;
      if (rand() > 0.68) {
        ctx.fillStyle = "#1a1831";
        ctx.fillRect(x, y - 1, 9, horizon - y + 2);
        ctx.fillStyle = "#633344";
        ctx.beginPath();
        ctx.moveTo(x - 1, y);
        ctx.lineTo(x + 5, y - 4);
        ctx.lineTo(x + 10, y);
        ctx.fill();
      }
      if (rand() > 0.64) {
        lights.push(x);
        ctx.fillStyle = "#ffce88";
        ctx.fillRect(x, y + 1, rand() * 2 + 0.4, 1.5);
        glow(ctx, x, y + 1, 7, "#ff942644");
      }
    }

    // Give text a quiet area without covering the illustration with a panel.
    const shade = compact
      ? ctx.createLinearGradient(0, 0, 0, h * 0.49)
      : ctx.createLinearGradient(0, 0, w * 0.66, h * 0.13);
    shade.addColorStop(0, "#0b1025f5");
    shade.addColorStop(compact ? 0.73 : 0.51, "#14142dcf");
    shade.addColorStop(1, "#16152d00");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, horizon);
    const canopy = ctx.createLinearGradient(0, 0, 0, Math.min(0.2 * h, 160));
    canopy.addColorStop(0, "#080b20ad");
    canopy.addColorStop(1, "#080b2000");
    ctx.fillStyle = canopy;
    ctx.fillRect(0, 0, w, Math.min(0.2 * h, 160));
    return { horizon, sunX, lights };
  };
}
