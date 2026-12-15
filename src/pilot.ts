import "./pilot.css";
import { renderCards } from "./cards";
import type { Destination, Plan, Question } from "../server/protocol";
import type { mountTour } from "./tour";
import type { mountLake } from "./lake";
import { isStudyId, type StudyId } from "./studies";
import { lang, pt, t } from "./i18n";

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

const copy = pt
  ? {
      placeholder: "Pergunte ao Pingo…",
      greeting: (name: string) =>
        "Este é o " +
        name +
        ". A animação mostra o projeto em três passos. Pode me perguntar o que quiser.",
      farewell:
        "Esses são os quatro lagos. Quer continuar a conversa? Pode perguntar aqui ou falar direto com o Israel.",
      hint: "Me dá uma pista",
      playing: "Boa sorte! Se travar, me peça uma pista.",
      contact: "Falar com o Israel",
      resume: "Ver o currículo (em inglês)",
      starters: {
        lake: ["Quem é o Israel?", "Por onde eu começo?", "Como falo com ele?"],
        anabasis: [
          "Explica de um jeito simples",
          "Mostra a correção",
          "Quanto tempo leva a verificação?",
        ],
        hail: [
          "Explica de um jeito simples",
          "Por que criar um navegador pra isso?",
          "Roda na minha máquina?",
        ],
        agents: [
          "Explica de um jeito simples",
          "Como isso foi medido?",
          "E sem a acessibilidade?",
        ],
        auction: [
          "Explica de um jeito simples",
          "Quanto de computação economizou?",
          "O que o assistente de IA faz?",
        ],
      },
    }
  : {
      placeholder: "Ask Pingo anything…",
      greeting: (name: string) =>
        "This is " +
        name +
        ". The animation shows it in three steps. Ask me anything.",
      farewell:
        "That’s all four lakes. Want to keep going? Ask me here, or talk to Israel directly.",
      hint: "Give me a hint",
      playing: "Good luck! If you get stuck, ask me for a hint.",
      contact: "Get in touch",
      resume: "Read the résumé",
      starters: {
        lake: [
          "Who is Israel?",
          "Where should I start?",
          "How do I reach him?",
        ],
        anabasis: [
          "Explain it simply",
          "Show me the fix",
          "How long does the check take?",
        ],
        hail: [
          "Explain it simply",
          "Why build a browser for this?",
          "Does it run on my machine?",
        ],
        agents: [
          "Explain it simply",
          "How was this measured?",
          "What happens without accessibility?",
        ],
        auction: [
          "Explain it simply",
          "How much compute did it save?",
          "What does the AI assistant do?",
        ],
      },
    };
type Shortcut = { label: string; run: () => void };

type StudyView = "title" | "detail";

interface PilotOptions {
  lake: ReturnType<typeof mountLake>;
  tour: ReturnType<typeof mountTour>;
  openStudy: (id: StudyId) => void;
  jump: (section: string) => void;
}

