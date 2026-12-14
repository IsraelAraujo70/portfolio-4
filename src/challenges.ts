import type { StudyId } from "./studies";
import { mountRefundChallenge } from "./refund";
import { mountComicGame } from "./comic-game";
import { mountFocusLab } from "./focus-lab";
import { mountBidLab } from "./bid-lab";
import "./challenges.css";
import { savePostcard } from "./postcard";
import { t } from "./i18n";

const sites: StudyId[] = ["anabasis", "hail", "agents", "auction"];
// Each project is shown first: what went wrong, what Israel built, what changed.
// The challenge waits at the end for visitors who want to try it themselves.
const lessons = {
  anabasis: {
    name: "Anabasis",
    title: t("Make it pay twice", "Faça pagar duas vezes"),
    mount: mountRefundChallenge,
    problem: t(
      "Two background jobs can each follow the rules and still refund the same payment twice. Tests rarely catch it, because it only happens in one unlucky timing.",
      "Duas tarefas em segundo plano podem seguir as regras e ainda assim reembolsar o mesmo pagamento duas vezes. Testes quase nunca pegam isso, porque só acontece numa sequência azarada.",
    ),
    built: t(
      "Anabasis, an open-source Rust tool that turns backend TypeScript into a formal model, tries every possible order of events and points back to the exact line.",
      "O Anabasis, uma ferramenta open source em Rust que transforma o backend em TypeScript num modelo formal, testa todas as ordens possíveis de eventos e aponta a linha exata do problema.",
    ),
    result: t(
      "It caught a real double-refund bug at Moneria, and the check now runs 6.2× faster in CI (6m30s → 1m03s).",
      "Pegou um bug real de reembolso duplicado na Moneria, e a verificação no CI ficou 6,2× mais rápida (6m30s → 1m03s).",
    ),
    pitch: t(
      "You control two workers and one $100 refund. Make them pay twice, then choose the fix that stops it.",
      "Você controla duas tarefas e um reembolso de $100. Faça as duas pagarem, depois escolha a correção que impede isso.",
    ),
  },
  hail: {
    name: "Hail",
    title: t("Fix the transcript", "Corrija a transcrição"),
    mount: mountComicGame,
    problem: t(
      "To add a comic to a store’s inventory, you hold the book with both hands while typing its series, issue, grade and copies into a web form.",
      "Para cadastrar um gibi no estoque da loja, você segura o livro com as duas mãos enquanto digita série, edição, nota e quantidade num formulário.",
    ),
    built: t(
      "Hail, a macOS browser in Rust that you drive by voice. Say “Solar Drift, issue 42, grade 8.5” and it fills in the store’s own form.",
      "O Hail, um navegador para macOS em Rust que você controla pela voz. Diga “Solar Drift, issue 42, grade 8.5” e ele preenche o próprio formulário da loja.",
    ),
    result: t(
      "386 tests and 24 releases. It works with a cloud model or entirely on the machine.",
      "386 testes e 24 versões publicadas. Funciona com um modelo na nuvem ou totalmente no computador.",
    ),
    pitch: t(
      "Two comic books, two messy voice transcripts. Fix the inventory without mixing up issue numbers and quantities.",
      "Dois gibis, duas transcrições de voz bagunçadas. Acerte o estoque sem confundir número da edição com quantidade.",
    ),
  },
  agents: {
    name: "Computer Use",
    title: t("Keep your focus", "Mantenha o foco"),
    mount: mountFocusLab,
    problem: t(
      "AI agents that operate a computer take over the mouse and keyboard, so you can’t keep working while they run.",
      "Agentes de IA que usam o computador tomam conta do mouse e do teclado, e você não consegue continuar trabalhando enquanto eles rodam.",
    ),
    built: t(
      "A macOS backend for his fork of computer-use-linux, an open-source agent tool. It controls apps in the background through accessibility, without stealing focus.",
      "Um backend para macOS no fork dele do computer-use-linux, uma ferramenta open source de agentes. Ele controla os apps em segundo plano pela acessibilidade, sem roubar o foco.",
    ),
    result: t(
      "In the fork’s Linux benchmark, hard tasks went from 69% to 100% success with Terra and from 75% to 100% with Sonnet 5.5, about twice as fast.",
      "No benchmark em Linux do fork, as tarefas difíceis passaram de 69% para 100% de acerto com o Terra e de 75% para 100% com o Sonnet 5.5, cerca de duas vezes mais rápido.",
    ),
    pitch: t(
      "Keep typing while an agent works in a second window. Get every keystroke to the right place.",
      "Continue digitando enquanto um agente trabalha em outra janela. Faça cada tecla chegar ao lugar certo.",
    ),
  },
  auction: {
    name: "InsiderXL",
    title: t("Unblock the queue", "Destrave a fila"),
    mount: mountBidLab,
    problem: t(
      "Metropolis Comics runs live comic auctions over text message. In a load test with 1,000 bidders, the reply to a bid took over 20 seconds.",
      "A Metropolis Comics faz leilões de gibis ao vivo por mensagem de texto. Num teste de carga com 1.000 participantes, a resposta a um lance levava mais de 20 segundos.",
    ),
    built: t(
      "InsiderXL, built from scratch as the only engineer: separate queues so bids never wait behind replies, plus an AI assistant that can hand the chat to a person.",
      "O InsiderXL, construído do zero como único engenheiro: filas separadas para que lances nunca esperem atrás de respostas, e um assistente de IA que passa a conversa para uma pessoa quando precisa.",
    ),
    result: t(
      "In the same test, the median reply fell from 21.6 s to 0.69 s, and the compute spent sending messages fell 54%.",
      "No mesmo teste, a resposta mediana caiu de 21,6 s para 0,69 s, e a computação gasta para enviar mensagens caiu 54%.",
    ),
    pitch: t(
      "A crowd of bidders is slowing the auction down. Build a route that gets your bid through in under two seconds.",
      "Uma multidão de compradores está travando o leilão. Monte um caminho que faça o seu lance passar em menos de dois segundos.",
    ),
  },
};

