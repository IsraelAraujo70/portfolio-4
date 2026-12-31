import {
  askPingo,
  prepared,
  answerFrom,
  type Answer,
  type Destination,
} from "./pingo";
import {
  contact,
  cv,
  email,
  experience,
  external,
  jobs,
  lang,
  more,
  others,
  projects,
  resume,
  socials,
  t,
} from "./content";
import { createCursor } from "./cursor";
import { cell, createField, type Box, type Field } from "./field";
import { arrow, pointer } from "./marks";
import { conclude, mount, type Proof } from "./proofs";

const get = <T extends HTMLElement = HTMLElement>(s: string) =>
  document.querySelector<T>(s)!;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const phone = matchMedia("(max-width: 820px)");
const role = t("AI & systems engineer", "Engenheiro de IA e sistemas");
const work = t("Projects", "Projetos");
const ask = t("Ask Pingo, my AI agent", "Pergunte ao Pingo, minha IA");
document.documentElement.lang = t("en", "pt-BR");
document.title = "Israel Araújo · " + role;

const legends: Partial<Record<Destination, string>> = {
  divein: t("Model · sample dictation", "Modelo · ditado de exemplo"),
  latency: t("Model · measured times", "Modelo · tempos medidos"),
  monitor: t(
    "Simulation based on measured CPU use",
    "Simulação com o uso medido de CPU",
  ),
};
// On a phone the lake runs between the projects, and Pingo floats in each one.
// Only the first and the last keep the whole question; the others suggest one.
// Pingo opens each project, carrying what it is about.
const water = `<div class="pond"><canvas aria-hidden="true"></canvas></div>`;
const shore = `<div class="shore">${water}<div class="line"></div></div>`;
const cove = `<div class="shore cove">${water}</div>`;
const nudge = `<button type="button" class="hint"></button>`;
const hooks: Partial<Record<Destination, string>> = {
  refund: t("One click. Two refunds.", "Um clique. Dois reembolsos."),
  divein: t("Look, no hands.", "Olha, sem as mãos."),
  agents: t("You type. It clicks.", "Você digita. Ele clica."),
  latency: t("Take a number. Or don’t.", "Pega a fila. Ou não."),
  monitor: t(
    "114% of a core to move a window.",
    "114% de um núcleo pra mover uma janela.",
  ),
};
const project = (p: (typeof projects)[number]) => {
  const legend = legends[p.id] ?? t("Interactive model", "Modelo interativo");
  return `<section id="${p.id}" class="project">
  ${cove}
  <h2>${p.title}</h2>
  <p class="hook">${hooks[p.id]}</p>
  <p class="what">${p.what}</p>
  <div class="demo"><div class="legend">${legend}</div><div class="proof" role="group" aria-label="${legend}"></div></div>
  <p class="result">${p.result}</p>
  <p class="scope">${p.note}</p>
  <div class="links">${p.links}</div>
  ${nudge}
</section>`;
};
get("#app").innerHTML = `
<a class="skip" href="#work">${t("Skip to projects", "Pular para projetos")}</a>
<header>
  <a class="logo" href="#home" aria-label="${t("Back to top", "Voltar ao início")}"><i class="fruit" aria-hidden="true"></i></a>
  <nav aria-label="${t("Navigation", "Navegação")}"><a href="#work">${work}</a><a href="#experience">${experience}</a><a href="#contact">${contact}</a>${external(cv, "/israel-araujo.pdf")}</nav>
  <div class="lang"><a href="?lang=en" lang="en">EN</a> / <a href="?lang=pt" lang="pt-BR">PT</a></div>
</header>
<h1>Israel Araújo</h1>
<form>
  <label for="ask" aria-label="Pingo" data-pingo-open><svg viewBox="0 0 40 42" aria-hidden="true"><path d="${pointer}"/></svg></label>
  <input id="ask" data-pingo-input type="text" maxlength="600" autocomplete="off" enterkeyhint="send" placeholder="${ask}" aria-label="${ask}">
  <button aria-label="${t("Ask", "Perguntar")}">↵</button>
  <div class="suggest">${'<button type="button"></button>'.repeat(3)}</div>
</form>
<p class="reader" role="status"></p>
<main>
  <section id="home" aria-label="Israel Araújo"><p>${role} <i></i> ${t("Now at", "Hoje na")} <a href="#experience">Moneria</a> (fintech)<span>${t("My agents click in one app while you type in another.", "Meus agentes clicam num app enquanto você digita em outro.")}</span></p><nav class="jump" aria-label="${work}">${projects.map((p) => `<a href="#${p.id}">${p.title}</a>`).join("")}</nav></section>
  <div class="desk">
    <div class="host">
      <div class="name"></div>
      <p class="intro">${t('AI & systems engineer at <a href="#experience">Moneria</a>, a fintech. My agents click in one app while you type in another.', 'Engenheiro de IA e sistemas na fintech <a href="#experience">Moneria</a>. Meus agentes clicam num app enquanto você digita em outro.')}</p>
      <div class="pond"><canvas aria-hidden="true"></canvas></div>
      <div class="said"><p class="answer" aria-hidden="true"></p><button type="button" class="onward" hidden></button><div class="line again"></div></div>
      <div class="field"></div>
      <div class="tries"><button type="button" class="example"></button><button type="button" class="shuffle" aria-label="${t("Another question", "Outra pergunta")}">↻</button></div>
    </div>
    <div class="stage">
      <section id="work">
        <div class="head"><h2>${work}</h2><button type="button" class="tour">${t("Let Pingo show you", "Deixa o Pingo mostrar")} ${arrow()}</button></div>
        <div class="list">${projects.map((p) => `<a href="#${p.id}"><span><b>${p.title}</b><small>${p.tag}</small></span>${arrow(90)}</a>`).join("")}</div>
        ${shore}
      </section>
      ${projects.map(project).join("")}
      <section id="open-source" class="plain">${cove}<h2>${more}</h2><ul>${others.map(([name, url, what]) => `<li><h3>${external(name, url)}</h3><p>${what}</p></li>`).join("")}</ul>${nudge}</section>
      <section id="experience" class="plain"><h2>${experience}</h2><ul>${jobs.map(([name, what, date, detail]) => `<li><h3>${name}</h3><time>${date}</time><p>${what}</p><p>${detail}</p></li>`).join("")}</ul><div class="links">${resume}</div>${shore}</section>
    </div>
  </div>
  <section id="contact" aria-label="${contact}"><p class="reach"><a class="email" href="mailto:${email}">${email}</a>${socials}${resume}</p><p class="answer" aria-hidden="true"></p></section>
</main>
<footer><a href="#work" class="next"></a><div>Ouro Fino, BR <time></time></div>${resume}</footer>
<div id="tag" aria-hidden="true"><svg viewBox="0 0 40 42"><path d="${pointer}"/></svg><span>Pingo</span></div>`;

