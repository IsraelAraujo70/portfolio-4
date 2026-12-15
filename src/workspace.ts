import { isStudyId, type StudyId } from "./studies";
import "./workspace.css";
import { t } from "./i18n";

const modes = {
  lake: [
    t("Lake", "Lago"),
    "M2 14q3-3 6 0t6 0 7 0M2 19q3-3 6 0t6 0 7 0M6 10a6 6 0 0 1 12 0",
  ],
  desktop: [
    "Desktop",
    "M4 3h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V5q0-2 2-2M12 17v4m-5 0h10",
  ],
  iphone: [
    "iPhone",
    "M8 2h8q2 0 2 2v16q0 2-2 2H8q-2 0-2-2V4q0-2 2-2M10 5h4m-3 14h2",
  ],
} as const;
type Mode = keyof typeof modes;
const applications = {
  work: [t("Projects", "Projetos"), "M2 7h7l2 2h11v11H2zM2 7V5h7l2 2h9v2"],
  about: [
    t("About", "Sobre"),
    "M17 8a5 5 0 1 1-10 0 5 5 0 1 1 10 0M3 22a9 8 0 0 1 18 0",
  ],
  resume: [
    t("Résumé", "Currículo"),
    "M5 2h10l4 4v16H5zM14 2v5h5M8 11h8m-8 4h8m-8 3h5",
  ],
  tour: ["Tour", "M11 3 4 20l7-5 8 5zM11 4v11"],
  contact: [t("Contact", "Contato"), "M2 5h20v14H2zM2 6l10 8L22 6"],
  pingo: ["Pingo", ""],
  anabasis: ["Anabasis", ""],
  hail: ["Hail", ""],
  agents: ["Computer Use", ""],
  auction: ["InsiderXL", ""],
} as const;
type App = keyof typeof applications;
const projects: StudyId[] = ["anabasis", "hail", "agents", "auction"];
const windows = ["work", "about", "contact"] as const;
type PageId = (typeof windows)[number];

function icon(path: string) {
  return (
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
    path +
    '"/></svg>'
  );
}
function shortcut(id: App) {
  const [name, path] = applications[id];
  const graphic = path
    ? icon(path)
    : '<img alt="" draggable="false" src="' +
      (id === "pingo" ? "/pingo.svg" : "/stamps/" + id + ".svg") +
      '">';
  return (
    '<button data-app="' +
    id +
    '" title="' +
    name +
    '"><span class="app-icon">' +
    graphic +
    "</span><span>" +
    name +
    "</span></button>"
  );
}
const control = `<div class="view-picker" role="group" aria-label="${t("Portfolio view", "Modo do portfólio")}">${Object.entries(
  modes,
)
  .map(
    ([id, [name, path]]) =>
      `<button type="button" data-view="${id}" aria-label="${name}" title="${name}">${icon(path)}<span>${name}</span></button>`,
  )
  .join("")}</div>`;
const lights = `<div class="lights">
  <button type="button" aria-label="${t("Close window", "Fechar janela")}" title="${t("Close window", "Fechar janela")}">×</button>
  <button type="button" aria-label="${t("Minimize window", "Minimizar janela")}" title="${t("Minimize window", "Minimizar janela")}">−</button>
  <button type="button" aria-label="${t("Maximize window", "Maximizar janela")}" title="${t("Maximize window", "Maximizar janela")}">+</button>
</div>`;

interface WorkspaceActions {
  openStudy: (id: StudyId) => void;
  tour: () => void;
  chat: () => void;
  leaveTour: () => void;
}

