import pingoPhoto from "./pingo.webp";
import yuzuPhoto from "./yuzu.webp";
import { mount } from "./proofs";
import {
  askPingo,
  prepared,
  answerFrom,
  type Destination,
  type Answer,
} from "../shared/pingo";
import {
  contact,
  experience,
  more,
  email,
  projects,
  jobs,
  others,
  external,
  resume,
  socials,
  t,
  lang,
} from "./content";
import { arrow, mark, pair } from "./marks";
import { createGuide } from "./pointer";

const get = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!;
const work = t("Projects", "Projetos");
const title = t("AI & systems engineer", "Engenheiro de IA e sistemas");
const ask = t("Ask Pingo about my work", "Pergunte ao Pingo sobre mim");
const placeholder = t("Ask Pingo, my AI agent", "Pergunte ao Pingo, minha IA");
const nextLang = lang === "en" ? "pt" : "en";
const next = new URL(location.href);
next.searchParams.set("lang", nextLang);
document.documentElement.lang = lang === "en" ? "en" : "pt-BR";
document.title = "Israel Araújo · " + title;
const alt = t(
  "Pingo, a capybara balancing a yuzu on his head",
  "Pingo, uma capivara com um yuzu na cabeça",
);
const credit = `<small>${t("Pingo adapted from a", "Pingo adaptado de uma")} ${external(t("photo", "foto"), "https://commons.wikimedia.org/wiki/File:Capybaracropped.jpg")} © Giles Laurent · ${external("CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0/")}<br>${t("Cropped, mirrored, isolated and converted to grayscale. Adaptation under the same license.", "Recorte, espelhamento, remoção do fundo e conversão para preto e branco. Adaptação sob a mesma licença.")}</small>`;
get("#app").innerHTML = `
<a class="skip" href="#stage">${t("Skip to projects", "Pular para projetos")}</a>
<header>
  <a class="brand" href="#work" aria-label="${work}">${pair}</a>
  <nav aria-label="${t("Navigation", "Navegação")}">
    <a href="#experience">${experience}</a>
    <a href="#contact">${contact}</a>
    ${resume}
  </nav>
  <a class="lang" href="${next.href}" hreflang="${nextLang}" lang="${nextLang}" aria-label="${nextLang === "pt" ? "Português" : "English"}">${nextLang.toUpperCase()}</a>
</header>
<main>
  <div class="host">
    <div class="intro">
      <h1>Israel Araújo</h1>
      <p>${t('AI & systems engineer at <a href="#experience">Moneria</a>, a fintech. My agents can click in one app while you type in another.', 'Engenheiro de IA e sistemas na fintech <a href="#experience">Moneria</a>. Meus agentes clicam num app enquanto você digita em outro.')}</p>
    </div>
    <button class="animal" type="button" aria-label="${ask}. ${alt}" data-pingo-open>
      <img class="capy" src="${pingoPhoto}" width="1475" height="1070" alt="${alt}">
      <img class="fruit" src="${yuzuPhoto}" alt="">
    </button>
    <div class="answer" role="status" aria-live="polite"></div>
    <section class="question" aria-label="Pingo">
      <form>
        <input id="ask" type="text" maxlength="600" autocomplete="off" required enterkeyhint="send" aria-label="${ask}" placeholder="${placeholder}" data-pingo-input />
        <button type="submit" aria-label="${t("Send", "Enviar")}">${arrow()}</button>
      </form>
      <div class="tries"><button type="button" class="example"></button><button type="button" class="shuffle" aria-label="${t("Another question", "Outra pergunta")}"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65"><path d="M4 7h3c5 0 5 10 10 10h4m-3-3 3 3-3 3M4 17h3c5 0 5-10 10-10h4m-3-3 3 3-3 3"/></svg></button></div>
    </section>
  </div>
  <section id="stage" tabindex="-1"></section>
</main>
<footer><span>Ouro Fino, ${t("Brazil", "Brasil")} <time></time></span><div>${socials}</div></footer>
<canvas aria-hidden="true"></canvas><div id="tag" aria-hidden="true">Pingo</div>`;

