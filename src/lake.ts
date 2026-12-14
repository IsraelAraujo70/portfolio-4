// Mirror narrow strips of the hillside with a horizontal displacement for each ripple.
export function mountLake(canvas: HTMLCanvasElement, ridge: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  return (light: number, sunX: number) => {
    const w = (canvas.width = ridge.width);
    const h = (canvas.height = ridge.height);
    if (!w || !h) return;
    const scale = w / canvas.clientWidth;
    const y = Math.floor(h * (canvas.clientWidth < 701 ? 0.81 : 0.74));
    let seed = 438;
    function random() {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    }
    ctx.fillStyle = "#131223";
    ctx.fillRect(0, y - 4 * scale, w, h - y + 4 * scale);
    for (let i = 0; i < w / scale; i += 2) {
      const x = i * scale;
      const size =
        scale *
        (0.6 + Math.sin(i / 45) ** 4 + Math.sin(i / 100) ** 6) *
        (2 + random() * 6);
      ctx.beginPath();
      ctx.ellipse(x, y - size * 0.66, size * 0.72, size, 0, 0, Math.PI * 2);
      ctx.fill();
      if (random() < 0.07) {
        ctx.fillStyle = "#ffb778";
        ctx.fillRect(x, y - 3 * scale, scale, scale);
        ctx.fillStyle = "#131223";
      }
    }
    const sky = ctx.createLinearGradient(0, y, 0, h);
    sky.addColorStop(0, "#544b71");
    sky.addColorStop(1, "#11121e");
    ctx.fillStyle = sky;
    ctx.fillRect(0, y, w, h - y);
    ctx.globalAlpha = 0.56;
    for (let j = 0; j < h - y; j += 2) {
      const wave = (random() - 0.5) * (3 + j / 8) * scale;
      ctx.drawImage(ridge, 0, y - j * 1.65, w, 3, wave, y + j, w, 2);
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 1800; i++) {
      const t = random();
      const x = random() * w;
      const glow = Math.exp(-(((x / w - sunX) / (0.035 + 0.09 * t)) ** 2));
      ctx.fillStyle =
        glow > random()
          ? `rgba(255,169,120,${(0.32 + light) * random() * (1 - t)})`
          : `rgba(189,183,253,${random() * 0.26 * (1 - t)})`;
      ctx.fillRect(
        x,
        y + t * (h - y),
        random() * (2 + t * 35) * scale,
        scale * (0.25 + random() * 0.7),
      );
    }
    // The lamps along the far bank leave broken, vertical reflections.
    ctx.save();
    ctx.translate(0, y);
    ctx.scale(scale, scale);
    for (let x = 12; x < canvas.clientWidth; x += 53 + random() * 47) {
      ctx.fillStyle = "#171528";
      ctx.fillRect(x, -12, 1, 12);
      const halo = ctx.createRadialGradient(x, -12, 0, x, -12, 8);
      halo.addColorStop(0, "#ffe2a6");
      halo.addColorStop(0.25, "#ffb97466");
      halo.addColorStop(1, "#fb783000");
      ctx.fillStyle = halo;
      ctx.fillRect(x - 8, -20, 16, 16);
      for (let j = 1; j < 28; j += random() * 4 + 1) {
        ctx.fillStyle = `rgba(255,193,132,${random() * 0.6 * (1 - j / 28)})`;
        ctx.fillRect(x - random() * 3, j, random() * 6, 1);
      }
    }
    ctx.restore();
    const shadow = ctx.createLinearGradient(0, y, 0, h);
    shadow.addColorStop(0, "#10111b00");
    shadow.addColorStop(1, "#10111be8");
    ctx.fillStyle = shadow;
    ctx.fillRect(0, y, w, h - y);
  };
}