const earned = new Set<StudyId>();
const key = "ouro-fino.stamps.v1";
try {
  const saved = localStorage.getItem(key)?.split(",");
  for (const id of sites) if (saved?.includes(id)) earned.add(id);
} catch {
  /* A private session can still collect stamps. */
}

function updateStamps() {
  for (const id of sites) {
    document
      .querySelector('.projects [data-study="' + id + '"]')
      ?.classList.toggle("visited", earned.has(id));
    document
      .querySelector('[data-app="' + id + '"]')
      ?.classList.toggle("earned", earned.has(id));
  }
  const next = sites.find((id) => !earned.has(id));
  for (const button of document.querySelectorAll<HTMLButtonElement>(
    ".play-challenges",
  )) {
    button.textContent = next
      ? (earned.size
          ? t("Continue", "Continuar")
          : t("Play challenges", "Jogar os desafios")) +
        " · " +
        earned.size +
        "/4"
      : t("Save lake postcard ↓", "Baixar o cartão-postal ↓");
    button.onclick = next
      ? () => {
          document
            .querySelector<HTMLButtonElement>(
              '.projects [data-study="' + next + '"]',
            )!
            .click();
          document
            .querySelector<HTMLButtonElement>("#project .quest .start")
            ?.click();
        }
      : savePostcard;
  }
  for (const book of document.querySelectorAll(".stamp-book")) {
    book.replaceChildren();
    for (const id of sites) {
      const stamp = document.createElement("img");
      stamp.src = "/stamps/" + id + ".svg";
      stamp.alt =
        lessons[id].name +
        (earned.has(id)
          ? t(" collected", " conquistado")
          : t(" unsolved", " pendente"));
      stamp.title = stamp.alt;
      stamp.className = earned.has(id) ? "earned" : "";
      book.append(stamp);
    }
    const count = document.createElement("span");
    count.textContent = earned.size + t(" / 4 stamps", " / 4 selos");
    book.append(count);
  }
}

