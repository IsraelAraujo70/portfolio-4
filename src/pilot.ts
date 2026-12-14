import "./pilot.css";
import { renderCards } from "./cards";
import type { Destination, Plan, Question } from "../server/protocol";
import type { mountTour } from "./tour";
import type { mountLake } from "./lake";
import type { StudyId } from "./studies";

const guideStops: Partial<Record<Destination, StudyId>> = {
  refund: "anabasis",
  fix: "anabasis",
  hail: "hail",
  "local-voice": "hail",
  terra: "agents",
  sonnet: "agents",
  ablation: "agents",
  latency: "auction",
  compute: "auction",
  assistant: "auction",
};

const sky: Partial<Record<Destination, number>> = {
  day: 1,
  sunset: 0.5,
  night: 0,
};
const sections: Partial<Record<Destination, string>> = {
  work: "work",
  experience: "experience",
  "open-source": "open-source",
  contact: "contact",
};

interface PilotOptions {
  lake: ReturnType<typeof mountLake>;
  tour: ReturnType<typeof mountTour>;
  openStudy: (id: StudyId) => void;
  jump: (section: string) => void;
  openMenu: () => void;
}

export function mountPilot({
  lake,
  tour,
  openStudy,
  jump,
  openMenu,
}: PilotOptions) {
  const bar = document.querySelector<HTMLElement>("#pilot")!;
  const panel = document.querySelector<HTMLDialogElement>("#project")!;
  const article = panel.querySelector<HTMLElement>("#study-root")!;
  const scroller = bar.querySelector<HTMLElement>(".pilot-body")!;
  const speak = bar.querySelector<HTMLElement>(".narration")!;
  const cards = bar.querySelector<HTMLElement>(".pingo-cards")!;
  const prev = bar.querySelector<HTMLButtonElement>(".go-back")!;
  const next = bar.querySelector<HTMLButtonElement>(".go-next")!;
  const position = bar.querySelector<HTMLElement>(".position")!;
  const stop = bar.querySelector<HTMLButtonElement>(".stop-run")!;
  const minimize = bar.querySelector<HTMLButtonElement>(".minimize")!;
  const intro = document.querySelector<HTMLButtonElement>("#tour")!;
  const itinerary = document.querySelector<HTMLElement>("#itinerary")!;
  const recent: Question["recent"] = [];
  let request: AbortController | undefined;
  let plan: Plan | undefined;
  let index = 0;
  let focus: Destination | null = null;
  let marker: HTMLElement | undefined;
  let enabled = false;

  function dock() {
    const container = panel.open ? panel : document.body;
    if (bar.parentElement !== container) container.append(bar);
  }

  function unmark() {
    marker?.classList.remove("pingo-focus");
    marker = undefined;
    bar.classList.remove("above-controls");
  }

  function point(element: HTMLElement | null) {
    unmark();
    if (!element) return;
    marker = element;
    element.classList.add("pingo-focus");
    if (panel.open) align();
    else if (element.matches(".caption label"))
      bar.classList.add("above-controls");
    else element.scrollIntoView({ block: "center", behavior: "instant" });
  }

  // Keep the example visible when the guide docks below the article on mobile.
  function align() {
    if (!marker || !panel.open || !article.contains(marker)) return;
    const frame = article.getBoundingClientRect();
    const box = marker.getBoundingClientRect();
    const inset = marker.matches("[role=tab]")
      ? 24
      : Math.max(15, Math.min(95, (frame.height - box.height) * 0.35));
    article.scrollTop += box.top - frame.top - inset;
  }
  new ResizeObserver(align).observe(article);

  function go(target: Destination) {
    focus = target;
    const id = guideStops[target];
    if (id) {
      if (!panel.open || panel.dataset.study !== id) openStudy(id);
      dock();
      if (target === "refund" || target === "fix") {
        panel
          .querySelector<HTMLButtonElement>(
            target === "refund" ? "[data-mode=race]" : "[data-mode=atomic]",
          )
          ?.click();
        if (target === "refund")
          panel.querySelector<HTMLButtonElement>("[data-act=run]")?.click();
        point(panel.querySelector(".rf__readout"));
        return;
      }
      const control = panel.querySelector<HTMLButtonElement>(
        'button[data-focus="' + target + '"]',
      );
      control?.click();
      if (target === "hail") {
        panel.querySelector<HTMLButtonElement>("[data-dictate]")?.click();
        point(panel.querySelector(".dc__sheet"));
      } else point(control);
      return;
    }
    panel.close();
    dock();
    const light = sky[target];
    const section = sections[target];
    if (light !== undefined) {
      jump("top");
      lake.setLight(light);
      point(document.querySelector(".caption label"));
    } else if (section) {
      jump(section);
      const destination = document.getElementById(section);
      point(destination?.querySelector("h2,h3") ?? destination);
    }
  }

  function collapse(value: boolean) {
    bar.classList.toggle("compact", value);
    minimize.setAttribute("aria-expanded", String(!value));
    minimize.setAttribute(
      "aria-label",
      value ? "Expand guide" : "Minimize guide",
    );
    minimize.title = value ? "Expand guide" : "Minimize guide";
    minimize.textContent = value ? "+" : "−";
  }

  function message(text: string) {
    dock();
    bar.hidden = false;
    collapse(false);
    speak.textContent = text;
    scroller.scrollTop = 0;
    stop.hidden = !request;
    bar.setAttribute("aria-busy", String(!!request));
    const count = plan?.steps.length ?? 0;
    prev.hidden = index === 0 || !count;
    next.hidden = count < 2;
    next.textContent = index === count - 1 ? "Finish ✓" : "Next →";
    position.textContent = request
      ? "Thinking…"
      : count > 1
        ? index + 1 + " / " + count
        : "DeepSeek";
  }

  function show(i: number) {
    const step = plan?.steps[i];
    if (!plan || !step) return;
    index = i;
    message(
      plan.steps.length === 1 || (!i && plan.cards.length)
        ? plan.reply
        : step.caption,
    );
    go(step.target);
  }

  function follow(target: Destination) {
    const match = plan?.steps.findIndex((step) => step.target === target) ?? -1;
    if (match >= 0) show(match);
    else go(target);
  }

  function cancel() {
    request?.abort();
    request = undefined;
    intro.removeAttribute("aria-busy");
    itinerary.removeAttribute("aria-busy");
  }
  function dismiss() {
    cancel();
    unmark();
    bar.hidden = true;
    cards.replaceChildren();
    cards.hidden = true;
    plan = undefined;
  }
  function interrupt() {
    if (request) dismiss();
  }
  function readFocus() {
    if (panel.open) {
      const selected = panel.querySelector<HTMLElement>(
        "button[data-focus][aria-selected=true]",
      )?.dataset.focus;
      if (selected && Object.hasOwn(guideStops, selected))
        return selected as Destination;
      if (panel.dataset.study === "anabasis")
        return panel.querySelector("[data-mode=atomic][aria-selected=true]")
          ? "fix"
          : "refund";
      if (panel.dataset.study === "hail") return "hail";
    }
    return tour.current ?? focus;
  }

  async function ask(text: string, mode: Question["mode"] = "ask") {
    const question: Question = {
      text,
      mode,
      focus: readFocus(),
      recent: mode === "ask" ? recent.slice(-4) : [],
    };
    dismiss();
    index = 0;
    const run = new AbortController();
    request = run;
    if (mode === "tour") {
      intro.setAttribute("aria-busy", "true");
      itinerary.setAttribute("aria-busy", "true");
    } else message("Pingo is finding the right spot…");
    try {
      const response = await fetch("/api/pingo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(question),
        signal: AbortSignal.any([run.signal, AbortSignal.timeout(18000)]),
      });
      if (!response.ok)
        throw Error(response.status === 429 ? "busy" : "offline");
      const result: Plan = await response.json();
      if (request !== run) return;
      cancel();
      if (mode === "tour") {
        if (tour.active) tour.setCaptions(result.steps);
        return;
      }
      recent.push({ question: text, answer: result.reply });
      if (recent.length > 4) recent.shift();
      plan = result;
      const pt =
        /[ãõç]|\b(o|as|de|sem|que|você|para|uma|dois|isso|cada|com)\b/i.test(
          result.reply,
        );
      renderCards(cards, result.cards, follow, pt);
      if (result.steps.length) show(0);
      else message(result.reply);
    } catch (error) {
      if (request !== run) return;
      cancel();
      if (mode === "ask")
        message(
          error instanceof Error && error.message === "busy"
            ? "I’m helping a few people right now. Try again in a minute or use the lake tour."
            : "I lost the connection. Ask again or use the lake tour while I reconnect.",
        );
    }
  }

  function inspect(target: Destination, caption?: string) {
    dismiss();
    if (caption) message(caption);
    go(target);
  }

  function start() {
    dismiss();
    if (panel.open || (location.hash && location.hash !== "#top")) jump("top");
    tour.start();
    if (enabled)
      void ask(
        navigator.language.startsWith("pt")
          ? "Me guie pelos quatro projetos no lago. Use português brasileiro."
          : "Take me through the four projects on the lake in English.",
        "tour",
      );
  }
  intro.onclick = start;
  prev.onclick = () => show(index - 1);
  next.onclick = () =>
    index + 1 === (plan?.steps.length ?? 0) ? dismiss() : show(index + 1);
  minimize.onclick = () => collapse(!bar.classList.contains("compact"));
  stop.onclick = dismiss;
  bar.querySelector<HTMLButtonElement>(".exit")!.onclick = dismiss;
  bar.querySelector<HTMLButtonElement>(".ask-again")!.onclick = openMenu;
  panel.querySelector<HTMLButtonElement>(".ask-here")!.onclick = openMenu;
  panel.addEventListener("close", () => {
    if (panel.open) return;
    if (bar.parentElement === panel) dismiss();
    dock();
  });
  document.addEventListener("keydown", (event) => {
    if (
      event.key !== "Escape" ||
      document.querySelector("dialog[open]") ||
      bar.hidden
    )
      return;
    dismiss();
  });
  const ready = fetch("/api/pingo")
    .then((r) => (r.ok ? r.json() : null))
    .then((status) => {
      enabled = status?.enabled === true;
      document.body.classList.toggle("online", enabled);
      return enabled;
    })
    .catch(() => false);
  return {
    ask,
    ready,
    recent,
    start,
    dismiss,
    dock,
    interrupt,
    inspect,
    leaveTour: tour.end,
  };
}
