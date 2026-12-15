import "./bid-lab.css";
import { t, locale } from "./i18n";

type Stage = "break" | "route" | "solved";
type Lane1Choice = "shared" | "bids" | "parallel";
type Lane2Choice = "shared" | "per-bidder" | "end";
type CheckStatus = "idle" | "pass" | "fail";

interface RouteConfig {
  readonly lane1: Lane1Choice;
  readonly lane2: Lane2Choice;
}

interface ModelMetrics {
  readonly rivals: number;
  readonly rivalBids: number;
  readonly alerts: number;
  readonly sharedMs: number;
  readonly routeMs: number | null;
  readonly orderSafe: boolean;
  readonly replyDelivered: boolean;
  readonly speedup: number | null;
}

interface RunSnapshot {
  readonly id: number;
  readonly bidAmount: number;
  readonly stageAtStart: Stage;
  readonly route: RouteConfig;
  readonly metrics: ModelMetrics;
  readonly startedAt: number;
  readonly sharedDurationWallMs: number;
  readonly routeDurationWallMs: number;
  readonly sharedDone: boolean;
  readonly routeDone: boolean;
  readonly evaluated: boolean;
}

interface CheckBadge {
  readonly label: string;
  readonly status: CheckStatus;
}

interface ChoiceSpec<T extends string> {
  readonly value: T;
  readonly label: string;
}

const START_BID = 400;
const MAX_BID = 9950;
const START_RIVALS = 20;
const MIN_RIVALS = 20;
const MAX_RIVALS = 300;
const TARGET_RIVALS = 150;
const SLA_MS = 2000;

const BASE_HOP_MS = 220;
const BID_MATCH_MS = 35;
const SMS_SERIAL_MS = 68;
const MIXED_CONGEST_MS = 42;
const OWN_REPLY_MS = 180;

const LANE1_CHOICES: readonly ChoiceSpec<Lane1Choice>[] = [
  { value: "shared", label: t("Bids + alerts", "Lances + alertas") },
  { value: "bids", label: t("Bids only", "Só lances") },
  { value: "parallel", label: t("No order", "Sem ordem") },
];

const LANE2_CHOICES: readonly ChoiceSpec<Lane2Choice>[] = [
  { value: "shared", label: t("Shared line", "Fila única") },
  { value: "per-bidder", label: t("Per bidder", "Por participante") },
  { value: "end", label: t("After close", "Após o fim") },
];

const CHECK_RIVALS = t(`${TARGET_RIVALS}+ rivals`, `${TARGET_RIVALS}+ rivais`);
const CHECK_JAM = t("Jam > 2.0s", "Trava > 2,0s");
const CHECK_REPLY = t("Reply < 2.0s", "Resposta < 2,0s");
const CHECK_ORDER = t("Order safe", "Ordem garantida");

const cleanups = new WeakMap<HTMLElement, () => void>();
let mountCounter = 0;

