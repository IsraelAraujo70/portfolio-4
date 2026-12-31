import type { Destination, Lang } from "../shared/pingo";

const requested = new URLSearchParams(location.search).get("lang");
export const lang: Lang =
  requested === "pt" || requested === "en"
    ? requested
    : navigator.language.startsWith("pt")
      ? "pt"
      : "en";
export const t = (en: string, pt: string) => (lang === "en" ? en : pt);
export const contact = t("Contact", "Contato");
export const experience = t("Experience", "Experiência");
export const more = t("More work", "Mais projetos");
export const cv = t("Résumé", "Currículo");
export const email = "israelaraujodeoliveira@gmail.com";
export const hub = "https://github.com/IsraelAraujo70";
export const external = (label: string, url: string) =>
  `<a href="${url}" target="_blank" rel="noopener">${label}<span class="out" aria-hidden="true">↗</span></a>`;
export const resume = external(cv, "/israel-araujo.pdf");
export const socials = [
  external("GitHub", hub),
  external("LinkedIn", "https://www.linkedin.com/in/araisr/"),
  external("X", "https://x.com/calop1337"),
].join("");
const engine = external(
  "everystate",
  "https://github.com/mattzcarey/everystate",
);
const original = external(
  "agent-sh",
  "https://github.com/agent-sh/computer-use-linux",
);

type Project = {
  id: Destination;
  title: string;
  tag: string;
  what: string;
  result: string;
  note: string;
  links: string;
};
export const projects: Project[] = [
  {
    id: "refund",
    title: "Anabasis",
    tag: t("Model checking", "Verificação de modelos"),
    what: t(
      "Two requests arrive at once. The same payment gets refunded twice. My TLA+ models caught this race at Moneria.",
      "Dois pedidos chegam ao mesmo tempo. O mesmo pagamento é reembolsado duas vezes. Meus modelos em TLA+ pegaram essa falha na Moneria.",
    ),
    result: t(
      "CI fell from 6m30s to 1m03s across 27 configurations at Moneria when I switched from Java TLC to everystate.",
      "Na Moneria, troquei o TLC em Java pelo everystate. A verificação de 27 configurações no CI caiu de 6min30s para 1min03s.",
    ),
    note: t(
      `Anabasis checks every event order in a model. Then it sends real requests to a service and compares the results. The proof covers only the model. The TLA+ engine is a copy of Matt Carey’s ${engine}.`,
      `O Anabasis verifica todas as ordens de eventos de um modelo. Depois, envia requisições reais ao serviço e compara os resultados. A prova só vale para o modelo. O motor de TLA+ é uma cópia do ${engine}, de Matt Carey.`,
    ),
    links:
      external(
        t("Visit site", "Ver site"),
        "https://anabasis.israeldeveloper.com.br/",
      ) + external("GitHub", hub + "/anabasis"),
  },
  {
    id: "divein",
    title: "DiveIn",
    tag: t("Voice control", "Controle por voz"),
    what: t(
      "Try typing the title of a comic while you hold it open with both hands. That’s why I started building voice tools.",
      "Tenta digitar o título de um gibi segurando ele aberto com as duas mãos. Foi daí que vieram minhas ferramentas de voz.",
    ),
    result: t(
      "DiveIn lives in the Mac menu bar. Tell it what to do by voice or text. It moves its own cursor, clicks and types across apps.",
      "O DiveIn fica na barra de menus do Mac. Você fala ou escreve o que precisa. Ele usa um cursor próprio, clica e digita em vários apps.",
    ),
    note: t(
      "It pauses before destructive actions. I wrote it in Swift for Apple Silicon and macOS 15 or later.",
      "Antes de uma ação destrutiva, ele para e pede confirmação. Escrevi em Swift para Apple Silicon com macOS 15 ou mais recente.",
    ),
    links: external(
      t("Download for Mac", "Baixar para Mac"),
      hub + "/divein-releases/releases/latest",
    ),
  },
  {
    id: "agents",
    title: "computer-use",
    tag: t("Background agents", "Agentes em segundo plano"),
    what: t(
      "I gave an agent its own cursor on macOS. It can click in another app while you keep typing. Pingo borrowed the idea.",
      "Dei um cursor próprio a um agente no macOS. Ele clica em outro app enquanto você continua digitando. O Pingo pegou a ideia emprestada.",
    ),
    result: t(
      "In a separate Linux benchmark, Terra passed 69% then 100% of the 12 hard tasks. Sonnet 5.5 went from 75% to 100%.",
      "Em um teste separado no Linux, a taxa de acerto do Terra nas 12 tarefas difíceis foi de 69% para 100%. A do Sonnet 5.5 foi de 75% para 100%.",
    ),
    note: t(
      `The 22 tasks also included 10 easy ones. Without the accessibility tree, the speedup fell to 1.03×. My fork adds macOS support to the Linux server by ${original}.`,
      `Das 22 tarefas, 10 eram fáceis. Sem a árvore de acessibilidade, o ganho de velocidade caiu para 1,03×. Meu fork adiciona suporte a macOS ao servidor Linux da ${original}.`,
    ),
    links: external("GitHub", hub + "/computer-use-linux"),
  },
  {
    id: "latency",
    title: "InsiderXL",
    tag: t("Comic auctions", "Leilões de gibis"),
    what: t(
      "I was the sole engineer on a messaging platform for comic auctions at Metropolis Comics / ComicConnect.",
      "Construí sozinho a plataforma de leilões de gibis por mensagem da Metropolis Comics / ComicConnect.",
    ),
    result: t(
      "I split commands and replies into separate queues. Median bid replies went from 21.60s to 0.69s.",
      "Separei os comandos e as respostas em duas filas. A mediana do tempo de resposta a um lance caiu de 21,60s para 0,69s.",
    ),
    note: t(
      "AWS staging load test with 1,000 invitees. In the same test the median reply to JOIN fell from 18.14s to 0.55s. The source code is private.",
      "Teste de carga em homologação na AWS, com 1.000 convidados. No mesmo teste, a mediana da resposta ao comando JOIN caiu de 18,14s para 0,55s. O código é privado.",
    ),
    links:
      `<a href="#experience">Metropolis Comics<span class="out">→</span></a>` +
      resume,
  },
  {
    id: "monitor",
    title: "OpenSM768",
    tag: t("Display driver", "Driver de vídeo"),
    what: t(
      "My USB display adapter was eating more than a CPU core. I wrote a macOS driver app to replace InstantView.",
      "Meu adaptador de vídeo USB consumia mais de um núcleo da CPU. Escrevi um driver para macOS para substituir o InstantView.",
    ),
    result: t(
      "Using the hardware JPEG encoder cut CPU use from 114% of one core to 8–11%.",
      "Com o codificador JPEG do próprio chip, o consumo de CPU caiu de 114% de um núcleo para 8 a 11%.",
    ),
    note: t(
      "Full-screen motion at 1080p60 on one M2 Mac and one SM768 adapter. This is an early release.",
      "Movimento em tela cheia a 1080p60. Testei em um único Mac M2 com um adaptador SM768. É uma versão inicial.",
    ),
    links: external("GitHub", hub + "/open-sm768"),
  },
];

