import {mountDictation} from "./dictation";
import { t } from "./i18n";
import {mountRefund} from "./refund";
import "./studies.css";

export type StudyId = "anabasis" | "hail" | "auction" | "agents";

interface StudyLink {
  readonly label: string;
  readonly href: string;
  readonly muted?: boolean;
}

interface StatItem {
  readonly value: string;
  readonly label: string;
  readonly tone?: "warm" | "cool";
}

interface NoteItem {
  readonly lead: string;
  readonly body: string;
}



export function isStudyId(value: string | undefined): value is StudyId {
  return (
    value === "anabasis" ||
    value === "hail" ||
    value === "auction" ||
    value === "agents"
  );
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  children?: readonly (Node | string | null | undefined)[],
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (children) {
    for (const child of children) {
      if (child === null || child === undefined) continue;
      node.append(
        typeof child === "string" ? document.createTextNode(child) : child,
      );
    }
  }
  return node;
}

function wireRovingTablist(
  buttons: readonly HTMLButtonElement[],
  onSelect: (index: number) => void,
  signal: AbortSignal,
): void {
  buttons.forEach((btn, idx) => {
    btn.addEventListener(
      "keydown",
      (event) => {
        if (buttons.length === 0) return;
        let nextIndex: number | null = null;
        if (event.key === "ArrowRight" || event.key === "ArrowDown") {
          nextIndex = (idx + 1) % buttons.length;
        } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
          nextIndex = (idx - 1 + buttons.length) % buttons.length;
        } else if (event.key === "Home") {
          nextIndex = 0;
        } else if (event.key === "End") {
          nextIndex = buttons.length - 1;
        }
        if (nextIndex === null) return;
        event.preventDefault();
        const target = buttons[nextIndex];
        if (!target) return;
        onSelect(nextIndex);
        target.focus();
      },
      { signal },
    );
  });
}

function buildHeader(opts: {
  readonly eyebrow: string;
  readonly title: string;
  readonly lead: string;
  readonly links?: readonly StudyLink[];
  readonly scopeTag?: string;
}): HTMLElement {
  const header = el("header", "study__header");
  header.append(
    el("p", "study__eyebrow", [opts.eyebrow]),
    el("div", "study__title-row", [el("h2", "study__title", [opts.title])]),
    el("p", "study__lead", [opts.lead]),
  );

  if ((opts.links && opts.links.length > 0) || opts.scopeTag) {
    const linksRow = el("div", "study__links");
    if (opts.links) {
      for (const item of opts.links) {
        const anchor = el(
          "a",
          item.muted ? "study__link study__link--muted" : "study__link",
          [item.label],
        );
        anchor.href = item.href;
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
        linksRow.append(anchor);
      }
    }
    if (opts.scopeTag) {
      linksRow.append(el("span", "study__scope-tag", [opts.scopeTag]));
    }
    header.append(linksRow);
  }

  return header;
}

function buildStats(items: readonly StatItem[]): HTMLElement {
  const grid = el("div", "study__stats");
  for (const item of items) {
    const valClass =
      item.tone === "warm"
        ? "study__stat-val study__stat-val--warm"
        : item.tone === "cool"
          ? "study__stat-val study__stat-val--cool"
          : "study__stat-val";
    grid.append(
      el("div", "study__stat", [
        el("span", valClass, [item.value]),
        el("span", "study__stat-label", [item.label]),
      ]),
    );
  }
  return grid;
}

function buildNotes(items: readonly NoteItem[]): HTMLElement {
  const list = el("ul", "study__notes");
  for (const item of items) {
    list.append(
      el("li", "study__note", [
        el("strong", "study__note-strong", [`${item.lead}: `]),
        item.body,
      ]),
    );
  }
  return list;
}

interface BarEntry {
  readonly label: string;
  readonly delta: string;
  readonly deltaTone?: "warm" | "cool";
  readonly firstTag: string;
  readonly firstNum: string;
  readonly firstPct: number;
  readonly firstTone: "warm" | "cool" | "muted";
  readonly secondTag?: string;
  readonly secondNum?: string;
  readonly secondPct?: number;
  readonly secondTone?: "warm" | "cool" | "muted";
  readonly note?: string;
}

function buildBarList(entries: readonly BarEntry[]): HTMLElement {
  const wrap = el("div", "study__bars");
  for (const entry of entries) {
    const tracks = el("div", "study__bar-tracks");

    const appendTrack = (
      tag: string,
      num: string,
      pct: number,
      tone: "warm" | "cool" | "muted",
    ): void => {
      const clamped = Math.max(1.5, Math.min(100, pct));
      const fill = el("div", `study__bar-fill study__bar-fill--${tone}`);
      fill.style.width = `${clamped.toFixed(1)}%`;
      tracks.append(
        el("div", "study__bar-pair", [
          el("span", "study__bar-tag", [tag]),
          el("div", "study__bar-rail", [fill]),
          el("span", "study__bar-num", [num]),
        ]),
      );
    };

    appendTrack(entry.firstTag, entry.firstNum, entry.firstPct, entry.firstTone);
    if (
      entry.secondTag !== undefined &&
      entry.secondNum !== undefined &&
      entry.secondPct !== undefined &&
      entry.secondTone !== undefined
    ) {
      appendTrack(
        entry.secondTag,
        entry.secondNum,
        entry.secondPct,
        entry.secondTone,
      );
    }

    const row = el("div", "study__bar-row", [
      el("div", "study__bar-meta", [
        el("span", "study__bar-label", [entry.label]),
        el(
          "span",
          entry.deltaTone === "warm"
            ? "study__bar-delta study__bar-delta--warm"
            : "study__bar-delta",
          [entry.delta],
        ),
      ]),
      tracks,
      entry.note ? el("p", "study__bar-note", [entry.note]) : null,
    ]);
    wrap.append(row);
  }
  return wrap;
}

