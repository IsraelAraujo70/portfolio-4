import type { Destination, Plan } from "../server/protocol";
import type { mountLake } from "./lake";
import "./tour.css";
import { t } from "./i18n";

const stops = [
  {
    name: "Anabasis",
    title: t("One payment.", "Um pagamento."),
    end: t("Two refunds?", "Dois reembolsos?"),
    story: t(
      "A tool that checks every possible timing of a backend, so a payment can’t be refunded twice. It caught a real bug at Moneria.",
      "Uma ferramenta que testa todas as sequências possíveis de um backend, para que um pagamento não seja reembolsado duas vezes. Pegou um bug real na Moneria.",
    ),
    action: t("See the project", "Ver o projeto"),
    x: 0.16,
    y: 0.48,
  },
  {
    name: "Hail",
    title: t("Both hands", "As duas mãos"),
    end: t("on the book.", "no gibi."),
    story: t(
      "A browser you drive by voice, so a comic store can fill in its inventory while holding the book with both hands.",
      "Um navegador controlado pela voz, para uma loja de gibis cadastrar o estoque segurando o livro com as duas mãos.",
    ),
    action: t("See the project", "Ver o projeto"),
    x: 0.375,
    y: 0.34,
  },
  {
    name: "Computer Use",
    title: t("Two windows.", "Duas janelas."),
    end: t("One keyboard.", "Um teclado."),
    story: t(
      "An AI agent that works on a Mac in the background while you keep typing. Hard benchmark tasks went from 69% to 100%.",
      "Um agente de IA que trabalha no Mac em segundo plano enquanto você continua digitando. As tarefas difíceis do benchmark foram de 69% para 100%.",
    ),
    action: t("See the project", "Ver o projeto"),
    x: 0.59,
    y: 0.56,
  },
  {
    name: "InsiderXL",
    title: t("A bid in", "Um lance em"),
    end: t("under a second.", "menos de 1 s."),
    story: t(
      "Live comic auctions over text message, built from scratch. Replies to a bid went from 21.6\u00a0s to 0.69\u00a0s.",
      "Leilões de gibis ao vivo por mensagem de texto, construídos do zero. A resposta a um lance caiu de 21,6\u00a0s para 0,69\u00a0s.",
    ),
    action: t("See the project", "Ver o projeto"),
    x: 0.83,
    y: 0.43,
  },
] as const;