const stage = get("#stage");
const input = get<HTMLInputElement>("#ask");
const answer = get(".answer");
const question = get(".question");
const mobile = window.matchMedia("(max-width: 820px)");
const still = window.matchMedia("(prefers-reduced-motion: reduce)");
const guide = createGuide();
const dateFormat = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  hour: "2-digit",
  minute: "2-digit",
});
function clock() {
  get("time").textContent = dateFormat.format(new Date());
}
clock();
setInterval(clock, 30000);
const ids: Destination[] = [
  ...projects.map((p) => p.id),
  "experience",
  "contact",
  "open-source",
  "work",
  "fix",
];
function readLocation(): Destination {
  return ids.find((id) => "#" + id === location.hash) ?? "work";
}
let current = readLocation();
let asking: AbortController | undefined;
const tour: [Destination, string][] = [
  [
    "agents",
    t(
      "See the orange cursor? It’s mine. Israel built a way for an agent to use one on a real Mac.",
      "Viu o cursor laranja? É meu. O Israel criou um jeito de um agente usar um desses num Mac de verdade.",
    ),
  ],
  [
    "divein",
    t(
      "Now put the mouse down. Israel wanted to catalogue comics while holding them open. He put the cursor under voice control.",
      "Agora larga o mouse. O Israel queria cadastrar gibis com as duas mãos ocupadas. Pôs o cursor no comando de voz.",
    ),
  ],
  [
    "latency",
    t(
      "Speaking of comics, see what happens when your bid has to wait for everyone else’s reply.",
      "Por falar em gibis, olha o que acontece quando seu lance tem que esperar pelas respostas dos outros.",
    ),
  ],
  [
    "refund",
    t(
      "Two clicks can cause trouble. So can one, if two requests try to refund the same payment.",
      "Dois cliques podem dar problema. Um só também, se dois pedidos tentarem devolver o mesmo pagamento.",
    ),
  ],
  [
    "monitor",
    t(
      "One last thing. A full CPU core just to update a screen? Israel took that personally.",
      "Pra fechar, um núcleo inteiro da CPU só pra atualizar uma tela? O Israel levou pro lado pessoal.",
    ),
  ],
];
let stop = -1;
function visit(i: number) {
  const [target, reply] = tour[i];
  void request("", { live: false, steps: [{ target, caption: "" }], reply }, i);
}
stage.addEventListener("click", (e) => {
  const button = (e.target as Element).closest(".tour");
  if (button && !document.body.classList.contains("waiting"))
    visit(button.closest(".index") ? 0 : stop + 1);
});
const index = `
<div class="index">
  <div class="index-head"><h2>${t("Selected projects", "Projetos em destaque")}</h2><button class="tour" type="button">${pair}${t("Pingo’s tour", "Tour do Pingo")}</button></div>
  <div class="list">
  ${projects.map((p) => `<a class="project" href="#${p.id}"><span class="mark">${mark(p.id)}</span><span>${p.title}<span class="caption">${p.tag}</span></span><span class="go">${arrow()}</span></a>`).join("")}
  </div>
  <a class="more" href="#open-source">${more} ${arrow()}</a>
</div>`;
function back() {
  return `<a class="back" href="#work">${arrow(180)} ${work}</a>`;
}
function content(id: Destination) {
  if (id === "work") return index;
  if (id === "experience")
    return `${back()}<h2>${experience}</h2><ul class="jobs">${jobs.map(([name, role, date, detail]) => `<li><h3>${name}</h3><time>${date}</time><p>${role}</p><p>${detail}</p></li>`).join("")}</ul><div class="links">${resume}<a href="#contact">${contact} ${arrow()}</a></div>`;
  if (id === "contact")
    return `${back()}<h2>${contact}</h2><div class="bio"><p>Israel Araújo de Oliveira<br>Ouro Fino, Minas Gerais, ${t("Brazil", "Brasil")}</p><p>${t("I’m studying software engineering at UNINTER. I speak Brazilian Portuguese and work in English.", "Curso Engenharia de Software na UNINTER. Sou brasileiro e também trabalho em inglês.")}</p></div><a class="email" href="mailto:${email}">${email}</a><div class="links">${socials}</div>${credit}`;
  if (id === "open-source")
    return `${back()}<h2>${more}</h2><ul class="others">${others.map(([name, url, what]) => `<li><h3>${external(name, url)}</h3><p>${what}</p></li>`).join("")}</ul>`;
  const i = projects.findIndex((p) => p.id === (id === "fix" ? "refund" : id));
  const p = projects[i];
  const following = projects[(i + 1) % projects.length];
  const forward =
    stop === -1
      ? `<a href="#${following.id}">${following.title} ${arrow()}</a>`
      : stop === tour.length - 1
        ? `<a href="#contact">${contact} ${arrow()}</a>`
        : `<button type="button" class="tour">${t("Next stop", "Próxima parada")} ${arrow()}</button>`;
  const legend =
    id === "monitor"
      ? t(
          "Simulation based on measured CPU use",
          "Simulação com o uso medido de CPU",
        )
      : id === "latency"
        ? t("Model · measured times", "Modelo · tempos medidos")
        : id === "divein"
          ? t("Model · sample dictation", "Modelo · ditado de exemplo")
          : t("Interactive model", "Modelo interativo");
  return `<div class="pager">${back()}${forward}</div>
    <div class="piece">
      <h2><span class="big-mark">${mark(p.id)}</span>${p.title}</h2>
      <p class="what">${p.what}</p>
      <div class="demo"><div class="legend">${legend}</div><section class="proof" aria-label="${legend}"></section></div>
      <p class="result">${p.result}</p>
      <p class="scope">${p.note}</p>
      <div class="links">${p.links}</div>
    </div>`;
}
let dispose: (() => void) | undefined;
const lines: Record<Destination, string> = {
  work: "",
  refund: t(
    "One click to refund $40. Watch the total, then try it in one step.",
    "Um clique para devolver US$ 40. Veja o total e teste em um passo só.",
  ),
  fix: t(
    "Only the first request can refund the payment.",
    "Agora só o primeiro pedido consegue devolver o dinheiro.",
  ),
  divein: t(
    "I’ll fill out the form. You decide whether to save it.",
    "Eu preencho a ficha. Você decide se quer salvar.",
  ),
  agents: t(
    "Type on the left. I’ll write on the right. Then try sharing a cursor.",
    "Digite à esquerda. Eu escrevo à direita. Depois, teste com um cursor só.",
  ),
  latency: t(
    "One bid, two routes. The wait is real. You can skip it.",
    "Um lance, dois caminhos. A espera é em tempo real. Pode pular.",
  ),
  monitor: t(
    "Drag the window. Compare InstantView with Israel’s driver.",
    "Arraste a janela. Compare o InstantView com o driver do Israel.",
  ),
  experience: t(
    "Israel started with small business sites in Poços de Caldas.",
    "O Israel começou fazendo sites para pequenos negócios em Poços de Caldas.",
  ),
  contact: t(
    "I can show you his email. You’ll have to write it yourself.",
    "Eu mostro o e-mail. Você escreve a mensagem.",
  ),
  "open-source": t(
    "Two apps and two merged pull requests.",
    "Dois apps e dois PRs aceitos.",
  ),
};
// Keep the keyboard order in sync with the layout. Tapping Pingo still
// takes the visitor directly to the question, wherever it sits.
function positionQuestion() {
  const parent =
    mobile.matches && current !== "work" ? get("main") : get(".host");
  if (parent !== question.parentElement) parent.append(question);
}
mobile.addEventListener("change", positionQuestion);