function renderAnabasis(root: HTMLElement): void {
  const article = el("article", "study");
  article.append(
    buildHeader({
      eyebrow: t(
        "Case Study 01 · Formal Verification",
        "Estudo de caso 01 · Verificação formal",
      ),
      title: "Anabasis",
      lead: t(
        "Two workers can each follow the rules and still refund the same payment twice. I built Anabasis to catch concurrency and state bugs against real backends with TLA+ trace conformance and fuzzing.",
        "Duas tarefas podem seguir as regras à risca e ainda assim reembolsar o mesmo pagamento duas vezes. Criei o Anabasis para pegar bugs de concorrência e estado em backends reais com conformidade TLA+ e fuzzing.",
      ),
      links: [
        {
          label: t("View Anabasis on GitHub ↗", "Ver o Anabasis no GitHub ↗"),
          href: "https://github.com/IsraelAraujo70/anabasis",
        },
        {
          label: t("Release v2.2.1 ↗", "Versão v2.2.1 ↗"),
          href: "https://github.com/IsraelAraujo70/anabasis/releases/tag/v2.2.1",
        },
      ],
    }),
  );

  const body = el("div", "study__body");
  const panel=el("div");
  mountRefund(panel);
  body.append(
    el("p","study__caption",[
      t(
        "Try a small model in your browser. It explores every sequence of two workers’ actions. Anabasis itself runs in Rust.",
        "Teste um modelo pequeno no navegador. Ele explora todas as sequências de ações de duas tarefas. O Anabasis em si roda em Rust.",
      ),
    ]),
    panel,
    buildStats([
      {
        value: t("6.2× faster", "6,2× mais rápido"),
        label: t(
          "Rust everystate vs Java TLC in Moneria CI (6m30s → 1m03s, 27 baseline configs)",
          "Rust everystate vs. Java TLC no CI da Moneria (6m30s → 1m03s, 27 configurações de referência)",
        ),
        tone: "cool",
      },
      {
        value: t("25.7M states", "25,7 mi de estados"),
        label: t(
          "Bit-exact state-space parity with TLC (5.4M distinct states)",
          "Espaço de estados idêntico, bit a bit, ao do TLC (5,4 mi de estados distintos)",
        ),
        tone: "warm",
      },
      {
        value: "v2.2.1 · 836 commits",
        label: t(
          "Safe Rust (#![forbid(unsafe_code)]), npm + GitHub Action + MCP",
          "Rust seguro (#![forbid(unsafe_code)]), npm + GitHub Action + MCP",
        ),
      },
    ]),
    buildNotes([
      {
        lead: t(
          "Language-agnostic verification & TLA+ conformance",
          "Verificação agnóstica de linguagem e conformidade TLA+",
        ),
        body: t(
          "Drives real HTTP (sequential and concurrent), chaos proxy, virtual clock, SQL, Redis, and AWS scenarios from YAML specs against any backend, verifying observed states in-process against TLA+ specs via anabasis-everystate (zero JVM).",
          "Executa cenários reais de HTTP (sequencial e concorrente), proxy de caos, relógio virtual, SQL, Redis e AWS via YAML em qualquer backend, verificando os estados observados em processo contra specs TLA+ com anabasis-everystate (zero JVM).",
        ),
      },
      {
        lead: t(
          "Concurrency fuzzing, PR proofs & MCP",
          "Fuzzing de concorrência, provas de PR e MCP",
        ),
        body: t(
          "Fuzzes live APIs from TLA+ models with auto-shrinking (anabasis explore), scores formal vs concrete mutant kills (mutant-suite), signs SHA-256 Proof-Carrying PR Bundles (pr-proof) with dual-track offline replays, and exposes 12 redacted tools over stdio MCP.",
          "Faz fuzzing em APIs reais a partir de modelos TLA+ com auto-shrinking (anabasis explore), mede mutation score formal vs. concreto (mutant-suite), assina Proof-Carrying PR Bundles SHA-256 (pr-proof) com replays offline e expõe 12 ferramentas via MCP.",
        ),
      },
      {
        lead: t("Verified production impact", "Impacto comprovado em produção"),
        body: t(
          "Across 10 TLA+ models (123 configs) for fintech/compliance workflows at Moneria, formal checking caught a double-refund race.",
          "Em 10 modelos TLA+ (123 configurações) de fluxos financeiros e de compliance na Moneria, a verificação formal pegou uma condição de corrida que reembolsava duas vezes.",
        ),
      },
    ]),
  );

  article.append(body);
  root.append(article);
}

/* ==========================================================================
   2. HAIL — Interactive From speech to a filled form
   ========================================================================== */

type HailMode = "cloud" | "local";

interface HailStage {
  readonly num: string;
  readonly name: string;
  readonly sub: string;
  readonly title: string;
  readonly cloudAdapter: string;
  readonly localAdapter: string;
  readonly description: string;
  readonly components: readonly string[];
}

const HAIL_STAGES: readonly HailStage[] = [
  {
    num: "01",
    name: t("Capture", "Captura"),
    sub: "cpal · VAD",
    title: t(
      "Local Audio Capture & Voice Activity Detection",
      "Captura de áudio local e detecção de fala",
    ),
    cloudAdapter: t(
      "cpal native audio stream -> local VAD gating",
      "fluxo de áudio nativo do cpal -> filtro local de detecção de fala (VAD)",
    ),
    localAdapter: t(
      "cpal native audio stream -> local VAD gating",
      "fluxo de áudio nativo do cpal -> filtro local de detecção de fala (VAD)",
    ),
    description: t(
      "Captures microphone input natively on macOS with local VAD before sending speech segments downstream. Ships a deterministic WAV --simulate harness for repeatable integration tests.",
      "Captura o microfone de forma nativa no macOS e usa detecção de fala local antes de enviar os trechos de voz adiante. Inclui um simulador de WAV (--simulate) determinístico para testes de integração repetíveis.",
    ),
    components: [
      "cpal",
      t("Local VAD", "VAD local"),
      t("WAV --simulate harness", "Simulador WAV (--simulate)"),
    ],
  },
  {
    num: "02",
    name: t("Transcribe", "Transcrição"),
    sub: t("Pluggable STT", "STT plugável"),
    title: t(
      "Pluggable Speech-to-Text Backends",
      "Motores de voz para texto intercambiáveis",
    ),
    cloudAdapter: t(
      "OpenRouter parakeet-ultra or Google Gemini Live / Transcribe",
      "OpenRouter parakeet-ultra ou Google Gemini Live / Transcribe",
    ),
    localAdapter: t(
      "On-device GGUF speech recognition via transcribe.cpp",
      "Reconhecimento de voz GGUF no próprio aparelho, via transcribe.cpp",
    ),
    description: t(
      "Swaps cleanly between low-latency hosted transcription and fully local on-device GGUF weights without changing downstream tool execution.",
      "Alterna sem atrito entre a transcrição na nuvem, de baixa latência, e os pesos GGUF rodando 100% no aparelho, sem mudar nada na execução das ferramentas depois.",
    ),
    components: [
      "OpenRouter parakeet-ultra",
      "Gemini Live / Transcribe",
      "transcribe.cpp (GGUF)",
    ],
  },
  {
    num: "03",
    name: t("Reason", "Raciocínio"),
    sub: t("LLM Tool Loop", "Ciclo de ferramentas do LLM"),
    title: t(
      "Tool-Calling Planner & Ambiguity Disambiguation",
      "Planejador de chamadas de ferramentas e resolução de ambiguidades",
    ),
    cloudAdapter: t(
      "OpenRouter or Google Gemini tool-calling loop",
      "Ciclo de chamadas de ferramentas via OpenRouter ou Google Gemini",
    ),
    localAdapter: t(
      "Antigravity ACP or local Claude Code CLI backend",
      "Antigravity ACP ou Claude Code CLI local como motor",
    ),
    description: t(
      "Translates dictated intent into structured browser tool calls, normalizing spoken numbers and prompting disambiguation loops when form fields or targets are ambiguous.",
      "Transforma o que foi ditado em chamadas de ferramentas estruturadas no navegador, normaliza números falados e pergunta ao usuário quando um campo do formulário ou o alvo é ambíguo.",
    ),
    components: [
      "OpenRouter / Gemini",
      "Antigravity ACP",
      "Claude Code CLI",
      t("Spoken-number disambiguation", "Desambiguação de números falados"),
    ],
  },
  {
    num: "04",
    name: t("Execute", "Execução"),
    sub: "WKWebView · DOM",
    title: t(
      "Native WebKit & Legacy Widget Automation",
      "Automação com WebKit nativo e componentes legados",
    ),
    cloudAdapter: t(
      "Injected page.js inside native WKWebView (wry + objc2-web-kit)",
      "page.js injetado dentro do WKWebView nativo (wry + objc2-web-kit)",
    ),
    localAdapter: t(
      "Injected page.js inside native WKWebView (wry + objc2-web-kit)",
      "page.js injetado dentro do WKWebView nativo (wry + objc2-web-kit)",
    ),
    description: t(
      "Drives real web apps inside a GPU-rendered Rune (Metal) shell hosting native WKWebView, including hands-free dictation for complex Select2, jQuery Chosen, and chosen-ajax comic stock-entry forms.",
      "Controla sistemas web de verdade dentro de uma interface Rune (Metal) renderizada na GPU que hospeda o WKWebView nativo, inclusive com ditado de mãos livres em formulários complexos de entrada de estoque de quadrinhos (Select2, jQuery Chosen e chosen-ajax).",
    ),
    components: [
      t("Rune GPU UI (Metal)", "Interface Rune na GPU (Metal)"),
      "WKWebView / wry",
      t("page.js DOM bridge", "Ponte de DOM page.js"),
      "Select2 & Chosen AJAX",
    ],
  },
  {
    num: "05",
    name: t("Guard", "Proteção"),
    sub: "Personas · LTL",
    title: t(
      "Isolation, Credential Vaults & Property Exploration",
      "Isolamento, cofres de credenciais e exploração de propriedades",
    ),
    cloudAdapter: t(
      "Browser Personas + macOS Keychain / Bitwarden 2FA + SHA-256 updater",
      "Browser Personas + Keychain do macOS / 2FA do Bitwarden + atualizador com SHA-256",
    ),
    localAdapter: t(
      "Browser Personas + macOS Keychain / Bitwarden 2FA + SHA-256 updater",
      "Browser Personas + Keychain do macOS / 2FA do Bitwarden + atualizador com SHA-256",
    ),
    description: t(
      "Separates sessions into isolated Browser Personas with Chrome profile import, integrates macOS Keychain and Bitwarden 2FA/OTP vaults, ships signed SHA-256 GitHub Releases, and verifies UI invariants with the rune-bombadil LTL explorer.",
      "Separa as sessões em Browser Personas isoladas, com importação de perfil do Chrome, integra o Keychain do macOS e os cofres de 2FA/OTP do Bitwarden, publica versões assinadas com SHA-256 no GitHub e verifica regras da interface com o explorador LTL rune-bombadil.",
    ),
    components: [
      "Browser Personas",
      t("Keychain + Bitwarden 2FA", "Keychain + 2FA do Bitwarden"),
      t("SHA-256 auto-updater", "Atualizador automático com SHA-256"),
      "rune-bombadil LTL",
    ],
  },
];

