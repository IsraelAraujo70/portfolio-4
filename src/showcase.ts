import "./showcase.css";
import { t } from "./i18n";
import type { StudyId } from "./studies";

// Each project opens by showing what it does: three short beats (the problem,
// the idea, the result) played as a small animation, then three numbers.
// The full technical write-up moves into "Under the hood".

type Step = [at: number, run: (stage: HTMLElement) => void];
interface Beat {
  label: string;
  caption: string;
  steps: Step[];
  hold?: number;
}
interface Showcase {
  scene: string;
  beats: [Beat, Beat, Beat];
  numbers: [value: string, label: string][];
}

const on =
  (selector: string, name = "on") =>
  (stage: HTMLElement) =>
    stage.querySelectorAll(selector).forEach((el) => el.classList.add(name));
const off =
  (selector: string, name = "on") =>
  (stage: HTMLElement) =>
    stage.querySelectorAll(selector).forEach((el) => el.classList.remove(name));
const say = (selector: string, text: string) => (stage: HTMLElement) => {
  stage.querySelector(selector)!.textContent = text;
};
const all =
  (...runs: ((stage: HTMLElement) => void)[]) =>
  (stage: HTMLElement) =>
    runs.forEach((run) => run(stage));

// One character at a time, as if someone were typing.
function typing(
  selector: string,
  text: string,
  from: number,
  pace = 70,
): Step[] {
  return [...text].map((_, i) => [
    from + i * pace,
    say(selector, text.slice(0, i + 1)),
  ]);
}
function counting(
  selector: string,
  to: number,
  from: number,
  length: number,
  unit: string,
  digits = 1,
): Step[] {
  const frames = 18;
  return Array.from({ length: frames + 1 }, (_, i) => [
    from + (length * i) / frames,
    say(
      selector,
      ((to * i) / frames).toLocaleString(t("en-US", "pt-BR"), {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }) + unit,
    ),
  ]);
}
const bar = (name: string, from: number, to: number, label: string) =>
  `<div class="bar" style="--from:${from}%;--to:${to}%"><b>${name}</b><span><i></i></span><em>${label}</em></div>`;

const job = (key: "a" | "b", name: string) => `
  <div class="job ${key}"><b>${name}</b>
    <span class="s check">${t("Unpaid? Yes", "Em aberto? Sim")}</span>
    <span class="s claim">${t("Claim order", "Reservar pedido")}</span>
    <span class="s pay">${t("Pay $100", "Pagar $100")}</span>
  </div>`;

