import "./studies.css";

type StudyId = "anabasis" | "hail" | "auction" | "agents";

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

const cleanups = new WeakMap<HTMLElement, () => void>();

function isStudyId(value: string | undefined): value is StudyId {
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

/* ==========================================================================
   1. ANABASIS — Interactive Didactic Concurrency Counterexample Simulator
   ========================================================================== */

type SimMode = "buggy" | "fixed";

interface SimEvent {
  readonly worker: "A" | "B";
  readonly text: string;
  readonly danger?: boolean;
}

interface SimStep {
  readonly label: string;
  readonly activeWorker: "A" | "B" | "none";
  readonly activeLines: readonly number[];
  readonly narration: string;
  readonly refunded: boolean;
  readonly payouts: number;
  readonly ledger: string;
  readonly invariant: "HOLDING" | "VIOLATED";
  readonly event?: SimEvent;
  readonly traceSummary?: string;
  readonly verifiedSummary?: string;
}

interface CodeLine {
  readonly num: number;
  readonly text: string;
}

const ANABASIS_CODE: Record<SimMode, readonly CodeLine[]> = {
  buggy: [
    { num: 38, text: "const tx = await db.tx.findUnique({ where: { id } });" },
    { num: 39, text: "if (tx.refunded) return conflict();" },
    { num: 40, text: "await ledger.credit(tx.userId, tx.amount);" },
    {
      num: 41,
      text: "await db.tx.update({ where: { id }, data: { refunded: true } });",
    },
  ],
  fixed: [
    { num: 38, text: "const { count } = await db.tx.updateMany({" },
    {
      num: 39,
      text: "  where: { id, refunded: false }, data: { refunded: true }",
    },
    { num: 40, text: "});" },
    { num: 41, text: "if (count === 0) return conflict();" },
    { num: 42, text: "await ledger.credit(tx.userId, tx.amount);" },
  ],
};

const ANABASIS_STEPS: Record<SimMode, readonly SimStep[]> = {
  buggy: [
    {
      label: "Step 0 · Initial state",
      activeWorker: "none",
      activeLines: [],
      narration:
        "Two concurrent refund requests (Worker A & Worker B) arrive for the same payment tx_91 ($100). No payouts have been issued yet.",
      refunded: false,
      payouts: 0,
      ledger: "$0",
      invariant: "HOLDING",
    },
    {
      label: "Step 1 · Worker A checks guard",
      activeWorker: "A",
      activeLines: [38, 39],
      narration:
        "Worker A reads tx.refunded === false at line 38 and passes the guard at line 39 before yielding on the next await.",
      refunded: false,
      payouts: 0,
      ledger: "$0",
      invariant: "HOLDING",
      event: { worker: "A", text: "L38-39: read refunded=false -> pass" },
    },
    {
      label: "Step 2 · Interleaving: Worker B checks same guard",
      activeWorker: "B",
      activeLines: [38, 39],
      narration:
        "Before Worker A updates the row, Worker B runs line 38, also sees tx.refunded === false, and passes line 39.",
      refunded: false,
      payouts: 0,
      ledger: "$0",
      invariant: "HOLDING",
      event: {
        worker: "B",
        text: "L38-39: read refunded=false -> pass (stale)",
        danger: true,
      },
    },
    {
      label: "Step 3 · Worker A credits & commits flag",
      activeWorker: "A",
      activeLines: [40, 41],
      narration:
        "Worker A credits $100 to the ledger and sets tx.refunded = true. So far only one payout exists.",
      refunded: true,
      payouts: 1,
      ledger: "$100",
      invariant: "HOLDING",
      event: { worker: "A", text: "L40-41: credit $100, write refunded=true" },
    },
    {
      label: "Step 4 · Worker B credits a second time",
      activeWorker: "B",
      activeLines: [40],
      narration:
        "Worker B already cleared line 39, so it executes ledger.credit($100) again. payouts_issued reaches 2, violating NoDoubleRefund.",
      refunded: true,
      payouts: 2,
      ledger: "$200",
      invariant: "VIOLATED",
      event: {
        worker: "B",
        text: "L40: credit $100 again -> DOUBLE REFUND",
        danger: true,
      },
    },
    {
      label: "Step 5 · Counterexample mapped to TypeScript",
      activeWorker: "B",
      activeLines: [39, 40],
      narration:
        "Anabasis reports the minimal 4-transition interleaving and maps the violation back to the TypeScript source location.",
      refunded: true,
      payouts: 2,
      ledger: "$200",
      invariant: "VIOLATED",
      traceSummary:
        "VIOLATED NoDoubleRefund (payouts <= 1) at refund.service.ts:40:5 [illustrative] — trace: A:read -> B:read -> A:credit+write -> B:credit",
    },
  ],
  fixed: [
    {
      label: "Step 0 · Initial state (atomic guard)",
      activeWorker: "none",
      activeLines: [],
      narration:
        "Same concurrent arrival: Worker A and Worker B both request a $100 refund for tx_91, now guarded by a conditional atomic update.",
      refunded: false,
      payouts: 0,
      ledger: "$0",
      invariant: "HOLDING",
    },
    {
      label: "Step 1 · Worker A wins atomic compare-and-set",
      activeWorker: "A",
      activeLines: [38, 39, 40],
      narration:
        "Worker A executes UPDATE ... WHERE id = tx_91 AND refunded = false. The database flips refunded to true atomically and returns count = 1.",
      refunded: true,
      payouts: 0,
      ledger: "$0",
      invariant: "HOLDING",
      event: { worker: "A", text: "L38-40: atomic CAS -> count=1 (claimed)" },
    },
    {
      label: "Step 2 · Worker B hits closed guard",
      activeWorker: "B",
      activeLines: [38, 39, 40, 41],
      narration:
        "Worker B runs the same conditional UPDATE. Because refunded is already true, count = 0 and line 41 returns 409 Conflict without touching the ledger.",
      refunded: true,
      payouts: 0,
      ledger: "$0",
      invariant: "HOLDING",
      event: { worker: "B", text: "L38-41: atomic CAS -> count=0 -> 409" },
    },
    {
      label: "Step 3 · Only Worker A executes ledger credit",
      activeWorker: "A",
      activeLines: [42],
      narration:
        "Worker A proceeds to line 42 and credits $100 once. No second credit is reachable on this path.",
      refunded: true,
      payouts: 1,
      ledger: "$100",
      invariant: "HOLDING",
      event: { worker: "A", text: "L42: credit $100 (single payout)" },
    },
    {
      label: "Step 4 · Verified across all interleavings",
      activeWorker: "none",
      activeLines: [38, 39, 41],
      narration:
        "Whether Worker A or Worker B executes the atomic UPDATE first, the loser observes count = 0. Invariant NoDoubleRefund (payouts <= 1) holds.",
      refunded: true,
      payouts: 1,
      ledger: "$100",
      invariant: "HOLDING",
      verifiedSummary:
        "VERIFIED NoDoubleRefund (payouts <= 1) holds on all reachable interleavings of refund.service.ts [illustrative]",
    },
  ],
};

function renderAnabasis(root: HTMLElement, signal: AbortSignal): void {
  const article = el("article", "study");
  article.append(
    buildHeader({
      eyebrow: "Case Study 01 · Formal Verification",
      title: "Anabasis",
      lead: "Two workers can each follow the rules and still refund the same payment twice. I built Anabasis to trace bugs like this back to a line of TypeScript.",
      links: [
        {
          label: "View Anabasis on GitHub ↗",
          href: "https://github.com/IsraelAraujo70/anabasis",
        },
      ],
    }),
  );

  const body = el("div", "study__body");
  const panel = el("section", "study__panel");
  panel.setAttribute("aria-label", "Interactive concurrency race simulator");

  let mode: SimMode = "buggy";
  let stepIndex = 0;
  let stageController = new AbortController();
  signal.addEventListener("abort", () => stageController.abort(), {
    once: true,
  });

  const panelHead = el("div", "study__panel-head", [
    el("h3", "study__panel-title", ["One payment, two refunds"]),
    el("span", "study__badge study__badge--warm", ["Illustrative Example"]),
  ]);
  const disclaimer = el("p", "study__caption", [
    "Step through both workers’ decisions. Then switch to the atomic guard and see who gets to issue the refund.",
  ]);

  const modeTabs = el("div", "study__tabs");
  modeTabs.setAttribute("role", "tablist");
  modeTabs.setAttribute("aria-label", "Simulation version");

  const buggyTab = el("button", "study__tab study__tab--warm", [
    "Buggy: check-then-act",
  ]);
  buggyTab.type = "button";
  buggyTab.setAttribute("role", "tab");

  const fixedTab = el("button", "study__tab", ["Fixed: atomic guard"]);
  fixedTab.type = "button";
  fixedTab.setAttribute("role", "tab");

  modeTabs.append(buggyTab, fixedTab);

  const prevBtn = el("button", "study__btn", ["← Prev"]);
  prevBtn.type = "button";
  const nextBtn = el("button", "study__btn study__btn--primary", [
    "Next step →",
  ]);
  nextBtn.type = "button";
  const resetBtn = el("button", "study__btn", ["Reset"]);
  resetBtn.type = "button";

  const controls = el("div", "study__controls", [
    modeTabs,
    el("div", "study__btn-group", [prevBtn, nextBtn, resetBtn]),
  ]);

  const stepsTrack = el("div", "study__sim-steps");
  stepsTrack.setAttribute("role", "group");
  stepsTrack.setAttribute("aria-label", "Simulation steps");

  const stageHost = el("div", "study__body");
  stageHost.style.marginTop = "0";
  stageHost.style.gap = "0.75rem";

  const renderStage = (focusStepPill = false): void => {
    stageController.abort();
    stageController = new AbortController();
    const stepSignal = stageController.signal;

    const steps = ANABASIS_STEPS[mode];
    const current = steps[stepIndex] ?? steps[0];
    if (!current) return;

    buggyTab.setAttribute("aria-selected", String(mode === "buggy"));
    buggyTab.tabIndex = mode === "buggy" ? 0 : -1;
    fixedTab.setAttribute("aria-selected", String(mode === "fixed"));
    fixedTab.tabIndex = mode === "fixed" ? 0 : -1;

    prevBtn.disabled = stepIndex <= 0;
    const isLast = stepIndex >= steps.length - 1;
    nextBtn.disabled = isLast;
    nextBtn.className =
      mode === "fixed"
        ? "study__btn study__btn--cool"
        : "study__btn study__btn--primary";
    nextBtn.textContent = isLast ? "End of trace" : "Next step →";

    stepsTrack.replaceChildren();
    let activePill: HTMLButtonElement | undefined;
    for (let idx = 0; idx < steps.length; idx += 1) {
      const step = steps[idx];
      if (!step) continue;
      let pillClass = "study__step-pill";
      if (idx === stepIndex) {
        pillClass +=
          step.invariant === "VIOLATED"
            ? " study__step-pill--violation"
            : " study__step-pill--active";
      } else if (idx < stepIndex) {
        pillClass += " study__step-pill--done";
      }
      const pill = el("button", pillClass, [`${idx}`]);
      pill.type = "button";
      pill.dataset.step = String(idx);
      pill.tabIndex = idx === stepIndex ? 0 : -1;
      pill.setAttribute("aria-label", step.label);
      pill.setAttribute("aria-pressed", String(idx === stepIndex));
      if (idx === stepIndex) {
        activePill = pill;
      }
      stepsTrack.append(pill);
    }

    if (focusStepPill && activePill) {
      activePill.focus();
    }

    const narration = el(
      "div",
      current.invariant === "VIOLATED"
        ? "study__sim-narration study__sim-narration--violated"
        : "study__sim-narration",
    );
    narration.setAttribute("aria-live", "polite");
    narration.append(
      el("div", "study__sim-narration-head", [
        el("span", "study__sim-step-label", [current.label]),
        el(
          "span",
          current.invariant === "VIOLATED"
            ? "study__badge study__badge--warm study__badge--preserve"
            : "study__badge study__badge--cool study__badge--preserve",
          [`NoDoubleRefund: ${current.invariant}`],
        ),
      ]),
      el("p", "study__sim-narration-text", [current.narration]),
    );

    // Worker lanes accumulated up to current step
    const eventsA: { text: string; isCurrent: boolean; danger: boolean }[] = [];
    const eventsB: { text: string; isCurrent: boolean; danger: boolean }[] = [];
    for (let i = 0; i <= stepIndex; i += 1) {
      const s = steps[i];
      if (!s?.event) continue;
      const entry = {
        text: s.event.text,
        isCurrent: i === stepIndex,
        danger: Boolean(s.event.danger),
      };
      if (s.event.worker === "A") {
        eventsA.push(entry);
      } else {
        eventsB.push(entry);
      }
    }

    const buildLane = (
      worker: "A" | "B",
      events: readonly { text: string; isCurrent: boolean; danger: boolean }[],
    ): HTMLElement => {
      const isActive = current.activeWorker === worker;
      const isViolated = isActive && current.invariant === "VIOLATED";
      let laneClass = "study__lane";
      if (isViolated) laneClass += " study__lane--violated";
      else if (isActive) laneClass += " study__lane--active";

      const head = el("div", "study__lane-head", [
        el("span", "study__lane-name", [`Worker ${worker}`]),
        el("span", undefined, [
          isActive ? "running" : events.length > 0 ? "yielded" : "ready",
        ]),
      ]);

      if (events.length === 0) {
        return el("div", laneClass, [
          head,
          el("p", "study__lane-idle", ["Waiting for request tx_91..."]),
        ]);
      }

      const ul = el("ul", "study__lane-events");
      for (const ev of events) {
        let evClass = "study__lane-event";
        if (ev.danger) evClass += " study__lane-event--danger";
        else if (ev.isCurrent) evClass += " study__lane-event--current";
        ul.append(el("li", evClass, [ev.text]));
      }
      return el("div", laneClass, [head, ul]);
    };

    const lanes = el("div", "study__sim-grid", [
      buildLane("A", eventsA),
      buildLane("B", eventsB),
    ]);

    const stateStrip = el("div", "study__state-strip", [
      el("div", "study__state-cell", [
        el("span", "study__state-key", ["tx.refunded"]),
        el("span", "study__state-val", [String(current.refunded)]),
      ]),
      el(
        "div",
        current.payouts > 1
          ? "study__state-cell study__state-cell--danger"
          : "study__state-cell",
        [
          el("span", "study__state-key", ["payouts"]),
          el("span", "study__state-val", [`${current.payouts} / 1 max`]),
        ],
      ),
      el(
        "div",
        current.payouts > 1
          ? "study__state-cell study__state-cell--danger"
          : "study__state-cell",
        [
          el("span", "study__state-key", ["ledger"]),
          el("span", "study__state-val", [current.ledger]),
        ],
      ),
      el(
        "div",
        current.invariant === "VIOLATED"
          ? "study__state-cell study__state-cell--danger"
          : "study__state-cell study__state-cell--safe",
        [
          el("span", "study__state-key", ["invariant"]),
          el("span", "study__state-val", [current.invariant]),
        ],
      ),
    ]);

    const codeLines = el("div", "study__code-lines");
    for (const line of ANABASIS_CODE[mode]) {
      const isLineActive = current.activeLines.includes(line.num);
      let lineClass = "study__code-line";
      if (isLineActive) {
        lineClass +=
          current.invariant === "VIOLATED"
            ? " study__code-line--danger"
            : " study__code-line--active";
      }
      codeLines.append(
        el("div", lineClass, [
          el("span", "study__code-ln", [String(line.num)]),
          el("span", undefined, [line.text]),
        ]),
      );
    }

    const codeBlock = el("div", "study__code-block", [
      el("div", "study__code-head", [
        el("span", undefined, [
          mode === "buggy"
            ? "refund.service.ts (illustrative · buggy)"
            : "refund.service.ts (illustrative · atomic CAS)",
        ]),
        el("span", undefined, ["NestJS / Prisma pattern"]),
      ]),
      codeLines,
    ]);

    stageHost.replaceChildren(narration, lanes, stateStrip, codeBlock);

    if (current.traceSummary) {
      const switchBtn = el("button", "study__btn study__btn--cool", [
        "Inspect atomic fix →",
      ]);
      switchBtn.type = "button";
      switchBtn.addEventListener(
        "click",
        () => {
          mode = "fixed";
          stepIndex = 0;
          renderStage();
          nextBtn.focus();
        },
        { signal: stepSignal },
      );

      stageHost.append(
        el("div", "study__trace-box", [
          el("p", "study__trace-title", [
            "Counterexample output (illustrative trace)",
          ]),
          el("p", "study__trace-meta", [current.traceSummary]),
          el("div", "study__btn-group", [switchBtn]),
        ]),
      );
    }

    if (current.verifiedSummary) {
      const replayBtn = el("button", "study__btn", ["Replay buggy race"]);
      replayBtn.type = "button";
      replayBtn.addEventListener(
        "click",
        () => {
          mode = "buggy";
          stepIndex = 0;
          renderStage();
          nextBtn.focus();
        },
        { signal: stepSignal },
      );

      stageHost.append(
        el("div", "study__trace-box study__trace-box--safe", [
          el("p", "study__trace-title", [
            "Model check result (illustrative trace)",
          ]),
          el("p", "study__trace-meta", [current.verifiedSummary]),
          el("div", "study__btn-group", [replayBtn]),
        ]),
      );
    }
  };

  stepsTrack.addEventListener(
    "click",
    (event) => {
      if (!(event.target instanceof HTMLButtonElement)) return;
      const raw = event.target.dataset.step;
      if (raw === undefined) return;
      const parsed = Number.parseInt(raw, 10);
      if (
        Number.isNaN(parsed) ||
        parsed < 0 ||
        parsed >= ANABASIS_STEPS[mode].length
      ) {
        return;
      }
      stepIndex = parsed;
      renderStage(true);
    },
    { signal },
  );

  stepsTrack.addEventListener(
    "keydown",
    (event) => {
      const len = ANABASIS_STEPS[mode].length;
      if (len === 0) return;
      let next: number | null = null;
      if (event.key === "ArrowRight" || event.key === "ArrowDown") {
        next = (stepIndex + 1) % len;
      } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
        next = (stepIndex - 1 + len) % len;
      } else if (event.key === "Home") {
        next = 0;
      } else if (event.key === "End") {
        next = len - 1;
      }
      if (next === null) return;
      event.preventDefault();
      stepIndex = next;
      renderStage(true);
    },
    { signal },
  );

  const selectMode = (nextMode: SimMode): void => {
    if (mode === nextMode) return;
    mode = nextMode;
    stepIndex = 0;
    renderStage();
  };

  buggyTab.addEventListener("click", () => selectMode("buggy"), { signal });
  fixedTab.addEventListener("click", () => selectMode("fixed"), { signal });
  wireRovingTablist(
    [buggyTab, fixedTab],
    (idx) => selectMode(idx === 0 ? "buggy" : "fixed"),
    signal,
  );

  prevBtn.addEventListener(
    "click",
    () => {
      if (stepIndex > 0) {
        stepIndex -= 1;
        renderStage();
      }
    },
    { signal },
  );

  nextBtn.addEventListener(
    "click",
    () => {
      const maxIndex = ANABASIS_STEPS[mode].length - 1;
      if (stepIndex < maxIndex) {
        stepIndex += 1;
        renderStage();
      }
    },
    { signal },
  );

  resetBtn.addEventListener(
    "click",
    () => {
      stepIndex = 0;
      renderStage();
    },
    { signal },
  );

  renderStage();

  panel.append(panelHead, disclaimer, controls, stepsTrack, stageHost);
  body.append(
    panel,
    buildStats([
      {
        value: "6.2× faster",
        label: "Rust everystate vs Java TLC in Moneria CI (6m30s → 1m03s, 27 baseline configs)",
        tone: "cool",
      },
      {
        value: "25.7M states",
        label: "Bit-exact state-space parity with TLC (5.4M distinct states)",
        tone: "warm",
      },
      {
        value: "v1.2.0 · 813 commits",
        label: "Safe Rust (#![forbid(unsafe_code)]), public OSS repository",
      },
    ]),
    buildNotes([
      {
        lead: "TypeScript-to-TLA+ slicing",
        body: "Extracts minimal NestJS + Prisma backend slices relevant to concurrency promises, compiles to TLA+, and maps counterexamples back to TypeScript file:line:col.",
      },
      {
        lead: "Explicit soundness contract",
        body: "Documents over-approximation bounds (H1–H3) with explicit not-covered disclosures in IR, check reports, and SARIF, paired with spec mutation testing (anabasis mutate).",
      },
      {
        lead: "Verified production impact",
        body: "Across 10 TLA+ models (123 configs) for fintech/compliance workflows at Moneria, formal checking caught a double-refund race.",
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
    name: "Capture",
    sub: "cpal · VAD",
    title: "Local Audio Capture & Voice Activity Detection",
    cloudAdapter: "cpal native audio stream -> local VAD gating",
    localAdapter: "cpal native audio stream -> local VAD gating",
    description:
      "Captures microphone input natively on macOS with local VAD before sending speech segments downstream. Ships a deterministic WAV --simulate harness for repeatable integration tests.",
    components: ["cpal", "Local VAD", "WAV --simulate harness"],
  },
  {
    num: "02",
    name: "Transcribe",
    sub: "Pluggable STT",
    title: "Pluggable Speech-to-Text Backends",
    cloudAdapter: "OpenRouter parakeet-ultra or Google Gemini Live / Transcribe",
    localAdapter: "On-device GGUF speech recognition via transcribe.cpp",
    description:
      "Swaps cleanly between low-latency hosted transcription and fully local on-device GGUF weights without changing downstream tool execution.",
    components: [
      "OpenRouter parakeet-ultra",
      "Gemini Live / Transcribe",
      "transcribe.cpp (GGUF)",
    ],
  },
  {
    num: "03",
    name: "Reason",
    sub: "LLM Tool Loop",
    title: "Tool-Calling Planner & Ambiguity Disambiguation",
    cloudAdapter: "OpenRouter or Google Gemini tool-calling loop",
    localAdapter: "Antigravity ACP or local Claude Code CLI backend",
    description:
      "Translates dictated intent into structured browser tool calls, normalizing spoken numbers and prompting disambiguation loops when form fields or targets are ambiguous.",
    components: [
      "OpenRouter / Gemini",
      "Antigravity ACP",
      "Claude Code CLI",
      "Spoken-number disambiguation",
    ],
  },
  {
    num: "04",
    name: "Execute",
    sub: "WKWebView · DOM",
    title: "Native WebKit & Legacy Widget Automation",
    cloudAdapter: "Injected page.js inside native WKWebView (wry + objc2-web-kit)",
    localAdapter: "Injected page.js inside native WKWebView (wry + objc2-web-kit)",
    description:
      "Drives real web apps inside a GPU-rendered Rune (Metal) shell hosting native WKWebView, including hands-free dictation for complex Select2, jQuery Chosen, and chosen-ajax comic stock-entry forms.",
    components: [
      "Rune GPU UI (Metal)",
      "WKWebView / wry",
      "page.js DOM bridge",
      "Select2 & Chosen AJAX",
    ],
  },
  {
    num: "05",
    name: "Guard",
    sub: "Personas · LTL",
    title: "Isolation, Credential Vaults & Property Exploration",
    cloudAdapter: "Browser Personas + macOS Keychain / Bitwarden 2FA + SHA-256 updater",
    localAdapter: "Browser Personas + macOS Keychain / Bitwarden 2FA + SHA-256 updater",
    description:
      "Separates sessions into isolated Browser Personas with Chrome profile import, integrates macOS Keychain and Bitwarden 2FA/OTP vaults, ships signed SHA-256 GitHub Releases, and verifies UI invariants with the rune-bombadil LTL explorer.",
    components: [
      "Browser Personas",
      "Keychain + Bitwarden 2FA",
      "SHA-256 auto-updater",
      "rune-bombadil LTL",
    ],
  },
];

function renderHail(root: HTMLElement, signal: AbortSignal): void {
  const article = el("article", "study");
  article.append(
    buildHeader({
      eyebrow: "Case Study 02 · Voice Control",
      title: "Hail",
      lead: "Entering a comic into inventory takes two hands just to handle the book. I built a Rust browser for macOS that fills out the form as you speak.",
      links: [
        {
          label: "View Hail on GitHub ↗",
          href: "https://github.com/IsraelAraujo70/hail",
        },
      ],
    }),
  );

  const body = el("div", "study__body");
  const panel = el("section", "study__panel");
  panel.setAttribute("aria-label", "Interactive Hail pipeline explorer");

  let mode: HailMode = "cloud";
  let selectedStage = 0;

  const panelHead = el("div", "study__panel-head", [
    el("h3", "study__panel-title", ["From speech to a filled form"]),
    el("span", "study__badge study__badge--cool", ["Interactive Architecture"]),
  ]);

  const modeTabs = el("div", "study__tabs");
  modeTabs.setAttribute("role", "tablist");
  modeTabs.setAttribute("aria-label", "Adapter runtime mode");

  const cloudTab = el("button", "study__tab", ["Cloud STT + LLM"]);
  cloudTab.type = "button";
  cloudTab.setAttribute("role", "tab");

  const localTab = el("button", "study__tab study__tab--warm", [
    "Local GGUF + CLI",
  ]);
  localTab.type = "button";
  localTab.setAttribute("role", "tab");

  modeTabs.append(cloudTab, localTab);

  const pipelineRow = el("div", "study__pipeline");
  pipelineRow.setAttribute("role", "tablist");
  pipelineRow.setAttribute("aria-label", "Pipeline stages");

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
          [mode === "cloud" ? "Cloud adapter" : "Local adapter"],
        ),
      ]),
      el("p", "study__caption", [`Active path: ${activeAdapter}`]),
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
      "Select any stage or toggle Cloud vs Local adapters to inspect the shipped Rust components. Arrow keys navigate stages.",
    ]),
    modeTabs,
    pipelineRow,
    detailBox,
  );

  body.append(
    panel,
    buildStats([
      {
        value: "44,160 LOC",
        label: "Edition 2024 Rust across 49 .rs files (Metal GPU UI via Rune)",
        tone: "cool",
      },
      {
        value: "386 tests",
        label: "Unit tests + 4 native WKWebView suites + rune-bombadil LTL explorer",
      },
      {
        value: "24 releases",
        label: "v0.1.1–v0.1.24 signed SHA-256 auto-updating macOS builds (42 PRs)",
        tone: "warm",
      },
    ]),
    buildNotes([
      {
        lead: "Built for real hands-free data entry",
        body: "Supports complex legacy comic stock-entry workflows (Select2, jQuery Chosen, chosen-ajax) with spoken-number parsing and explicit ambiguity prompts.",
      },
      {
        lead: "End-to-end native macOS stack",
        body: "Pairs Rune GPU chrome with native WKWebView (wry + objc2-web-kit), isolated Browser Personas, and Keychain/Bitwarden 2FA integration.",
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

const AUCTION_LATENCY_BARS: readonly BarEntry[] = [
  {
    label: "JOIN reply latency (p50)",
    delta: "33× faster · p95 38.03s → 2.91s",
    firstTag: "Before",
    firstNum: "18.14s",
    firstPct: 100,
    firstTone: "warm",
    secondTag: "After",
    secondNum: "0.55s",
    secondPct: (0.55 / 18.14) * 100,
    secondTone: "cool",
  },
  {
    label: "BID reply latency (p50)",
    delta: "31× faster · p95 49.02s → 3.36s",
    firstTag: "Before",
    firstNum: "21.60s",
    firstPct: 100,
    firstTone: "warm",
    secondTag: "After",
    secondNum: "0.69s",
    secondPct: (0.69 / 21.6) * 100,
    secondTone: "cool",
  },
  {
    label: "Recall-window bid decision (p50)",
    delta: "192× faster · max 47.69s → 2.77s",
    firstTag: "Before",
    firstNum: "46.22s",
    firstPct: 100,
    firstTone: "warm",
    secondTag: "After",
    secondNum: "0.24s",
    secondPct: (0.24 / 46.22) * 100,
    secondTone: "cool",
  },
  {
    label: "Auction start lag after scheduledAt",
    delta: "37.40s → 0.03s",
    firstTag: "Before",
    firstNum: "37.40s",
    firstPct: 100,
    firstTone: "warm",
    secondTag: "After",
    secondNum: "0.03s",
    secondPct: (0.03 / 37.4) * 100,
    secondTone: "cool",
  },
  {
    label: "Invitation fanout completion",
    delta: "6.8× faster",
    firstTag: "Before",
    firstNum: "156.42s",
    firstPct: 100,
    firstTone: "warm",
    secondTag: "After",
    secondNum: "22.89s",
    secondPct: (22.89 / 156.42) * 100,
    secondTone: "cool",
    note: "Last-recipient result delivery also dropped from 59.47s → 23.54s with 0 fairness violations, 0 duplicates, and 0 DLQ errors.",
  },
];

const AUCTION_COMPUTE_BARS: readonly BarEntry[] = [
  {
    label: "Sender Lambda billed compute / auction",
    delta: "-54% compute · $0.0170 → $0.0078",
    firstTag: "Before",
    firstNum: "1,008.9s",
    firstPct: 100,
    firstTone: "warm",
    secondTag: "After",
    secondNum: "456.6s",
    secondPct: (456.6 / 1008.9) * 100,
    secondTone: "cool",
  },
  {
    label: "Lifecycle supervisor billed time",
    delta: "Moved sleeping timers to SQS delay queue",
    firstTag: "Before",
    firstNum: "645.0s",
    firstPct: 100,
    firstTone: "warm",
    secondTag: "After",
    secondNum: "3.3s",
    secondPct: (3.3 / 645.0) * 100,
    secondTone: "cool",
    note: "SQS delay-queue timers fired 12–89ms after due across staging runs.",
  },
  {
    label: "Outbound messages (55-bid auction)",
    delta: "Coalescing floor raised 3s → 10s",
    firstTag: "Before",
    firstNum: "10,853",
    firstPct: 100,
    firstTone: "warm",
    secondTag: "After",
    secondNum: "8,807",
    secondPct: (8807 / 10853) * 100,
    secondTone: "cool",
  },
  {
    label: "Cold-start Init p50 · sender Lambda",
    delta: "-31% init · bundle 14.3 MB → 7.7 MB",
    firstTag: "Before",
    firstNum: "1.37s",
    firstPct: 100,
    firstTone: "warm",
    secondTag: "After",
    secondNum: "0.95s",
    secondPct: (0.95 / 1.37) * 100,
    secondTone: "cool",
  },
  {
    label: "Cold-start Init p50 · receiver Lambda",
    delta: "-25% init · bundle 10.3 MB → 6.1 MB",
    firstTag: "Before",
    firstNum: "1.18s",
    firstPct: 100,
    firstTone: "warm",
    secondTag: "After",
    secondNum: "0.89s",
    secondPct: (0.89 / 1.18) * 100,
    secondTone: "cool",
    note: "4-hop log attribution proved remaining waits were warm SQS-to-Lambda dispatch, avoiding unnecessary Provisioned Concurrency spend.",
  },
];

const AUCTION_EVAL_BARS: readonly BarEntry[] = [
  {
    label: "Live OpenRouter evals (N=3 runs / scenario)",
    delta: "+37.8pp · 28/45 → 51/51 (+ 3/3 regression)",
    firstTag: "Baseline",
    firstNum: "62.2%",
    firstPct: 62.2,
    firstTone: "warm",
    secondTag: "Bounded",
    secondNum: "100%",
    secondPct: 100,
    secondTone: "cool",
    note: "Measured across 15 baseline scenarios → 17 post-refactor scenarios plus an 18th regression scenario (3/3).",
  },
  {
    label: "Deterministic LocalStack scenario suite",
    delta: "13/13 scenarios · 201/201 checks passing",
    firstTag: "Passing",
    firstNum: "100%",
    firstPct: 100,
    firstTone: "cool",
  },
];

function renderAuction(root: HTMLElement, signal: AbortSignal): void {
  const article = el("article", "study");
  article.append(
    buildHeader({
      eyebrow: "Case Study 04 · Serverless Auctions",
      title: "InsiderXL Auction Engine",
      lead: "Bidders place bids by text. In a staging test, the median reply took 21.6 seconds. I separated bid processing from message delivery and brought it down to 0.69 seconds.",
      scopeTag:
        "Private client repository · Sole engineer (Metropolis Comics / ComicConnect)",
    }),
  );

  const body = el("div", "study__body");
  const panel = el("section", "study__panel");
  panel.setAttribute("aria-label", "Staging load-test and AI eval comparison");

  let activeTab: AuctionTab = "latency";

  const tabsWrap = el("div", "study__tabs");
  tabsWrap.setAttribute("role", "tablist");
  tabsWrap.setAttribute("aria-label", "InsiderXL metric categories");

  const tabSpecs: readonly { id: AuctionTab; label: string }[] = [
    { id: "latency", label: "Latency (30×+)" },
    { id: "compute", label: "Compute & Timers" },
    { id: "assistant", label: "AI Assistant (Jev)" },
  ];

  const tabButtons: HTMLButtonElement[] = tabSpecs.map((spec) => {
    const btn = el("button", "study__tab", [spec.label]);
    btn.type = "button";
    btn.setAttribute("role", "tab");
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
          "Bars scaled per metric relative to baseline; measured in 1,000-invitee (300-joiner) AWS staging load tests after isolating command:<batchId> FIFO groups from per-customer reply groups.",
        ]),
        buildBarList(AUCTION_LATENCY_BARS),
      );
      return;
    }

    if (activeTab === "compute") {
      viewHost.replaceChildren(
        el("p", "study__caption", [
          "Bars scaled per metric relative to baseline; measured per 1,000-invitee staging auction after migrating sleeping timers to an SQS delay queue and tree-shaking ESM Lambda bundles.",
        ]),
        buildBarList(AUCTION_COMPUTE_BARS),
      );
      return;
    }

    const flow = el("div", "study__flow", [
      el("div", "study__flow-card", [
        el("span", "study__flow-kicker", ["01 · Extract"]),
        el("span", "study__flow-title", ["Pure TurnFacts"]),
        el("p", "study__flow-desc", [
          "Redacts PII and billing tokens before any model call.",
        ]),
      ]),
      el("div", "study__flow-card", [
        el("span", "study__flow-kicker", ["02 · Classify"]),
        el("span", "study__flow-title", ["Single /decisions call"]),
        el("p", "study__flow-desc", [
          "Replaces brittle free-form LLM branching with one bounded OpenRouter classification.",
        ]),
      ]),
      el("div", "study__flow-card", [
        el("span", "study__flow-kicker", ["03 · Enforce"]),
        el("span", "study__flow-title", ["decideAction table"]),
        el("p", "study__flow-desc", [
          "Deterministic policy table with active-sale AI pause and human inbox takeover.",
        ]),
      ]),
    ]);

    viewHost.replaceChildren(
      el("p", "study__caption", [
        "Absolute pass-rate scale (0–100%); measured on live OpenRouter evaluation runs and deterministic LocalStack suites.",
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
      el("h3", "study__panel-title", ["Staging Load-Test & Eval Evidence"]),
      el("span", "study__badge study__badge--neutral", [
        "1,000-Invitee Staging",
      ]),
    ]),
    tabsWrap,
    viewHost,
  );

  body.append(
    panel,
    buildStats([
      {
        value: "172k LOC TS",
        label: "pnpm + Turborepo monorepo: 7 Lambdas, 2 Next.js 16 SSR Amplify apps",
      },
      {
        value: "163 TF resources",
        label: "15 DynamoDB tables, 10 SQS/DLQ queues, EventBridge, Cognito, SES v2",
        tone: "cool",
      },
      {
        value: "367 test suites",
        label: "Unit, LocalStack integration, and Antithesis Bombadil browser tests",
        tone: "warm",
      },
    ]),
    buildNotes([
      {
        lead: "FIFO head-of-line elimination",
        body: "Restricted command:<batchId> FIFO groups strictly to auction state transitions while routing confirmations and notices to per-customer FIFO groups.",
      },
      {
        lead: "Consent-gated RCS with durable fallback",
        body: "PostHog-gated MessageSender enforces a 2.5s deadline, DynamoDB delivery claim fences, and single automatic MMS fallback on explicit RCS rejection.",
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

const AGENTS_TERRA_BARS: readonly BarEntry[] = [
  {
    label: "Hard tasks pass rate (12 tasks · 36 episodes)",
    delta: "+31pp · 69% → 100%",
    firstTag: "Baseline",
    firstNum: "69%",
    firstPct: 69,
    firstTone: "warm",
    secondTag: "v8",
    secondNum: "100%",
    secondPct: 100,
    secondTone: "cool",
  },
  {
    label: "Easy tasks pass rate (10 tasks · 30 episodes)",
    delta: "100% pass maintained",
    firstTag: "v8",
    firstNum: "100%",
    firstPct: 100,
    firstTone: "cool",
  },
  {
    label: "Throughput vs 1.00× baseline (shared 0–2.5× scale)",
    delta: "Easy 2.07× · Hard 2.29×",
    firstTag: "Easy",
    firstNum: "2.07×",
    firstPct: (2.07 / MAX_THROUGHPUT_SCALE) * 100,
    firstTone: "cool",
    secondTag: "Hard",
    secondNum: "2.29×",
    secondPct: (2.29 / MAX_THROUGHPUT_SCALE) * 100,
    secondTone: "cool",
  },
];

const AGENTS_SONNET_BARS: readonly BarEntry[] = [
  {
    label: "Hard tasks pass rate (12 tasks · 24 episodes)",
    delta: "+25pp · 75% → 100%",
    firstTag: "Baseline",
    firstNum: "75%",
    firstPct: 75,
    firstTone: "warm",
    secondTag: "v8",
    secondNum: "100%",
    secondPct: 100,
    secondTone: "cool",
  },
  {
    label: "Easy tasks pass rate (10 tasks · 20 episodes)",
    delta: "100% pass maintained",
    firstTag: "v8",
    firstNum: "100%",
    firstPct: 100,
    firstTone: "cool",
  },
  {
    label: "Throughput vs 1.00× baseline (shared 0–2.5× scale)",
    delta: "Easy 2.27× · Hard 2.03×",
    firstTag: "Easy",
    firstNum: "2.27×",
    firstPct: (2.27 / MAX_THROUGHPUT_SCALE) * 100,
    firstTone: "cool",
    secondTag: "Hard",
    secondNum: "2.03×",
    secondPct: (2.03 / MAX_THROUGHPUT_SCALE) * 100,
    secondTone: "cool",
  },
];

const AGENTS_ABLATION_BARS: readonly BarEntry[] = [
  {
    label: "Baseline reference",
    delta: "1.00×",
    firstTag: "Baseline",
    firstNum: "1.00×",
    firstPct: (1.0 / MAX_THROUGHPUT_SCALE) * 100,
    firstTone: "muted",
  },
  {
    label: "Ablation: v8 without renderer a11y (final-noa11y)",
    delta: "Speedup collapses to 1.03×",
    deltaTone: "warm",
    firstTag: "No A11y",
    firstNum: "1.03×",
    firstPct: (1.03 / MAX_THROUGHPUT_SCALE) * 100,
    firstTone: "warm",
    note: "Removing --force-renderer-accessibility eliminates almost the entire throughput gain.",
  },
  {
    label: "v8 + accessibility tree (Sonnet 5.5 Hard · Terra Hard)",
    delta: "2.03× / 2.29× throughput",
    firstTag: "Sonnet",
    firstNum: "2.03×",
    firstPct: (2.03 / MAX_THROUGHPUT_SCALE) * 100,
    firstTone: "cool",
    secondTag: "Terra",
    secondNum: "2.29×",
    secondPct: (2.29 / MAX_THROUGHPUT_SCALE) * 100,
    secondTone: "cool",
  },
];

function renderAgents(root: HTMLElement, signal: AbortSignal): void {
  const article = el("article", "study");
  article.append(
    buildHeader({
      eyebrow: "Case Study 03 · Computer Use",
      title: "Computer Use",
      lead: "I added a macOS backend so an agent can work in another window while I type. On Linux, I measured how much the accessibility tree helps agents finish tasks.",
      links: [
        {
          label: "GitHub Fork · IsraelAraujo70/computer-use-linux ↗",
          href: "https://github.com/IsraelAraujo70/computer-use-linux",
        },
        {
          label: "Upstream · agent-sh/computer-use-linux ↗",
          href: "https://github.com/agent-sh/computer-use-linux",
          muted: true,
        },
      ],
    }),
  );

  const body = el("div", "study__body");
  const panel = el("section", "study__panel");
  panel.setAttribute("aria-label", "Computer-use benchmark and ablation viewer");

  let activeTab: AgentsTab = "terra";

  const tabSpecs: readonly { id: AgentsTab; label: string }[] = [
    { id: "terra", label: "Terra (v8)" },
    { id: "sonnet", label: "Sonnet 5.5 (v8)" },
    { id: "ablation", label: "A11y Ablation" },
  ];

  const tabsWrap = el("div", "study__tabs");
  tabsWrap.setAttribute("role", "tablist");
  tabsWrap.setAttribute("aria-label", "Benchmark dataset view");

  const tabButtons: HTMLButtonElement[] = tabSpecs.map((spec) => {
    const btn = el("button", "study__tab", [spec.label]);
    btn.type = "button";
    btn.setAttribute("role", "tab");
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
          "Pre-registered benchmark (bench/agent/results/log.tsv): 10 Easy + 12 Hard tasks on isolated Xvfb + i3 + private D-Bus/AT-SPI with ground-truth state checkers.",
        ]),
        buildBarList(AGENTS_TERRA_BARS),
      );
      return;
    }

    if (activeTab === "sonnet") {
      viewHost.replaceChildren(
        el("p", "study__caption", [
          "Same 22-task isolated Xvfb + i3 + private D-Bus/AT-SPI harness evaluated with Sonnet 5.5 (20 Easy + 24 Hard episodes).",
        ]),
        buildBarList(AGENTS_SONNET_BARS),
      );
      return;
    }

    viewHost.replaceChildren(
      el("p", "study__caption", [
        "Shared 0–2.5× throughput scale: disabling --force-renderer-accessibility collapses v8 to 1.03×, isolating accessibility-tree grounding as the causal driver.",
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
      el("h3", "study__panel-title", ["Pre-Registered Benchmark & Ablation"]),
      el("span", "study__badge study__badge--cool", ["22 Tasks · Ground Truth"]),
    ]),
    tabsWrap,
    viewHost,
  );

  const macosFlow = el("div", "study__flow", [
    el("div", "study__flow-card", [
      el("span", "study__flow-kicker", ["Zero Focus Steal"]),
      el("span", "study__flow-title", ["CGEventPostToPid"]),
      el("p", "study__flow-desc", [
        "Dispatches background input directly by PID without moving the user's cursor; restores frontmost app in ~270ms.",
      ]),
    ]),
    el("div", "study__flow-card", [
      el("span", "study__flow-kicker", ["Cross-OS Parity"]),
      el("span", "study__flow-title", ["macOS AX ↔ AT-SPI"]),
      el("p", "study__flow-desc", [
        "Maps native macOS Accessibility roles to AT-SPI semantics with a click-through agent cursor excluded from screenshots.",
      ]),
    ]),
    el("div", "study__flow-card", [
      el("span", "study__flow-kicker", ["Remote & Guarded"]),
      el("span", "study__flow-title", ["SSH Unix Socket MCP"]),
      el("p", "study__flow-desc", [
        "Supports Unix-socket-over-SSH remote MCP access alongside security-prompt guardrails.",
      ]),
    ]),
  ]);

  body.append(
    panel,
    macosFlow,
    buildStats([
      {
        value: "104 commits",
        label: "Authored by Israel on fork (upstream created the Linux MCP server)",
      },
      {
        value: "100% Hard",
        label: "Lifted Hard pass rate 69% → 100% (Terra) and 75% → 100% (Sonnet 5.5)",
        tone: "cool",
      },
      {
        value: "1.03× no-a11y",
        label: "Ablation confirms accessibility-tree grounding drives the 2×+ speedup",
        tone: "warm",
      },
    ]),
  );

  article.append(body);
  root.append(article);
}

function renderStudy(root: HTMLElement, signal: AbortSignal): void {
  root.replaceChildren();
  const study = root.dataset.study;

  if (!isStudyId(study)) {
    const fallback = el("div", "study", [
      el("p", "study__fallback", [
        `Unknown case study "${study ?? ""}". Expected one of: anabasis, hail, auction, agents.`,
      ]),
    ]);
    root.append(fallback);
    return;
  }

  switch (study) {
    case "anabasis":
      renderAnabasis(root, signal);
      return;
    case "hail":
      renderHail(root, signal);
      return;
    case "auction":
      renderAuction(root, signal);
      return;
    case "agents":
      renderAgents(root, signal);
      return;
    default: {
      const _exhaustive: never = study;
      return _exhaustive;
    }
  }
}

export function mountStudies(root: HTMLElement): void {
  cleanups.get(root)?.();
  cleanups.delete(root);

  let controller = new AbortController();
  renderStudy(root, controller.signal);

  const observer = new MutationObserver(() => {
    controller.abort();
    controller = new AbortController();
    renderStudy(root, controller.signal);
  });
  observer.observe(root, {
    attributes: true,
    attributeFilter: ["data-study"],
  });

  cleanups.set(root, () => {
    observer.disconnect();
    controller.abort();
  });
}