function renderHail(root: HTMLElement, signal: AbortSignal): void {
  const article = el("article", "study");
  article.append(
    buildHeader({
      eyebrow: t("Case Study 02 · Voice Control", "Estudo de caso 02 · Controle por voz"),
      title: "Hail",
      lead: t(
        "Entering a comic into inventory takes two hands just to handle the book. I built a Rust browser for macOS that fills out the form as you speak.",
        "Cadastrar um quadrinho no estoque exige as duas mãos só para segurar o exemplar. Criei um navegador em Rust para macOS que preenche o formulário enquanto você fala.",
      ),
      links: [
        {
          label: t("View Hail on GitHub ↗", "Ver o Hail no GitHub ↗"),
          href: "https://github.com/IsraelAraujo70/hail",
        },
      ],
    }),
  );

  const body = el("div", "study__body");
  const panel = el("section", "study__panel");
  panel.setAttribute(
    "aria-label",
    t("Interactive Hail pipeline explorer", "Explorador interativo do pipeline do Hail"),
  );

  let mode: HailMode = "cloud";
  let selectedStage = 1;

  const panelHead = el("div", "study__panel-head", [
    el("h3", "study__panel-title", [
      t("From speech to a filled form", "Da fala ao formulário preenchido"),
    ]),
    el("span", "study__badge study__badge--cool", [
      t("Interactive Architecture", "Arquitetura interativa"),
    ]),
  ]);

  const modeTabs = el("div", "study__tabs");
  modeTabs.setAttribute("role", "tablist");
  modeTabs.setAttribute(
    "aria-label",
    t("Adapter runtime mode", "Modo de execução do adaptador"),
  );

  const cloudTab = el("button", "study__tab", [
    t("Cloud STT + LLM", "STT + LLM na nuvem"),
  ]);
  cloudTab.type = "button";
  cloudTab.dataset.focus="hail";
  cloudTab.setAttribute("role", "tab");

  const localTab = el("button", "study__tab study__tab--warm", [
    t("Local GGUF + CLI", "GGUF local + CLI"),
  ]);
  localTab.type = "button";
  localTab.dataset.focus="local-voice";
  localTab.setAttribute("role", "tab");

  modeTabs.append(cloudTab, localTab);

  const pipelineRow = el("div", "study__pipeline");
  pipelineRow.setAttribute("role", "tablist");
  pipelineRow.setAttribute("aria-label", t("Pipeline stages", "Etapas do pipeline"));

  const stageButtons: HTMLButtonElement[] = HAIL_STAGES.map((stage, idx) => {
    const btn = el("button", "study__stage-btn", [
      el("span", "study__stage-num", [stage.num]),
      el("span", "study__stage-name", [stage.name]),
      el("span", "study__stage-sub", [stage.sub]),
    ]);
    btn.type = "button";
    btn.setAttribute("role", "tab");

    btn.addEventListener(
      "click",
      () => {
        selectedStage = idx;
        renderDetail();
      },
      { signal },
    );
    pipelineRow.append(btn);
    return btn;
  });

  const detailBox = el("div", "study__stage-detail");
  detailBox.setAttribute("aria-live", "polite");

  const renderDetail = (): void => {
    cloudTab.setAttribute("aria-selected", String(mode === "cloud"));
    cloudTab.tabIndex = mode === "cloud" ? 0 : -1;
    localTab.setAttribute("aria-selected", String(mode === "local"));
    localTab.tabIndex = mode === "local" ? 0 : -1;

    stageButtons.forEach((btn, idx) => {
      const isSelected = idx === selectedStage;
      btn.setAttribute("aria-selected", String(isSelected));
      btn.tabIndex = isSelected ? 0 : -1;
    });

    const stage = HAIL_STAGES[selectedStage] ?? HAIL_STAGES[0];
    if (!stage) return;

    const activeAdapter =
      mode === "cloud" ? stage.cloudAdapter : stage.localAdapter;

    const chips = el("div", "study__chips");
    for (const comp of stage.components) {
      chips.append(el("span", "study__chip", [comp]));
    }

    detailBox.replaceChildren(
      el("div", "study__stage-detail-head", [
        el("h4", "study__stage-detail-title", [
          `${stage.num} · ${stage.title}`,
        ]),
        el(
          "span",
          mode === "cloud"
            ? "study__badge study__badge--cool"
            : "study__badge study__badge--warm",
          [
            mode === "cloud"
              ? t("Cloud adapter", "Adaptador na nuvem")
              : t("Local adapter", "Adaptador local"),
          ],
        ),
      ]),
      el("p", "study__caption", [
        t(`Active path: ${activeAdapter}`, `Caminho ativo: ${activeAdapter}`),
      ]),
      el("p", "study__stage-detail-text", [stage.description]),
      chips,
    );
  };

  cloudTab.addEventListener(
    "click",
    () => {
      mode = "cloud";
      renderDetail();
    },
    { signal },
  );
  localTab.addEventListener(
    "click",
    () => {
      mode = "local";
      renderDetail();
    },
    { signal },
  );

  wireRovingTablist(
    [cloudTab, localTab],
    (idx) => {
      mode = idx === 0 ? "cloud" : "local";
      renderDetail();
    },
    signal,
  );
  wireRovingTablist(
    stageButtons,
    (idx) => {
      selectedStage = idx;
      renderDetail();
    },
    signal,
  );

  renderDetail();

  panel.append(
    panelHead,
    el("p", "study__caption", [
      t(
        "Select any stage or toggle Cloud vs Local adapters to inspect the shipped Rust components. Arrow keys navigate stages.",
        "Escolha uma etapa ou alterne entre os adaptadores Nuvem e Local para ver os componentes em Rust que foram entregues. As setas do teclado navegam entre as etapas.",
      ),
    ]),
    modeTabs,
    pipelineRow,
    detailBox,
  );

  const comicSheet = el("div");
  mountDictation(comicSheet,signal);
  body.append(
    comicSheet,
    panel,
    buildStats([
      {
        value: t("44,160 LOC", "44.160 linhas de código"),
        label: t(
          "Edition 2024 Rust across 49 .rs files (Metal GPU UI via Rune)",
          "Rust edição 2024 em 49 arquivos .rs (interface na GPU com Metal, via Rune)",
        ),
        tone: "cool",
      },
      {
        value: t("386 tests", "386 testes"),
        label: t(
          "Unit tests + 4 native WKWebView suites + rune-bombadil LTL explorer",
          "Testes unitários + 4 suítes nativas de WKWebView + explorador LTL rune-bombadil",
        ),
      },
      {
        value: t("24 releases", "24 versões"),
        label: t(
          "v0.1.1–v0.1.24 signed SHA-256 auto-updating macOS builds (42 PRs)",
          "v0.1.1–v0.1.24: versões para macOS assinadas com SHA-256 e com atualização automática (42 PRs)",
        ),
        tone: "warm",
      },
    ]),
    buildNotes([
      {
        lead: t(
          "Built for real hands-free data entry",
          "Feito para digitar dados de verdade sem usar as mãos",
        ),
        body: t(
          "Supports complex legacy comic stock-entry workflows (Select2, jQuery Chosen, chosen-ajax) with spoken-number parsing and explicit ambiguity prompts.",
          "Atende fluxos legados e complexos de entrada de estoque de quadrinhos (Select2, jQuery Chosen, chosen-ajax), com leitura de números falados e perguntas explícitas quando algo é ambíguo.",
        ),
      },
      {
        lead: t("End-to-end native macOS stack", "Stack 100% nativa do macOS"),
        body: t(
          "Pairs Rune GPU chrome with native WKWebView (wry + objc2-web-kit), isolated Browser Personas, and Keychain/Bitwarden 2FA integration.",
          "Une a interface Rune na GPU ao WKWebView nativo (wry + objc2-web-kit), com Browser Personas isoladas e integração com o Keychain e o 2FA do Bitwarden.",
        ),
      },
    ]),
  );

  article.append(body);
  root.append(article);
}