const clock = new Intl.DateTimeFormat("pt-BR", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Sao_Paulo",
});
const tick = () => (get("footer time").textContent = clock.format(new Date()));
tick();
setInterval(tick, 20000);

let active = "",
  isCalm = false;
const name = get("h1"),
  form = get<HTMLFormElement>("form"),
  input = get<HTMLInputElement>("#ask"),
  host = get(".host"),
  stage = get(".stage"),
  home = get("#home"),
  last = get("#contact"),
  footer = get("footer"),
  tag = get("#tag"),
  next = get<HTMLAnchorElement>(".next"),
  said = get(".said"),
  onward = get<HTMLButtonElement>(".onward");
const [beside, below] = document.querySelectorAll<HTMLElement>(".answer");
const sections = [...stage.querySelectorAll<HTMLElement>("section")];
for (const s of [home, last, ...sections]) s.tabIndex = -1;

// Where things sit once docked, whatever the scroll position is now. On a phone
// that is the end of the list, which then rests on the bottom of the window.
function docked(el: Element): Box {
  const b = el.getBoundingClientRect();
  const top = phone.matches
    ? b.top - get("#work").getBoundingClientRect().bottom + innerHeight
    : b.top - host.getBoundingClientRect().top;
  return { left: b.left, top, width: b.width, height: b.height };
}
const inPlace = (s: string) => get((phone.matches ? "#work " : ".host ") + s);
const field = createField(get<HTMLCanvasElement>("#field"), {
  reduced,
  slot: () => docked(inPlace(".pond")),
});
const pond = createField(get<HTMLCanvasElement>(".host canvas"), { reduced });
const shores = new Map<string, Field>(
  sections.map((s) => [
    s.id,
    createField(s.querySelector<HTMLCanvasElement>(".shore canvas")!, {
      reduced,
      prop: s.id,
    }),
  ]),
);
const cursor = createCursor(
  tag,
  () => ((phone.matches && shores.get(active)) || pond).snout(),
  reduced,
);
const proofs = new Map<string, Proof>();
projects.forEach((p) => {
  const box = get("#" + p.id);
  proofs.set(
    p.id,
    mount(box.querySelector<HTMLElement>(".proof")!, p.id, cursor, (v) => {
      pond.carry(p.id, v);
      if (p.id === "monitor") calm(v >= 10);
      shores.get(p.id)!.carry(p.id, v);
    }),
  );
});