// The shared example describes a charge. This model follows the refund
// that actually happened at Moneria, including in the offline answer.
const questions = prepared.map((item) =>
  item.id === "bug"
    ? ({
        ...item,
        ask: [
          "How can a refund happen twice?",
          "Como um reembolso sai em dobro?",
        ],
        reply: [
          "Both requests checked before either recorded the refund. Anabasis found that order of events in a model at Moneria.",
          "Os dois pedidos conferiram o pagamento antes de qualquer um registrar a devolução. O Anabasis encontrou essa sequência num modelo na Moneria.",
        ],
      } satisfies typeof item)
    : item,
);
let example = 0;
function suggest() {
  get(".example").textContent = questions[example].ask[lang === "pt" ? 1 : 0];
}
function show(id: Destination, fromPingo = false, initial = false) {
  dispose?.();
  dispose = undefined;
  if (!fromPingo) answer.textContent = lines[id];
  document.body.classList.toggle("inner", id !== "work");
  get("footer div").innerHTML = id === "contact" ? "" : socials;
  current = id;
  positionQuestion();
  const subject =
    id === "fix"
      ? "refund"
      : id === "work"
        ? "latency"
        : id === "open-source"
          ? "agents"
          : id;
  example = questions.findIndex((item) => item.target === subject);
  suggest();
  document.body.dataset.page = id;
  stage.classList.toggle("detail", id !== "work");
  get<HTMLAnchorElement>(".lang").hash = "#" + id;
  document.querySelectorAll("header a:not(.lang)").forEach((link) => {
    if (link.getAttribute("href") === "#" + id)
      link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  stage.innerHTML = content(id);
  stage.setAttribute("aria-label", get("#stage h2").innerText);
  guide.pointAt(null);
  const proof = stage.querySelector<HTMLElement>(".proof");
  if (proof) dispose = mount(proof, id);
  if (!initial && !still.matches)
    stage.animate(
      [
        { opacity: 0.25, transform: "translateY(12px)" },
        { opacity: 1, transform: "translateY(0)" },
      ],
      { duration: 350, easing: "cubic-bezier(.2,.8,.2,1)" },
    );
  if (!initial && !fromPingo) stage.focus({ preventScroll: true });
  if (!initial || id !== "work")
    window.scrollTo({ top: 0, behavior: "instant" });
}
history.scrollRestoration = "manual";
show(current, false, true);
function localAnswer(text: string, fallback: Answer): Answer {
  const focus = (target: Destination, reply: string): Answer => ({
    live: false,
    steps: [{ target, caption: "" }],
    reply,
  });
  if (
    /loupe|reason|gpui|open.?code|open.source|código aberto|mais projetos|other projects/i.test(
      text,
    )
  )
    return focus(
      "open-source",
      t(
        "Two apps and two merged pull requests. The Wayland toggle was his.",
        "Dois apps e dois PRs aceitos. A opção de ativar o Wayland foi dele.",
      ),
    );
  if (
    /^(show (me )?(his |all )?|ver (os |todos os )?)?(projects?|work|projetos?)[?!. ]*$/i.test(
      text,
    )
  )
    return focus(
      "work",
      t(
        "Five projects. The one with two cursors explains mine.",
        "Cinco projetos. O dos dois cursores explica o meu.",
      ),
    );
  if (
    /fix|at[oô]mic|corrig|solu[cç][aã]o|consert/i.test(text) &&
    (current === "refund" ||
      /charge|dupl|refund|reembolso|anabasis/i.test(text))
  )
    return focus(
      "fix",
      t(
        "Checking and marking the refund in one step prevents a second refund in this model.",
        "Neste modelo, conferir e marcar o reembolso num passo só impede a segunda devolução.",
      ),
    );
  if (fallback.steps[0]?.target === "refund")
    return answerFrom(
      questions.find((item) => item.target === "refund")!,
      lang,
    );
  return fallback;
}
function cancel() {
  stop = -1;
  if (stage.hasAttribute("aria-busy")) {
    stage.removeAttribute("aria-busy");
    stage.classList.toggle("detail", current !== "work");
    stage.querySelector(".picked")?.classList.remove("picked");
    guide.pointAt(null);
  }
  asking?.abort();
  asking = undefined;
  answer.textContent = lines[current];
  document.body.classList.remove("waiting");
  input.placeholder = placeholder;
}
get(".brand").onclick = (event) => {
  if (current === "work") {
    event.preventDefault();
    cancel();
    show("work");
  }
};
get(".skip").onclick = (event) => {
  event.preventDefault();
  stage.focus();
  stage.scrollIntoView({ block: "nearest" });
};
window.addEventListener("hashchange", () => {
  cancel();
  show(readLocation());
});
stage.addEventListener("pointerover", (e) => {
  if (
    e.pointerType === "mouse" &&
    current === "work" &&
    !stage.hasAttribute("aria-busy")
  )
    guide.pointAt((e.target as Element).closest(".project,.more"));
});
stage.addEventListener("pointerleave", () => {
  if (current === "work" && !stage.hasAttribute("aria-busy"))
    guide.pointAt(null);
});
stage.addEventListener("focusin", (e) => {
  if (current === "work")
    guide.pointAt((e.target as Element).closest(".project,.more"));
});
get(".animal").onclick = () => input.focus();
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
  if (
    e.target instanceof Element &&
    e.target.closest(".proof") &&
    e.key === "Escape"
  ) {
    stage.focus({ preventScroll: true });
    return;
  }
  if (e.key === "Escape") {
    if (document.body.classList.contains("waiting")) cancel();
    else if (document.activeElement === input) input.blur();
    else if (current !== "work") location.hash = "work";
    else cancel();
  }
  if (e.target instanceof HTMLInputElement && e.target !== input) return;
  if (e.target === input) return;
  if (e.key === "/") {
    e.preventDefault();
    input.focus();
  }
  if (current === "work" && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
    e.preventDefault();
    const list = Array.from(
      document.querySelectorAll<HTMLAnchorElement>(".project,.more"),
    );
    const i = list.findIndex((a) => a === document.activeElement);
    list[
      i < 0
        ? e.key === "ArrowDown"
          ? 0
          : list.length - 1
        : (i + (e.key === "ArrowDown" ? 1 : -1) + list.length) % list.length
    ].focus();
  }
});