/* ==========================================================================
   3. AUCTION (InsiderXL) — Staging Load-Test & Bounded AI Eval Explorer
   ========================================================================== */

type AuctionTab = "latency" | "compute" | "assistant";

const BEFORE = t("Before", "Antes");
const AFTER = t("After", "Depois");
const BASELINE = t("Baseline", "Base");

const AUCTION_LATENCY_BARS: readonly BarEntry[] = [
  {
    label: t("JOIN reply latency (p50)", "Tempo de resposta ao JOIN (p50)"),
    delta: t(
      "33× faster · p95 38.03s → 2.91s",
      "33× mais rápido · p95 38,03 s → 2,91 s",
    ),
    firstTag: BEFORE,
    firstNum: t("18.14s", "18,14 s"),
    firstPct: 100,
    firstTone: "warm",
    secondTag: AFTER,
    secondNum: t("0.55s", "0,55 s"),
    secondPct: (0.55 / 18.14) * 100,
    secondTone: "cool",
  },
  {
    label: t("BID reply latency (p50)", "Tempo de resposta ao BID (p50)"),
    delta: t(
      "31× faster · p95 49.02s → 3.36s",
      "31× mais rápido · p95 49,02 s → 3,36 s",
    ),
    firstTag: BEFORE,
    firstNum: t("21.60s", "21,60 s"),
    firstPct: 100,
    firstTone: "warm",
    secondTag: AFTER,
    secondNum: t("0.69s", "0,69 s"),
    secondPct: (0.69 / 21.6) * 100,
    secondTone: "cool",
  },
  {
    label: t(
      "Recall-window bid decision (p50)",
      "Decisão de lance na janela de recall (p50)",
    ),
    delta: t(
      "192× faster · max 47.69s → 2.77s",
      "192× mais rápido · máx. 47,69 s → 2,77 s",
    ),
    firstTag: BEFORE,
    firstNum: t("46.22s", "46,22 s"),
    firstPct: 100,
    firstTone: "warm",
    secondTag: AFTER,
    secondNum: t("0.24s", "0,24 s"),
    secondPct: (0.24 / 46.22) * 100,
    secondTone: "cool",
  },
  {
    label: t(
      "Auction start lag after scheduledAt",
      "Atraso para iniciar o leilão após scheduledAt",
    ),
    delta: t("37.40s → 0.03s", "37,40 s → 0,03 s"),
    firstTag: BEFORE,
    firstNum: t("37.40s", "37,40 s"),
    firstPct: 100,
    firstTone: "warm",
    secondTag: AFTER,
    secondNum: t("0.03s", "0,03 s"),
    secondPct: (0.03 / 37.4) * 100,
    secondTone: "cool",
  },
  {
    label: t(
      "Invitation fanout completion",
      "Conclusão do envio em massa dos convites",
    ),
    delta: t("6.8× faster", "6,8× mais rápido"),
    firstTag: BEFORE,
    firstNum: t("156.42s", "156,42 s"),
    firstPct: 100,
    firstTone: "warm",
    secondTag: AFTER,
    secondNum: t("22.89s", "22,89 s"),
    secondPct: (22.89 / 156.42) * 100,
    secondTone: "cool",
    note: t(
      "Last-recipient result delivery also dropped from 59.47s → 23.54s with 0 fairness violations, 0 duplicates, and 0 DLQ errors.",
      "A entrega do resultado ao último destinatário também caiu de 59,47 s para 23,54 s, com 0 violações de ordem justa, 0 duplicatas e 0 erros na fila de falhas (DLQ).",
    ),
  },
];

