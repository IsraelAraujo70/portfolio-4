import "@fontsource-variable/bricolage-grotesque/standard.css";
import "@fontsource/commit-mono/400.css";
import "./style.css";
import { switchLanguage, t } from "./i18n";
import { mountGuide } from "./guide";
import { mountRooms, type RoomId } from "./rooms";

const find = <T extends HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!;

// Links people already have from the previous version of this site.
const moved: Record<string, string> = { hail: "divein", projects: "work" };
const old = moved[location.hash.slice(1)];
if (old) location.replace("#" + old);

const frame = find<HTMLButtonElement>(".frame");
const meter = find<HTMLButtonElement>(".meter");
const count = find(".meter b");
let straight = false;

function update() {
  const left =
    Object.values(rooms).filter((room) => !room.fixed).length +
    Number(!straight);
  meter
    .querySelectorAll(".dots i")
    .forEach((dot, i) => dot.classList.toggle("done", i >= left));
  meter.dataset.left = String(left);
  count.textContent = left
    ? t(`${left} bugging you`, `Gastura: ${left}`)
    : t("Nothing bugs you", "Gastura zero");
  document.documentElement.classList.toggle("calm", !left);
  find("#contact").classList.toggle("fixed", !left);
  find(".rest").textContent = left
    ? t(
        `${left} ${left > 1 ? "fixes" : "fix"} left. Take me there`,
        `Falta${left > 1 ? "m" : ""} ${left}. Me leva lá`,
      )
    : t("Nothing left to fix. Your turn.", "Não sobrou nada. Sua vez.");
}
function straighten(on: boolean) {
  straight = on;
  frame.classList.toggle("straight", on);
  frame.setAttribute(
    "aria-label",
    on
      ? t("Tilt the picture again", "Entortar o quadro de novo")
      : t("Straighten the crooked picture", "Endireitar o quadro torto"),
  );
  update();
}
const rooms = mountRooms(() => update());
update();
frame.onclick = () => straighten(!straight);
function fixAll() {
  straighten(true);
  for (const id of Object.keys(rooms) as RoomId[]) rooms[id].set(true, false);
}
find(".all").onclick = () => {
  fixAll();
  find("#work").scrollIntoView();
};
find(".rest").onclick = () => {
  const next = straight
    ? Object.values(rooms).find((room) => !room.fixed)?.el
    : find("#top");
  next?.scrollIntoView();
};
find(".lang").onclick = switchLanguage;
mountGuide(meter, rooms);
// The one explanation open by default would push the next project away on a phone.
if (matchMedia("(max-width: 620px)").matches)
  find("#anabasis details").removeAttribute("open");
find(".calm-one").onclick = () => meter.click();

const copy = find<HTMLButtonElement>(".copy");
copy.onclick = async () => {
  const email = find<HTMLAnchorElement>(".email");
  try {
    await navigator.clipboard.writeText(email.textContent!);
    copy.textContent = t("Copied", "Copiado");
  } catch {
    getSelection()?.selectAllChildren(email);
  }
};

try {
  const y = Number(sessionStorage.getItem("scroll"));
  sessionStorage.removeItem("scroll");
  if (y > 0) scrollTo({ top: y, behavior: "instant" });
} catch {
  /* Nothing to restore. */
}