// ---- one scroll, two compositions ----------------------------------------
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const mix = (a: number, b: number, f: number) => a + (b - a) * f;
type Place = Box & { font: number };
let nameAt: [Place, Place], formAt: [Place, Place];
let view = 1,
  end = 1;
function measure() {
  view = home.offsetHeight;
  end = last.offsetTop;
  const w = document.documentElement.clientWidth;
  const css = getComputedStyle(document.documentElement);
  const size = (v: string) => {
    form.style.fontSize = `var(${v})`;
    return parseFloat(getComputedStyle(form).fontSize);
  };
  const big = parseFloat(getComputedStyle(name).fontSize);
  const slot = docked(get(".name")),
    line = docked(inPlace(phone.matches ? ".shore .line" : ".field"));
  nameAt = [
    {
      left: (w - name.offsetWidth) / 2,
      top: parseFloat(getComputedStyle(home).paddingTop),
      width: 0,
      height: 0,
      font: big,
    },
    {
      left: phone.matches ? (w - name.offsetWidth) / 2 : slot.left,
      top: phone.matches ? view * 0.09 : slot.top,
      width: 0,
      height: 0,
      font: phone.matches ? big : slot.height,
    },
  ];
  const wide = Math.min(
    w * (phone.matches ? 0.9 : 1),
    Math.max(345, Math.min(w * 0.31, 585)),
  );
  const width = phone.matches ? w * 0.9 : wide;
  const bottom = parseFloat(
    css.getPropertyValue(phone.matches ? "--p" : "--d"),
  );
  formAt = [
    {
      left: (w - width) / 2,
      top: view - (bottom / 100) * view - form.offsetHeight,
      width,
      height: 0,
      font: size("--ask-big"),
    },
    { ...line, font: size("--ask-small") },
  ];
}
// A demonstration waits until it can be seen, or it would play to nobody.
function onScreen(el: Element) {
  const r = el.getBoundingClientRect();
  return r.top + Math.min(r.height * 0.75, 260) < innerHeight && r.bottom > 120;
}
// On a phone the question is part of the page: it waits at the end of whatever
// is being read. It never moves while someone is writing in it.
function anchor(afloat: boolean) {
  if (form.contains(document.activeElement)) return;
  const near = [...stage.querySelectorAll(".line")].find((line) => {
    const r = line.getBoundingClientRect();
    return r.bottom > 60 && r.top < innerHeight + 60;
  });
  const to = afloat
    ? null
    : (near ?? form.closest(".line") ?? get("#work .shore .line"));
  if (to === form.parentElement || (!to && form.parentElement === app)) return;
  if (to) to.append(form);
  else name.after(form);
  form.classList.toggle("inflow", !!to);
}
// At the end of the page he is asleep, and has to be told.
const invitation = () =>
  active === "contact"
    ? t("Pingo is asleep. Wake him up", "O Pingo dormiu. Acorda ele")
    : ask;