const AUCTION_COMPUTE_BARS: readonly BarEntry[] = [
  {
    label: t(
      "Sender Lambda billed compute / auction",
      "Computação faturada da Lambda de envio / leilão",
    ),
    delta: t(
      "-54% compute · $0.0170 → $0.0078",
      "-54% de computação · US$ 0,0170 → US$ 0,0078",
    ),
    firstTag: BEFORE,
    firstNum: t("1,008.9s", "1.008,9 s"),
    firstPct: 100,
    firstTone: "warm",
    secondTag: AFTER,
    secondNum: t("456.6s", "456,6 s"),
    secondPct: (456.6 / 1008.9) * 100,
    secondTone: "cool",
  },
  {
    label: t(
      "Lifecycle supervisor billed time",
      "Tempo faturado do supervisor do ciclo de vida",
    ),
    delta: t(
      "Moved sleeping timers to SQS delay queue",
      "Timers em espera movidos para uma fila SQS com atraso",
    ),
    firstTag: BEFORE,
    firstNum: t("645.0s", "645,0 s"),
    firstPct: 100,
    firstTone: "warm",
    secondTag: AFTER,
    secondNum: t("3.3s", "3,3 s"),
    secondPct: (3.3 / 645.0) * 100,
    secondTone: "cool",
    note: t(
      "SQS delay-queue timers fired 12–89ms after due across staging runs.",
      "Nos testes em staging, os timers da fila SQS com atraso dispararam de 12 a 89 ms depois do horário previsto.",
    ),
  },
  {
    label: t(
      "Outbound messages (55-bid auction)",
      "Mensagens enviadas (leilão de 55 lances)",
    ),
    delta: t(
      "Coalescing floor raised 3s → 10s",
      "Intervalo mínimo de agrupamento aumentado de 3 s para 10 s",
    ),
    firstTag: BEFORE,
    firstNum: t("10,853", "10.853"),
    firstPct: 100,
    firstTone: "warm",
    secondTag: AFTER,
    secondNum: t("8,807", "8.807"),
    secondPct: (8807 / 10853) * 100,
    secondTone: "cool",
  },
  {
    label: t(
      "Cold-start Init p50 · sender Lambda",
      "Init em partida a frio p50 · Lambda de envio",
    ),
    delta: t(
      "-31% init · bundle 14.3 MB → 7.7 MB",
      "-31% de init · pacote 14,3 MB → 7,7 MB",
    ),
    firstTag: BEFORE,
    firstNum: t("1.37s", "1,37 s"),
    firstPct: 100,
    firstTone: "warm",
    secondTag: AFTER,
    secondNum: t("0.95s", "0,95 s"),
    secondPct: (0.95 / 1.37) * 100,
    secondTone: "cool",
  },
  {
    label: t(
      "Cold-start Init p50 · receiver Lambda",
      "Init em partida a frio p50 · Lambda de recebimento",
    ),
    delta: t(
      "-25% init · bundle 10.3 MB → 6.1 MB",
      "-25% de init · pacote 10,3 MB → 6,1 MB",
    ),
    firstTag: BEFORE,
    firstNum: t("1.18s", "1,18 s"),
    firstPct: 100,
    firstTone: "warm",
    secondTag: AFTER,
    secondNum: t("0.89s", "0,89 s"),
    secondPct: (0.89 / 1.18) * 100,
    secondTone: "cool",
    note: t(
      "4-hop log attribution proved remaining waits were warm SQS-to-Lambda dispatch, avoiding unnecessary Provisioned Concurrency spend.",
      "O rastreio por logs em 4 etapas mostrou que a espera restante era só o repasse normal do SQS para a Lambda, o que evitou gastar à toa com Provisioned Concurrency.",
    ),
  },
];

const AUCTION_EVAL_BARS: readonly BarEntry[] = [
  {
    label: t(
      "Live OpenRouter evals (N=3 runs / scenario)",
      "Avaliações reais no OpenRouter (N=3 execuções / cenário)",
    ),
    delta: t(
      "+37.8pp · 28/45 → 51/51 (+ 3/3 regression)",
      "+37,8 p.p. · 28/45 → 51/51 (+ 3/3 de regressão)",
    ),
    firstTag: BASELINE,
    firstNum: t("62.2%", "62,2%"),
    firstPct: 62.2,
    firstTone: "warm",
    secondTag: t("Bounded", "Limitado"),
    secondNum: "100%",
    secondPct: 100,
    secondTone: "cool",
    note: t(
      "Measured across 15 baseline scenarios → 17 post-refactor scenarios plus an 18th regression scenario (3/3).",
      "Medido em 15 cenários de base → 17 cenários após a refatoração, mais um 18º cenário de regressão (3/3).",
    ),
  },
  {
    label: t(
      "Deterministic LocalStack scenario suite",
      "Suíte determinística de cenários no LocalStack",
    ),
    delta: t(
      "13/13 scenarios · 201/201 checks passing",
      "13/13 cenários · 201/201 verificações passando",
    ),
    firstTag: t("Passing", "Passando"),
    firstNum: "100%",
    firstPct: 100,
    firstTone: "cool",
  },
];

