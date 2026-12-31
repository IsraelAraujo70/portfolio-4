import { createField } from "./field";
import {
  askPingo,
  prepared,
  answerFrom,
  type Destination,
} from "../shared/pingo";

import { pt, l, projects, about, resume } from "./content";
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const find = <T extends HTMLElement = HTMLElement>(s: string) =>
  document.querySelector<T>(s)!;
document.documentElement.lang = l("en", "pt-BR");
const role = l("AI & systems engineer", "Engenheiro de IA e sistemas");
document.title = "Israel Araújo · " + role;
const fruit = '<i class="fruit" aria-hidden="true"></i>';
find("header").innerHTML = `
<a class="logo" href="#home" aria-label="Israel Araújo">${fruit}</a>
<nav><a href="#anabasis">${l("Work", "Projetos")}</a><a href="#experience">${l("About", "Sobre")}</a><a href="#contact">${l("Contact", "Contato")}</a>${resume}</nav>
<div class="lang"><a href="?lang=en" lang="en">EN</a> / <a href="?lang=pt" lang="pt-BR">PT</a></div>`;
const home = `<section id="home"><h1>Israel Araújo</h1><p>${role} <i></i> ${l("Now at", "Hoje na")} <a href="#experience">Moneria</a> (fintech)</p></section>`;
find("main").innerHTML = home + projects + about;
const prompt = l("Ask Pingo about my work", "Pergunte ao Pingo sobre mim");
find("footer").innerHTML = `
<a href="#anabasis" class="next"><span aria-hidden="true">↓</span>${l("Explore work", "Ver projetos")}</a>
<form><label for="ask" aria-label="Pingo" data-pingo-open>✳</label><input id="ask" data-pingo-input type="text" maxlength="600" autocomplete="off" placeholder="${prompt}" aria-label="${prompt}"><button aria-label="${l("Ask", "Perguntar")}">↵</button></form>
<div class="local">Ouro Fino, BR <time></time></div>`;
const clock = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  timeZone: "America/Sao_Paulo",
});
const tick = () => (find("time").textContent = clock.format(new Date()));
tick();
setInterval(tick, 1000);
const field = createField(find("canvas"), pt, reduced);

const sections = Array.from(document.querySelectorAll("section"));
const destinations: Record<Destination, string> = {
  refund: "anabasis",
  fix: "anabasis",
  divein: "divein",
  agents: "agents",
  latency: "latency",
  monitor: "monitor",
  work: "anabasis",
  experience: "experience",
  "open-source": "open-source",
  contact: "contact",
};
const contexts: (Destination | null)[] = [
  null,
  "refund",
  "divein",
  "agents",
  "latency",
  "monitor",
  "experience",
  "open-source",
  "contact",
];
const next = find<HTMLAnchorElement>(".next");
const input = find<HTMLInputElement>("input");
const form = find("form");

const hint = document.createElement("div");
hint.className = "suggest";
hint.innerHTML = prepared
  .slice(0, 3)
  .map((p) => `<button type="button">${p.ask[pt ? 1 : 0]}</button>`)
  .join("");
form.append(hint);
const answer = document.createElement("aside");
answer.hidden = true;
answer.innerHTML = `<div aria-hidden="true"></div><span class="reader" role="status"></span><button type="button">${l("Keep reading", "Continuar lendo")} ↓</button>`;
document.body.append(answer);
let active = -1,
  answerIndex = -1,
  animation = 0,
  request: AbortController | undefined;