let request: AbortController | undefined;
const app = get("#app");
let held = "",
  shown = -1;
function scroll() {
  const enter = clamp(scrollY / view),
    leave = clamp((scrollY - (end - view)) / view);
  const place = enter + leave;
  const dock = enter * (1 - leave);
  const q = reduced.matches ? Math.round(dock) : dock * dock * (3 - 2 * dock);
  if (q !== shown) {
    shown = q;
    const [a, b] = nameAt,
      f = mix(a.font, b.font, q) / a.font;
    name.style.transform = `translate(${mix(a.left, b.left, q)}px,${mix(a.top, b.top, q)}px) scale(${f})`;
    name.style.opacity = phone.matches ? String(clamp(1 - q * 3)) : "";
    const [c, d] = formAt;
    form.style.transform = `translate(${mix(c.left, d.left, q)}px,${mix(c.top, d.top, q)}px)`;
    form.style.width = mix(c.width, d.width, q) + "px";
    form.style.fontSize = mix(c.font, d.font, q) + "px";
    for (const el of home.children)
      (el as HTMLElement).style.opacity = String(clamp(1 - q * 5));
    footer.style.opacity = String(clamp(1 - q * 5));
    footer.style.visibility = q > 0.2 ? "hidden" : "visible";
    const docking = q > (phone.matches ? 0.999 : 0.92);
    const settled = clamp((q - 0.86) * 9);
    stage.style.opacity = String(settled);
    // The words beside Pingo wait until his letters have landed.
    const landed = clamp((q - 0.93) * 15);
    host.style.opacity = String(landed);
    host.style.visibility = landed ? "visible" : "hidden";
    last.style.opacity = String(leave ? clamp(1 - q * 9) : 0);
    document.body.classList.toggle("docked", docking);
    tag.style.opacity = String(clamp((q - 0.93) * 15));
  }
  const index = reduced.matches ? Math.round(place) : Math.floor(place + 0.5);
  field.move(index, reduced.matches ? 0 : place - index);
  if (phone.matches) {
    anchor(q < 0.999);
    if (!tag.classList.contains("working")) cursor.home();
  }
  const line = innerHeight * 0.58;
  let id = place < 0.55 ? "home" : place > 1.55 ? "contact" : "work";
  if (id === "work")
    for (const s of sections)
      if (s.getBoundingClientRect().top <= line) id = s.id;
  if (id !== active) enterSection(id);
  // Proofs wait until the page has settled beside Pingo.
  for (const [key, proof] of proofs)
    proof.activate(
      key === active && dock > 0.93 && !held && onScreen(proof.root),
    );
}
const windy = t(
  "With their driver it gets windy in here. Switch to Israel’s.",
  "Com o driver deles, venta aqui. Troca pelo do Israel.",
);
const still = t(
  "Israel’s driver is on. Quiet again.",
  "Entrou o driver do Israel. Sossegou.",
);
const lines: Record<string, string> = {
  work: t(
    "Pick one. Or let me drive, I have my own cursor.",
    "Escolhe um. Ou deixa comigo, eu tenho meu próprio cursor.",
  ),
  refund: t(
    "One click to refund $40. Watch the total, then try it in one step.",
    "Um clique para devolver US$\u00a040. Veja o total e teste em um passo só.",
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
    "Same bid, two routes, same start. The wait is real. You can skip it.",
    "O mesmo lance, dois caminhos, largada junta. A espera é real. Pode pular.",
  ),
  monitor: windy,
  experience: t(
    "Israel started with small business sites in Poços de Caldas.",
    "O Israel começou fazendo sites para pequenos negócios em Poços de Caldas.",
  ),
  "open-source": t(
    "Two apps and two merged pull requests.",
    "Dois apps e dois PRs aceitos.",
  ),
};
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
const wording = (i: number) => questions[i].ask[lang === "pt" ? 1 : 0];
const suggest = () => (get(".example").textContent = wording(example));
suggest();
// On a phone each project ends with its own question, then with the next one.
const hints = new Map<string, number>();
function hint(id: string, i: number) {
  const button = document.querySelector(`#${id} .hint`);
  if (!button) return;
  hints.set(id, i);
  button.innerHTML = `<svg viewBox="0 0 40 42" aria-hidden="true"><path d="${pointer}"/></svg>${wording(i)}`;
}
for (const s of sections)
  hint(
    s.id,
    Math.max(
      0,
      questions.findIndex((q) => q.target === s.id),
    ),
  );