export function mountTour(
  header: HTMLElement,
  lake: ReturnType<typeof mountLake>,
  openStep: (target: Destination, caption: string) => void,
  onEnd: () => void,
  onFinish: () => void,
) {
  const intro = header.querySelector<HTMLElement>(".intro")!;
  const panel = header.querySelector<HTMLElement>("#itinerary")!;
  const start = header.querySelector<HTMLButtonElement>("#tour")!;
  const route = document.createElement("div");
  route.className = "route";
  route.setAttribute("role", "group");
  route.setAttribute(
    "aria-label",
    t("Lake tour stops", "Paradas do tour pelo lago"),
  );
  route.hidden = true;
  header.querySelector(".caption")!.before(route);
  panel.innerHTML = `
    <div class="tour-head">
      <span class="eyebrow" id="stop-name"></span>
      <button class="exit" aria-label="${t("End tour", "Encerrar o tour")}" title="${t("End tour (Esc)", "Encerrar o tour (Esc)")}">×</button>
    </div>
    <div aria-live="polite" aria-atomic="true">
      <h2><span></span> <i></i></h2>
      <p></p>
    </div>
    <div class="actions">
      <button class="cta" aria-haspopup="dialog"></button>
      <button id="previous" aria-label="${t("Previous stop", "Parada anterior")}" title="${t("Previous stop", "Parada anterior")}">←</button>
      <button id="next"></button>
    </div>`;
  const next = panel.querySelector<HTMLButtonElement>("#next")!;
  const prev = panel.querySelector<HTMLButtonElement>("#previous")!;
  const detail = panel.querySelector<HTMLButtonElement>(".cta")!;
  const back = panel.querySelector<HTMLButtonElement>(".exit")!;
  const stopName = panel.querySelector<HTMLElement>("#stop-name")!;
  const beacons = stops.map((stop, i) => {
    const marker = document.createElement("button");
    marker.textContent = "0" + (i + 1);
    marker.style.left = stop.x * 100 + "%";
    marker.style.top = stop.y * 100 + "%";
    marker.setAttribute(
      "aria-label",
      marker.textContent + t(" · Visit ", " · Visitar ") + stop.name,
    );
    marker.onclick = () => visit(i);
    route.append(marker);
    return marker;
  });
  const targets: Destination[] = ["refund", "hail", "terra", "latency"];
  const boat = header.querySelector<HTMLButtonElement>(".boat")!;
  let lines: Plan["steps"] = [];
  let index = -1;
  function visit(i: number) {
    const first = index === -1;
    const stop = stops[i];
    if (!stop) {
      end();
      return;
    }
    index = i;
    header.classList.add("sailed", "touring");
    intro.hidden = true;
    panel.hidden = false;
    route.hidden = false;
    stopName.textContent = "0" + (i + 1) + " / 04   ·   " + stop.name;
    panel.querySelector("p")!.textContent = stop.story;
    boat.setAttribute(
      "aria-label",
      t("Open ", "Abrir o ") + stop.name + t(" with Pingo", " com o Pingo"),
    );
    panel.querySelector("h2 span")!.textContent = stop.title;
    panel.querySelector("h2 i")!.textContent = stop.end;

    detail.textContent = stop.action + " ↗";
    detail.onclick = () =>
      openStep(
        targets[i],
        lines.find((s) => s.target === targets[i])?.caption ?? stop.story,
      );
    prev.disabled = i === 0;
    next.textContent =
      i === stops.length - 1
        ? t("Finish ✓", "Terminar ✓")
        : t("Next →", "Próximo →");
    for (const [j, b] of beacons.entries())
      b.setAttribute("aria-current", j === i ? "step" : "false");
    lake.sail(stop);
    if (first) {
      header.scrollIntoView({ block: "start" });
      detail.focus({ preventScroll: true });
    }
    if (
      document.activeElement === document.body ||
      route.contains(document.activeElement)
    )
      detail.focus({ preventScroll: true });
  }
  function end() {
    if (index === -1) return;
    index = -1;
    onEnd();
    boat.setAttribute(
      "aria-label",
      t("Meet Pingo, the lake guide", "Conheça o Pingo, o guia do lago"),
    );
    intro.hidden = false;
    header.classList.remove("touring");
    route.hidden = true;
    panel.hidden = true;
    lake.sail({ x: 0.52, y: 0.41 });
    start.focus({ preventScroll: true });
  }
  function advance() {
    if (index < stops.length - 1) return visit(index + 1);
    end();
    onFinish();
  }
  next.onclick = advance;
  prev.onclick = () => visit(index - 1);

  back.onclick = end;
  document.addEventListener("keydown", (event) => {
    if (
      index < 0 ||
      document.querySelector("dialog[open]") ||
      event.target instanceof HTMLInputElement ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    )
      return;
    if (event.key === "Escape") end();
    if (event.key === "ArrowRight") advance();
    if (event.key === "ArrowLeft" && index > 0) visit(index - 1);
  });
  return {
    start: () => {
      lines = [];
      visit(0);
    },
    end,
    setCaptions: (steps: Plan["steps"]) => {
      lines = steps;
    },
    get current() {
      return targets[index] ?? null;
    },
    get active() {
      return index >= 0;
    },
    get index() {
      return index;
    },
    total: stops.length,
    get next() {
      return stops[index + 1]?.name ?? null;
    },
    // Move along the route and open that stop's project, staying in the tour.
    travel: (delta: number) => {
      visit(index + delta);
      if (index >= 0) detail.click();
    },
    openStop: () => detail.click(),
  };
}