function dismiss() {
  cancelAnimationFrame(animation);
  field.focus();
  answerIndex = -1;
  answer.hidden = true;
  document.body.classList.remove("answered");
}
const langLinks = document.querySelectorAll<HTMLAnchorElement>(".lang a");
function scroll() {
  const h = sections[0].getBoundingClientRect().height;
  const progress = scrollY / h;
  const index = Math.max(
    0,
    Math.min(sections.length - 1, Math.round(progress)),
  );
  if (index !== active) {
    active = index;
    const up = index === sections.length - 1;
    const id = sections[index].id;
    next.href = "#" + sections[up ? 0 : index + 1].id;
    next.innerHTML =
      `<span aria-hidden="true">${up ? "↑" : "↓"}</span>` +
      (up
        ? l("Back to top", "Voltar ao início")
        : index === 0
          ? l("Explore work", "Ver projetos")
          : sections[index + 1].querySelector("h2")!.textContent);
    document.body.dataset.scene = id;
    for (const a of langLinks) a.hash = id;

    for (const node of document.querySelectorAll("nav a")) {
      const here =
        node.getAttribute("href") ===
        (index > 0 && index < 6
          ? "#anabasis"
          : index === 7
            ? "#experience"
            : "#" + id);
      if (here) node.setAttribute("aria-current", "location");
      else node.removeAttribute("aria-current");
    }
  }
  if (answerIndex === index && !answer.hidden)
    document.body.classList.add("answered");
  else if (document.body.classList.contains("answered")) dismiss();
  const fraction = Math.abs(progress - index);
  const fade = reduced.matches ? 1 : Math.max(0, 1 - fraction * 3);
  find("main").style.opacity = String(fade);
  field.move(index, progress - index);
}
window.addEventListener("scroll", scroll, { passive: true });
window.addEventListener("resize", scroll);
scroll();
function go(id: string) {
  const section = find("#" + id);
  section.scrollIntoView({
    behavior: reduced.matches ? "instant" : "smooth",
    block: "start",
  });
}
document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach((node) =>
  node.addEventListener("click", (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    dismiss();
    go(node.hash.slice(1));
    history.replaceState(null, "", node.hash);
    find(node.hash).focus({ preventScroll: true });
  }),
);
for (const node of sections) node.tabIndex = -1;
const output = find("aside div");
const letters = "~:.+$@x=io•#/";
function condense(text: string) {
  const start = performance.now();
  find(".reader").textContent = text;
  function reveal(time: number) {
    const n = Math.floor((time - start) * 0.15);
    if (n > text.length || reduced.matches) {
      output.textContent = text;
      field.focus();
      return;
    }
    const fizz = document.createElement("span");
    for (let j = n; j < Math.min(n + 8, text.length); j++)
      fizz.textContent +=
        letters[(j + Math.floor(time * 0.025)) % letters.length];
    output.replaceChildren(text.slice(0, n), fizz);
    field.focus(fizz.getBoundingClientRect());
    animation = requestAnimationFrame(reveal);
  }
  animation = requestAnimationFrame(reveal);
}
async function submit(sample?: (typeof prepared)[number]) {
  const question = sample?.ask[pt ? 1 : 0] ?? input.value.trim();
  if (!question) {
    input.focus();
    return;
  }
  dismiss();
  request?.abort();
  const signal = (request = new AbortController()).signal;
  const lang = pt ? "pt" : "en";
  input.value = "";
  input.placeholder = l("Pingo is thinking…", "Pingo está pensando…");
  input.blur();
  form.classList.remove("open");
  const result = sample
    ? answerFrom(sample, lang)
    : await askPingo(question, lang, contexts[active], signal);
  if (signal.aborted) return;
  input.placeholder = prompt;
  const target = result.steps.at(-1)?.target;
  const id = target ? destinations[target] : sections[active].id;
  answerIndex = sections.findIndex((s) => s.id === id);
  answer.hidden = false;
  output.textContent = "";
  go(id);
  history.replaceState(null, "", "#" + id);
  scroll();
  const deadline = performance.now() + 2300;
  const arrive = () => {
    if (signal.aborted || answerIndex < 0) return;
    if (performance.now() > deadline) {
      dismiss();
      return;
    }
    if (
      active === answerIndex &&
      Math.abs(sections[active].getBoundingClientRect().top) < 4
    )
      condense(result.reply);
    else animation = requestAnimationFrame(arrive);
  };
  animation = requestAnimationFrame(arrive);
}
form.addEventListener("submit", (e) => {
  e.preventDefault();
  void submit();
});
input.addEventListener("focus", () => {
  dismiss();
  form.classList.add("open");
});
input.addEventListener("input", () =>
  form.classList.toggle("open", !input.value),
);
form.addEventListener("focusout", (e) => {
  if (!form.contains((e as FocusEvent).relatedTarget as Node))
    form.classList.remove("open");
});
hint
  .querySelectorAll("button")
  .forEach((b, i) =>
    b.addEventListener("click", () => void submit(prepared[i])),
  );
find("aside button").addEventListener("click", () => {
  dismiss();
  sections[active].focus({ preventScroll: true });
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    dismiss();
    input.blur();
    form.classList.remove("open");
  }
  if (e.key === "/" && document.activeElement !== input) {
    e.preventDefault();
    input.focus();
  }
});
// Follow the visible viewport when the on-screen keyboard opens.
function keyboard() {
  const viewport = window.visualViewport;
  if (!viewport) return;
  const lift = window.innerHeight - viewport.height - viewport.offsetTop;
  form.style.setProperty("--lift", lift > 95 ? lift + "px" : "0px");
  form.classList.toggle("keyboard", lift > 95);
}
window.visualViewport?.addEventListener("resize", keyboard);
window.visualViewport?.addEventListener("scroll", keyboard);
find("#home").addEventListener("click", (e) => {
  if (
    e.target === find("#home") &&
    e.clientY > innerHeight * 0.405 &&
    e.clientY < innerHeight * 0.75
  )
    input.focus();
});