// The weather over the lake depends on whose driver is running.
function calm(on: boolean) {
  if (on === isCalm) return;
  const [before, after] = on ? [windy, still] : [still, windy];
  isCalm = on;
  lines.monitor = after;
  if (active === "monitor" && beside.textContent === before) say(after);
}
function enterSection(id: string) {
  active = id;
  document.body.dataset.scene = id;
  for (const a of document.querySelectorAll<HTMLAnchorElement>(".lang a"))
    a.hash = id;
  const group = proofs.has(id) || id === "open-source" ? "work" : id;
  for (const a of document.querySelectorAll("header nav a"))
    if (a.getAttribute("href") === "#" + group)
      a.setAttribute("aria-current", "location");
    else a.removeAttribute("aria-current");
  next.href = id === "contact" ? "#home" : "#work";
  next.innerHTML =
    id === "contact"
      ? `<span>↑</span>${t("Back to top", "Voltar ao início")}`
      : `<span>↓</span>${t("Explore work", "Ver projetos")}`;
  if (id !== "work") cursor.home();
  pond.balance(id);
  if (!request) input.placeholder = invitation();
  if (held) return;
  below.textContent = "";
  // On a phone his answer stays where it was given.
  if (!phone.matches) {
    onward.hidden = true;
    if (lines[id]) say(lines[id]);
  }
  const i = questions.findIndex(
    (q) => q.target === (id === "work" ? "latency" : id),
  );
  example = Math.max(0, i);
  suggest();
}