function renderAuction(root: HTMLElement, signal: AbortSignal): void {
  const article = el("article", "study");
  article.append(
    buildHeader({
      eyebrow: t(
        "Case Study 04 · Serverless Auctions",
        "Estudo de caso 04 · Leilões serverless",
      ),
      title: "InsiderXL Auction Engine",
      lead: t(
        "In staging, bidders waited a median of 21.6 seconds for a text reply. Can you beat two seconds and keep every bid in order?",
        "No ambiente de staging, quem dava lances esperava uma mediana de 21,6 segundos por uma resposta por mensagem de texto. Dá para ficar abaixo de dois segundos e manter todos os lances em ordem?",
      ),
      scopeTag: t(
        "Private client repository · Sole engineer (Metropolis Comics / ComicConnect)",
        "Repositório privado de cliente · Único engenheiro (Metropolis Comics / ComicConnect)",
      ),
    }),
  );

  const body = el("div", "study__body");
  const panel = el("section", "study__panel");
  panel.setAttribute(
    "aria-label",
    t(
      "Staging load-test and AI eval comparison",
      "Comparação de teste de carga em staging e avaliações da IA",
    ),
  );

  let activeTab: AuctionTab = "latency";

  const tabsWrap = el("div", "study__tabs");
  tabsWrap.setAttribute("role", "tablist");
  tabsWrap.setAttribute(
    "aria-label",
    t("InsiderXL metric categories", "Categorias de métricas do InsiderXL"),
  );

  const tabSpecs: readonly { id: AuctionTab; label: string }[] = [
    { id: "latency", label: t("Latency (30×+)", "Latência (30×+)") },
    { id: "compute", label: t("Compute & Timers", "Computação e timers") },
    { id: "assistant", label: t("AI Assistant (Jev)", "Assistente de IA (Jev)") },
  ];

  const tabButtons: HTMLButtonElement[] = tabSpecs.map((spec) => {
    const btn = el("button", "study__tab", [spec.label]);
    btn.type = "button";
    btn.setAttribute("role", "tab");
    btn.dataset.focus=spec.id;
    btn.addEventListener(
      "click",
      () => {
        activeTab = spec.id;
        renderTabContent();
      },
      { signal },
    );
    tabsWrap.append(btn);
    return btn;
  });

  const viewHost = el("div", "study__body");
  viewHost.style.marginTop = "0";
  viewHost.style.gap = "0.75rem";
  viewHost.setAttribute("aria-live", "polite");

  const renderTabContent = (): void => {
    tabButtons.forEach((btn, idx) => {
      const spec = tabSpecs[idx];
      const selected = spec?.id === activeTab;
      btn.setAttribute("aria-selected", String(selected));
      btn.tabIndex = selected ? 0 : -1;
    });

    if (activeTab === "latency") {
      viewHost.replaceChildren(
        el("p", "study__caption", [
          t(
            "Bars scaled per metric relative to baseline; measured in 1,000-invitee (300-joiner) AWS staging load tests after isolating command:<batchId> FIFO groups from per-customer reply groups.",
            "Barras em escala de cada métrica em relação à situação inicial; medido em testes de carga no staging da AWS com 1.000 convidados (300 participantes), depois de separar os grupos FIFO command:<batchId> dos grupos de resposta por cliente.",
          ),
        ]),
        buildBarList(AUCTION_LATENCY_BARS),
      );
      return;
    }

    if (activeTab === "compute") {
      viewHost.replaceChildren(
        el("p", "study__caption", [
          t(
            "Bars scaled per metric relative to baseline; measured per 1,000-invitee staging auction after migrating sleeping timers to an SQS delay queue and tree-shaking ESM Lambda bundles.",
            "Barras em escala de cada métrica em relação à situação inicial; medido por leilão de staging com 1.000 convidados, depois de migrar os timers em espera para uma fila SQS com atraso e de enxugar os pacotes ESM das Lambdas (tree-shaking).",
          ),
        ]),
        buildBarList(AUCTION_COMPUTE_BARS),
      );
      return;
    }

    const flow = el("div", "study__flow", [
      el("div", "study__flow-card", [
        el("span", "study__flow-kicker", [t("01 · Extract", "01 · Extrair")]),
        el("span", "study__flow-title", ["Pure TurnFacts"]),
        el("p", "study__flow-desc", [
          t(
            "Redacts PII and billing tokens before any model call.",
            "Remove dados pessoais e tokens de cobrança antes de qualquer chamada ao modelo.",
          ),
        ]),
      ]),
      el("div", "study__flow-card", [
        el("span", "study__flow-kicker", [t("02 · Classify", "02 · Classificar")]),
        el("span", "study__flow-title", [
          t("Single /decisions call", "Uma única chamada a /decisions"),
        ]),
        el("p", "study__flow-desc", [
          t(
            "Replaces brittle free-form LLM branching with one bounded OpenRouter classification.",
            "Troca decisões frágeis e soltas do LLM por uma única classificação limitada no OpenRouter.",
          ),
        ]),
      ]),
      el("div", "study__flow-card", [
        el("span", "study__flow-kicker", [t("03 · Enforce", "03 · Aplicar")]),
        el("span", "study__flow-title", [t("decideAction table", "Tabela decideAction")]),
        el("p", "study__flow-desc", [
          t(
            "Deterministic policy table with active-sale AI pause and human inbox takeover.",
            "Tabela de regras determinística, com a IA pausada durante uma venda ativa e a caixa de entrada assumida por uma pessoa.",
          ),
        ]),
      ]),
    ]);

    viewHost.replaceChildren(
      el("p", "study__caption", [
        t(
          "Absolute pass-rate scale (0–100%); measured on live OpenRouter evaluation runs and deterministic LocalStack suites.",
          "Escala absoluta de taxa de aprovação (0–100%); medida em avaliações reais no OpenRouter e em suítes determinísticas no LocalStack.",
        ),
      ]),
      flow,
      buildBarList(AUCTION_EVAL_BARS),
    );
  };

  wireRovingTablist(
    tabButtons,
    (idx) => {
      const spec = tabSpecs[idx];
      if (!spec) return;
      activeTab = spec.id;
      renderTabContent();
    },
    signal,
  );

  renderTabContent();

  panel.append(
    el("div", "study__panel-head", [
      el("h3", "study__panel-title", [
        t(
          "Staging Load-Test & Eval Evidence",
          "Evidências do teste de carga e das avaliações em staging",
        ),
      ]),
      el("span", "study__badge study__badge--neutral", [
        t("1,000-Invitee Staging", "Staging com 1.000 convidados"),
      ]),
    ]),
    tabsWrap,
    viewHost,
  );

  body.append(
    panel,
    buildStats([
      {
        value: t("172k LOC TS", "172 mil linhas de TS"),
        label: t(
          "pnpm + Turborepo monorepo: 7 Lambdas, 2 Next.js 16 SSR Amplify apps",
          "Monorepo pnpm + Turborepo: 7 Lambdas e 2 apps Next.js 16 com SSR no Amplify",
        ),
      },
      {
        value: t("163 TF resources", "163 recursos TF"),
        label: t(
          "15 DynamoDB tables, 10 SQS/DLQ queues, EventBridge, Cognito, SES v2",
          "15 tabelas DynamoDB, 10 filas SQS/DLQ, EventBridge, Cognito, SES v2",
        ),
        tone: "cool",
      },
      {
        value: t("367 test suites", "367 suítes de teste"),
        label: t(
          "Unit, LocalStack integration, and Antithesis Bombadil browser tests",
          "Testes unitários, de integração no LocalStack e de navegador com Antithesis Bombadil",
        ),
        tone: "warm",
      },
    ]),
    buildNotes([
      {
        lead: t(
          "FIFO head-of-line elimination",
          "Fim do bloqueio no início da fila FIFO",
        ),
        body: t(
          "Restricted command:<batchId> FIFO groups strictly to auction state transitions while routing confirmations and notices to per-customer FIFO groups.",
          "Os grupos FIFO command:<batchId> ficaram restritos às mudanças de estado do leilão, e as confirmações e os avisos seguem por grupos FIFO separados por cliente.",
        ),
      },
      {
        lead: t(
          "Consent-gated RCS with durable fallback",
          "RCS só com consentimento e plano B confiável",
        ),
        body: t(
          "PostHog-gated MessageSender enforces a 2.5s deadline, DynamoDB delivery claim fences, and single automatic MMS fallback on explicit RCS rejection.",
          "O MessageSender, controlado por feature flag no PostHog, impõe um prazo de 2,5 s, trava o envio no DynamoDB para não duplicar e faz uma única troca automática para MMS quando o RCS é recusado de forma explícita.",
        ),
      },
    ]),
  );

  article.append(body);
  root.append(article);
}