function formatNum(value: number, digits: number): string {
  return value.toLocaleString(locale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function formatSec(ms: number): string {
  return `${formatNum(ms / 1000, 2)}s`;
}

function formatMoney(amount: number): string {
  return `$${amount.toLocaleString(locale)}`;
}

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function computeModel(rivals: number, route: RouteConfig): ModelMetrics {
  const rivalBids = Math.max(1, Math.round(rivals * 0.04));
  const alerts = rivals;
  const sharedMs =
    BASE_HOP_MS +
    rivalBids * BID_MATCH_MS +
    alerts * SMS_SERIAL_MS +
    OWN_REPLY_MS;

  if (route.lane2 === "end") {
    return {
      rivals,
      rivalBids,
      alerts,
      sharedMs,
      routeMs: null,
      orderSafe: route.lane1 !== "parallel",
      replyDelivered: false,
      speedup: null,
    };
  }

  if (route.lane1 === "parallel") {
    const routeMs =
      BASE_HOP_MS +
      BID_MATCH_MS +
      (route.lane2 === "shared" ? alerts * SMS_SERIAL_MS : 0) +
      OWN_REPLY_MS;
    return {
      rivals,
      rivalBids,
      alerts,
      sharedMs,
      routeMs,
      orderSafe: false,
      replyDelivered: true,
      speedup: sharedMs / routeMs,
    };
  }

  if (route.lane1 === "shared" && route.lane2 === "shared") {
    return {
      rivals,
      rivalBids,
      alerts,
      sharedMs,
      routeMs: sharedMs,
      orderSafe: true,
      replyDelivered: true,
      speedup: 1,
    };
  }

  if (route.lane1 === "shared" && route.lane2 === "per-bidder") {
    const routeMs =
      BASE_HOP_MS +
      rivalBids * BID_MATCH_MS +
      alerts * MIXED_CONGEST_MS +
      OWN_REPLY_MS;
    return {
      rivals,
      rivalBids,
      alerts,
      sharedMs,
      routeMs,
      orderSafe: true,
      replyDelivered: true,
      speedup: sharedMs / routeMs,
    };
  }

  if (route.lane1 === "bids" && route.lane2 === "shared") {
    const routeMs =
      BASE_HOP_MS +
      rivalBids * BID_MATCH_MS +
      alerts * (SMS_SERIAL_MS - 4) +
      OWN_REPLY_MS;
    return {
      rivals,
      rivalBids,
      alerts,
      sharedMs,
      routeMs,
      orderSafe: true,
      replyDelivered: true,
      speedup: sharedMs / routeMs,
    };
  }

  const routeMs = BASE_HOP_MS + rivalBids * BID_MATCH_MS + OWN_REPLY_MS;
  return {
    rivals,
    rivalBids,
    alerts,
    sharedMs,
    routeMs,
    orderSafe: true,
    replyDelivered: true,
    speedup: sharedMs / routeMs,
  };
}

function describeRouteTitle(route: RouteConfig): string {
  const l1 =
    route.lane1 === "shared"
      ? t("Bids + alerts", "Lances + alertas")
      : route.lane1 === "bids"
        ? t("Bids only", "Só lances")
        : t("No order", "Sem ordem");
  const l2 =
    route.lane2 === "shared"
      ? t("Shared line", "Fila única")
      : route.lane2 === "per-bidder"
        ? t("Per bidder", "Por participante")
        : t("After close", "Após o fim");
  return `${l1} → ${l2}`;
}

function describeRouteBlurb(route: RouteConfig): string {
  if (route.lane1 === "parallel") {
    return t(
      "Bids race in parallel without a single ordering lane.",
      "Os lances correm em paralelo, sem uma única faixa de ordenação.",
    );
  }
  if (route.lane2 === "end") {
    return t(
      "Bids are recorded, while outgoing replies wait until the auction ends.",
      "Os lances são registrados, mas as respostas só saem quando o leilão termina.",
    );
  }
  if (route.lane1 === "bids" && route.lane2 === "per-bidder") {
    return t(
      "Fast lane orders bids; each bidder's reply runs in its own parallel lane.",
      "A faixa rápida ordena os lances; a resposta de cada participante segue na sua própria faixa paralela.",
    );
  }
  if (route.lane1 === "shared" && route.lane2 === "per-bidder") {
    return t(
      "Replies split at the end, but alerts still enter the bid-order queue first.",
      "As respostas se dividem no final, mas os alertas ainda entram primeiro na fila de ordem dos lances.",
    );
  }
  if (route.lane1 === "bids" && route.lane2 === "shared") {
    return t(
      "Bid ordering is isolated, then all outgoing replies share one single funnel.",
      "A ordem dos lances fica isolada, mas todas as respostas saem por um único funil.",
    );
  }
  return t(
    "Bids and all outgoing rival alerts share one single-file queue.",
    "Lances e todos os alertas enviados aos rivais dividem a mesma fila única.",
  );
}

function diagnoseFailure(route: RouteConfig, metrics: ModelMetrics): string {
  if (!metrics.orderSafe) {
    return t(
      "Fast, but two bids arrived out of order! Without an ordered lane for bids, the wrong bidder can win.",
      "Rápido, mas dois lances chegaram fora de ordem! Sem uma faixa ordenada para os lances, o participante errado pode ganhar.",
    );
  }
  if (!metrics.replyDelivered) {
    return t(
      "Your bid landed, but no live reply went out. Bidders need instant confirmation while the auction is open.",
      "Seu lance entrou, mas nenhuma resposta saiu na hora. Quem participa precisa de confirmação imediata enquanto o leilão está aberto.",
    );
  }
  if (metrics.routeMs !== null && metrics.routeMs >= SLA_MS) {
    if (route.lane1 === "shared" && route.lane2 === "per-bidder") {
      return t(
        `Still ${formatSec(metrics.routeMs)} (goal: under 2.00s). Splitting replies at the end wasn't enough because alerts still clogged lane 1.`,
        `Ainda ${formatSec(metrics.routeMs)} (meta: abaixo de 2,00s). Dividir as respostas no final não bastou, porque os alertas ainda entupiam a faixa 1.`,
      );
    }
    if (route.lane1 === "bids" && route.lane2 === "shared") {
      return t(
        `Still ${formatSec(metrics.routeMs)} (goal: under 2.00s). Bid order was quick, then your reply got stuck behind ${metrics.alerts} rival alerts in lane 2.`,
        `Ainda ${formatSec(metrics.routeMs)} (meta: abaixo de 2,00s). A ordem dos lances foi rápida, mas sua resposta ficou presa atrás de ${metrics.alerts} alertas de rivais na faixa 2.`,
      );
    }
    return t(
      `Reply took ${formatSec(metrics.routeMs)} (goal: under 2.00s). Rival alerts are still blocking your bid in the same queue.`,
      `A resposta levou ${formatSec(metrics.routeMs)} (meta: abaixo de 2,00s). Os alertas dos rivais ainda bloqueiam seu lance na mesma fila.`,
    );
  }
  if (metrics.rivals < TARGET_RIVALS) {
    const reached =
      metrics.routeMs !== null ? formatSec(metrics.routeMs) : "--";
    return t(
      `Your route hit ${reached}, but ${metrics.rivals} rivals is too light. Raise rivals to ${TARGET_RIVALS}+ and test a bid to verify.`,
      `Sua rota chegou a ${reached}, mas ${metrics.rivals} rivais é pouco. Suba para ${TARGET_RIVALS}+ rivais e teste um lance para confirmar.`,
    );
  }
  return t(
    "Test your route with a bid at 150+ rivals.",
    "Teste sua rota com um lance a partir de 150 rivais.",
  );
}

function getHintText(
  stage: Stage,
  rivals: number,
  route: RouteConfig,
  level: number,
): string {
  if (stage === "break") {
    return level === 0
      ? t(
          "Small crowds hide queue jams. Raise Rival bidders to 150 or more, then send a bid.",
          "Poucos participantes escondem as travas da fila. Suba os participantes rivais para 150 ou mais e envie um lance.",
        )
      : t(
          "Drag the Rival bidders slider to at least 150 and click any Bid button to push the shared queue past 2.0s.",
          "Arraste o controle de participantes rivais até pelo menos 150 e clique em qualquer botão de lance para levar a fila compartilhada além de 2,0s.",
        );
  }
  if (stage === "solved") {
    return t(
      "Mission complete! Try dragging Rival bidders between 20 and 300 or testing other routes to compare them side by side.",
      "Missão cumprida! Arraste os participantes rivais entre 20 e 300 ou teste outras rotas para compará-las lado a lado.",
    );
  }
  if (level >= 1) {
    return t(
      "Two rules must hold together: keep one strict lane solely for bid order, and keep other bidders' outgoing messages out of your reply path.",
      "Duas regras precisam valer juntas: mantenha uma faixa rígida só para a ordem dos lances e tire as mensagens enviadas aos outros participantes do caminho da sua resposta.",
    );
  }
  if (route.lane1 === "parallel") {
    return t(
      "Ask: if two people bid at the same millisecond with no ordering line, how does the auction know who won?",
      "Pense: se duas pessoas dão lance no mesmo milissegundo, sem fila de ordenação, como o leilão sabe quem ganhou?",
    );
  }
  if (route.lane2 === "end") {
    return t(
      "Bidders texting in a live auction expect an immediate confirmation — holding replies leaves them guessing.",
      "Quem dá lance por mensagem num leilão ao vivo espera confirmação imediata — segurar as respostas deixa todo mundo no escuro.",
    );
  }
  if (route.lane1 === "shared" && route.lane2 === "shared") {
    return t(
      "Look at the orange packets ahead of YOU: outgoing alerts to other people are riding the same line as live bids.",
      "Olhe os pacotes laranja à frente de VOCÊ: os alertas enviados a outras pessoas estão na mesma fila dos lances ao vivo.",
    );
  }
  if (route.lane1 === "shared") {
    return t(
      "Lane 2 is separated, yet lane 1 is still crowded. Ask: do outgoing text alerts belong in the bid-order queue at all?",
      "A faixa 2 está separada, mas a faixa 1 continua cheia. Pense: alertas por SMS deveriam estar na fila de ordem dos lances?",
    );
  }
  if (route.lane2 === "shared") {
    return t(
      "Lane 1 is clean now, so check lane 2: why is your confirmation waiting behind every rival's outgoing text?",
      "A faixa 1 está limpa; agora olhe a faixa 2: por que sua confirmação espera atrás da mensagem de cada rival?",
    );
  }
  if (rivals < TARGET_RIVALS) {
    return t(
      "Your route looks ready — push Rival bidders back to 150+ and send a bid to verify under crowd load.",
      "Sua rota parece pronta — suba os participantes rivais de volta para 150+ e envie um lance para testar com a fila cheia.",
    );
  }
  return t(
    "Your two stages are wired — click a Bid button now to test this route against the shared baseline!",
    "As duas etapas estão ligadas — clique num botão de lance para comparar esta rota com a fila compartilhada!",
  );
}

function createComicMarkup(uid: number): string {
  const skyId = `bl-sky-${uid}`;
  const tailId = `bl-tail-${uid}`;
  return /* HTML */ `<svg
    viewBox="0 0 112 152"
    role="img"
    aria-label="${t("Original illustrated comic book cover: Red Comet issue 1, grade 9.8 Mint", "Capa ilustrada original de gibi: Red Comet edição 1, nota 9,8 Mint")}"
  >
    <defs>
      <linearGradient id="${skyId}" x1="0" y1="0" x2="0.2" y2="1">
        <stop offset="0%" stop-color="#141937" />
        <stop offset="55%" stop-color="#251d42" />
        <stop offset="100%" stop-color="#121426" />
      </linearGradient>
      <linearGradient id="${tailId}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#ff9878" stop-opacity="0.1" />
        <stop offset="55%" stop-color="#ff9878" />
        <stop offset="100%" stop-color="#ffd68a" />
      </linearGradient>
    </defs>
    <rect x="0" y="0" width="112" height="152" rx="8" fill="#181e36" />
    <rect
      x="6"
      y="6"
      width="100"
      height="16"
      rx="4"
      fill="#0d1122"
      stroke="#ffffff24"
      stroke-width="1"
    />
    <rect x="9" y="9" width="24" height="10" rx="2.5" fill="#ffd68a" />
    <text
      x="21"
      y="16.4"
      text-anchor="middle"
      font-family="monospace"
      font-size="7"
      font-weight="700"
      fill="#111320"
    >
      ${t("9.8", "9,8")}
    </text>
    <text
      x="68"
      y="16.2"
      text-anchor="middle"
      font-family="monospace"
      font-size="6.2"
      letter-spacing="0.6"
      fill="#d8d6e5"
    >
      ${t("MINT · LOT 01", "MINT · LOTE 01")}
    </text>
    <rect
      x="8"
      y="26"
      width="96"
      height="118"
      rx="4"
      fill="url(#${skyId})"
      stroke="#ffffff2c"
      stroke-width="1"
    />
    <circle cx="24" cy="56" r="1.1" fill="#f6f3ec" opacity="0.7" />
    <circle cx="88" cy="46" r="1.3" fill="#ffd68a" opacity="0.85" />
    <circle cx="94" cy="84" r="1" fill="#9db4ff" opacity="0.8" />
    <circle cx="20" cy="108" r="1.1" fill="#f6f3ec" opacity="0.5" />
    <circle cx="46" cy="64" r="0.9" fill="#6ce8be" opacity="0.8" />
    <rect x="12" y="30" width="18" height="22" rx="2" fill="#f6f3ec" />
    <text
      x="21"
      y="40"
      text-anchor="middle"
      font-family="monospace"
      font-size="7.5"
      font-weight="700"
      fill="#14182b"
    >
      #1
    </text>
    <line x1="14" y1="43" x2="28" y2="43" stroke="#14182b" stroke-width="0.8" />
    <text
      x="21"
      y="49.5"
      text-anchor="middle"
      font-family="monospace"
      font-size="5.6"
      fill="#37283b"
    >
      10¢
    </text>
    <text
      x="67"
      y="40.5"
      text-anchor="middle"
      font-family="sans-serif"
      font-size="9.5"
      font-weight="800"
      letter-spacing="0.6"
      fill="#ff9878"
    >
      RED
    </text>
    <text
      x="67"
      y="51.5"
      text-anchor="middle"
      font-family="sans-serif"
      font-size="10.2"
      font-weight="800"
      letter-spacing="0.7"
      fill="#f6f3ec"
    >
      COMET
    </text>
    <circle cx="77" cy="76" r="13" fill="#9db4ff" opacity="0.22" />
    <circle cx="77" cy="76" r="9.5" fill="#b4afff" />
    <ellipse
      cx="77"
      cy="76"
      rx="17"
      ry="4.4"
      transform="rotate(-18 77 76)"
      fill="none"
      stroke="#ffd68a"
      stroke-width="1.4"
      opacity="0.85"
    />
    <path
      d="M16 116 Q44 96 72 88 Q54 106 24 123 Z"
      fill="url(#${tailId})"
      opacity="0.92"
    />
    <path
      d="M20 118 Q48 100 76 86"
      fill="none"
      stroke="#ffd68a"
      stroke-width="2.2"
      stroke-linecap="round"
    />
    <polygon points="81,82 70,84 74,92" fill="#f6f3ec" />
    <circle cx="74" cy="87" r="2.2" fill="#6ce8be" />
    <path
      d="M8 131 L28 119 L46 127 L67 114 L88 124 L104 118 L104 144 L8 144 Z"
      fill="#0c1020"
    />
    <rect x="8" y="134" width="96" height="10" fill="#0a0d18" opacity="0.85" />
    <text
      x="56"
      y="141"
      text-anchor="middle"
      font-family="monospace"
      font-size="5.4"
      letter-spacing="0.7"
      fill="#b9b9c9"
    >
      ${t("ORIGINAL EDITION", "EDIÇÃO ORIGINAL")}
    </text>
  </svg>`;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

function wireRadioGroup<T extends string>(
  buttons: readonly HTMLButtonElement[],
  onPick: (value: T) => void,
  parseValue: (raw: string | undefined) => T | null,
  signal: AbortSignal,
): void {
  buttons.forEach((btn, idx) => {
    btn.addEventListener(
      "click",
      () => {
        const val = parseValue(btn.dataset.choice);
        if (val !== null) onPick(val);
      },
      { signal },
    );

    btn.addEventListener(
      "keydown",
      (event) => {
        let nextIdx: number | null = null;
        if (event.key === "ArrowRight" || event.key === "ArrowDown") {
          nextIdx = (idx + 1) % buttons.length;
        } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
          nextIdx = (idx - 1 + buttons.length) % buttons.length;
        } else if (event.key === "Home") {
          nextIdx = 0;
        } else if (event.key === "End") {
          nextIdx = buttons.length - 1;
        }
        if (nextIdx === null) return;
        event.preventDefault();
        const target = buttons[nextIdx];
        if (!target) return;
        const val = parseValue(target.dataset.choice);
        if (val !== null) {
          onPick(val);
          target.focus();
        }
      },
      { signal },
    );
  });
}

function parseLane1(raw: string | undefined): Lane1Choice | null {
  if (raw === "shared" || raw === "bids" || raw === "parallel") return raw;
  return null;
}

function parseLane2(raw: string | undefined): Lane2Choice | null {
  if (raw === "shared" || raw === "per-bidder" || raw === "end") return raw;
  return null;
}

export function mountBidLab(host: HTMLElement, signal: AbortSignal): void {
  cleanups.get(host)?.();

  const ac = new AbortController();
  let rafId: number | null = null;
  let disposed = false;

  const stopAnim = (): void => {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  };

  const teardown = (): void => {
    if (disposed) return;
    disposed = true;
    stopAnim();
    ac.abort();
  };

  cleanups.set(host, teardown);

  if (signal.aborted) {
    teardown();
    return;
  }
  signal.addEventListener("abort", teardown, { once: true });

  const uid = ++mountCounter;
  const sliderId = `bl-rivals-${uid}`;

  let stage: Stage = "break";
  let currentBid = START_BID;
  let lastTestedBid = START_BID + 25;
  let hasRunOnce = false;
  let rivals = START_RIVALS;
  let route: RouteConfig = { lane1: "shared", lane2: "shared" };
  let activeRun: RunSnapshot | null = null;
  let runSeq = 0;
  let hintOpen = false;
  let hintLevel = 0;
  let solvedEmitted = false;
  let feedbackKind: "idle" | "warn" | "good" = "idle";
  let feedbackMsg = t(
    "No bid sent yet. Crank up rivals and place a bid to watch the shared queue respond.",
    "Nenhum lance enviado ainda. Aumente os rivais e dê um lance para ver a fila compartilhada reagir.",
  );
  let lastChecks: readonly CheckBadge[] = [
    { label: CHECK_RIVALS, status: "idle" },
    { label: CHECK_JAM, status: "idle" },
  ];
  let leaderState: "opening" | "lead" | "conflict" = "opening";

  const root = el("section", "bl");
  root.setAttribute(
    "aria-label",
    t(
      "Interactive text-bid queue mission",
      "Missão interativa da fila de lances por mensagem",
    ),
  );

  const head = el("div", "bl__head");
  const kicker = el("span", "bl__kicker");
  const modelPill = el("span", "bl__pill");
  modelPill.textContent = t(
    "Didactic model · local",
    "Modelo didático · local",
  );
  head.append(kicker, modelPill);

  const brief = el("p", "bl__brief");

  // Lot card
  const lot = el("div", "bl__lot");
  const comicWrap = el("div", "bl__comic");
  comicWrap.innerHTML = createComicMarkup(uid);

  const panel = el("div", "bl__panel");
  const lotTop = el("div", "bl__lot-top");
  const titleBlock = el("div", "bl__title-block");
  const titleEl = el("h4", "bl__title");
  titleEl.textContent = "Red Comet #1";
  const subtitleEl = el("p", "bl__subtitle");
  subtitleEl.textContent = t(
    "9.8 Mint · Text-to-bid",
    "9,8 Mint · Lance por mensagem",
  );
  titleBlock.append(titleEl, subtitleEl);

  const priceBlock = el("div", "bl__price-block");
  const priceEl = el("p", "bl__price");
  const leaderEl = el("p", "bl__leader");
  priceBlock.append(priceEl, leaderEl);
  lotTop.append(titleBlock, priceBlock);

  const bidsRow = el("div", "bl__bids");
  const bidButtons: { delta: number; btn: HTMLButtonElement }[] = [
    25, 50, 100,
  ].map((delta, idx) => {
    const btn = el(
      "button",
      idx === 0 ? "bl__btn bl__btn--primary" : "bl__btn",
    );
    btn.type = "button";
    btn.dataset.delta = String(delta);
    bidsRow.append(btn);
    return { delta, btn };
  });

  const crowdWrap = el("div", "bl__crowd");
  const crowdHead = el("div", "bl__crowd-head");
  const crowdLabel = el("label", "bl__crowd-label");
  crowdLabel.htmlFor = sliderId;
  crowdLabel.textContent = t("Rival bidders", "Participantes rivais");
  const crowdVal = el("span", "bl__crowd-val");
  crowdHead.append(crowdLabel, crowdVal);

  const range = el("input", "bl__range");
  range.type = "range";
  range.id = sliderId;
  range.min = String(MIN_RIVALS);
  range.max = String(MAX_RIVALS);
  range.step = "10";
  range.value = String(rivals);
  crowdWrap.append(crowdHead, range);

  panel.append(lotTop, bidsRow, crowdWrap);
  lot.append(comicWrap, panel);

  // Route Builder (Stage 2)
  const builder = el("div", "bl__builder");
  const builderHead = el("div", "bl__builder-head");
  const builderTitle = el("span", "bl__builder-title");
  builderTitle.textContent = t(
    "Wire your queue route",
    "Monte a rota da sua fila",
  );
  const builderHint = el("span", "bl__builder-hint");
  builderHint.textContent = t(
    "Pick both stages, then bid to test",
    "Escolha as duas etapas e dê um lance para testar",
  );
  builderHead.append(builderTitle, builderHint);

  const decisionsGrid = el("div", "bl__decisions");

  const makeDecisionGroup = <T extends string>(
    labelText: string,
    groupName: string,
    specs: readonly ChoiceSpec<T>[],
  ): { wrap: HTMLElement; buttons: HTMLButtonElement[] } => {
    const wrap = el("div", "bl__decision");
    const label = el("span", "bl__decision-label");
    label.id = `bl-grp-${groupName}-${uid}`;
    label.textContent = labelText;

    const strip = el("div", "bl__choices");
    strip.setAttribute("role", "radiogroup");
    strip.setAttribute("aria-labelledby", label.id);

    const buttons = specs.map((spec) => {
      const b = el("button", "bl__choice");
      b.type = "button";
      b.setAttribute("role", "radio");
      b.dataset.choice = spec.value;
      b.textContent = spec.label;
      strip.append(b);
      return b;
    });

    wrap.append(label, strip);
    return { wrap, buttons };
  };

  const lane1Group = makeDecisionGroup(
    t("1. Bid-order lane", "1. Faixa de ordem dos lances"),
    "lane1",
    LANE1_CHOICES,
  );
  const lane2Group = makeDecisionGroup(
    t("2. Outbound replies", "2. Respostas enviadas"),
    "lane2",
    LANE2_CHOICES,
  );
  decisionsGrid.append(lane1Group.wrap, lane2Group.wrap);
  builder.append(builderHead, decisionsGrid);

  // Queue visualizer helper
  interface ArchCardRefs {
    readonly card: HTMLElement;
    readonly name: HTMLElement;
    readonly tag: HTMLElement;
    readonly clock: HTMLElement;
    readonly desc: HTMLElement;
    readonly fill: HTMLElement;
    readonly trackNote: HTMLElement;
    readonly packets: HTMLElement;
    readonly you: HTMLElement;
    readonly endNode: HTMLElement;
    readonly fanout: HTMLElement;
    readonly fanoutLabel: HTMLElement;
    readonly fanoutBars: readonly HTMLElement[];
    readonly meta: HTMLElement;
  }

  const buildArchCard = (
    archKey: "shared" | "custom",
    nameText: string,
    tagText: string,
    tagTone: "warm" | "cool" | "mint",
    withFanout: boolean,
  ): ArchCardRefs => {
    const card = el("div", "bl__arch");
    card.dataset.arch = archKey;

    const top = el("div", "bl__arch-top");
    const idWrap = el("div", "bl__arch-id");
    const name = el("span", "bl__arch-name");
    name.textContent = nameText;
    const tag = el("span", `bl__tag bl__tag--${tagTone}`);
    tag.textContent = tagText;
    idWrap.append(name, tag);

    const clock = el("span", "bl__clock");
    top.append(idWrap, clock);

    const desc = el("p", "bl__arch-desc");

    const railRow = el("div", "bl__rail-row");
    const startNode = el("span", "bl__node");
    startNode.textContent = t("Text", "Mensagem");

    const track = el("div", "bl__track");
    const fill = el("div", "bl__track-fill");
    const trackNote = el("span", "bl__track-note");
    const packets = el("div", "bl__packets");
    const you = el("span", "bl__you");
    you.textContent = t("YOU", "VOCÊ");
    track.append(fill, trackNote, packets, you);

    const endNode = el("span", "bl__node bl__node--end");
    endNode.textContent = t("Reply", "Resposta");
    railRow.append(startNode, track, endNode);

    const fanout = el("div", "bl__fanout");
    fanout.hidden = !withFanout;
    const fanoutLabel = el("span", "bl__fanout-label");
    const fanoutLanes = el("div", "bl__fanout-lanes");
    const fanoutBars: HTMLElement[] = [];
    for (let i = 0; i < 3; i += 1) {
      const lane = el("div", "bl__fanout-lane");
      const bar = el("div", "bl__fanout-bar");
      lane.append(bar);
      fanoutLanes.append(lane);
      fanoutBars.push(bar);
    }
    fanout.append(fanoutLabel, fanoutLanes);

    const meta = el("p", "bl__arch-meta");
    card.append(top, desc, railRow, fanout, meta);
    return {
      card,
      name,
      tag,
      clock,
      desc,
      fill,
      trackNote,
      packets,
      you,
      endNode,
      fanout,
      fanoutLabel,
      fanoutBars,
      meta,
    };
  };

  const compareWrap = el("div", "bl__compare");
  const compareHead = el("div", "bl__compare-head");
  const compareTitle = el("span", "bl__compare-title");
  const legend = el("div", "bl__legend");
  legend.innerHTML =
    '<span class="bl__legend-item"><span class="bl__swatch bl__swatch--you"></span>' +
    t("You", "Você") +
    '</span><span class="bl__legend-item"><span class="bl__swatch bl__swatch--alert"></span>' +
    t("Rival alert", "Alerta de rival") +
    '</span><span class="bl__legend-item"><span class="bl__swatch bl__swatch--bid"></span>' +
    t("Rival bid", "Lance de rival") +
    "</span>";
  compareHead.append(compareTitle, legend);

  const sharedCard = buildArchCard(
    "shared",
    t("Shared FIFO group", "Grupo FIFO compartilhado"),
    t("Legacy", "Legado"),
    "warm",
    false,
  );
  const customCard = buildArchCard(
    "custom",
    t("Your route", "Sua rota"),
    t("Custom", "Personalizada"),
    "cool",
    true,
  );
  compareWrap.append(compareHead, sharedCard.card, customCard.card);

  // Feedback & checks
  const feedbackBox = el("div", "bl__feedback");
  feedbackBox.setAttribute("aria-live", "polite");
  const checksRow = el("div", "bl__checks");
  const feedbackMsgEl = el("p", "bl__msg");
  const hintBox = el("p", "bl__hint");
  hintBox.hidden = true;
  feedbackBox.append(checksRow, feedbackMsgEl, hintBox);

  // Footer
  const foot = el("div", "bl__foot");
  const controls = el("div", "bl__controls");
  const actions = el("div", "bl__actions");

  const hintBtn = el("button", "bl__btn bl__btn--ghost");
  hintBtn.type = "button";
  hintBtn.textContent = t("Hint", "Dica");
  hintBtn.setAttribute("aria-expanded", "false");

  const replayBtn = el("button", "bl__btn");
  replayBtn.type = "button";
  replayBtn.textContent = t("Replay", "Repetir");

  const resetBtn = el("button", "bl__btn bl__btn--ghost");
  resetBtn.type = "button";
  resetBtn.textContent = t("Reset", "Reiniciar");

  actions.append(hintBtn, replayBtn, resetBtn);
  const verdictEl = el("span", "bl__verdict");
  controls.append(actions, verdictEl);

  const disclaimer = el("p", "bl__disclaimer");
  disclaimer.textContent = t(
    "Didactic model computed locally from queue depth (no network). Real AWS 1,000-invitee staging metrics are in “Under the hood” above.",
    "Modelo didático calculado localmente a partir do tamanho da fila (sem rede). As métricas reais de staging na AWS com 1.000 convidados estão em “Por dentro”, acima.",
  );

  foot.append(controls, disclaimer);
  root.append(head, brief, lot, builder, compareWrap, feedbackBox, foot);
  host.replaceChildren(root);

  function renderPackets(
    container: HTMLElement,
    count: number,
    kind: "alert" | "bid",
    progress: number,
  ): void {
    const visibleTotal = Math.min(12, Math.max(1, count));
    const remaining = Math.max(0, Math.ceil((1 - progress) * visibleTotal));
    const nodes: HTMLElement[] = [];
    const youPos = 10 + progress * 78;
    const spanStart = Math.min(86, youPos + 11);
    const spanEnd = 94;
    for (let i = 0; i < remaining; i += 1) {
      const pkt = el(
        "span",
        kind === "alert" ? "bl__pkt bl__pkt--alert" : "bl__pkt bl__pkt--bid",
      );
      const frac = remaining === 1 ? 0.5 : i / (remaining - 1);
      const leftPct = spanStart + frac * Math.max(2, spanEnd - spanStart);
      pkt.style.left = `min(calc(100% - 10px), max(calc(max(20px, ${youPos.toFixed(1)}%) + 22px), ${leftPct.toFixed(1)}%))`;
      nodes.push(pkt);
    }
    container.replaceChildren(...nodes);
  }

  function renderQueueVisuals(sharedP: number, routeP: number): void {
    const previewMetrics = computeModel(rivals, route);
    const m = activeRun ? activeRun.metrics : previewMetrics;
    const activeRoute = activeRun ? activeRun.route : route;
    const running =
      activeRun !== null && (!activeRun.sharedDone || !activeRun.routeDone);

    // 1. Shared FIFO card (always visible)
    sharedCard.desc.textContent = t(
      "One single-file line for bids and every rival's outgoing text alert.",
      "Uma única fila para os lances e para cada alerta de SMS enviado aos rivais.",
    );
    const sharedClamped = Math.max(0, Math.min(1, sharedP));
    const sharedYouLeft = 10 + sharedClamped * 78;
    sharedCard.you.style.left = `max(20px, ${sharedYouLeft.toFixed(1)}%)`;
    sharedCard.you.dataset.tone = "mint";
    sharedCard.fill.style.width = `${(sharedClamped * 100).toFixed(1)}%`;
    renderPackets(
      sharedCard.packets,
      Math.min(12, Math.max(3, Math.round(m.alerts / 15))),
      "alert",
      sharedClamped,
    );

    if (!activeRun) {
      sharedCard.card.dataset.state = "idle";
      sharedCard.clock.textContent = `~${formatSec(m.sharedMs)}`;
      sharedCard.clock.dataset.tone = m.sharedMs > SLA_MS ? "warm" : "";
      sharedCard.endNode.textContent = t("Reply", "Resposta");
      sharedCard.endNode.dataset.arrived = "";
      sharedCard.trackNote.textContent = "";
      const bidWord =
        m.rivalBids === 1 ? t("bid", "lance") : t("bids", "lances");
      sharedCard.meta.textContent = t(
        `${m.alerts} rival alerts + ${m.rivalBids} ${bidWord} share 1 FIFO lane`,
        `${m.alerts} alertas de rivais + ${m.rivalBids} ${bidWord} dividem 1 fila FIFO`,
      );
    } else if (!activeRun.sharedDone) {
      const elapsedSim = m.sharedMs * sharedClamped;
      const ahead = Math.max(1, Math.ceil((1 - sharedClamped) * m.alerts));
      sharedCard.card.dataset.state = "idle";
      sharedCard.clock.textContent = formatSec(elapsedSim);
      sharedCard.clock.dataset.tone = "warm";
      sharedCard.endNode.textContent = t("Waiting", "Esperando");
      sharedCard.endNode.dataset.arrived = "";
      sharedCard.trackNote.textContent = "";
      sharedCard.meta.textContent = t(
        `Stuck behind ${ahead} rival alerts in shared FIFO…`,
        `Travado atrás de ${ahead} alertas de rivais na FIFO compartilhada…`,
      );
    } else {
      sharedCard.card.dataset.state = m.sharedMs > SLA_MS ? "warn" : "idle";
      sharedCard.clock.textContent = formatSec(m.sharedMs);
      sharedCard.clock.dataset.tone = m.sharedMs > SLA_MS ? "warm" : "";
      sharedCard.endNode.textContent = t("Arrived", "Chegou");
      sharedCard.endNode.dataset.arrived = "warm";
      sharedCard.trackNote.textContent = t(
        `${m.alerts} alerts drained ahead`,
        `${m.alerts} alertas escoados à frente`,
      );
      sharedCard.meta.textContent = t(
        `Waited behind ${m.alerts} rival alerts · ${formatSec(m.sharedMs)}`,
        `Esperou atrás de ${m.alerts} alertas de rivais · ${formatSec(m.sharedMs)}`,
      );
    }

    // 2. Your route card (Stage 2 & Solved)
    customCard.card.hidden = stage === "break";
    if (stage === "break") return;

    const routeMatchesCurrent =
      activeRun !== null &&
      activeRun.stageAtStart !== "break" &&
      activeRun.route.lane1 === route.lane1 &&
      activeRun.route.lane2 === route.lane2 &&
      activeRun.metrics.rivals === rivals;

    customCard.name.textContent = t(
      `Your route: ${describeRouteTitle(route)}`,
      `Sua rota: ${describeRouteTitle(route)}`,
    );
    customCard.desc.textContent = describeRouteBlurb(route);

    const routeClamped = routeMatchesCurrent
      ? Math.max(0, Math.min(1, routeP))
      : 0;
    const isExpress = route.lane1 === "bids" && route.lane2 === "per-bidder";
    const isSplitFanout = route.lane2 === "per-bidder";

    customCard.fanout.hidden = !isSplitFanout;
    if (isSplitFanout) {
      customCard.fanoutLabel.textContent = t(
        `Parallel rival replies (×${rivals})`,
        `Respostas paralelas aos rivais (×${rivals})`,
      );
      const fanPct = routeMatchesCurrent
        ? Math.min(100, Math.round(routeClamped * 100))
        : 0;
      customCard.fanoutBars.forEach((bar, i) => {
        const offset = Math.max(0, Math.min(100, fanPct - i * 8));
        bar.style.width = `${routeMatchesCurrent && activeRun?.routeDone ? 100 : offset}%`;
      });
    }

    if (!routeMatchesCurrent || !activeRun) {
      customCard.card.dataset.state = "idle";
      customCard.tag.className = "bl__tag bl__tag--cool";
      customCard.tag.textContent = t("Untested", "Não testada");
      customCard.clock.textContent = t("Test bid", "Teste um lance");
      customCard.clock.dataset.tone = "";
      customCard.you.style.left = "max(20px, 10%)";
      customCard.you.dataset.tone = isExpress ? "mint" : "warm";
      customCard.fill.style.width = "0%";
      customCard.trackNote.textContent = "";
      customCard.endNode.textContent =
        route.lane2 === "end" ? t("Held", "Retida") : t("Reply", "Resposta");
      customCard.endNode.dataset.arrived = "";
      const previewCount =
        route.lane1 === "shared" || route.lane2 === "shared"
          ? Math.min(12, Math.max(3, Math.round(rivals / 15)))
          : Math.min(5, previewMetrics.rivalBids);
      renderPackets(
        customCard.packets,
        previewCount,
        route.lane1 === "shared" || route.lane2 === "shared" ? "alert" : "bid",
        0,
      );
      customCard.meta.textContent = t(
        "Pick both stages above, then send a bid or press Replay to test.",
        "Escolha as duas etapas acima e envie um lance ou aperte Repetir para testar.",
      );
      return;
    }

    const done = activeRun.routeDone;
    const heldPos =
      activeRoute.lane2 === "end" ? Math.min(0.52, routeClamped) : routeClamped;
    const youLeft = 10 + heldPos * 78;
    customCard.you.style.left = `max(20px, ${youLeft.toFixed(1)}%)`;
    customCard.fill.style.width = `${(heldPos * 100).toFixed(1)}%`;

    const congested =
      activeRoute.lane1 === "shared" || activeRoute.lane2 === "shared";
    renderPackets(
      customCard.packets,
      congested
        ? Math.min(12, Math.max(3, Math.round(m.alerts / 15)))
        : Math.min(5, m.rivalBids),
      congested ? "alert" : "bid",
      routeClamped,
    );

    if (!done) {
      customCard.card.dataset.state = "idle";
      customCard.tag.className = "bl__tag bl__tag--cool";
      customCard.tag.textContent = running
        ? t("Testing", "Testando")
        : t("Ready", "Pronta");
      customCard.clock.textContent =
        m.routeMs !== null
          ? formatSec(m.routeMs * routeClamped)
          : t("Held", "Retida");
      customCard.clock.dataset.tone = isExpress ? "mint" : "warm";
      customCard.you.dataset.tone = isExpress ? "mint" : "warm";
      customCard.trackNote.textContent = "";
      customCard.endNode.textContent =
        activeRoute.lane2 === "end"
          ? t("Held", "Retida")
          : t("Reply", "Resposta");
      customCard.endNode.dataset.arrived = "";
      customCard.meta.textContent = t(
        "Running same bid and rival burst…",
        "Rodando o mesmo lance e a mesma rajada de rivais…",
      );
      return;
    }

    const passed =
      m.orderSafe &&
      m.replyDelivered &&
      m.routeMs !== null &&
      m.routeMs < SLA_MS;

    if (!m.orderSafe) {
      customCard.card.dataset.state = "warn";
      customCard.tag.className = "bl__tag bl__tag--warm";
      customCard.tag.textContent = t("Conflict", "Conflito");
      customCard.clock.textContent =
        m.routeMs !== null ? formatSec(m.routeMs) : t("Conflict", "Conflito");
      customCard.clock.dataset.tone = "warm";
      customCard.you.dataset.tone = "warm";
      customCard.trackNote.textContent = t(
        "⚠ Bid order race",
        "⚠ Corrida na ordem dos lances",
      );
      customCard.endNode.textContent = t("Out of order", "Fora de ordem");
      customCard.endNode.dataset.arrived = "warm";
      customCard.meta.textContent = t(
        "Order conflict: parallel bids overwrote each other without a bid-order lane.",
        "Conflito de ordem: lances em paralelo se sobrescreveram sem uma faixa de ordem dos lances.",
      );
    } else if (!m.replyDelivered) {
      customCard.card.dataset.state = "warn";
      customCard.tag.className = "bl__tag bl__tag--warm";
      customCard.tag.textContent = t("No live reply", "Sem resposta ao vivo");
      customCard.clock.textContent = t("Held", "Retida");
      customCard.clock.dataset.tone = "warm";
      customCard.you.dataset.tone = "warm";
      customCard.trackNote.textContent = t(
        "Paused at reply gate",
        "Parada na porta de resposta",
      );
      customCard.endNode.textContent = t("Locked", "Bloqueada");
      customCard.endNode.dataset.arrived = "warm";
      customCard.meta.textContent = t(
        "Reply held until auction close — bidder received no live confirmation.",
        "Resposta retida até o fim do leilão — o participante não recebeu confirmação ao vivo.",
      );
    } else if (passed && m.routeMs !== null) {
      customCard.card.dataset.state = "good";
      customCard.tag.className = "bl__tag bl__tag--mint";
      customCard.tag.textContent = t("Express", "Expressa");
      customCard.clock.textContent = formatSec(m.routeMs);
      customCard.clock.dataset.tone = "mint";
      customCard.you.dataset.tone = "mint";
      const bidWord =
        m.rivalBids === 1 ? t("bid", "lance") : t("bids", "lances");
      customCard.trackNote.textContent = t(
        `${m.rivalBids} ${bidWord} · express`,
        `${m.rivalBids} ${bidWord} · expresso`,
      );
      customCard.endNode.textContent = t("✓ Lead", "✓ Na frente");
      customCard.endNode.dataset.arrived = "mint";
      const ratio =
        m.speedup !== null
          ? t(
              `${formatNum(m.speedup, 1)}× faster`,
              `${formatNum(m.speedup, 1)}× mais rápido`,
            )
          : "";
      customCard.meta.textContent = t(
        `Only ${m.rivalBids} concurrent ${bidWord} ahead · ${formatSec(m.routeMs)} (${ratio})`,
        `Só ${m.rivalBids} ${bidWord} à frente, ao mesmo tempo · ${formatSec(m.routeMs)} (${ratio})`,
      );
    } else if (m.routeMs !== null) {
      customCard.card.dataset.state = "warn";
      customCard.tag.className = "bl__tag bl__tag--warm";
      customCard.tag.textContent = t("Jammed", "Travada");
      customCard.clock.textContent = formatSec(m.routeMs);
      customCard.clock.dataset.tone = "warm";
      customCard.you.dataset.tone = "warm";
      customCard.trackNote.textContent = t(
        `${m.alerts} alerts blocked lane`,
        `${m.alerts} alertas bloquearam a faixa`,
      );
      customCard.endNode.textContent = t("Late", "Atrasada");
      customCard.endNode.dataset.arrived = "warm";
      customCard.meta.textContent = t(
        `Blocked behind ${m.alerts} rival alerts · ${formatSec(m.routeMs)} (> 2.00s goal)`,
        `Bloqueada atrás de ${m.alerts} alertas de rivais · ${formatSec(m.routeMs)} (acima da meta de 2,00s)`,
      );
    }
  }

  function renderUI(): void {
    const running =
      activeRun !== null && (!activeRun.sharedDone || !activeRun.routeDone);

    root.dataset.tone =
      stage === "solved"
        ? "solved"
        : running
          ? "running"
          : feedbackKind === "warn"
            ? "warn"
            : "idle";

    if (stage === "break") {
      kicker.textContent = t(
        "Stage 1 of 2 · Break the shared queue",
        "Etapa 1 de 2 · Quebre a fila compartilhada",
      );
      brief.textContent = t(
        `Raise rival bidders to ${TARGET_RIVALS}+ and send a bid to jam the legacy shared queue past 2.0s.`,
        `Suba os participantes rivais para ${TARGET_RIVALS}+ e envie um lance para travar a fila compartilhada antiga além de 2,0s.`,
      );
    } else if (stage === "route") {
      kicker.textContent = t(
        "Stage 2 of 2 · Build a faster route",
        "Etapa 2 de 2 · Monte uma rota mais rápida",
      );
      brief.textContent = t(
        `Wire both stages below, then send a bid at ${TARGET_RIVALS}+ rivals: keep bid order fair and reply under 2.0s.`,
        `Ligue as duas etapas abaixo e envie um lance com ${TARGET_RIVALS}+ rivais: mantenha a ordem dos lances justa e a resposta abaixo de 2,0s.`,
      );
    } else {
      kicker.textContent = t(
        "Solved · Compare under any load",
        "Resolvido · Compare com qualquer carga",
      );
      brief.textContent = t(
        "Your split route beat the crowd. Keep bidding, adjust rivals, or test other routes to compare.",
        "Sua rota dividida venceu a multidão. Continue dando lances, ajuste os rivais ou teste outras rotas para comparar.",
      );
    }

    comicWrap.dataset.state =
      leaderState === "lead"
        ? "lead"
        : leaderState === "conflict"
          ? "conflict"
          : "idle";
    priceEl.textContent = formatMoney(currentBid);
    priceEl.dataset.tone =
      leaderState === "lead"
        ? "mint"
        : leaderState === "conflict"
          ? "warm"
          : "";
    leaderEl.textContent =
      leaderState === "lead"
        ? t("You lead", "Você lidera")
        : leaderState === "conflict"
          ? t("Order conflict!", "Conflito de ordem!")
          : t("Opening bid", "Lance inicial");
    leaderEl.dataset.tone =
      leaderState === "lead"
        ? "mint"
        : leaderState === "conflict"
          ? "warm"
          : "";

    const atCap = currentBid >= MAX_BID;
    bidButtons.forEach(({ delta, btn }, idx) => {
      const next = Math.min(MAX_BID, currentBid + delta);
      btn.textContent =
        idx === 0
          ? t(`Bid ${formatMoney(next)}`, `Lance ${formatMoney(next)}`)
          : `+$${delta}`;
      btn.setAttribute(
        "aria-label",
        t(
          `Send text bid of ${formatMoney(next)} (+$${delta})`,
          `Enviar lance por mensagem de ${formatMoney(next)} (+$${delta})`,
        ),
      );
      btn.disabled = atCap;
    });

    range.value = String(rivals);
    range.setAttribute(
      "aria-valuetext",
      t(`${rivals} rival bidders`, `${rivals} participantes rivais`),
    );
    crowdVal.textContent =
      rivals >= TARGET_RIVALS
        ? t(`${rivals} rivals · ready`, `${rivals} rivais · pronto`)
        : t(
            `${rivals} rivals (need ${TARGET_RIVALS}+)`,
            `${rivals} rivais (precisa de ${TARGET_RIVALS}+)`,
          );
    crowdVal.dataset.ready = String(rivals >= TARGET_RIVALS);

    builder.hidden = stage === "break";
    lane1Group.buttons.forEach((b) => {
      const on = b.dataset.choice === route.lane1;
      b.setAttribute("aria-checked", String(on));
      b.tabIndex = on ? 0 : -1;
    });
    lane2Group.buttons.forEach((b) => {
      const on = b.dataset.choice === route.lane2;
      b.setAttribute("aria-checked", String(on));
      b.tabIndex = on ? 0 : -1;
    });

    compareTitle.textContent =
      stage === "break"
        ? t("Legacy queue under current load", "Fila antiga com a carga atual")
        : t(
            `Same bid · Same ${rivals} rivals · Side-by-side`,
            `Mesmo lance · Mesmos ${rivals} rivais · Lado a lado`,
          );

    feedbackBox.dataset.kind = feedbackKind;
    checksRow.replaceChildren(
      ...lastChecks.map((chk) => {
        const pill = el("span", "bl__check");
        pill.dataset.ok = chk.status;
        const prefix =
          chk.status === "pass" ? "✓ " : chk.status === "fail" ? "✕ " : "○ ";
        pill.textContent = `${prefix}${chk.label}`;
        return pill;
      }),
    );
    feedbackMsgEl.textContent = feedbackMsg;

    hintBtn.setAttribute("aria-expanded", String(hintOpen));
    hintBtn.textContent = hintOpen
      ? t("Next hint", "Próxima dica")
      : t("Hint", "Dica");
    hintBox.hidden = !hintOpen;
    if (hintOpen) {
      const hintText = getHintText(stage, rivals, route, hintLevel);
      hintBox.textContent = t(`Hint: ${hintText}`, `Dica: ${hintText}`);
    }

    replayBtn.disabled = !hasRunOnce;
    if (
      activeRun &&
      activeRun.routeDone &&
      activeRun.metrics.orderSafe &&
      activeRun.metrics.replyDelivered &&
      activeRun.metrics.routeMs !== null &&
      activeRun.metrics.speedup !== null &&
      activeRun.metrics.speedup > 1.5
    ) {
      const savedSec = formatNum(
        (activeRun.metrics.sharedMs - activeRun.metrics.routeMs) / 1000,
        1,
      );
      const speedupText = formatNum(activeRun.metrics.speedup, 1);
      verdictEl.textContent = t(
        `${speedupText}× faster · saved ${savedSec}s`,
        `${speedupText}× mais rápido · economizou ${savedSec}s`,
      );
    } else {
      verdictEl.textContent = "";
    }
  }

  function evaluateRun(snap: RunSnapshot): void {
    const m = snap.metrics;
    if (snap.stageAtStart === "break") {
      const crowdOk = m.rivals >= TARGET_RIVALS;
      const jamOk = m.sharedMs > SLA_MS;
      lastChecks = [
        { label: CHECK_RIVALS, status: crowdOk ? "pass" : "fail" },
        { label: CHECK_JAM, status: jamOk ? "pass" : "fail" },
      ];
      if (crowdOk && jamOk) {
        currentBid = snap.bidAmount;
        leaderState = "lead";
        stage = "route";
        hintOpen = false;
        hintLevel = 0;
        feedbackKind = "good";
        feedbackMsg = t(
          `Jam caught! Your ${formatMoney(snap.bidAmount)} reply waited ${formatSec(m.sharedMs)} behind ${m.alerts} rival alerts. Now wire a faster route above and send a bid to test it.`,
          `Travou! A resposta ao seu lance de ${formatMoney(snap.bidAmount)} esperou ${formatSec(m.sharedMs)} atrás de ${m.alerts} alertas de rivais. Agora monte uma rota mais rápida acima e envie um lance para testá-la.`,
        );
        lastChecks = [
          { label: CHECK_REPLY, status: "idle" },
          { label: CHECK_ORDER, status: "idle" },
          { label: CHECK_RIVALS, status: "pass" },
        ];
      } else {
        currentBid = snap.bidAmount;
        leaderState = "lead";
        feedbackKind = "warn";
        feedbackMsg = !jamOk
          ? t(
              `At ${m.rivals} rivals, the shared queue finished in ${formatSec(m.sharedMs)}. Raise rivals to ${TARGET_RIVALS}+ and bid again to jam it.`,
              `Com ${m.rivals} rivais, a fila compartilhada terminou em ${formatSec(m.sharedMs)}. Suba para ${TARGET_RIVALS}+ rivais e dê outro lance para travá-la.`,
            )
          : t(
              `Shared queue slowed to ${formatSec(m.sharedMs)}, but test load was only ${m.rivals} rivals. Push rivals to ${TARGET_RIVALS}+ and bid again.`,
              `A fila compartilhada desacelerou para ${formatSec(m.sharedMs)}, mas o teste teve só ${m.rivals} rivais. Suba para ${TARGET_RIVALS}+ rivais e dê outro lance.`,
            );
      }
      return;
    }

    const fastOk = m.replyDelivered && m.routeMs !== null && m.routeMs < SLA_MS;
    const orderOk = m.orderSafe;
    const crowdOk = m.rivals >= TARGET_RIVALS;
    lastChecks = [
      { label: CHECK_REPLY, status: fastOk ? "pass" : "fail" },
      { label: CHECK_ORDER, status: orderOk ? "pass" : "fail" },
      { label: CHECK_RIVALS, status: crowdOk ? "pass" : "fail" },
    ];

    if (!orderOk) {
      leaderState = "conflict";
    } else {
      currentBid = snap.bidAmount;
      leaderState = "lead";
    }

    if (fastOk && orderOk && crowdOk && m.routeMs !== null) {
      stage = "solved";
      hintOpen = false;
      feedbackKind = "good";
      feedbackMsg = t(
        `Solved! Your route delivered a live reply in ${formatSec(m.routeMs)} under ${m.rivals} rivals (vs ${formatSec(m.sharedMs)} on shared FIFO) with fair bid order.`,
        `Resolvido! Sua rota entregou uma resposta ao vivo em ${formatSec(m.routeMs)} com ${m.rivals} rivais (contra ${formatSec(m.sharedMs)} na FIFO compartilhada), com a ordem dos lances justa.`,
      );
      if (!solvedEmitted) {
        solvedEmitted = true;
        host.dispatchEvent(new Event("solved", { bubbles: true }));
      }
      return;
    }

    feedbackKind = "warn";
    feedbackMsg = diagnoseFailure(snap.route, m);
  }

  function startTestRun(bidAmount: number): void {
    stopAnim();
    hasRunOnce = true;
    lastTestedBid = bidAmount;

    const testRoute: RouteConfig =
      stage === "break"
        ? { lane1: "shared", lane2: "shared" }
        : { lane1: route.lane1, lane2: route.lane2 };
    const metrics = computeModel(rivals, testRoute);

    // Wall-clock durations scaled so the contrast feels immediate without dragging
    const sharedWall = Math.min(2200, Math.max(700, 550 + rivals * 5.5));
    const routeWall =
      metrics.routeMs === null
        ? 420
        : !metrics.orderSafe
          ? 420
          : Math.min(
              sharedWall,
              Math.max(
                260,
                Math.round((metrics.routeMs / metrics.sharedMs) * sharedWall),
              ),
            );

    const instant = prefersReducedMotion();
    const myRunId = ++runSeq;
    const baseSnap: RunSnapshot = {
      id: myRunId,
      bidAmount,
      stageAtStart: stage,
      route: testRoute,
      metrics,
      startedAt: performance.now(),
      sharedDurationWallMs: sharedWall,
      routeDurationWallMs: routeWall,
      sharedDone: instant,
      routeDone: instant,
      evaluated: instant,
    };
    activeRun = baseSnap;

    if (instant) {
      evaluateRun(baseSnap);
      renderUI();
      renderQueueVisuals(1, 1);
      return;
    }

    feedbackKind = "idle";
    feedbackMsg =
      stage === "break"
        ? t(
            `Texted ${formatMoney(bidAmount)} into ${rivals} rivals — watching shared FIFO…`,
            `Lance de ${formatMoney(bidAmount)} enviado com ${rivals} rivais — acompanhando a FIFO compartilhada…`,
          )
        : t(
            `Texted ${formatMoney(bidAmount)} into ${rivals} rivals — racing both queue designs…`,
            `Lance de ${formatMoney(bidAmount)} enviado com ${rivals} rivais — colocando as duas filas para correr…`,
          );
    renderUI();
    renderQueueVisuals(0, 0);

    const tick = (now: number): void => {
      if (disposed || !host.isConnected || activeRun?.id !== myRunId) return;
      const prev = activeRun;
      const elapsed = now - prev.startedAt;
      const sharedP = Math.min(1, elapsed / prev.sharedDurationWallMs);
      const routeP = Math.min(1, elapsed / prev.routeDurationWallMs);

      const nextSharedDone = sharedP >= 1;
      const nextRouteDone = routeP >= 1;

      const readyToEvaluate =
        prev.stageAtStart === "break" ? nextSharedDone : nextRouteDone;
      const shouldEvaluate = readyToEvaluate && !prev.evaluated;

      const updated: RunSnapshot = {
        ...prev,
        sharedDone: nextSharedDone,
        routeDone: nextRouteDone,
        evaluated: prev.evaluated || shouldEvaluate,
      };
      activeRun = updated;

      if (shouldEvaluate) {
        evaluateRun(updated);
        renderUI();
      } else if (nextSharedDone && nextRouteDone) {
        renderUI();
      }

      renderQueueVisuals(sharedP, routeP);

      if (!nextSharedDone || !nextRouteDone) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    };

    rafId = window.requestAnimationFrame(tick);
  }

  function setRouteChoice(next: RouteConfig): void {
    stopAnim();
    route = next;
    hintOpen = false;
    hintLevel = 0;
    if (stage !== "break") {
      feedbackKind = "idle";
      feedbackMsg = t(
        `Route wired (${describeRouteTitle(route)}). Send a bid or press Replay to test it under ${rivals} rivals.`,
        `Rota montada (${describeRouteTitle(route)}). Envie um lance ou aperte Repetir para testá-la com ${rivals} rivais.`,
      );
    }
    renderUI();
    renderQueueVisuals(activeRun?.sharedDone ? 1 : 0, 0);
  }

  // Event wiring
  bidButtons.forEach(({ delta, btn }) => {
    btn.addEventListener(
      "click",
      () => {
        const nextBid = Math.min(MAX_BID, currentBid + delta);
        startTestRun(nextBid);
      },
      { signal: ac.signal },
    );
  });

  range.addEventListener(
    "input",
    () => {
      const parsed = Number.parseInt(range.value, 10);
      if (Number.isNaN(parsed)) return;
      rivals = Math.max(MIN_RIVALS, Math.min(MAX_RIVALS, parsed));
      if (activeRun && (!activeRun.sharedDone || !activeRun.routeDone)) {
        stopAnim();
        activeRun = null;
      }
      renderUI();
      renderQueueVisuals(
        activeRun?.sharedDone ? 1 : 0,
        activeRun?.routeDone ? 1 : 0,
      );
    },
    { signal: ac.signal },
  );

  wireRadioGroup(
    lane1Group.buttons,
    (val) => setRouteChoice({ ...route, lane1: val }),
    parseLane1,
    ac.signal,
  );
  wireRadioGroup(
    lane2Group.buttons,
    (val) => setRouteChoice({ ...route, lane2: val }),
    parseLane2,
    ac.signal,
  );

  hintBtn.addEventListener(
    "click",
    () => {
      if (!hintOpen) {
        hintOpen = true;
        hintLevel = 0;
      } else {
        hintLevel = (hintLevel + 1) % 2;
      }
      renderUI();
    },
    { signal: ac.signal },
  );

  replayBtn.addEventListener(
    "click",
    () => {
      if (!hasRunOnce) return;
      startTestRun(lastTestedBid);
    },
    { signal: ac.signal },
  );

  resetBtn.addEventListener(
    "click",
    () => {
      stopAnim();
      stage = "break";
      currentBid = START_BID;
      lastTestedBid = START_BID + 25;
      hasRunOnce = false;
      rivals = START_RIVALS;
      route = { lane1: "shared", lane2: "shared" };
      activeRun = null;
      hintOpen = false;
      hintLevel = 0;
      solvedEmitted = false;
      leaderState = "opening";
      feedbackKind = "idle";
      feedbackMsg = t(
        "Reset complete. Raise rivals to 150+ and send a bid to reproduce the shared-queue jam.",
        "Tudo reiniciado. Suba para 150+ rivais e envie um lance para reproduzir a trava da fila compartilhada.",
      );
      lastChecks = [
        { label: CHECK_RIVALS, status: "idle" },
        { label: CHECK_JAM, status: "idle" },
      ];
      renderUI();
      renderQueueVisuals(0, 0);
    },
    { signal: ac.signal },
  );

  renderUI();
  renderQueueVisuals(0, 0);
}