// ---- Pingo talks ----------------------------------------------------------
let typing = 0;
const letters = "~:.+$@x=io•#/";
function say(text: string, stream = false) {
  cancelAnimationFrame(typing);
  field.focus();
  const out = active === "contact" ? below : beside;
  if (reduced.matches || !stream) {
    out.textContent = text;
    return;
  }
  const start = performance.now();
  const reveal = (now: number) => {
    const n = Math.floor((now - start) * 0.13);
    if (n > text.length) {
      out.textContent = text;
      field.focus();
      return;
    }
    const fizz = document.createElement("span");
    for (let j = n; j < Math.min(n + 7, text.length); j++)
      fizz.textContent +=
        letters[(j + Math.floor(now * 0.025)) % letters.length];
    out.replaceChildren(text.slice(0, n), fizz);
    field.focus(fizz.getBoundingClientRect());
    typing = requestAnimationFrame(reveal);
  };
  typing = requestAnimationFrame(reveal);
}
function go(id: string) {
  get("#" + id).scrollIntoView({
    behavior: reduced.matches ? "instant" : "smooth",
    block: "start",
  });
}
// Resolves when the smooth scroll reaches the section, or gives up quietly.
function arrive(id: string, signal: AbortSignal) {
  return new Promise<void>((done) => {
    const limit = performance.now() + 3500;
    let still = 0,
      before = -1;
    const look = () => {
      still = scrollY === before ? still + 1 : 0;
      before = scrollY;
      if (signal.aborted || performance.now() > limit) return done();
      if (still > 6 && (active === id || still > 40)) return done();
      requestAnimationFrame(look);
    };
    look();
  });
}
function cancel() {
  request?.abort();
  request = undefined;
  held = "";
  onward.hidden = true;
  document.body.classList.remove("waiting");
  input.placeholder = invitation();
}
async function perform(plan: Answer, signal: AbortSignal) {
  const target = plan.steps[0]?.target;
  const id =
    target === "fix"
      ? "refund"
      : (target ?? (active === "home" ? "work" : active));
  const text = plan.reply;
  get(".reader").textContent = text;
  // From the list, his cursor picks the project before the page moves.
  const link = get(`.list a[href="#${id}"]`);
  held = id;
  if (active === "work" && link && !reduced.matches) {
    point(link);
    await new Promise((r) => setTimeout(r, 620));
    if (signal.aborted) return;
    link.classList.add("picked");
    await new Promise((r) => setTimeout(r, 240));
    link.classList.remove("picked");
    if (signal.aborted) return;
  }
  cursor.home();
  beside.textContent = below.textContent = "";
  const heading =
    phone.matches &&
    document.querySelector(`#${id} > :is(.head, .hook, .plain > h2)`);
  if (heading) heading.after(said);
  else host.insertBefore(said, get(".host .field"));
  go(id);
  history.replaceState(null, "", "#" + id);
  await arrive(id, signal);
  if (signal.aborted) return;
  held = "";
  say(text, true);
  // Do not suggest the question he has just answered.
  hint(id, (questions.findIndex((q) => q.target === target) + 1) % 7);
  if (questions[example].target === target) {
    example = (example + 1) % questions.length;
    suggest();
  }
  if (target === "fix") {
    const mode = get<HTMLInputElement>("#refund .mode input");
    if (!mode.checked) mode.click();
  }
  scroll();
}
async function submit(sample?: (typeof questions)[number]) {
  const question = sample?.ask[lang === "pt" ? 1 : 0] ?? input.value.trim();
  if (!question) return input.focus();
  cancel();
  const signal = (request = new AbortController()).signal;
  input.value = "";
  input.blur();
  form.classList.remove("open");
  input.placeholder = t("Pingo is thinking…", "Pingo está pensando…");
  document.body.classList.add("waiting");
  let plan: Answer;
  try {
    const focus = lines[active] ? (active as Destination) : null;
    plan = sample
      ? answerFrom(sample, lang)
      : await askPingo(question, lang, focus, signal);
  } catch (error) {
    if (signal.aborted) return;
    throw error;
  }
  if (signal.aborted) return;
  if (!plan.live && plan.steps[0]?.target === "refund")
    plan = answerFrom(
      questions.find((q) => q.target === "refund")!,
      lang,
    );
  document.body.classList.remove("waiting");
  input.placeholder = t("Ask another question", "Faça outra pergunta");
  await perform(plan, signal);
  follow(plan.steps, 1, signal);
  const id = plan.steps[0]?.target,
    proof = id && proofs.get(id);
  if (proof && !signal.aborted && !reduced.matches)
    setTimeout(() => !signal.aborted && conclude(proof, id), 1500);
}
// An answer can have more than one stop. He waits to be told to go on.
function follow(steps: Answer["steps"], i: number, signal: AbortSignal) {
  if (signal.aborted) return;
  const step = steps[i];
  onward.hidden = !step;
  if (!step) return;
  onward.innerHTML = t("And then?", "E depois?") + " " + arrow();
  onward.onclick = async () => {
    onward.hidden = true;
    await perform({ live: true, steps: [step], reply: step.caption }, signal);
    follow(steps, i + 1, signal);
  };
}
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
async function visit(i: number) {
  cancel();
  const signal = (request = new AbortController()).signal;
  const [target, reply] = tour[i];
  await perform(
    { live: false, steps: [{ target, caption: "" }], reply },
    signal,
  );
  if (signal.aborted) return;
  onward.hidden = false;
  onward.innerHTML =
    (i === tour.length - 1 ? contact : t("Next stop", "Próxima parada")) +
    " " +
    arrow();
  onward.onclick = () => {
    if (i < tour.length - 1) return void visit(i + 1);
    cancel();
    go("contact");
  };
}
get(".tour").onclick = () => void visit(0);

// ---- input ------------------------------------------------------------------
function point(el: Element) {
  const r = el.getBoundingClientRect();
  cursor.to(r.left - (phone.matches ? 6 : 76), r.top + r.height * 0.3);
}
const list = get(".list");
list.addEventListener("pointerover", (e) => {
  const link = (e.target as Element).closest("a");
  if (link && e.pointerType === "mouse" && !held) point(link);
});
list.addEventListener("pointerleave", () => !held && cursor.home());
list.addEventListener("focusin", (e) => point(e.target as Element));
list.addEventListener("focusout", () => cursor.home());