export function mountPilot({ lake, tour, openStudy, jump }: PilotOptions) {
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
  const asked = bar.querySelector<HTMLElement>(".asked")!;
  const chips = bar.querySelector<HTMLElement>(".suggest")!;
  const form = bar.querySelector<HTMLFormElement>(".pilot-ask")!;
  const field = form.querySelector("input")!;
  const nav = bar.querySelector<HTMLElement>(".pilot-actions")!;
  const wide = matchMedia("(min-width:1050px)");
  const used = new Set<string>();
  const questionKey = (text: string) =>
    (panel.open ? panel.dataset.study : "lake") + ":" + text;
  field.placeholder = copy.placeholder;
  const recent: Question["recent"] = [];
  let request: AbortController | undefined;
  let plan: Plan | undefined;
  let index = 0;
  let focus: Destination | null = null;
  let marker: HTMLElement | undefined;
  let enabled = false;
  let muted = false;
  const mute = (value: boolean) => {
    muted = value;
    if (value) document.body.classList.add("guide-closed");
  };

  function dock() {
    const container = panel.open ? panel : document.body;
    if (bar.parentElement !== container) container.append(bar);
  }

  const detailObserver = new ResizeObserver(align);

  function unmark() {
    detailObserver.disconnect();
    marker?.classList.remove("pingo-focus");
    marker = undefined;
    bar.classList.remove("above-controls");
  }

  function point(element: HTMLElement | null) {
    unmark();
    if (!element) return;
    marker = element;
    element.classList.add("pingo-focus");
    if (panel.open) {
      align();
      detailObserver.observe(article);
    } else if (element.matches(".caption label"))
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

  function go(target: Destination, view: StudyView = "detail") {
    focus = target;
    const id = guideStops[target];
    if (id) {
      if (!panel.open || panel.dataset.study !== id) openStudy(id);
      dock();
      if (view === "title") {
        unmark();
        article.scrollTop = 0;
        return;
      }
      // Demos live in the folded technical section.
      panel.querySelector("details.deep")?.setAttribute("open", "");
      if (target === "refund" || target === "fix") {
        panel
          .querySelector<HTMLButtonElement>(
            target === "refund" ? "[data-mode=race]" : "[data-mode=atomic]",
          )
          ?.click();
        point(panel.querySelector(".rf__readout"));
        return;
      }
      const control = panel.querySelector<HTMLButtonElement>(
        'button[data-focus="' + target + '"]',
      );
      control?.click();
      if (target === "hail") {
        point(panel.querySelector(".comic-game"));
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
      value
        ? t("Expand guide", "Expandir o guia")
        : t("Minimize guide", "Minimizar o guia"),
    );
    minimize.title = value
      ? t("Expand", "Expandir")
      : t("Minimize", "Minimizar");
    minimize.textContent = value ? "+" : "−";
  }

  // Questions worth asking from where the visitor is standing.
  function suggest(shortcuts: Shortcut[]) {
    const study = panel.open ? panel.dataset.study : undefined;
    const questions =
      enabled && !request && !shortcuts.length
        ? [
            ...(panel.querySelector(".quest[data-started] .reward[hidden]")
              ? [copy.hint]
              : []),
            ...copy.starters[isStudyId(study) ? study : "lake"],
          ]
            .filter((question) => !used.has(questionKey(question)))
            .map((label) => ({ label, run: () => void ask(label) }))
        : [];
    const options = [...shortcuts, ...questions].slice(0, 3);
    chips.hidden = !options.length;
    chips.replaceChildren(
      ...options.map(({ label, run }) => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.textContent = label;
        chip.onclick = run;
        return chip;
      }),
    );
    chips.classList.toggle("more", chips.scrollWidth > chips.clientWidth);
  }

  function message(text: string, shortcuts: Shortcut[] = []) {
    dock();
    bar.hidden = false;
    // While the guide talks, its column is there; once the visitor closes
    // it (×, Escape or Done) the project takes the whole width.
    document.body.classList.remove("guide-closed");
    collapse(false);
    speak.textContent = text;
    scroller.scrollTop = 0;
    const busy = !!request;
    stop.hidden = !busy;
    bar.setAttribute("aria-busy", String(busy));
    form.hidden = !enabled;
    const count = plan?.steps.length ?? 0;
    const more = index < count - 1;
    prev.hidden = !(index > 0 || (tour.active && !count && tour.index > 0));
    next.hidden = !(more || tour.active || count > 1);
    next.textContent = more
      ? t("Continue →", "Continuar →")
      : !tour.active
        ? t("Done ✓", "Pronto ✓")
        : tour.next
          ? t("Next stop: ", "Próxima parada: ") + tour.next + " →"
          : t("Finish tour ✓", "Terminar o tour ✓");
    nav.hidden = busy || (prev.hidden && next.hidden);
    position.textContent = busy
      ? t("Thinking…", "Pensando…")
      : count > 1
        ? index + 1 + " / " + count
        : tour.active
          ? t("Stop ", "Parada ") +
            (tour.index + 1) +
            t(" of ", " de ") +
            tour.total
          : "";
    suggest(shortcuts);
  }

  function show(i: number, view: StudyView) {
    const step = plan?.steps[i];
    if (!plan || !step) return;
    index = i;
    go(step.target, view);
    // The answer always comes first; later steps narrate themselves.
    message(i ? step.caption : plan.reply);
  }

  // Keep the tour going from inside a project, without sending the visitor
  // back to the lake to find the next stop.
  function travel(delta: number) {
    if (delta > 0 && !tour.next) {
      panel.close();
      tour.end();
      farewell();
      return;
    }
    tour.travel(delta);
  }

  // The end of the tour, from the lake or from inside the last project.
  function farewell() {
    plan = undefined;
    index = 0;
    asked.hidden = true;
    cards.hidden = true;
    message(copy.farewell, [
      {
        label: copy.contact + " ↗",
        run: () => {
          dismiss();
          jump("contact");
        },
      },
      {
        label: copy.resume + " ↗",
        run: () => window.open("/israel-araujo.pdf", "_blank", "noopener"),
      },
    ]);
  }

  function follow(target: Destination) {
    const match = plan?.steps.findIndex((step) => step.target === target) ?? -1;
    if (match >= 0) show(match, "detail");
    else go(target);
  }

  function cancel() {
    request?.abort();
    request = undefined;
  }
  // Clear the conversation before showing something new in the same panel.
  function reset() {
    cancel();
    unmark();
    bar.hidden = true;
    cards.replaceChildren();
    cards.hidden = true;
    asked.hidden = true;
    index = 0;
    plan = undefined;
  }
  // Close the guide. Keyboard focus moves to the closest visible way back in.
  function dismiss() {
    const focused = bar.contains(document.activeElement);
    reset();
    if (!focused) return;
    const ways = panel.open
      ? [
          "#project .ask-here",
          "#project > form > button:last-child",
          "#project .lights button",
        ]
      : ["#top nav .commands", '.app-dock [data-app="pingo"]', "#tour"];
    ways
      .map((way) => document.querySelector<HTMLElement>(way))
      .find((el) => el?.checkVisibility({ visibilityProperty: true }))
      ?.focus({ preventScroll: true });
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
      lang,
      focus: readFocus(),
      recent: mode === "ask" ? recent.slice(-4) : [],
    };
    reset();
    index = 0;
    const run = new AbortController();
    request = run;
    if (mode === "ask") {
      used.add(questionKey(text));
      asked.textContent = text;
      asked.hidden = false;
      message(t("Let me show you…", "Já te mostro…"));
    }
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
      renderCards(cards, result.cards, follow);
      if (
        result.steps.length &&
        !/^(give me a hint|me dá uma pista)$/i.test(text)
      )
        show(0, "detail");
      else message(result.reply);
    } catch (error) {
      if (request !== run) return;
      cancel();
      if (mode === "ask")
        message(
          error instanceof Error && error.message === "busy"
            ? t(
                "I’m helping a few people right now. Try again in a minute or use the lake tour.",
                "Estou ajudando algumas pessoas agora. Tente de novo em um minuto ou siga o tour pelo lago.",
              )
            : t(
                "I lost the connection. Ask again or use the lake tour while I reconnect.",
                "Perdi a conexão. Pergunte de novo ou siga o tour pelo lago enquanto eu reconecto.",
              ),
        );
    }
  }

  function inspect(target: Destination, caption: string) {
    reset();
    go(target, "title");
    message(caption);
  }

  // Open the conversation beside the project. False when there is nowhere to
  // have one, so the caller can fall back to the command menu.
  function compose() {
    if (!enabled || !panel.open) return false;
    mute(false);
    if (bar.hidden) message(copy.greeting(panel.getAttribute("aria-label")!));
    collapse(false);
    field.focus();
    return true;
  }

  // On a wide screen the guide waits beside each project, unless dismissed.
  function greet() {
    if (
      !enabled ||
      muted ||
      !bar.hidden ||
      !panel.open ||
      !wide.matches ||
      document.body.dataset.mode === "iphone"
    )
      return;
    message(copy.greeting(panel.getAttribute("aria-label")!));
  }

  function start() {
    reset();
    if (panel.open || (location.hash && location.hash !== "#top")) jump("top");
    tour.start();
    if (enabled)
      void ask(
        t(
          "Take me through the four projects on the lake.",
          "Me guie pelos quatro projetos no lago.",
        ),
        "tour",
      );
  }
  // A challenge just started: stay beside it with a hint ready.
  article.addEventListener("challenge", () => {
    if (!enabled || bar.hidden) return;
    message(copy.playing);
    if (!wide.matches || document.body.dataset.mode === "iphone")
      collapse(true);
  });
  article.addEventListener("focusin", (event) => {
    if (
      !bar.hidden &&
      event.target instanceof Element &&
      event.target.closest(".activity") &&
      (!wide.matches || document.body.dataset.mode === "iphone")
    )
      collapse(true);
  });
  intro.onclick = start;
  prev.onclick = () => (index > 0 ? show(index - 1, "title") : travel(-1));
  next.onclick = () => {
    if (index < (plan?.steps.length ?? 0) - 1) show(index + 1, "title");
    else if (tour.active) travel(1);
    else {
      dismiss();
      document.body.classList.add("guide-closed");
    }
  };
  const send = form.querySelector("button")!;
  field.addEventListener("input", () => (send.disabled = !field.value.trim()));
  send.disabled = true;
  form.onsubmit = (event) => {
    event.preventDefault();
    const text = field.value.trim();
    if (!text) return;
    field.value = "";
    send.disabled = true;
    void ask(text);
  };
  minimize.onclick = () => collapse(!bar.classList.contains("compact"));
  stop.onclick = () => {
    cancel();
    message(
      t(
        "Stopped. Ask me something else?",
        "Parei. Quer perguntar outra coisa?",
      ),
    );
    field.focus();
  };
  bar.querySelector<HTMLButtonElement>(".exit")!.onclick = () => {
    mute(true);
    dismiss();
  };
  panel.querySelector<HTMLButtonElement>(".ask-here")!.onclick = compose;
  panel.addEventListener("cancel", (event) => {
    if (bar.hidden || !bar.contains(document.activeElement)) return;
    event.preventDefault();
    mute(true);
    dismiss();
  });
  panel.addEventListener("close", () => {
    if (panel.open) return;
    if (bar.parentElement === panel) dismiss();
    dock();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || bar.hidden) return;
    // The modal project view handles this through its cancel event above.
    if (
      panel.open &&
      !panel.matches(":modal") &&
      bar.contains(document.activeElement)
    ) {
      event.preventDefault();
      event.stopImmediatePropagation();
      mute(true);
      dismiss();
      return;
    }
    if (document.querySelector("dialog[open]")) return;
    dismiss();
  });
  const ready = fetch("/api/pingo")
    .then((r) => (r.ok ? r.json() : null))
    .then((status) => {
      enabled = status?.enabled === true;
      document.body.classList.toggle("online", enabled);
      document.body.classList.toggle("offline", !enabled);
      greet();
      return enabled;
    })
    .catch(() => {
      document.body.classList.add("offline");
      return false;
    });
  return {
    ask,
    ready,
    recent,
    start,
    dismiss,
    dock,
    interrupt,
    inspect,
    compose,
    greet,
    farewell,
    chat: () => {
      if (!enabled) return false;
      mute(false);
      if (panel.open) return compose();
      if (bar.hidden)
        message(
          t(
            "I’m Pingo. Want to meet Israel or try a challenge?",
            "Sou o Pingo! Quer conhecer o Israel ou resolver um desafio?",
          ),
        );
      collapse(false);
      field.focus();
      return true;
    },
    leaveTour: tour.end,
  };
}