export function mountWorkspace({
  openStudy,
  tour,
  chat,
  leaveTour,
}: WorkspaceActions) {
  const top = document.querySelector<HTMLElement>("#top")!;
  const project = document.querySelector<HTMLDialogElement>("#project")!;
  const titlebar = project.querySelector("form")!;
  const home = document.createElement("div");
  home.className = "workspace";
  home.innerHTML = `
    <div class="desk-name"><img src="/mark.svg" width="30" height="30" alt=""> Israel Araújo</div>
    <div class="phone-status" aria-hidden="true"><span class="phone-clock"></span><i></i><svg width="54" height="16" viewBox="0 0 54 16" fill="currentColor"><path d="M0 13V9h2v4zm4 0V7h2v6zm4 0V5h2v8zm4 0V3h2v10zM17 6q8-8 16 0l-2 2q-6-6-12 0zm3 3q5-5 10 0l-2 2q-3-3-6 0zm3 3q2-2 4 0l-2 2z"/><rect x="36" y="4" width="16" height="9" rx="2" fill="none" stroke="currentColor"/><rect x="38" y="6" width="12" height="5" rx="1"/></svg></div>
    <button class="profile-widget" data-app="about"><img src="/israel.jpg" alt="" width="72" height="72"><span><strong>Israel Araújo</strong><span>${t("AI &amp; Systems Engineer", "Engenheiro de IA e Sistemas")}</span><small>Ouro Fino, BR</small></span></button>
    <div class="desk-projects" role="group" aria-label="${t("Interactive projects", "Projetos interativos")}">${projects.map(shortcut).join("")}<button class="play-challenges"></button></div>
    <div class="app-dock" role="group" aria-label="Dock">${(["work", "tour", "pingo", "resume", "contact"] as const).map(shortcut).join("")}</div>`;
  top.append(home);
  top.querySelector(".logo")!.insertAdjacentHTML("afterend", control);
  const picker = top.querySelector<HTMLElement>(".view-picker")!;
  titlebar.insertAdjacentHTML("afterbegin", lights + control);
  const modalPicker = titlebar.querySelector<HTMLElement>(".view-picker")!;
  const clock = top.querySelector("time")!;
  const statusTime = home.querySelector<HTMLElement>(".phone-clock")!;
  const syncClock = () => (statusTime.textContent = clock.textContent);
  syncClock();
  new MutationObserver(syncClock).observe(clock, { childList: true });

  let mode: Mode = "lake";
  const layers: HTMLDialogElement[] = [];
  const pages = new Map<
    PageId,
    { win: HTMLDialogElement; section: HTMLElement; anchor: Comment }
  >();
  for (const id of windows) {
    const section = document.getElementById(id)!;
    const anchor = document.createComment(id);
    section.before(anchor);
    const win = document.createElement("dialog");
    win.className = "desk-window";
    win.setAttribute("aria-label", applications[id][0]);
    win.innerHTML = `<div class="window-head">${lights}<b>${applications[id][0]}</b><button class="home-button" aria-label="${t("Home", "Início")}">×</button></div><div class="window-content"></div>`;
    win.querySelector<HTMLButtonElement>(".home-button")!.onclick = () =>
      win.close();
    document.body.append(win);
    pages.set(id, { section, anchor, win });
    manage(win, win.querySelector<HTMLElement>(".window-head")!);
  }
  manage(project, titlebar);

  function sync() {
    const active = layers.filter((win) => win.open && !win.hidden);
    for (const [i, win] of layers.entries()) {
      win.style.zIndex = String(10 + i);
      win.inert = mode === "iphone" && win !== active.at(-1);
    }
    top.classList.toggle("has-window", active.length > 0);
    for (const button of home.querySelectorAll<HTMLElement>("[data-app]")) {
      const app = button.dataset.app;
      button.classList.toggle(
        "running",
        (app === project.dataset.study && project.open) ||
          Array.from(pages).some(([id, { win }]) => id === app && win.open),
      );
    }
  }
  function raise(win: HTMLDialogElement) {
    const index = layers.indexOf(win);
    if (index !== -1) layers.splice(index, 1);
    layers.push(win);
    win.hidden = false;
    sync();
  }
  function position(win: HTMLDialogElement, x: number, y: number) {
    const left = Math.max(0, Math.min(innerWidth - win.offsetWidth, x));
    const top = Math.max(48, Math.min(innerHeight - win.offsetHeight - 4, y));
    win.style.setProperty("--left", left + "px");
    win.style.setProperty("--top", top + "px");
  }
  function manage(win: HTMLDialogElement, handle: HTMLElement) {
    const [close, min, max] =
      handle.querySelectorAll<HTMLButtonElement>(".lights button");
    close.onclick = () => win.close();
    min.onclick = () => {
      win.hidden = true;
      sync();
    };
    function maximize() {
      const full = win.classList.toggle("maximized");
      max.title = full
        ? t("Restore window", "Restaurar janela")
        : t("Maximize window", "Maximizar janela");
      max.setAttribute("aria-label", max.title);
    }
    max.onclick = maximize;
    win.addEventListener("close", sync);
    win.addEventListener("pointerdown", () => raise(win));
    win.addEventListener("focusin", () => {
      if (layers.at(-1) !== win) raise(win);
    });
    handle.ondblclick = (e) => {
      if (mode === "desktop" && e.target === handle) maximize();
    };
    let dx = 0,
      dy = 0;
    handle.onpointerdown = (e) => {
      if (
        mode !== "desktop" ||
        win.classList.contains("maximized") ||
        e.button !== 0 ||
        (e.target as Element).closest("button")
      )
        return;
      const box = win.getBoundingClientRect();
      dx = e.clientX - box.left;
      dy = e.clientY - box.top;
      handle.setPointerCapture(e.pointerId);
    };
    handle.onpointermove = (e) => {
      if (handle.hasPointerCapture(e.pointerId))
        position(win, e.clientX - dx, e.clientY - dy);
    };
  }
  function showProject() {
    if (!project.open) {
      if (mode === "lake") project.showModal();
      else project.show();
    }
    raise(project);
  }
  function page(id: string) {
    if (mode === "lake") return false;
    const entry = pages.get(
      id === "experience" || id === "open-source" ? "about" : (id as PageId),
    );
    if (!entry) return false;
    const { win, section } = entry;
    if (!win.open) win.show();
    raise(win);
    const scroller = win.querySelector<HTMLElement>(".window-content")!;
    scroller.scrollTop = 0;
    if (id !== section.id)
      document
        .getElementById(id)
        ?.scrollIntoView({ block: "start", behavior: "instant" });
    return true;
  }
  // Phones get the iPhone home screen and larger screens the desktop. The lake is everywhere.
  const phone = matchMedia(
    "(max-width: 700px), (pointer: coarse) and (max-height: 500px)",
  );
  const device = (): Mode => (phone.matches ? "iphone" : "desktop");
  function offer() {
    for (const button of document.querySelectorAll<HTMLButtonElement>(
      "[data-view]",
    ))
      button.hidden =
        button.dataset.view !== "lake" && button.dataset.view !== device();
  }
  phone.addEventListener("change", () =>
    mode === "lake" ? offer() : switchTo(device()),
  );
  function switchTo(value: Mode) {
    const wasModal = project.matches(":modal");
    mode = value === "lake" ? value : device();
    offer();
    document.body.dataset.mode = mode;
    const url = new URL(location.href);
    if (mode === "lake") url.searchParams.delete("view");
    else url.searchParams.set("view", mode);
    history.replaceState(history.state, "", url);
    picker.hidden = false;
    modalPicker.hidden = mode !== "lake";
    for (const button of document.querySelectorAll<HTMLButtonElement>(
      "[data-view]",
    )) {
      button.setAttribute("aria-pressed", String(button.dataset.view === mode));
    }
    for (const { win, section, anchor } of pages.values()) {
      if (mode === "lake") {
        win.close();
        anchor.after(section);
      } else if (!win.contains(section))
        win.querySelector(".window-content")!.append(section);
    }
    if (project.open && wasModal !== (mode === "lake")) {
      project.close();
      showProject();
    }
    if (mode !== "lake") window.scrollTo({ top: 0, behavior: "instant" });
    sync();
  }
  for (const button of document.querySelectorAll<HTMLButtonElement>(
    "[data-view]",
  )) {
    button.onclick = () => switchTo(button.dataset.view as Mode);
  }
  home.onclick = (event) => {
    const app = (event.target as Element).closest<HTMLElement>("[data-app]")
      ?.dataset.app;
    if (!app) return;
    if (isStudyId(app)) {
      if (project.open && project.dataset.study === app) raise(project);
      else {
        leaveTour();
        openStudy(app);
      }
    } else if (app === "pingo") {
      if (project.open) raise(project);
      chat();
    } else if (app === "tour") {
      for (const win of layers) win.close();
      tour();
    } else if (app === "resume")
      window.open("/israel-araujo.pdf", "_blank", "noopener");
    else page(app);
  };
  window.addEventListener("resize", () => {
    if (mode !== "desktop") return;
    for (const win of layers) {
      if (
        !win.open ||
        win.hidden ||
        win.classList.contains("maximized") ||
        !win.style.getPropertyValue("--left")
      )
        continue;
      const box = win.getBoundingClientRect();
      position(win, box.left, box.top);
    }
  });
  document.addEventListener("keydown", (event) => {
    if (
      event.key !== "Escape" ||
      mode === "lake" ||
      document.querySelector("dialog:modal")
    )
      return;
    layers
      .filter((win) => win.open && !win.hidden)
      .at(-1)
      ?.close();
  });
  const preferred = new URL(location.href).searchParams.get("view");
  switchTo(
    preferred === "desktop" || preferred === "iphone" ? preferred : "lake",
  );
  return { showProject, page };
}