document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach((node) =>
  node.addEventListener("click", (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    cancel();
    const id = node.hash.slice(1);
    go(id);
    history.replaceState(null, "", node.hash);
    get("#" + id).focus({ preventScroll: true });
  }),
);
// A hand on the wheel always wins over Pingo.
for (const type of ["wheel", "touchmove"])
  window.addEventListener(type, () => held && cancel(), { passive: true });
form.addEventListener("submit", (e) => {
  e.preventDefault();
  void submit();
});
input.addEventListener("focus", () => {
  form.classList.add("open");
  field.wake(true);
});
input.addEventListener("blur", () => field.wake(false));
input.addEventListener("input", () =>
  form.classList.toggle("open", !input.value),
);
form.addEventListener("focusout", (e) => {
  if (!form.contains(e.relatedTarget as Node)) form.classList.remove("open");
});
get(".suggest")
  .querySelectorAll("button")
  .forEach((b, i) => {
    b.textContent = questions[i].ask[lang === "pt" ? 1 : 0];
    b.onclick = () => void submit(questions[i]);
  });
get(".example").onclick = () => void submit(questions[example]);
for (const s of sections) {
  const button = s.querySelector<HTMLElement>(".hint");
  if (button)
    button.onclick = () => void submit(questions[hints.get(s.id) ?? 0]);
}
get(".shuffle").onclick = () => {
  example = (example + 1) % questions.length;
  suggest();
};
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    cancel();
    input.blur();
  }
  const typingNow = e.target instanceof HTMLInputElement;
  if (e.key === "/" && !typingNow && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    input.focus({ preventScroll: true });
  }
});
home.addEventListener("click", (e) => {
  if (e.target === home && e.clientY > innerHeight * 0.4)
    input.focus({ preventScroll: true });
});
// Follow the visible viewport when the on-screen keyboard opens.
function keyboard() {
  const v = visualViewport!;
  const lift = innerHeight - v.height - v.offsetTop;
  form.style.setProperty("--lift", lift > 95 ? -lift + "px" : "0px");
  form.classList.toggle("keyboard", lift > 95);
}
visualViewport?.addEventListener("resize", keyboard);
visualViewport?.addEventListener("scroll", keyboard);

let grain = "";
function layout() {
  shown = -1;
  measure();
  // The address bar of a phone changes the height while scrolling. Only
  // rebuild the lake when the grid itself has to change.
  const now =
    innerWidth + "x" + (phone.matches ? view : innerHeight) + cell().size;
  if (now !== grain) {
    grain = now;
    field.resize();
  }
  scroll();
  cursor.settle();
}
window.addEventListener("scroll", scroll, { passive: true });
// Nobody should be left halfway, with Pingo in pieces: finish the crossing in
// the direction the visitor was already going.
let from = 0;
window.addEventListener("scrollend", () => {
  const y = scrollY,
    down = y >= from;
  from = y;
  if (held || reduced.matches) return;
  for (const top of [0, end - view])
    if (y > top + 4 && y < top + view - 4)
      return window.scrollTo({
        top: down ? top + view : top,
        behavior: "smooth",
      });
  // One project per screen: a stop that is nearly there gets there.
  if (phone.matches || form.contains(document.activeElement)) return;
  for (const s of sections) {
    const off = s.getBoundingClientRect().top;
    if (
      Math.abs(off) > 2 &&
      Math.abs(off) < view * 0.16 &&
      s.offsetHeight < view * 1.04
    )
      return window.scrollBy({ top: off, behavior: "smooth" });
  }
});
window.addEventListener("resize", layout);
new ResizeObserver(() => {
  end = last.offsetTop;
  scroll();
}).observe(stage);
layout();
void document.fonts.ready.then(() => {
  grain = "";
  layout();
  // Hail became DiveIn; its links are still out there.
  const start = location.hash.slice(1).replace(/^hail$/, "divein");
  if (start && document.getElementById(start))
    get("#" + start).scrollIntoView({ behavior: "instant" });
});