const showcases: Record<StudyId, Showcase> = {
  anabasis: {
    scene: `<div class="ana">
      ${job("a", t("Job A", "Tarefa A"))}
      <div class="order"><small>${t("Order #1042 · refund", "Pedido #1042 · reembolso")}</small><strong class="paid">$0</strong><span class="verdict"></span></div>
      ${job("b", t("Job B", "Tarefa B"))}
      <div class="orders">${"<i></i>".repeat(20)}</div>
      <div class="tally"><strong>18 / 20</strong><span>${t("of the possible orders pay twice", "das ordens possíveis pagam duas vezes")}</span></div>
    </div>`,
    beats: [
      {
        label: t("The bug", "O bug"),
        caption: t(
          "Two jobs see the same unpaid order. Both pay.",
          "Duas tarefas veem o mesmo pedido em aberto. As duas pagam.",
        ),
        steps: [
          [300, on(".a .check")],
          [900, on(".b .check")],
          [1600, all(on(".a .pay"), say(".paid", "$100"))],
          [
            2400,
            all(
              on(".b .pay"),
              say(".paid", "$200"),
              on(".order", "bad"),
              say(".verdict", t("Paid twice", "Pago duas vezes")),
            ),
          ],
        ],
      },
      {
        label: t("The search", "A busca"),
        caption: t(
          "Anabasis tries every possible order. 18 of 20 pay twice.",
          "O Anabasis testa todas as ordens possíveis. 18 de 20 pagam duas vezes.",
        ),
        steps: [
          ...Array.from({ length: 20 }, (_, k): Step => [
            200 + k * 95,
            on(
              `.orders i:nth-child(${k + 1})`,
              k === 6 || k === 13 ? "ok" : "fail",
            ),
          ]),
          [2300, on(".tally")],
        ],
      },
      {
        label: t("The fix", "A correção"),
        caption: t(
          "Claim the order before paying. The second job stops.",
          "Reserve o pedido antes de pagar. A segunda tarefa para.",
        ),
        steps: [
          [300, on(".a .claim")],
          [
            1000,
            all(
              on(".b .claim", "taken"),
              say(".b .claim", t("Already taken ✕", "Já reservado ✕")),
            ),
          ],
          [
            1700,
            all(
              on(".a .pay"),
              say(".paid", "$100"),
              on(".order", "good"),
              say(".verdict", t("Paid once", "Pago uma vez")),
            ),
          ],
        ],
      },
    ],
    numbers: [
      [
        t("6.2×", "6,2×"),
        t("faster checks in CI", "verificação mais rápida no CI"),
      ],
      [t("25.7M", "25,7 mi"), t("states explored", "estados explorados")],
      [
        "1",
        t(
          "real double refund caught at Moneria",
          "reembolso duplicado real pego na Moneria",
        ),
      ],
    ],
  },
  hail: {
    scene: `<div class="hail">
      <div class="book"><div class="comic"><b>SOLAR<br>DRIFT</b><span>#42</span></div><small>${t("Both hands on the book", "As duas mãos no gibi")}</small></div>
      <div class="voice"><div class="wave">${"<i></i>".repeat(11)}</div><p class="said" lang="en"></p></div>
      <div class="inventory"><small>${t("Inventory form", "Formulário do estoque")}</small>
        <label>${t("Series", "Série")}<span data-f="series"></span></label>
        <label>${t("Issue", "Edição")}<span data-f="issue"></span></label>
        <label>${t("Grade", "Nota")}<span data-f="grade"></span></label>
        <label>${t("Copies", "Cópias")}<span data-f="copies"></span></label>
        <div class="inventory-status"><span class="saved">${t("Saved ✓", "Salvo ✓")}</span><span class="keys">✕ ${t("Can’t type", "Não dá pra digitar")}</span></div>
      </div>
    </div>`,
    beats: [
      {
        label: t("Hands full", "Mãos ocupadas"),
        caption: t(
          "To type it in, you have to put the comic down.",
          "Para digitar, é preciso largar o gibi.",
        ),
        steps: [
          [300, on(".book")],
          [1100, on(".inventory", "waiting")],
          [1900, on(".keys")],
        ],
      },
      {
        label: t("Just say it", "É só falar"),
        caption: t(
          "Hail listens while you keep holding the book.",
          "O Hail escuta enquanto você segura o gibi.",
        ),
        steps: [
          [100, all(on(".book"), on(".wave"))],
          ...typing(
            ".said",
            "Solar Drift, issue 42, grade 8.5, three copies",
            400,
            55,
          ),
        ],
      },
      {
        label: t("Form filled", "Formulário preenchido"),
        caption: t(
          "Every number lands in the right field.",
          "Cada número vai para o campo certo.",
        ),
        steps: [
          [
            0,
            all(
              on(".book"),
              say(".said", "Solar Drift, issue 42, grade 8.5, three copies"),
            ),
          ],
          [
            400,
            all(say("[data-f=series]", "Solar Drift"), on("[data-f=series]")),
          ],
          [900, all(say("[data-f=issue]", "42"), on("[data-f=issue]"))],
          [
            1400,
            all(say("[data-f=grade]", t("8.5", "8,5")), on("[data-f=grade]")),
          ],
          [1900, all(say("[data-f=copies]", "3"), on("[data-f=copies]"))],
          [2500, on(".saved")],
        ],
      },
    ],
    numbers: [
      ["0", t("hands on the keyboard", "mãos no teclado")],
      ["386", t("automated tests", "testes automatizados")],
      ["24", t("releases shipped", "versões publicadas")],
    ],
  },
  agents: {
    scene: `<div class="cu">
      <div class="win you focus"><header><i></i><i></i><i></i>${t("Your notes", "Suas notas")}</header><p><span class="typed"></span><span class="caret"></span></p></div>
      <div class="win agent"><header><i></i><i></i><i></i>${t("Agent · spreadsheet", "Agente · planilha")}</header><div class="cells">${"<span></span>".repeat(12)}</div><span class="ghost"><svg width="12" height="14" viewBox="0 0 12 14" aria-hidden="true"><path d="M1 1v11l3-3 2 4 2-1-2-4h4z" fill="#1d1729" stroke="#fff" stroke-width="1"/></svg>${t("agent", "agente")}</span></div>
      <div class="bars">${bar("Terra", 69, 100, "69% → 100%")}${bar("Sonnet 5.5", 75, 100, "75% → 100%")}</div>
    </div>`,
    beats: [
      {
        label: t("A typical agent", "Um agente comum"),
        caption: t(
          "The agent takes the keyboard. Your words land in its window.",
          "O agente pega o teclado. O que você digita cai na janela dele.",
        ),
        steps: [
          ...typing(".typed", t("Ship v2 on ", "Lançar a v2 na "), 200),
          [
            1250,
            all(off(".you", "focus"), on(".agent", "focus"), on(".ghost")),
          ],
          ...typing(".cells span:nth-child(5)", t("Friday", "sexta"), 1500),
          [1500, on(".cells span:nth-child(5)", "wrong")],
        ],
      },
      {
        label: t("Background", "Em segundo plano"),
        caption: t(
          "The agent works out of sight. Your focus never moves.",
          "O agente trabalha por trás. O seu foco não sai do lugar.",
        ),
        steps: [
          [0, on(".ghost")],
          ...typing(
            ".typed",
            t(
              "Ship v2 on Friday, then review the logs.",
              "Lançar a v2 na sexta e depois revisar os logs.",
            ),
            200,
            60,
          ),
          ...Array.from({ length: 12 }, (_, k): Step => [
            300 + k * 190,
            on(`.cells span:nth-child(${k + 1})`, "ok"),
          ]),
        ],
      },
      {
        label: t("The result", "O resultado"),
        caption: t(
          "Hard tasks: from 69% to 100%, about twice as fast.",
          "Tarefas difíceis: de 69% para 100%, cerca de duas vezes mais rápido.",
        ),
        steps: [[300, on(".bars .bar")]],
      },
    ],
    numbers: [
      [
        "100%",
        t(
          "of hard tasks solved, up from 69%",
          "das tarefas difíceis resolvidas, antes 69%",
        ),
      ],
      [
        t("2.3×", "2,3×"),
        t("faster on hard tasks", "mais rápido nas tarefas difíceis"),
      ],
      ["0", t("times it takes your focus", "vezes que tira o seu foco")],
    ],
  },
  auction: {
    scene: `<div class="ixl">
      <div class="lane one"><b>${t("One line for everything", "Uma fila para tudo")}</b><div class="track"></div></div>
      <div class="lane bids"><b>${t("Bids", "Lances")}</b><div class="track"></div></div>
      <div class="lane replies"><b>${t("Replies", "Respostas")}</b><div class="track"></div></div>
      <div class="clock"><small>${t("Reply to your bid", "Resposta ao seu lance")}</small><strong>${t("0.0 s", "0,0 s")}</strong></div>
      <div class="bars">${bar(t("Bid reply", "Resposta ao lance"), 100, 3.2, t("21.6 s → 0.69 s", "21,6 s → 0,69 s"))}${bar(t("Join reply", "Entrada no leilão"), 84, 2.5, t("18.1 s → 0.55 s", "18,1 s → 0,55 s"))}${bar(t("Compute", "Computação"), 100, 46, "−54%")}</div>
    </div>`,
    beats: [
      {
        label: t("One line", "Uma fila só"),
        caption: t(
          "Bids wait behind every other message. Replies take 21 seconds.",
          "Os lances esperam atrás de todas as mensagens. A resposta leva 21 segundos.",
        ),
        steps: [
          ...Array.from({ length: 14 }, (_, k): Step => [
            k * 160,
            spawn(
              ".one .track",
              k % 3 ? "msg" : "bid",
              k % 3 ? "SMS" : t("BID", "LANCE"),
            ),
          ]),
          ...counting(".clock strong", 21.6, 200, 2600, " s"),
          [2800, on(".clock", "bad")],
        ],
      },
      {
        label: t("Two lanes", "Duas filas"),
        caption: t(
          "Bids get a lane of their own. Nothing blocks them.",
          "Os lances ganham uma fila só deles. Nada trava o caminho.",
        ),
        steps: [
          ...Array.from({ length: 14 }, (_, k): Step => [
            k * 160,
            k % 3
              ? spawn(".replies .track", "msg", "SMS")
              : spawn(".bids .track", "bid", t("BID", "LANCE")),
          ]),
          ...counting(".clock strong", 0.69, 300, 500, " s", 2),
          [900, on(".clock", "good")],
        ],
        hold: 1300,
      },
      {
        label: t("1,000 bidders", "1.000 pessoas"),
        caption: t(
          "In a load test with 1,000 bidders, replies got 31× faster.",
          "Num teste com 1.000 participantes, as respostas ficaram 31× mais rápidas.",
        ),
        steps: [[300, on(".bars .bar")]],
      },
    ],
    numbers: [
      [
        t("0.69 s", "0,69 s"),
        t(
          "median reply to a bid, from 21.6\u00a0s",
          "resposta mediana a um lance, antes 21,6\u00a0s",
        ),
      ],
      [
        "−54%",
        t("compute to send messages", "computação para enviar mensagens"),
      ],
      [
        t("1,000", "1.000"),
        t("bidders in the load test", "participantes no teste de carga"),
      ],
    ],
  },
};

