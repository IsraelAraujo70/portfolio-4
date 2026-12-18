import type { mountPilot } from "./pilot";
import "./guide.css";
import type { StudyId } from "./studies";
import type { mountLake } from "./lake";
import { locale, t } from "./i18n";

interface GuideActions {
  pilot: ReturnType<typeof mountPilot>;
  jump: (id: string) => void;
  tour: () => void;
  openStudy: (id: StudyId) => void;
  sound: () => void;
  lake: ReturnType<typeof mountLake>;
}

function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .trim();
}

function match(query: string, phrase: string) {
  const terms = normalize(phrase).split(" ");
  return query.split(/ +/).reduce((points, key) => {
    if (key.length < 2) return points;
    if (terms.includes(key)) return points + key.length * 2;
    if (terms.some((t) => t.startsWith(key))) return points + key.length;
    return points;
  }, 0);
}

export function mountGuide({
  tour,
  openStudy,
  sound,
  lake,
  pilot,
  jump,
}: GuideActions) {
  const menu = document.querySelector<HTMLDialogElement>("#pingo")!;
  const input = menu.querySelector<HTMLInputElement>("#intent")!;
  const list = menu.querySelector<HTMLElement>("#options")!;
  const feedback = menu.querySelector<HTMLElement>("#feedback")!;
  const header = document.querySelector<HTMLElement>("#top")!;
  const ideas = menu.querySelector<HTMLElement>(".ideas")!;
  const mic = menu.querySelector<HTMLButtonElement>("#mic")!;
  const submit = menu.querySelector<HTMLButtonElement>(".send")!;
  let online = false;
  void pilot.ready.then((value) => {
    online = value;
    if (value) {
      input.placeholder = t("Ask for a demo…", "Peça uma demo…");
      input.setAttribute(
        "aria-label",
        t(
          "Ask Pingo or find a command",
          "Pergunte ao Pingo ou busque um comando",
        ),
      );
      input.maxLength = 600;
      if (menu.open) refresh();
    }
  });
  function light(value: number) {
    jump("top");
    lake.setLight(value);
  }
  const commands = [
    {
      label: t("Take a tour with me", "Fazer o tour comigo"),
      tag: t("4 stops", "4 paradas"),
      keys: "pingo passeio guia tour capivara boat barco capybara",
      run: tour,
    },
    {
      label: t("Show me a double refund", "Ver um reembolso duplicado"),
      tag: "Anabasis",
      keys: "bug bugs race condition concurrency model checker fuzzing fuzzer chaos proxy mcp everystate verification verificacao money parallel concurrent logic tla rust erro falha reembolso duplicado concorrencia garantir estorno pagamento dinheiro",
      run: () => openStudy("anabasis"),
    },
    {
      label: t("Make it night", "Fazer anoitecer"),
      tag: t("Lakeside", "Lago"),
      keys: "moon stars noite escuro lua estrelas anoitecer dark",
      run: () => light(0),
    },
    {
      label: t(
        "Try a voice-controlled browser",
        "Testar um navegador controlado por voz",
      ),
      tag: "Hail",
      keys: "voice talk speech agent audio rust mac navegador voz falar ditado quadrinhos comics",
      run: () => openStudy("hail"),
    },
    {
      label: t("Meet Israel", "Conhecer o Israel"),
      tag: t("About", "Sobre"),
      keys: "where you who experience career work history quem experiencia onde trabalha sobre carreira empregos moneria claude python terraform sandbox gvisor ci spot aws stack comicconnect",
      run: () => jump("about"),
    },
    {
      label: t(
        "How fast can an agent work?",
        "Quão rápido um agente trabalha?",
      ),
      tag: "Computer Use",
      keys: "agents ai benchmarks test background mac macos agent mcp agentes ia computador automacao desempenho",
      run: () => openStudy("agents"),
    },
    {
      label: t("Speed up a live auction", "Acelerar um leilão ao vivo"),
      tag: "InsiderXL",
      keys: "serverless aws queue latency bids auction backend bid sms fila leilao lance latencia performance metro metropolis",
      run: () => openStudy("auction"),
    },
    {
      label: t("Browse all projects", "Ver todos os projetos"),
      tag: t("Work", "Projetos"),
      keys: "selected portfolio projetos trabalhos tudo explorar",
      run: () => jump("work"),
    },
    {
      label: t("Watch the sunset", "Ver o pôr do sol"),
      tag: t("Lakeside", "Lago"),
      keys: "dusk por sol voltar normal entardecer tarde",
      run: () => light(0.5),
    },
    {
      label: t("Bring back daylight", "Trazer a luz do dia"),
      tag: t("Lakeside", "Lago"),
      keys: "sun morning day bright manha dia claro luz",
      run: () => light(1),
    },
    {
      label: t("Toggle the lake sounds", "Ligar ou desligar os sons do lago"),
      tag: t("Audio", "Áudio"),
      keys: "music listen music mute audio ouvir som ligar desligar tocar silencio agua",
      run: sound,
    },
    {
      label: t("Get in touch", "Falar com o Israel"),
      tag: t("Contact", "Contato"),
      keys: "contact email message hire hiring contato contratar mensagem vaga linkedin",
      run: () => jump("contact"),
    },
    {
      label: t(
        "Read open source contributions",
        "Ver contribuições de código aberto",
      ),
      tag: "GitHub",
      keys: "source codigo aberto contribuicoes opencode patches github",
      run: () => jump("open-source"),
    },
    {
      label: t("Open the résumé", "Abrir o currículo (em inglês)"),
      tag: "PDF",
      keys: "curriculo cv baixar resume",
      run: () => window.open("/israel-araujo.pdf", "_blank", "noopener"),
    },
  ];
  let choices = commands;
  let current = 0;

  function activate(index: number) {
    const selected = choices[index];
    if (!selected) return;
    menu.close();
    pilot.dismiss();
    if (selected.run !== ask && selected.run !== tour) pilot.leaveTour();
    selected.run();
  }
  function select(index: number) {
    current = index;
    for (const [i, item] of Array.from(list.children).entries()) {
      item.setAttribute("aria-selected", String(i === current));
    }
    const chosen = list.children[index];
    if (chosen) {
      input.setAttribute("aria-activedescendant", chosen.id);
      chosen.scrollIntoView({ block: "nearest", behavior: "instant" });
    } else input.removeAttribute("aria-activedescendant");
  }
  function ask() {
    const text = input.value.trim();
    if (!online || !text) return;
    menu.close();
    void pilot.ask(text);
  }
  submit.onclick = ask;
  for (const example of ideas.querySelectorAll<HTMLButtonElement>("button")) {
    example.onclick = () => {
      input.value = example.dataset.example!;
      ask();
    };
  }
  function refresh() {
    const query = normalize(input.value)
      .replace(
        /\b(show|mostra|mostre|me|give|the|please|quero|um|uma|fale|para|por|favor|de|em|do|can|you|it|what|how|is|your|and|see|take|an|to)\b/g,
        " ",
      )
      .trim();
    choices = query
      ? commands
          .map((item) => ({
            item,
            score: match(query, item.label + " " + item.tag + " " + item.keys),
          }))
          .filter(({ score }) => score > 0)
          .sort((a, b) => b.score - a.score)
          .map(({ item }) => item)
      : commands;
    const typing = online && Boolean(input.value.trim());
    submit.hidden = !typing;
    ideas.hidden = !online || typing || pilot.recent.length > 0;
    if (typing)
      choices = [
        {
          label: t("Ask Pingo", "Perguntar ao Pingo"),
          tag: "↵",
          keys: "",
          run: ask,
        },
        ...choices,
      ];
    feedback.textContent = choices.length
      ? ""
      : t(
          "I couldn’t find that. Try “voice”, “refund” or “night”.",
          "Não achei isso. Tente “voz”, “reembolso” ou “noite”.",
        );
    list.replaceChildren(
      ...choices.map(({ label, tag }, i) => {
        const li = document.createElement("li");
        li.id = "command-" + i;
        li.setAttribute("role", "option");
        const caption = document.createElement("span");
        caption.textContent = tag;
        li.append(label, caption);
        li.onpointermove = (event) => {
          if (event.pointerType === "mouse" && current !== i) select(i);
        };
        li.onclick = () => activate(i);
        return li;
      }),
    );
    list.scrollTop = 0;
    select(0);
  }
  input.addEventListener("input", refresh);
  input.addEventListener("keydown", (event) => {
    if (event.isComposing || !choices.length) return;
    if (event.key === "Enter") {
      event.preventDefault();
      activate(current);
    } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      select(
        (current + choices.length + (event.key === "ArrowUp" ? -1 : 1)) %
          choices.length,
      );
    }
  });

  const Recognition =
    window.SpeechRecognition ?? window.webkitSpeechRecognition;
  let active: SpeechRecognition | undefined;
  function stop() {
    active?.abort();
    active = undefined;
    mic.setAttribute("aria-pressed", "false");
  }
  mic.hidden = !Recognition;
  const listening = t("Listening…", "Ouvindo…");
  const unavailable = t(
    "Voice input is unavailable. You can still type or choose below.",
    "A voz não está disponível. Você ainda pode digitar ou escolher abaixo.",
  );
  mic.onclick = () => {
    if (active) {
      stop();
      refresh();
      return;
    }
    const recognition = new Recognition();
    active = recognition;
    recognition.lang = locale;
    recognition.onresult = (event) => {
      if (active !== recognition) return;
      input.value = event.results[0][0].transcript.slice(0, input.maxLength);
      refresh();
      input.focus();
    };
    recognition.onerror = () => {
      if (active === recognition) feedback.textContent = unavailable;
    };
    recognition.onend = () => {
      if (active !== recognition) return;
      active = undefined;
      mic.setAttribute("aria-pressed", "false");
      if (feedback.textContent === listening)
        feedback.textContent = t(
          "Try again or type a command.",
          "Tente de novo ou digite um comando.",
        );
    };
    feedback.textContent = listening;
    mic.setAttribute("aria-pressed", "true");
    try {
      recognition.start();
    } catch {
      stop();
      feedback.textContent = unavailable;
    }
  };
  function open() {
    pilot.interrupt();
    header.classList.add("sailed");
    input.value = "";
    menu.showModal();
    refresh();
    if (matchMedia("(pointer:fine)").matches) input.focus();
    else menu.focus();
  }
  menu.querySelector<HTMLButtonElement>(".exit")!.onclick = () => menu.close();
  menu.addEventListener("close", stop);
  header.querySelector<HTMLButtonElement>(".commands")!.onclick = open;
  document.addEventListener("keydown", (event) => {
    if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k")
      return;

    event.preventDefault();
    if (menu.open) menu.close();
    // Inside a project the conversation lives beside the demo, not over it.
    else if (!pilot.compose()) open();
  });
  return open;
}
