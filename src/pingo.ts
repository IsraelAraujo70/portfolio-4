// What Pingo says. He asks the server when the AI is on and falls back to
// prepared answers, matched by keyword, when it is off or busy.
import type { Destination, Plan, Question } from "../server/protocol";
export type { Destination };
export type Lang = "en" | "pt";
export type Answer = Plan & { live: boolean };

type Prepared = {
  id: string;
  ask: [string, string];
  match: RegExp;
  reply: [string, string];
  target?: Destination;
};
export const prepared: Prepared[] = [
  {
    id: "who",
    ask: ["What does Israel do?", "O que o Israel faz?"],
    match:
      /who|israel|\bdo(es)?\b|quem|faz|work|trabalh|job|experien|moneria|curr[ií]c|resum/i,
    target: "experience",
    reply: [
      "He builds AI agents that use computers, and the systems that catch their mistakes. He works at Moneria, on financial systems.",
      "Ele constrói agentes de IA que usam computadores, e os sistemas que pegam os erros deles. Trabalha na Moneria, com sistemas financeiros.",
    ],
  },
  {
    id: "bug",
    ask: ["Show me a double charge", "Me mostra uma cobrança dupla"],
    match:
      /anabasis|bug|charge|twice|refund|cobran|duas|dupl|reembols|model|tla/i,
    target: "refund",
    reply: [
      "One click, two charges: both requests looked before either wrote it down. Anabasis finds that order of events before your customer does.",
      "Um clique, duas cobranças: as duas requisições olharam antes de qualquer uma anotar. O Anabasis acha essa ordem antes do seu cliente.",
    ],
  },
  {
    id: "divein",
    ask: ["What is DiveIn?", "O que é o DiveIn?"],
    match: /dive|voice|voz|mac\b|hail/i,
    target: "divein",
    reply: [
      "A Mac app you talk to. It fills in forms and clicks for you, and asks before anything destructive.",
      "Um app de Mac com quem você fala. Ele preenche formulários e clica por você, e pergunta antes de algo destrutivo.",
    ],
  },
  {
    id: "agents",
    ask: ["Can AI use a computer?", "IA consegue usar um computador?"],
    match: /agent|computer|computador|\bai\b|\bia\b|cursor|teclado|keyboard/i,
    target: "agents",
    reply: [
      "Yes, without stealing yours. Israel’s fork of computer-use works in its own window while you type in another.",
      "Sim, sem roubar o seu. O fork do computer-use que o Israel fez trabalha na janela dele enquanto você digita em outra.",
    ],
  },
  {
    id: "auction",
    ask: ["How fast is a bid?", "Quão rápido é um lance?"],
    match:
      /insider|auction|bid|leil|lance|fast|slow|r[áa]pid|comic|gibi|metropolis/i,
    target: "latency",
    reply: [
      "In a staging test with 1,000 invited people, the median reply to a bid fell from 21.6 seconds to 0.69.",
      "Num teste em homologação com 1.000 convidados, a resposta mediana a um lance caiu de 21,6 segundos para 0,69.",
    ],
  },
  {
    id: "monitor",
    ask: ["Why write a display driver?", "Por que fazer um driver de tela?"],
    match: /sm768|driver|monitor|display|tela|cpu|fan|ventoinha/i,
    target: "monitor",
    reply: [
      "Because the vendor’s app used 114% of a CPU core to move a picture. Israel’s uses 8 to 11%.",
      "Porque o app do fabricante gastava 114% de um núcleo para mover uma imagem. O do Israel gasta de 8 a 11%.",
    ],
  },
  {
    id: "contact",
    ask: ["How do I reach him?", "Como falo com ele?"],
    match:
      /contact|email|e-mail|hire|contrat|reach|contato|fal(o|ar) com|linkedin/i,
    target: "contact",
    reply: [
      "Write to israelaraujodeoliveira@gmail.com.",
      "Escreva para israelaraujodeoliveira@gmail.com.",
    ],
  },
];
const pick = (lang: Lang) => (lang === "pt" ? 1 : 0);
export const answerFrom = (p: Prepared, lang: Lang): Answer => ({
  reply: p.reply[pick(lang)],
  steps: p.target ? [{ target: p.target, caption: "" }] : [],
  live: false,
});

let recent: Question["recent"] = [];
let enabled: Promise<boolean> | undefined;
export const online = () =>
  (enabled ??= fetch("/api/pingo")
    .then((r) => r.json())
    .then((r) => r.enabled === true)
    .catch(() => false));

export async function askPingo(
  text: string,
  lang: Lang,
  focus: Destination | null = null,
  signal?: AbortSignal,
): Promise<Answer> {
  if (await online()) {
    try {
      const response = await fetch("/api/pingo", {
        method: "POST",
        signal: signal ?? null,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: text.slice(0, 600),
          lang,
          focus,
          recent,
        } satisfies Question),
      });
      if (response.ok) {
        const plan = (await response.json()) as Plan;
        recent = [...recent, { question: text, answer: plan.reply }].slice(-4);
        return { ...plan, live: true };
      }
    } catch (error) {
      if (signal?.aborted) throw error;
    }
  }
  // "Who" matches almost any question about Israel, so it gets the last word.
  const known =
    prepared.find((p) => p.id !== "who" && p.match.test(text)) ??
    prepared.find((p) => p.match.test(text));
  if (known) return answerFrom(known, lang);
  return {
    live: false,
    steps: [],
    reply:
      lang === "pt"
        ? "Agora eu só consigo falar dos projetos do Israel. Tenta me perguntar de um deles."
        : "Right now I can only talk about Israel’s projects. Try asking me about one of them.",
  };
}
