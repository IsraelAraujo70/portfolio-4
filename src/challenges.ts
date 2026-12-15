import type { StudyId } from "./studies";
import { mountRefundChallenge } from "./refund";
import { mountComicGame } from "./comic-game";
import { mountFocusLab } from "./focus-lab";
import { mountBidLab } from "./bid-lab";
import "./challenges.css";
import { savePostcard } from "./postcard";
import { t } from "./i18n";

const sites: StudyId[] = ["anabasis", "hail", "agents", "auction"];
// The challenge waits at the end of each project, for visitors who want to try it themselves.
const lessons = {
  anabasis: {
    name: "Anabasis",
    title: t("Make it pay twice", "Faça pagar duas vezes"),
    mount: mountRefundChallenge,
    pitch: t(
      "You control two workers and one $100 refund. Make them pay twice, then choose the fix that stops it.",
      "Você controla duas tarefas e um reembolso de $100. Faça as duas pagarem, depois escolha a correção que impede isso.",
    ),
  },
  hail: {
    name: "Hail",
    title: t("Fix the transcript", "Corrija a transcrição"),
    mount: mountComicGame,
    pitch: t(
      "Two comic books, two messy voice transcripts. Fix the inventory without mixing up issue numbers and quantities.",
      "Dois gibis, duas transcrições de voz bagunçadas. Acerte o estoque sem confundir número da edição com quantidade.",
    ),
  },
  agents: {
    name: "Computer Use",
    title: t("Keep your focus", "Mantenha o foco"),
    mount: mountFocusLab,
    pitch: t(
      "Keep typing while an agent works in a second window. Get every keystroke to the right place.",
      "Continue digitando enquanto um agente trabalha em outra janela. Faça cada tecla chegar ao lugar certo.",
    ),
  },
  auction: {
    name: "InsiderXL",
    title: t("Unblock the queue", "Destrave a fila"),
    mount: mountBidLab,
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
        " / 4"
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
    '</p><div class="passport-actions"><div class="stamp-book"></div><button class="play-challenges"></button></div>';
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
  // Always a clear way forward, whether or not the visitor plays.
  const following = sites[sites.indexOf(id) + 1];
  const onward = document.createElement("nav");
  onward.className = "next-project";
  onward.innerHTML = following
    ? `<button type="button"><small>${t("Next project", "Próximo projeto")}</small>${lessons[following].name} →</button>`
    : `<button type="button"><small>${t("That’s all four", "Esses são os quatro")}</small>${t("Back to all projects ↑", "Voltar aos projetos ↑")}</button>`;
  onward.querySelector("button")!.onclick = () => advance(following ?? "work");
  body.append(onward);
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
    title.innerHTML = '<span class="done-mark">✓</span>' + lesson.title;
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
    // One way forward: the reward's button stands in for the page's own when they agree.
    onward.hidden = target === following;
    reward.scrollIntoView({ block: "nearest", behavior: "instant" });
  }
  activity.addEventListener("solved", finish, { signal });
  updateStamps();
}