export const jobs = [
  [
    "Moneria",
    t("Software engineer", "Engenheiro de software"),
    t("Oct 2026 to now", "Out 2026 até hoje"),
    t(
      "I built a gVisor sandbox for an engineering agent. Moving CI to EC2 Spot cut queue time from 105s to 1.9s.",
      "Criei um ambiente isolado com gVisor para um agente de engenharia. Com o CI no EC2 Spot, a espera caiu de 105s para 1,9s.",
    ),
  ],
  [
    "Metropolis Comics",
    t(
      "Full-stack & AI engineer, contract",
      "Engenheiro full-stack e de IA, contrato",
    ),
    t("Apr 2026 to now", "Abr 2026 até hoje"),
    t(
      "I built InsiderXL, from auction bids to invoices.",
      "Criei o InsiderXL, dos lances às faturas.",
    ),
  ],
  [
    "GarantiaBR",
    t(
      "Python developer, then tech lead",
      "Desenvolvedor Python e depois líder técnico",
    ),
    t("Oct 2025 to May 2026", "Out 2025 a mai 2026"),
    t(
      "I integrated over ten providers and routed unreadable documents to human review.",
      "Integrei mais de dez fornecedores e encaminhei documentos ilegíveis para revisão humana.",
    ),
  ],
  [
    "AdaSistemas",
    t("Full-stack developer", "Desenvolvedor full-stack"),
    t("Jan to Oct 2025", "Jan a out 2025"),
    t(
      "I introduced Cypress tests and built bank integrations in PHP.",
      "Introduzi testes com Cypress e fiz integrações bancárias em PHP.",
    ),
  ],
  [
    "Freelance",
    t("Front-end developer", "Desenvolvedor front-end"),
    t("Jun 2023 to Jun 2025", "Jun 2023 a jun 2025"),
    t(
      "I started with websites for small businesses in Poços de Caldas.",
      "Comecei fazendo sites para pequenos negócios em Poços de Caldas.",
    ),
  ],
];
export const others = [
  [
    "Loupe",
    "https://loupe.israeldeveloper.com.br",
    t(
      "GitHub reviews and Linear together in a native Rust app.",
      "Revisões do GitHub e Linear juntos num app nativo em Rust.",
    ),
  ],
  [
    "Reason",
    "https://reason.israeldeveloper.com.br",
    t(
      "Shared documents where you can undo an AI edit just like a human one.",
      "Documentos compartilhados onde dá para desfazer a edição da IA como a de qualquer pessoa.",
    ),
  ],
  [
    "gpui-kit",
    "https://github.com/longbridge/gpui-kit/pull/4121",
    t(
      "Screen readers can read each line of a diff. PR merged.",
      "Leitores de tela agora leem cada linha do diff. PR aceito.",
    ),
  ],
  [
    "OpenCode",
    "https://github.com/anomalyco/opencode/pull/11971",
    t(
      "A toggle for native Wayland support. PR merged.",
      "Uma opção para ativar o Wayland nativo. PR aceito.",
    ),
  ],
];
