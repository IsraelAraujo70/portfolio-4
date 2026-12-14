import { mountRidge } from "./ridge";
import { mountStudies } from "./studies";
import { mountLake } from "./lake";

const clock = document.querySelector("time")!;
const localTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "America/Sao_Paulo",
  hour: "2-digit",
  minute: "2-digit",
});
function updateTime() {
  clock.textContent = localTime.format(new Date());
}
updateTime();
setInterval(updateTime, 15000);

const dialog = document.querySelector("dialog")!;
const article = dialog.querySelector<HTMLElement>("#study-root")!;
const buttons =
  document.querySelectorAll<HTMLButtonElement>(".projects button");
for (const [index, button] of buttons.entries()) {
  const lines = Array.from({ length: 18 }, (_, i) => {
    const angle = i * 10;
    switch (index) {
      case 0:
        return `<rect x="23" y="23" width="54" height="54" rx="6" transform="rotate(${angle} 50 50)"/>`;
      case 1:
        return `<ellipse cx="${16 + i * 4}" cy="50" rx="9" ry="${9 + 28 * Math.sin(i * 0.37) ** 2}"/>`;
      case 2:
        return `<ellipse cx="50" cy="50" rx="17" ry="42" transform="rotate(${angle} 50 50)"/>`;
      default:
        return `<path d="M12 ${32 + i * 3} Q50 ${-15 + i * 5} 88 ${32 + i * 3}"/>`;
    }
  });
  button.querySelector(".glyph")!.innerHTML =
    `<svg viewBox="0 0 100 100" aria-hidden="true" fill="none" stroke="${index % 2 ? "#ff997a" : "#b4afff"}" stroke-width="1.2">${lines.join("")}</svg>`;
  button.setAttribute("aria-haspopup", "dialog");
  button.onclick = () => {
    location.hash = button.dataset.study!;
  };
}
function showStudy() {
  const button = Array.from(buttons).find(
    (item) => item.dataset.study === location.hash.slice(1),
  );
  if (!button) {
    dialog.close();
    return;
  }
  article.dataset.study = button.dataset.study;
  article.replaceChildren();
  mountStudies(article);
  dialog.setAttribute(
    "aria-label",
    button.querySelector("strong")!.textContent!,
  );
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
window.addEventListener("hashchange", showStudy);
dialog.onclose = () => {
  if (location.hash.slice(1) === article.dataset.study) {
    history.replaceState(null, "", "#work");
    if (document.activeElement === document.body)
      document.querySelector("#work")!.scrollIntoView();
  }
};
showStudy();
dialog.onclick = (e) => {
  if (e.target !== dialog) return;
  const rect = dialog.getBoundingClientRect();
  if (
    e.clientX < rect.left ||
    e.clientX > rect.right ||
    e.clientY < rect.top ||
    e.clientY > rect.bottom
  )
    dialog.close();
};

const ridge = document.querySelector("canvas")!;
const light = document.querySelector("input")!;

const renderLake = mountLake(
  document.querySelector<HTMLCanvasElement>("#lake")!,
  ridge,
);
mountRidge(ridge, renderLake);
light.oninput = () => {
  const value = light.valueAsNumber / 100;
  ridge.dispatchEvent(new CustomEvent("ridgechange", { detail: value }));
};