export function mountPassport() {
  const progress = document.createElement("div");
  progress.className = "passport";
  progress.innerHTML =
    "<p>" +
    t(
      "Every project ends with a two-minute challenge based on the real problem. Solve all four for a postcard of Ouro Fino.",
      "Cada projeto termina com um desafio de dois minutos baseado no problema real. Resolva os quatro e ganhe um cartão-postal de Ouro Fino.",
    ) +
    '</p><div class="stamp-book"></div><button class="play-challenges"></button>';
  document.querySelector(".projects")!.after(progress);
  updateStamps();
}

export function mountChallenge(
  article: HTMLElement,
  id: StudyId,
  signal: AbortSignal,
  advance: (id: StudyId | "work") => void,
) {
  const lesson = lessons[id];
  const body = article.querySelector(".study__body")!;
  const brief = document.createElement("section");
  brief.className = "brief";
  brief.setAttribute("aria-label", t("In short", "Em resumo"));
  for (const [label, text] of [
    [t("The problem", "O problema"), lesson.problem],
    [t("What I built", "O que eu construí"), lesson.built],
    [t("The result", "O resultado"), lesson.result],
  ]) {
    const part = document.createElement("div");
    const heading = document.createElement("h3");
    const copy = document.createElement("p");
    heading.textContent = label;
    copy.textContent = text;
    part.append(heading, copy);
    brief.append(part);
  }
  body.prepend(brief);

  const quest = document.createElement("section");
  quest.className = "quest";
  quest.setAttribute(
    "aria-label",
    t(lesson.name + " challenge", "Desafio " + lesson.name),
  );
  quest.innerHTML = `
 <div class="quest-heading"><div><small>${t("Optional · about 2 minutes", "Opcional · uns 2 minutos")}</small><h3>${t("Try a problem like this one", "Tente resolver um problema parecido")}</h3></div><div class="stamp-book"></div></div>
 <p class="pitch">${lesson.pitch}</p>
 <button class="start"></button>
 <div class="activity" hidden></div>
 <div class="reward" hidden><img src="/stamps/${id}.svg" width="60" height="50" alt=""><strong role="status"></strong><button></button></div>`;
  body.append(quest);
  const activity = quest.querySelector<HTMLElement>(".activity")!;
  const reward = quest.querySelector<HTMLElement>(".reward")!;
  const next = reward.querySelector("button")!;
  const title = quest.querySelector("h3")!;
  const start = quest.querySelector<HTMLButtonElement>(".start")!;
  start.textContent = earned.has(id)
    ? t("✓ Solved · Play again", "✓ Resolvido · Jogar de novo")
    : t("Start the challenge →", "Começar o desafio →");
  // The game only mounts when the visitor asks for it.
  start.onclick = () => {
    start.hidden = true;
    activity.hidden = false;
    quest.dataset.started = "";
    title.textContent = lesson.title;
    lesson.mount(activity, signal);
    quest.dispatchEvent(new Event("challenge", { bubbles: true }));
    quest.scrollIntoView({ block: "start", behavior: "instant" });
  };
  function finish() {
    earned.add(id);
    try {
      localStorage.setItem(key, [...earned].join(","));
    } catch {
      /* Keep this session's progress in memory. */
    }
    updateStamps();
    title.textContent = "✓ " + lesson.title;
    reward.hidden = false;
    const index = sites.indexOf(id);
    const target = [...sites.slice(index + 1), ...sites.slice(0, index)].find(
      (site) => !earned.has(site),
    );
    reward.querySelector("strong")!.textContent = target
      ? t(
          lesson.name + " stamp earned!",
          "Selo " + lesson.name + " conquistado!",
        )
      : t("All four stamps collected!", "Os quatro selos são seus!");
    next.textContent = target
      ? t("Next project: ", "Próximo projeto: ") + lessons[target].name + " →"
      : t("Get your postcard →", "Pegar o cartão-postal →");
    next.onclick = () => advance(target ?? "work");
    reward.scrollIntoView({ block: "nearest", behavior: "instant" });
  }
  activity.addEventListener("solved", finish, { signal });
  updateStamps();
}
