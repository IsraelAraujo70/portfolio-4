import type { mountPilot } from "./pilot";
import "./guide.css";
import type { StudyId } from "./studies";
import type { mountLake } from "./lake";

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
  const notes = menu.querySelector<HTMLElement>(".memory")!;
  const privacy = menu.querySelector<HTMLElement>(".privacy")!;
  let online = false;
  void pilot.ready.then((value) => {
    online = value;
    privacy.hidden = !value;
    if (value) {
      input.placeholder = "Ask for a demo or a diagram…";
      input.setAttribute("aria-label", "Ask Pingo or find a command");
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
      label: "Take a tour with me",
      tag: "4 stops",
      keys: "pingo passeio guia tour capivara boat barco capybara",
      run: tour,
    },
    {
      label: "Show me a double refund",
      tag: "Anabasis",
      keys: "bug bugs race condition concurrency model checker money parallel concurrent logic tla rust erro falha reembolso duplicado concorrencia garantir estorno pagamento dinheiro",
      run: () => openStudy("anabasis"),
    },
    {
      label: "Make it night",
      tag: "Lakeside",
      keys: "moon stars noite escuro lua estrelas anoitecer dark",
      run: () => light(0),
    },
    {
      label: "Try a voice-controlled browser",
      tag: "Hail",
      keys: "voice talk speech agent audio rust mac navegador voz falar ditado quadrinhos comics",
      run: () => openStudy("hail"),
    },
    {
      label: "Meet Israel",
      tag: "About",
      keys: "where you who experience career work history quem experiencia onde trabalha sobre carreira empregos moneria claude python terraform sandbox gvisor ci spot aws stack comicconnect",
      run: () => jump("about"),
    },
    {
      label: "How fast can an agent work?",
      tag: "Computer Use",
      keys: "agents ai benchmarks test background mac macos agent mcp agentes ia computador automacao desempenho",
      run: () => openStudy("agents"),
    },
    {
      label: "Speed up a live auction",
      tag: "InsiderXL",
      keys: "serverless aws queue latency bids auction backend bid sms fila leilao lance latencia performance metro metropolis",
      run: () => openStudy("auction"),
    },
    {
      label: "Browse all projects",
      tag: "Work",
      keys: "selected portfolio projetos trabalhos tudo explorar",
      run: () => jump("work"),
    },
    {
      label: "Watch the sunset",
      tag: "Lakeside",
      keys: "dusk por sol voltar normal entardecer tarde",
      run: () => light(0.5),
    },
    {
      label: "Bring back daylight",
      tag: "Lakeside",
      keys: "sun morning day bright manha dia claro luz",
      run: () => light(1),
    },
    {
      label: "Toggle the lake sounds",
      tag: "Audio",
      keys: "music listen music mute audio ouvir som ligar desligar tocar silencio agua",
      run: sound,
    },
    {
      label: "Get in touch",
      tag: "Contact",
      keys: "contact email message hire hiring contato contratar mensagem vaga linkedin",
      run: () => jump("contact"),
    },
    {
      label: "Read open source contributions",
      tag: "GitHub",
      keys: "source codigo aberto contribuicoes opencode patches github",
      run: () => jump("open-source"),
    },
    {
      label: "Open the résumé",
      tag: "PDF",
      keys: "curriculo cv baixar resume",
      run: () => location.assign("/israel-araujo.pdf"),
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
        { label: "Ask Pingo", tag: "DeepSeek  ↵", keys: "", run: ask },
        ...choices,
      ];
    feedback.textContent = choices.length
      ? ""
      : "I couldn’t find that. Try “voice”, “refund” or “night”.";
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
  mic.onclick = () => {
    if (active) {
      stop();
      refresh();
      return;
    }
    const recognition = new Recognition();
    active = recognition;
    recognition.lang = navigator.language.toLowerCase().startsWith("pt")
      ? "pt-BR"
      : "en-US";
    recognition.onresult = (event) => {
      if (active !== recognition) return;
      input.value = event.results[0][0].transcript.slice(0, input.maxLength);
      refresh();
      input.focus();
    };
    recognition.onerror = () => {
      if (active === recognition)
        feedback.textContent =
          "Voice input is unavailable. You can still type or choose below.";
    };
    recognition.onend = () => {
      if (active !== recognition) return;
      active = undefined;
      mic.setAttribute("aria-pressed", "false");
      if (feedback.textContent === "Listening…")
        feedback.textContent = "Try again or type a command.";
    };
    feedback.textContent = "Listening…";
    mic.setAttribute("aria-pressed", "true");
    try {
      recognition.start();
    } catch {
      stop();
      feedback.textContent =
        "Voice input is unavailable. You can still type or choose below.";
    }
  };
  function open() {
    pilot.interrupt();
    header.classList.add("sailed");
    input.value = "";
    notes.hidden = pilot.recent.length === 0;
    notes.replaceChildren();
    for (const turn of pilot.recent) {
      const question = document.createElement("b");
      question.textContent = turn.question;
      const answer = document.createElement("p");
      answer.textContent = turn.answer;
      notes.append(question, answer);
    }
    menu.showModal();
    notes.scrollTop = notes.scrollHeight;
    refresh();
    if (matchMedia("(pointer:fine)").matches) input.focus();
  }
  menu.querySelector<HTMLButtonElement>(".exit")!.onclick = () => menu.close();
  menu.addEventListener("close", stop);
  header.querySelector<HTMLButtonElement>(".commands")!.onclick = open;
  document.addEventListener("keydown", (event) => {
    if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k")
      return;

    event.preventDefault();
    if (menu.open) menu.close();
    else open();
  });
  return open;
}