get(".shuffle").onclick = () => {
  example = (example + 1) % questions.length;
  suggest();
};
get(".example").onclick = () =>
  void request(
    questions[example].ask[lang === "pt" ? 1 : 0],
    answerFrom(questions[example], lang),
  );
get<HTMLFormElement>("form").onsubmit = (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (text) void request(text);
};
async function request(question: string, known?: Answer, station = -1) {
  cancel();
  stop = station;
  const controller = new AbortController();
  asking = controller;
  document.body.classList.add("waiting");
  input.value = "";
  if (mobile.matches) input.blur();
  input.placeholder = t("Pingo is looking…", "Pingo está procurando…");
  let plan: Answer;
  try {
    plan =
      known ?? (await askPingo(question, lang, current, controller.signal));
  } catch (error) {
    if (controller.signal.aborted) return;
    throw error;
  }
  if (!known && !plan.live) plan = localAnswer(question, plan);
  if (controller.signal.aborted) return;
  const id = plan.steps[0]?.target;
  if (id && !still.matches) {
    const link = `a.project[href="#${id === "fix" ? "refund" : id}"]`;
    const anchor = stage.querySelector(link);
    if (anchor) guide.pointAt(anchor);
    if (anchor && !mobile.matches) {
      stage.setAttribute("aria-busy", "true");
      await new Promise((resolve) => setTimeout(resolve, 360));
      if (controller.signal.aborted) return;
      anchor.classList.add("picked");
      await new Promise((resolve) => setTimeout(resolve, 350));
    }
  }
  if (controller.signal.aborted) return;
  stage.removeAttribute("aria-busy");
  document.body.classList.remove("waiting");
  input.placeholder = t("Ask another question", "Faça outra pergunta");
  answer.textContent = plan.reply;
  for (const step of plan.steps.slice(1)) {
    const link = document.createElement("a");
    link.href = "#" + step.target;
    link.textContent =
      step.caption || projects.find((p) => p.id === step.target)?.title || work;
    answer.append(" ", link);
  }
  if (id) {
    if (id !== current) history.pushState(null, "", "#" + id);
    show(id, true);
    if (stop !== -1)
      stage
        .querySelector<HTMLElement>(".tour,.pager a:last-child")
        ?.focus({ preventScroll: true });
  } else {
    show(current, true);
    guide.pointAt(null);
  }
}
