import { t, locale, switchLanguage } from "./i18n";
import { mountChallenge, mountPassport } from "./challenges";
import { mountWorkspace } from "./workspace";
import { mountShowcase } from "./showcase";
import { mountPilot } from "./pilot";
import { mountGuide } from "./guide";
import { mountTour } from "./tour";
import { mountSound } from "./sound";
import type { StudyId } from "./studies";
import { mountStudies, isStudyId } from "./studies";
import { mountLake } from "./lake";

const clock = document.querySelector("time")!;
const localTime = new Intl.DateTimeFormat(locale, {
  hourCycle: "h23",
  timeZone: "America/Sao_Paulo",
  hour: "2-digit",
  minute: "2-digit",
});
function updateTime() {
  clock.textContent = localTime.format(new Date());
}
updateTime();
setInterval(updateTime, 15000);

const dialog = document.querySelector<HTMLDialogElement>("#project")!;
const article = dialog.querySelector<HTMLElement>("#study-root")!;
const buttons =
  document.querySelectorAll<HTMLButtonElement>(".projects button");
for (const button of buttons) {
  button.setAttribute("aria-haspopup", "dialog");
  button.onclick = () => {
    pilot.dismiss();
    if (isStudyId(button.dataset.study)) openStudy(button.dataset.study);
  };
}
let studyController: AbortController | undefined;
function showStudy() {
  studyController?.abort();
  const button = Array.from(buttons).find(
    (item) => item.dataset.study === location.hash.slice(1),
  );
  if (!button || !isStudyId(button.dataset.study)) {
    dialog.close();
    workspace.page(location.hash.slice(1));
    return;
  }
  studyController = new AbortController();
  dialog.dataset.study = button.dataset.study;
  dialog.querySelector(".share")!.textContent = t("Copy link", "Copiar link");
  const id = button.dataset.study;
  mountStudies(article, id, studyController.signal);
  mountShowcase(article, id, studyController.signal);
  mountChallenge(article, id, studyController.signal, (next) => {
    if (next === "work") {
      pilot.dismiss();
      tour.end();
      jump("work");
    } else if (tour.active) {
      const destination = Array.from(buttons).findIndex(
        (b) => b.dataset.study === next,
      );
      tour.travel(destination - tour.index);
    } else {
      pilot.dismiss();
      openStudy(next);
    }
  });
  dialog.setAttribute(
    "aria-label",
    button.querySelector("strong")!.textContent!,
  );
  workspace.showProject();
  article.scrollTop = 0;
  pilot.dock();
  pilot.greet();
}
window.addEventListener("hashchange", () => {
  pilot.dismiss();
  tour.end();
  showStudy();
});
dialog.onclose = () => {
  if (!dialog.open) studyController?.abort();
  if (!dialog.open && dialog.dataset.study === location.hash.slice(1)) {
    const from = history.state?.origin ?? "#work";
    history.replaceState(
      null,
      "",
      location.pathname + location.search + (from.startsWith("#") ? from : ""),
    );
    if (document.activeElement === document.body && from === "#work") {
      document.querySelector("#work")!.scrollIntoView();
      const id = dialog.dataset.study;
      // The desktop and iPhone views bring their home screen back on this same
      // close event, after this handler; look for the app icon a frame later.
      requestAnimationFrame(() => {
        if (dialog.open || document.activeElement !== document.body) return;
        Array.from(
          document.querySelectorAll<HTMLElement>(
            `.projects button[data-study="${id}"], .workspace [data-app="${id}"]`,
          ),
        )
          .find((el) => el.checkVisibility())
          ?.focus({ preventScroll: true });
      });
    }
  }
};
for (const dialog of document.querySelectorAll("dialog"))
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

const header = document.querySelector("header")!;
const lake = mountLake(header, () => {
  header.classList.add("sailed");
  pilot.dismiss();
  tour.end();
});
function openStudy(id: StudyId) {
  const origin = dialog.open
    ? (history.state?.origin ?? "#work")
    : location.hash || location.pathname + location.search;
  if (dialog.open) history.replaceState({ origin }, "", "#" + id);
  else history.pushState({ origin }, "", "#" + id);
  showStudy();
}
const tour = mountTour(
  header,
  lake,
  (target, caption) => pilot.inspect(target, caption),
  () => pilot.interrupt(),
  () => pilot.farewell(),
);
const sound = mountSound(header.querySelector<HTMLButtonElement>(".sound")!);
function jump(id: string) {
  const section = document.getElementById(id);
  if (!section) return;
  if (dialog.open) dialog.close();
  if (workspace.page(id)) return;
  if (location.hash !== "#" + id) history.pushState(null, "", "#" + id);
  section.scrollIntoView({ block: "start" });
}
header.querySelector<HTMLButtonElement>(".studio")!.onclick = () => {
  pilot.dismiss();
  tour.end();
  jump("about");
};
const pilot = mountPilot({ tour, lake, jump, openStudy });
const commands = mountGuide({
  tour: pilot.start,
  lake,
  openStudy,
  sound,
  pilot,
  jump,
});
const workspace = mountWorkspace({
  openStudy,
  tour: pilot.start,
  chat: () => {
    if (!pilot.chat()) commands();
  },
  leaveTour: () => {
    pilot.dismiss();
    tour.end();
  },
});
header.querySelector<HTMLButtonElement>(".boat")!.onclick = () =>
  tour.active ? tour.openStop() : commands();
if (matchMedia("(pointer:coarse)").matches) {
  header.querySelector(".scribble span")!.textContent = t(
    "Tap me!",
    "Toque aqui!",
  );
  header
    .querySelector(".boat")!
    .setAttribute(
      "aria-label",
      t(
        "Tap me! Meet Pingo, the lake guide",
        "Toque aqui! Conheça o Pingo, o guia do lago",
      ),
    );
}
mountPassport();
header.querySelector<HTMLButtonElement>(".lang")!.onclick = switchLanguage;
showStudy();
try {
  const y = Number(sessionStorage.getItem("scroll"));
  sessionStorage.removeItem("scroll");
  if (y > 0 && !dialog.open) scrollTo({ top: y, behavior: "instant" });
} catch {
  /* Nothing to restore. */
}

function copyAction(
  button: HTMLButtonElement,
  output: HTMLElement,
  value: () => string,
) {
  let timer: number;
  const original = output.textContent;
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(value());
      output.textContent = t("Copied!", "Copiado!");
    } catch {
      output.textContent = t("Select to copy", "Selecione para copiar");
      if (button === output) output.textContent = location.href;
      const range = document.createRange();
      range.selectNodeContents(
        button === output ? output : document.querySelector(".email")!,
      );
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
    clearTimeout(timer);
    timer = window.setTimeout(() => (output.textContent = original), 2400);
  };
}
const share = dialog.querySelector<HTMLButtonElement>(".share")!;
copyAction(share, share, () => location.href);
copyAction(
  document.querySelector(".copy")!,
  document.querySelector(".copy-state")!,
  () =>
    document
      .querySelector<HTMLAnchorElement>(".email")!
      .href.replace("mailto:", ""),
);
