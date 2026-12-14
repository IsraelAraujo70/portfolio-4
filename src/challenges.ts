import type { StudyId } from "./studies";
import { mountRefundChallenge } from "./refund";
import { mountComicGame } from "./comic-game";
import { mountFocusLab } from "./focus-lab";
import { mountBidLab } from "./bid-lab";
import "./challenges.css";
import { savePostcard } from "./postcard";
import { t } from "./i18n";

const sites: StudyId[] = ["anabasis", "hail", "agents", "auction"];
const lessons = {
  anabasis: {
    name: "Anabasis",
    title: t("Make it pay twice", "Faça pagar duas vezes"),
    mount: mountRefundChallenge,
  },
  hail: {
    name: "Hail",
    title: t("Fix the transcript", "Corrija a transcrição"),
    mount: mountComicGame,
  },
  agents: {
    name: "Computer Use",
    title: t("Keep your focus", "Mantenha o foco"),
    mount: mountFocusLab,
  },
  auction: {
    name: "InsiderXL",
    title: t("Unblock the queue", "Destrave a fila"),
    mount: mountBidLab,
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
      ? () =>
          document
            .querySelector<HTMLButtonElement>(
              '.projects [data-study="' + next + '"]',
            )!
            .click()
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
    '<button class="play-challenges"></button><div class="stamp-book"></div>';
  document.querySelector(".projects")!.before(progress);
  updateStamps();
}

export function mountChallenge(
  article: HTMLElement,
  id: StudyId,
  signal: AbortSignal,
  advance: (id: StudyId | "work") => void,
) {
  const quest = document.createElement("section");
  quest.className = "quest";
  const lesson = lessons[id];
  quest.setAttribute(
    "aria-label",
    t(lesson.name + " challenge", "Desafio " + lesson.name),
  );
  quest.innerHTML = `
 <div class="quest-heading"><h3>${lesson.title}</h3><div class="stamp-book"></div></div>
 <div class="activity"></div>
 <div class="reward" hidden><img src="/stamps/${id}.svg" width="60" height="50" alt=""><strong role="status"></strong><button></button></div>`;
  const body = article.querySelector(".study__body")!;
  const links = article.querySelector(".study__links");
  if (links) body.prepend(links);
  body.prepend(quest);
  const activity = quest.querySelector<HTMLElement>(".activity")!;
  const reward = quest.querySelector<HTMLElement>(".reward")!;
  const next = reward.querySelector("button")!;
  const title = quest.querySelector("h3")!;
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
      ? t("Play ", "Jogar ") + lessons[target].name + " →"
      : t("Get your postcard →", "Pegar o cartão-postal →");
    next.onclick = () => advance(target ?? "work");
    reward.scrollIntoView({ block: "nearest", behavior: "instant" });
  }
  if (earned.has(id)) title.textContent = "✓ " + lesson.title;
  activity.addEventListener("solved", finish, { signal });
  lesson.mount(activity, signal);
  updateStamps();
}
