export const l = (en: string, br: string) => (pt ? br : en);
const query = new URLSearchParams(location.search).get("lang");
export const pt =
  query === "pt" || (query !== "en" && navigator.language.startsWith("pt"));
const git = "https://github.com/IsraelAraujo70";
const ext = '<span aria-hidden="true">↗</span>';
export const out = (url: string, text: string) =>
  `<a href="${url}" target="_blank" rel="noopener">${text} ${ext}</a>`;
export const resume = out("/israel-araujo.pdf", l("Résumé", "Currículo"));
const everystate = out(
  "https://github.com/mattzcarey/everystate",
  "everystate",
);
const agent = out("https://github.com/agent-sh/computer-use-linux", "agent-sh");
const cases = [
  {
    id: "anabasis",
    name: "Anabasis",
    story: l(
      "I built a Rust tool that checks every order of events in a model, then compares it with a running service.",
      "Criei uma ferramenta em Rust que testa todas as ordens de eventos de um modelo e compara o resultado com o serviço rodando.",
    ),
    proof: l(
      "At Moneria my TLA+ models caught a double refund. Across 27 configurations, switching from TLC to Matt Carey’s " +
        everystate +
        " cut CI time from <b>6m30s to 1m03s.</b>",
      "Na Moneria, meus modelos em TLA+ pegaram um reembolso em dobro. Em 27 configurações, trocar o TLC pelo " +
        everystate +
        ", do Matt Carey, reduziu o tempo do CI de <b>6min30s para 1min03s.</b>",
    ),
    link: out(
      "https://anabasis.israeldeveloper.com.br/",
      l("Visit Anabasis", "Ver Anabasis"),
    ),
  },
  {
    id: "divein",
    name: "DiveIn",
    story: l(
      "It takes both hands to hold a comic. I wanted a third to fill out the inventory form.",
      "Eu precisava das duas mãos pra segurar o gibi. Faltava uma terceira pra preencher o cadastro.",
    ),
    proof: l(
      "So I built a <b>voice app for Mac.</b> Tell it what to do. It moves its own cursor, clicks and types. It asks before doing anything destructive.",
      "Criei um <b>app de voz para Mac.</b> Você fala o que quer, ele move o próprio cursor, clica e digita. Antes de apagar qualquer coisa, ele pergunta.",
    ),
    link: out(
      git + "/divein-releases/releases/latest",
      l("Download for Apple Silicon", "Baixar para Apple Silicon"),
    ),
  },
  {
    id: "agents",
    name: "computer-use",
    story: l(
      "I added a macOS backend to " +
        agent +
        "’s Linux server. The agent clicks in the background while you keep typing.",
      "Adaptei o servidor Linux da " +
        agent +
        " para macOS. O agente clica em outra janela enquanto você continua digitando.",
    ),
    proof: l(
      "In a separate Linux benchmark, Terra went from <b>69% to 100%</b> on 12 hard tasks. Without the accessibility tree, the speedup fell from 2.29× to 1.03×.",
      "Em outro teste, no Linux, o Terra passou de <b>69% para 100%</b> de acertos em 12 tarefas difíceis. Sem a árvore de acessibilidade, o ganho caiu de 2,29× para 1,03×.",
    ),
    link: out(git + "/computer-use-linux", l("See the fork", "Ver o fork")),
  },
  {
    id: "latency",
    name: "InsiderXL",
    story: l(
      "I built Metropolis Comics’ text-message auction platform solo. I gave bids and replies separate queues.",
      "Criei sozinho a plataforma de leilões por mensagem da Metropolis Comics. Separei a fila de lances da fila de respostas.",
    ),
    proof: l(
      "In an AWS staging load test with 1,000 invitees, the median reply to a bid fell from <b>21.6 to 0.69 seconds.</b>",
      "Num teste de carga com 1.000 convidados em homologação na AWS, a mediana de resposta a um lance caiu de <b>21,6 para 0,69 segundo.</b>",
    ),
    link: out(
      "/israel-araujo.pdf#page=1",
      l("Test results in my résumé", "Resultados no currículo"),
    ),
  },
  {
    id: "monitor",
    name: "OpenSM768",
    story: l(
      "My second monitor was keeping a CPU core busy. I wrote a Mac driver that sends JPEG encoding to the hardware.",
      "Meu segundo monitor ocupava um núcleo inteiro da CPU. Escrevi um driver para Mac que usa o hardware para codificar JPEG.",
    ),
    proof: l(
      "With full-screen motion at 1080p60, CPU use dropped from InstantView’s <b>114% to 8–11%</b> of a core. Tested on one M2 Mac and one USB adapter.",
      "Com a tela toda em movimento a 1080p60, o uso de um núcleo caiu de <b>114% com o InstantView para 8 a 11%.</b> Testei em um Mac M2 com um adaptador USB.",
    ),
    link: out(git + "/open-sm768", l("View driver", "Ver driver")),
  },
];
export const projects = cases
  .map(
    (c) => `<section class="project" id="${c.id}">
  <h2>${c.name}</h2><div class="copy"><p>${c.story}</p><p>${c.proof}</p><div class="visit">${c.link}</div></div>
  </section>`,
  )
  .join("");