/* ==========================================================================
   4. AGENTS (computer-use-linux fork) — Benchmark & A11y Ablation Explorer
   ========================================================================== */

type AgentsTab = "terra" | "sonnet" | "ablation";

const MAX_THROUGHPUT_SCALE = 2.5;

const EASY = t("Easy", "Fácil");
const HARD = t("Hard", "Difícil");

const AGENTS_TERRA_BARS: readonly BarEntry[] = [
  {
    label: t(
      "Hard tasks pass rate (12 tasks · 36 episodes)",
      "Taxa de aprovação nas tarefas difíceis (12 tarefas · 36 episódios)",
    ),
    delta: t("+31pp · 69% → 100%", "+31 p.p. · 69% → 100%"),
    firstTag: BASELINE,
    firstNum: "69%",
    firstPct: 69,
    firstTone: "warm",
    secondTag: "v8",
    secondNum: "100%",
    secondPct: 100,
    secondTone: "cool",
  },
  {
    label: t(
      "Easy tasks pass rate (10 tasks · 30 episodes)",
      "Taxa de aprovação nas tarefas fáceis (10 tarefas · 30 episódios)",
    ),
    delta: t("100% pass maintained", "100% de aprovação mantida"),
    firstTag: "v8",
    firstNum: "100%",
    firstPct: 100,
    firstTone: "cool",
  },
  {
    label: t(
      "Throughput vs 1.00× baseline (shared 0–2.5× scale)",
      "Vazão vs. base de 1,00× (escala compartilhada de 0–2,5×)",
    ),
    delta: t("Easy 2.07× · Hard 2.29×", "Fácil 2,07× · Difícil 2,29×"),
    firstTag: EASY,
    firstNum: t("2.07×", "2,07×"),
    firstPct: (2.07 / MAX_THROUGHPUT_SCALE) * 100,
    firstTone: "cool",
    secondTag: HARD,
    secondNum: t("2.29×", "2,29×"),
    secondPct: (2.29 / MAX_THROUGHPUT_SCALE) * 100,
    secondTone: "cool",
  },
];

const AGENTS_SONNET_BARS: readonly BarEntry[] = [
  {
    label: t(
      "Hard tasks pass rate (12 tasks · 24 episodes)",
      "Taxa de aprovação nas tarefas difíceis (12 tarefas · 24 episódios)",
    ),
    delta: t("+25pp · 75% → 100%", "+25 p.p. · 75% → 100%"),
    firstTag: BASELINE,
    firstNum: "75%",
    firstPct: 75,
    firstTone: "warm",
    secondTag: "v8",
    secondNum: "100%",
    secondPct: 100,
    secondTone: "cool",
  },
  {
    label: t(
      "Easy tasks pass rate (10 tasks · 20 episodes)",
      "Taxa de aprovação nas tarefas fáceis (10 tarefas · 20 episódios)",
    ),
    delta: t("100% pass maintained", "100% de aprovação mantida"),
    firstTag: "v8",
    firstNum: "100%",
    firstPct: 100,
    firstTone: "cool",
  },
  {
    label: t(
      "Throughput vs 1.00× baseline (shared 0–2.5× scale)",
      "Vazão vs. base de 1,00× (escala compartilhada de 0–2,5×)",
    ),
    delta: t("Easy 2.27× · Hard 2.03×", "Fácil 2,27× · Difícil 2,03×"),
    firstTag: EASY,
    firstNum: t("2.27×", "2,27×"),
    firstPct: (2.27 / MAX_THROUGHPUT_SCALE) * 100,
    firstTone: "cool",
    secondTag: HARD,
    secondNum: t("2.03×", "2,03×"),
    secondPct: (2.03 / MAX_THROUGHPUT_SCALE) * 100,
    secondTone: "cool",
  },
];

const AGENTS_ABLATION_BARS: readonly BarEntry[] = [
  {
    label: t("Baseline reference", "Referência de base"),
    delta: t("1.00×", "1,00×"),
    firstTag: BASELINE,
    firstNum: t("1.00×", "1,00×"),
    firstPct: (1.0 / MAX_THROUGHPUT_SCALE) * 100,
    firstTone: "muted",
  },
  {
    label: t(
      "Ablation: v8 without renderer a11y (final-noa11y)",
      "Ablação: v8 sem acessibilidade no renderizador (final-noa11y)",
    ),
    delta: t("Speedup collapses to 1.03×", "O ganho de velocidade cai para 1,03×"),
    deltaTone: "warm",
    firstTag: t("No A11y", "Sem a11y"),
    firstNum: t("1.03×", "1,03×"),
    firstPct: (1.03 / MAX_THROUGHPUT_SCALE) * 100,
    firstTone: "warm",
    note: t(
      "Removing --force-renderer-accessibility eliminates almost the entire throughput gain.",
      "Remover o --force-renderer-accessibility elimina quase todo o ganho de vazão.",
    ),
  },
  {
    label: t(
      "v8 + accessibility tree (Sonnet 5.5 Hard · Terra Hard)",
      "v8 + árvore de acessibilidade (Sonnet 5.5 Difícil · Terra Difícil)",
    ),
    delta: t("2.03× / 2.29× throughput", "Vazão de 2,03× / 2,29×"),
    firstTag: "Sonnet",
    firstNum: t("2.03×", "2,03×"),
    firstPct: (2.03 / MAX_THROUGHPUT_SCALE) * 100,
    firstTone: "cool",
    secondTag: "Terra",
    secondNum: t("2.29×", "2,29×"),
    secondPct: (2.29 / MAX_THROUGHPUT_SCALE) * 100,
    secondTone: "cool",
  },
];

