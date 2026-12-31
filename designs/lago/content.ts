import { arrow } from "./marks";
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
  `<a href="${url}" target="_blank" rel="noopener">${label}<span class="out" aria-hidden="true">${arrow(-45)}</span></a>`;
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
    tag: t(
      "Catch double refunds before they ship",
      "Encontre reembolsos em dobro",
    ),
    what: t(
      "I check every order of events in a model, then compare it with real requests to the service.",
      "Verifico cada ordem de eventos no modelo e comparo com requisições reais ao serviço.",
    ),
    result: t(
      "My TLA+ models caught a double refund at Moneria. Switching from Java TLC to everystate cut CI from 6m30s to 1m03s across 27 configurations.",
      "Meus modelos TLA+ pegaram um reembolso em dobro na Moneria. Troquei o TLC em Java pelo everystate e o CI caiu de 6min30s para 1min03s em 27 configurações.",
    ),
    note: t(
      `Only the model is proven. Anabasis uses a copy of Matt Carey’s ${engine} for TLA+.`,
      `A prova só vale para o modelo. O motor de TLA+ é uma cópia do ${engine}, de Matt Carey.`,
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
    tag: t("Control your Mac by voice", "Controle o Mac por voz"),
    what: t(
      "I needed to catalogue comics. Both hands were holding the comic.",
      "Eu precisava cadastrar gibis. As duas mãos estavam segurando o gibi.",
    ),
    result: t(
      "Tell DiveIn what to do by voice or text. From the Mac menu bar it moves its own cursor, clicks and types across apps. It asks before destructive actions.",
      "Fale ou escreva o pedido. Da barra de menus do Mac, o DiveIn usa um cursor próprio, clica e digita em vários apps. Ele pede confirmação antes de ações destrutivas.",
    ),
    note: t(
      "Built in Swift for Apple Silicon and macOS 15 or later.",
      "Feito em Swift para Apple Silicon com macOS 15 ou mais recente.",
    ),
    links: external(
      t("Download for Mac", "Baixar para Mac"),
      hub + "/divein-releases/releases/latest",
    ),
  },
  {
    id: "agents",
    title: "computer-use",
    tag: t(
      "Let an agent click while you type",
      "Um agente clica enquanto você digita",
    ),
    what: t(
      "I added a macOS backend that sends clicks to a background app. Your keyboard stays yours.",
      "Criei um serviço para macOS que envia cliques a outro app em segundo plano. O teclado continua seu.",
    ),
    result: t(
      "<b>Separate test, on Linux.</b> The Terra model went from 69% to 100% on the 12 hard tasks. Sonnet 5.5 went from 75% to 100%.",
      "<b>Outro teste, no Linux.</b> O modelo Terra passou de 69% para 100% de acerto nas 12 tarefas difíceis. O Sonnet 5.5 foi de 75% para 100%.",
    ),
    note: t(
      `The 22 tasks included 10 easy ones. Original Linux server by ${original}.`,
      `Das 22 tarefas, 10 eram fáceis. Servidor Linux original da ${original}.`,
    ),
    links: external("GitHub", hub + "/computer-use-linux"),
  },
  {
    id: "latency",
    title: "InsiderXL",
    tag: t("Bid on comics by text message", "Dê lances em gibis por mensagem"),
    what: t(
      "I built the auction platform for Metropolis Comics / ComicConnect as its sole engineer.",
      "Construí sozinho a plataforma de leilões da Metropolis Comics / ComicConnect.",
    ),
    result: t(
      "Every bid waited behind replies to earlier bidders. I gave commands their own queue, so a new bid can go straight through.",
      "Cada lance esperava pelas respostas aos outros participantes. Separei a fila de comandos e o lance passou a entrar direto.",
    ),
    note: t(
      "Median bid replies in an AWS staging load test with 1,000 invitees. Private code.",
      "Tempo mediano de resposta a um lance. Teste de carga em homologação na AWS com 1.000 convidados. Código privado.",
    ),
    links:
      `<a href="#experience">Metropolis Comics<span class="out">${arrow()}</span></a>` +
      resume,
  },
  {
    id: "monitor",
    title: "OpenSM768",
    tag: t(
      "Run a USB display with less CPU",
      "Use um monitor USB com menos CPU",
    ),
    what: t(
      "I replaced InstantView with my own open source macOS driver for SM768 USB display adapters.",
      "Substituí o InstantView por um driver de código aberto para macOS que fiz para adaptadores de vídeo USB SM768.",
    ),
    result: t(
      "The vendor’s app compressed each screen update on the CPU. I sent that work to Apple’s hardware JPEG encoder.",
      "O app do fabricante comprimia cada atualização da tela na CPU. Passei esse trabalho para o codificador JPEG do próprio chip.",
    ),
    note: t(
      "Full-screen motion at 1080p60 on one M2 Mac and one adapter. Early release.",
      "Movimento em tela cheia a 1080p60. Testei em um Mac M2 com um único adaptador. Versão inicial.",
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
      "I built a gVisor sandbox for an engineering agent. Moving CI to EC2 Spot cut queue time from 105 s to 1.9 s.",
      "Criei um ambiente isolado com gVisor para um agente de engenharia. Com o CI no EC2 Spot, a espera caiu de 105 s para 1,9 s.",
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
