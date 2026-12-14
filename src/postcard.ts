import { t } from "./i18n";
// Use the visitor's own lake, including their choice of light and the current boat position.
export async function savePostcard() {
  const lake = document.querySelector<HTMLCanvasElement>("#lake")!;
  const boat = document.querySelector<HTMLImageElement>(".boat img")!;
  const stamps = Array.from(
    document.querySelectorAll<HTMLImageElement>(".passport .stamp-book img"),
  );
  await Promise.all([
    document.fonts.ready,
    ...[boat, ...stamps].map((image) => image.decode()),
  ]);
  const card = document.createElement("canvas");
  const w = 1000,
    sceneHeight = Math.round((w * lake.height) / lake.width);
  const h = Math.min(1600, sceneHeight);
  card.width = w + 48;
  card.height = h + 174;
  const ctx = card.getContext("2d")!;
  ctx.fillStyle = "#fff1d6";
  ctx.fillRect(0, 0, card.width, card.height);
  ctx.translate(24, 24);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  ctx.translate(0, h - sceneHeight);
  ctx.drawImage(lake, 0, 0, w, sceneHeight);
  ctx.drawImage(
    document.querySelector<HTMLCanvasElement>("#surface")!,
    0,
    0,
    w,
    sceneHeight,
  );
  const scene = lake.getBoundingClientRect();
  const box = boat.parentElement!.getBoundingClientRect();
  const scale = w / scene.width;
  ctx.drawImage(
    boat,
    (box.left - scene.left) * scale,
    (box.top - scene.top) * scale,
    box.width * scale,
    box.height * scale,
  );
  ctx.restore();
  ctx.fillStyle = "#27203c";
  ctx.font = "500 55px Caveat";
  ctx.fillText(
    t("Greetings from Ouro Fino!", "Um abraço de Ouro Fino!"),
    10,
    h + 72,
    490,
  );
  ctx.font = '18px "IBM Plex Mono"';
  ctx.fillText(
    t(
      "MINAS GERAIS  /  BRAZIL     •     4/4",
      "MINAS GERAIS  /  BRASIL     •     4/4",
    ),
    14,
    h + 111,
  );
  stamps.forEach((stamp, i) => {
    ctx.save();
    ctx.translate(w - 414 + i * 118, h + 74);
    ctx.rotate(i % 2 ? 0.05 : -0.07);
    ctx.drawImage(stamp, -52, -44, 104, 88);
    ctx.restore();
  });
  const link = document.createElement("a");
  link.download = "ouro-fino.png";
  link.href = card.toDataURL();
  link.click();
}