const roles = [
  [
    "Moneria",
    l("Software engineer", "Engenheiro de software"),
    l("Oct 2026 to now", "Out 2026 até hoje"),
  ],
  [
    "Metropolis Comics",
    l("AI & full-stack engineer, contract", "IA e full-stack, contrato"),
    l("Apr 2026 to now", "Abr 2026 até hoje"),
  ],
  [
    "GarantiaBR",
    l("Python developer, then tech lead", "Dev Python, depois líder técnico"),
    l("Oct 2025 to May 2026", "Out 2025 a mai 2026"),
  ],
  [
    "AdaSistemas",
    l("Full-stack developer", "Dev full-stack"),
    l("Jan to Oct 2025", "Jan a out 2025"),
  ],
  [
    "Freelance",
    l("Frontend developer", "Dev frontend"),
    l("Jun 2023 to Jun 2025", "Jun 2023 a jun 2025"),
  ],
];
const more = [
  [
    "https://loupe.israeldeveloper.com.br",
    "Loupe",
    l(
      "GitHub reviews and Linear in one native Rust app.",
      "Reviews do GitHub e Linear num app nativo em Rust.",
    ),
  ],
  [
    "https://reason.israeldeveloper.com.br",
    "Reason",
    l(
      "Shared documents where you can undo AI edits.",
      "Documentos colaborativos em que dá pra desfazer edições da IA.",
    ),
  ],
  [
    "https://github.com/longbridge/gpui-kit/pull/4121",
    "gpui-kit",
    l(
      "Screen readers can read each line of a diff. PR merged.",
      "Leitores de tela agora leem cada linha de um diff. PR aceito.",
    ),
  ],
  [
    "https://github.com/anomalyco/opencode/pull/11971",
    "OpenCode",
    l(
      "An option to use Wayland natively. PR merged.",
      "Opção para usar Wayland nativo. PR aceito.",
    ),
  ],
];
const email = "israelaraujodeoliveira@gmail.com";
export const about = `<section class="index" id="experience">
<h2>${l("Experience", "Experiência")}</h2>
<div class="table">${roles.map(([place, role, date]) => `<div><strong>${place}</strong><span>${role}</span><small>${date}</small></div>`).join("")}</div>
<div class="visit">${resume}</div></section>
<section class="index" id="open-source"><h2>${l("Side projects", "Outros projetos")}</h2>
<div class="table">${more.map(([url, name, summary]) => `<div><strong>${out(url, name)}</strong><span>${summary}</span></div>`).join("")}</div>
</section>
<section id="contact"><h2>${l("Contact", "Contato")}</h2>
<a class="email" href="mailto:${email}">${email}</a>
<p>${out("https://www.linkedin.com/in/araisr/", "LinkedIn")}${out(git, "GitHub")}${out("https://x.com/calop1337", "X")}${resume}</p></section>`;