function spawn(track: string, kind: string, text: string) {
  return (stage: HTMLElement) => {
    const token = document.createElement("span");
    token.className = "token " + kind;
    token.textContent = text;
    stage.querySelector(track)!.append(token);
  };
}

export function mountShowcase(
  article: HTMLElement,
  id: StudyId,
  signal: AbortSignal,
) {
  const show = showcases[id];
  const section = document.createElement("section");
  section.className = "showcase";
  section.innerHTML = `
    <div class="show-stage" aria-hidden="true"></div>
    <div class="beats" role="group" aria-label="${t("How it works, in three steps", "Como funciona, em três passos")}">
      ${show.beats.map((beat, i) => `<button type="button"><span>0${i + 1}</span>${beat.label}<i></i></button>`).join("")}
    </div>
    <div class="caption-row"><p class="beat-caption" aria-live="polite"></p><button type="button" class="replay">↻ ${t("Replay", "Ver de novo")}</button></div>
    <dl class="numbers">${show.numbers.map(([value, label]) => `<div><dt>${value}</dt><dd>${label}</dd></div>`).join("")}</dl>`;
  article.querySelector(".study__header")!.after(section);

  // Everything that was here before stays one click away, for engineers.
  const body = article.querySelector(".study__body")!;
  const deep = document.createElement("details");
  deep.className = "deep";
  deep.innerHTML = `<summary><span>${t("Under the hood", "Por dentro")}</span><small>${t("For engineers · demos, measurements and design notes", "Para engenheiros · demos, medições e notas de projeto")}</small></summary><div class="deep-body"></div>`;
  deep.querySelector(".deep-body")!.append(...Array.from(body.childNodes));
  body.append(deep);

  const stage = section.querySelector<HTMLElement>(".show-stage")!;
  const caption = section.querySelector<HTMLElement>(".beat-caption")!;
  const buttons = Array.from(
    section.querySelectorAll<HTMLButtonElement>(".beats button"),
  );
  const replay = section.querySelector<HTMLButtonElement>(".replay")!;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let timers: number[] = [];

  function render(i: number) {
    stage.innerHTML = show.scene;
    stage.dataset.beat = String(i);
  }
  // The stage keeps the height of its tallest step, so nothing below it
  // moves while the animation plays. Steps run in a hidden copy, never on
  // the live stage.
  function measure() {
    const probe = document.createElement("div");
    probe.className = "show-stage";
    probe.style.cssText =
      "position:absolute;inset:0 0 auto;visibility:hidden;pointer-events:none";
    section.append(probe);
    let tallest = 0;
    show.beats.forEach((beat, i) => {
      probe.innerHTML = show.scene;
      probe.dataset.beat = String(i);
      for (const [, run] of beat.steps) run(probe);
      tallest = Math.max(tallest, probe.offsetHeight);
    });
    probe.remove();
    stage.style.minHeight = tallest + "px";
  }

  function play(i: number) {
    seen.disconnect();
    timers.forEach(clearTimeout);
    timers = [];
    const beat = show.beats[i];
    render(i);
    caption.textContent = beat.caption;
    replay.classList.remove("ready");
    buttons.forEach((button, j) => {
      button.setAttribute("aria-pressed", String(j === i));
      button.classList.toggle("seen", j < i);
    });
    const end = Math.max(...beat.steps.map(([at]) => at)) + (beat.hold ?? 2200);
    section.style.setProperty("--beat", end + "ms");
    if (still) {
      for (const [, run] of beat.steps) run(stage);
      replay.classList.toggle("ready", i === 2);
      return;
    }
    for (const [at, run] of beat.steps)
      timers.push(window.setTimeout(run, at, stage));
    timers.push(
      window.setTimeout(() => {
        if (i < 2) play(i + 1);
        else replay.classList.add("ready");
      }, end),
    );
  }
  buttons.forEach((button, i) => (button.onclick = () => play(i)));
  replay.onclick = () => play(0);
  // Start when the scene is on screen, not while it's hidden behind something else.
  const seen = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return;
      seen.disconnect();
      play(0);
    },
    { threshold: 0.4 },
  );
  seen.observe(stage);
  let width = 0;
  const resized = new ResizeObserver(([entry]) => {
    const next = Math.round(entry.contentRect.width);
    if (!next || next === width) return;
    width = next;
    measure();
  });
  resized.observe(section);
  render(0);
  signal.addEventListener("abort", () => {
    timers.forEach(clearTimeout);
    seen.disconnect();
    resized.disconnect();
  });
}