function renderAgents(root: HTMLElement, signal: AbortSignal): void {
  const article = el("article", "study");
  article.append(
    buildHeader({
      eyebrow: t("Case Study 03 · Computer Use", "Estudo de caso 03 · Computer Use"),
      title: "Computer Use",
      lead: t(
        "I added a macOS backend so an agent can work in another window while I type. On Linux, I measured how much the accessibility tree helps agents finish tasks.",
        "Adicionei um backend para macOS para que um agente trabalhe em outra janela enquanto eu digito. No Linux, medi o quanto a árvore de acessibilidade ajuda os agentes a concluir tarefas.",
      ),
      links: [
        {
          label: t(
            "GitHub Fork · IsraelAraujo70/computer-use-linux ↗",
            "Fork no GitHub · IsraelAraujo70/computer-use-linux ↗",
          ),
          href: "https://github.com/IsraelAraujo70/computer-use-linux",
        },
        {
          label: t(
            "Upstream · agent-sh/computer-use-linux ↗",
            "Projeto original · agent-sh/computer-use-linux ↗",
          ),
          href: "https://github.com/agent-sh/computer-use-linux",
          muted: true,
        },
      ],
    }),
  );

  const body = el("div", "study__body");
  const panel = el("section", "study__panel");
  panel.setAttribute(
    "aria-label",
    t(
      "Computer-use benchmark and ablation viewer",
      "Visualizador do benchmark e da ablação do computer use",
    ),
  );

  let activeTab: AgentsTab = "terra";

  const tabSpecs: readonly { id: AgentsTab; label: string }[] = [
    { id: "terra", label: "Terra (v8)" },
    { id: "sonnet", label: "Sonnet 5.5 (v8)" },
    { id: "ablation", label: t("A11y Ablation", "Ablação de a11y") },
  ];

  const tabsWrap = el("div", "study__tabs");
  tabsWrap.setAttribute("role", "tablist");
  tabsWrap.setAttribute(
    "aria-label",
    t("Benchmark dataset view", "Visão dos dados do benchmark"),
  );

  const tabButtons: HTMLButtonElement[] = tabSpecs.map((spec) => {
    const btn = el("button", "study__tab", [spec.label]);
    btn.type = "button";
    btn.setAttribute("role", "tab");
    btn.dataset.focus=spec.id;
    btn.addEventListener(
      "click",
      () => {
        activeTab = spec.id;
        renderBenchmark();
      },
      { signal },
    );
    tabsWrap.append(btn);
    return btn;
  });

  const viewHost = el("div", "study__body");
  viewHost.style.marginTop = "0";
  viewHost.style.gap = "0.75rem";
  viewHost.setAttribute("aria-live", "polite");

  const renderBenchmark = (): void => {
    tabButtons.forEach((btn, idx) => {
      const spec = tabSpecs[idx];
      const selected = spec?.id === activeTab;
      btn.setAttribute("aria-selected", String(selected));
      btn.tabIndex = selected ? 0 : -1;
    });

    if (activeTab === "terra") {
      viewHost.replaceChildren(
        el("p", "study__caption", [
          t(
            "Pre-registered benchmark (bench/agent/results/log.tsv): 10 Easy + 12 Hard tasks on isolated Xvfb + i3 + private D-Bus/AT-SPI with ground-truth state checkers.",
            "Benchmark pré-registrado (bench/agent/results/log.tsv): 10 tarefas fáceis + 12 difíceis em Xvfb + i3 isolados, com D-Bus/AT-SPI privado e verificadores do estado real.",
          ),
        ]),
        buildBarList(AGENTS_TERRA_BARS),
      );
      return;
    }

    if (activeTab === "sonnet") {
      viewHost.replaceChildren(
        el("p", "study__caption", [
          t(
            "Same 22-task isolated Xvfb + i3 + private D-Bus/AT-SPI harness evaluated with Sonnet 5.5 (20 Easy + 24 Hard episodes).",
            "Mesmo ambiente isolado de 22 tarefas (Xvfb + i3 + D-Bus/AT-SPI privado), avaliado com o Sonnet 5.5 (20 episódios fáceis + 24 difíceis).",
          ),
        ]),
        buildBarList(AGENTS_SONNET_BARS),
      );
      return;
    }

    viewHost.replaceChildren(
      el("p", "study__caption", [
        t(
          "Shared 0–2.5× throughput scale: disabling --force-renderer-accessibility collapses v8 to 1.03×, isolating accessibility-tree grounding as the causal driver.",
          "Escala de vazão compartilhada de 0–2,5×: desligar o --force-renderer-accessibility derruba a v8 para 1,03×, o que isola o uso da árvore de acessibilidade como a causa do ganho.",
        ),
      ]),
      buildBarList(AGENTS_ABLATION_BARS),
    );
  };

  wireRovingTablist(
    tabButtons,
    (idx) => {
      const spec = tabSpecs[idx];
      if (!spec) return;
      activeTab = spec.id;
      renderBenchmark();
    },
    signal,
  );

  renderBenchmark();

  panel.append(
    el("div", "study__panel-head", [
      el("h3", "study__panel-title", [
        t("Pre-Registered Benchmark & Ablation", "Benchmark pré-registrado e ablação"),
      ]),
      el("span", "study__badge study__badge--cool", [
        t("22 Tasks · Ground Truth", "22 tarefas · Estado real"),
      ]),
    ]),
    tabsWrap,
    viewHost,
  );

  const macosFlow = el("div", "study__flow", [
    el("div", "study__flow-card", [
      el("span", "study__flow-kicker", [t("Zero Focus Steal", "Sem roubar o foco")]),
      el("span", "study__flow-title", ["CGEventPostToPid"]),
      el("p", "study__flow-desc", [
        t(
          "Dispatches background input directly by PID without moving the user's cursor; restores frontmost app in ~270ms.",
          "Envia a entrada em segundo plano direto pelo PID, sem mexer no cursor do usuário; devolve o app da frente em cerca de 270 ms.",
        ),
      ]),
    ]),
    el("div", "study__flow-card", [
      el("span", "study__flow-kicker", [t("Cross-OS Parity", "Mesmo comportamento nos dois sistemas")]),
      el("span", "study__flow-title", ["macOS AX ↔ AT-SPI"]),
      el("p", "study__flow-desc", [
        t(
          "Maps native macOS Accessibility roles to AT-SPI semantics with a click-through agent cursor excluded from screenshots.",
          "Traduz os papéis de acessibilidade nativos do macOS para a semântica do AT-SPI, com um cursor do agente que não bloqueia cliques e não aparece nas capturas de tela.",
        ),
      ]),
    ]),
    el("div", "study__flow-card", [
      el("span", "study__flow-kicker", [t("Remote & Guarded", "Remoto e protegido")]),
      el("span", "study__flow-title", ["SSH Unix Socket MCP"]),
      el("p", "study__flow-desc", [
        t(
          "Supports Unix-socket-over-SSH remote MCP access alongside security-prompt guardrails.",
          "Permite acesso remoto ao MCP por Unix socket via SSH, com confirmações de segurança como proteção.",
        ),
      ]),
    ]),
  ]);

  body.append(
    panel,
    macosFlow,
    buildStats([
      {
        value: "104 commits",
        label: t(
          "Authored by Israel on fork (upstream created the Linux MCP server)",
          "Escritos pelo Israel no fork (o projeto original criou o servidor MCP para Linux)",
        ),
      },
      {
        value: t("100% Hard", "100% nas difíceis"),
        label: t(
          "Lifted Hard pass rate 69% → 100% (Terra) and 75% → 100% (Sonnet 5.5)",
          "Taxa de aprovação nas tarefas difíceis subiu de 69% para 100% (Terra) e de 75% para 100% (Sonnet 5.5)",
        ),
        tone: "cool",
      },
      {
        value: t("1.03× no-a11y", "1,03× sem a11y"),
        label: t(
          "Ablation confirms accessibility-tree grounding drives the 2×+ speedup",
          "A ablação confirma que o uso da árvore de acessibilidade é o que gera o ganho de mais de 2× na velocidade",
        ),
        tone: "warm",
      },
    ]),
  );

  article.append(body);
  root.append(article);
}

export function mountStudies(root:HTMLElement, study:StudyId, signal:AbortSignal){
  root.replaceChildren()
  switch (study) {
    case "anabasis": return renderAnabasis(root);
    case "hail": return renderHail(root,signal);
    case "auction": return renderAuction(root,signal);
    case "agents": return renderAgents(root,signal);
  }
}
