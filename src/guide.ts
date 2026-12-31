import type { Destination, Plan, Question } from "../server/protocol";
import { renderCards } from "./cards";
import { lang, t } from "./i18n";
import type { Room, RoomId } from "./rooms";

type Answer = Pick<Plan, "reply" | "steps"> & Partial<Pick<Plan, "cards">>;

// What Pingo says without the AI: on a tap, or when the server has no key.
const prepared: { label: string; answer: Answer }[] = [
  {
    label: t("What does Israel do?", "O que o Israel faz?"),
    answer: {
      reply: t(
        "He builds AI agents that use computers, and the systems that catch their mistakes. He works at Moneria, on financial systems.",
        "Ele constrói agentes de IA que usam computadores, e os sistemas que pegam os erros deles. Trabalha na Moneria, com sistemas financeiros.",
      ),
      steps: [{ target: "experience", caption: "" }],
    },
  },
  {
    label: t("Show me a bug", "Me mostra um bug"),
    answer: {
      reply: t(
        "One click, two charges. Both requests looked before either of them wrote it down.",
        "Um clique, duas cobranças. As duas requisições olharam antes de qualquer uma anotar.",
      ),
      steps: [
        { target: "refund", caption: "" },
        {
          target: "fix",
          caption: t(
            "Now looking and writing it down are a single step, so only one request gets to charge.",
            "Agora olhar e anotar são um passo só, então só uma requisição consegue cobrar.",
          ),
        },
      ],
    },
  },
  {
    label: t("What is DiveIn?", "O que é o DiveIn?"),
    answer: {
      reply: t(
        "A Mac app you talk to. It fills in forms and clicks for you, and asks before anything destructive.",
        "Um app de Mac com quem você fala. Ele preenche formulários e clica por você, e pergunta antes de algo destrutivo.",
      ),
      steps: [{ target: "divein", caption: "" }],
    },
  },
];

export function mountGuide(
  opener: HTMLButtonElement,
  rooms: Record<RoomId, Room>,
) {
  const panel = document.getElementById("guide")!;
  const find = <T extends HTMLElement>(selector: string) =>
    panel.querySelector<T>(selector)!;
  const asked = find(".asked");
  const reply = find(".reply");
  const cards = find(".pingo-cards");
  const suggest = find(".suggest");
  const input = find<HTMLInputElement>("input");
  let recent: Question["recent"] = [];
  let focus: Destination | null = null;
  let request: AbortController | undefined;
  let online = false;

  function go(target: Destination) {
    focus = target;
    const show = (id: RoomId, fixed: boolean) => {
      rooms[id].el.scrollIntoView();
      rooms[id].set(fixed);
      return rooms[id].el;
    };
    switch (target) {
      case "refund":
        show("anabasis", false).querySelector<HTMLElement>(".buy")!.click();
        break;
      case "fix":
        show("anabasis", true).querySelector<HTMLElement>(".buy")!.click();
        break;
      case "divein":
      case "agents":
      case "monitor":
        show(target, true);
        break;
      case "latency":
        show("auction", true);
        break;
      default:
        document.getElementById(target)!.scrollIntoView();
    }
  }
  function button(label: string, run: () => void) {
    const made = document.createElement("button");
    made.type = "button";
    made.textContent = label;
    made.onclick = () => {
      run();
      // The tapped button may be gone by now; keep the keyboard in the panel.
      if (document.activeElement === document.body)
        panel.focus({ preventScroll: true });
    };
    return made;
  }
  const ideas = () =>
    prepared.map(({ label, answer }) =>
      button(label, () => {
        request?.abort();
        asked.hidden = false;
        asked.textContent = label;
        present(answer);
      }),
    );
  function present(answer: Answer) {
    reply.textContent = answer.reply;
    renderCards(cards, answer.cards ?? [], go);
    const rest = [...answer.steps];
    const first = rest.shift();
    if (first) go(first.target);
    const next = () => {
      const step = rest.shift();
      suggest.replaceChildren(
        ...(step
          ? [
              button(t("Next →", "Próximo →"), () => {
                reply.textContent = step.caption;
                renderCards(cards, [], go);
                go(step.target);
                next();
              }),
            ]
          : ideas()),
      );
    };
    next();
  }
  async function ask(text: string) {
    request?.abort();
    const mine = (request = new AbortController());
    asked.hidden = false;
    asked.textContent = text;
    reply.textContent = t("Let me think…", "Deixa eu pensar…");
    renderCards(cards, [], go);
    suggest.replaceChildren();
    try {
      const response = await fetch("/api/pingo", {
        method: "POST",
        signal: mine.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, lang, focus, recent } satisfies Question),
      });
      if (!response.ok) throw Error("Pingo answered " + response.status);
      const plan = (await response.json()) as Plan;
      if (mine.signal.aborted) return;
      recent = [...recent, { question: text, answer: plan.reply }].slice(-4);
      present(plan);
    } catch {
      if (mine.signal.aborted) return;
      reply.textContent = t(
        "I couldn’t answer that right now. Try one of these, or write to Israel.",
        "Não consegui responder agora. Tente uma destas, ou escreva para o Israel.",
      );
      suggest.replaceChildren(...ideas());
    }
  }
  async function toggle(open: boolean) {
    panel.hidden = !open;
    opener.setAttribute("aria-expanded", String(open));
    if (!open) {
      request?.abort();
      opener.focus({ preventScroll: true });
      return;
    }
    if (!reply.textContent) {
      reply.textContent = t(
        "I’m Pingo. I know everything Israel built here. What do you want to see?",
        "Eu sou o Pingo. Conheço tudo que o Israel fez aqui. O que você quer ver?",
      );
      suggest.replaceChildren(...ideas());
      try {
        online = (await (await fetch("/api/pingo")).json()).enabled === true;
      } catch {
        online = false;
      }
      find("form").hidden = !online;
    }
    if (online && matchMedia("(pointer: fine)").matches) input.focus();
  }
  find("form").hidden = true;
  opener.onclick = () => void toggle(Boolean(panel.hidden));
  find(".close").onclick = () => void toggle(false);
  panel.onkeydown = (event) => {
    if (event.key === "Escape") void toggle(false);
  };
  find("form").onsubmit = (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    input.value = "";
    void ask(text);
  };
}
