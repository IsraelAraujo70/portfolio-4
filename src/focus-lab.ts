import "./focus-lab.css";

type TargetWindow = "notes" | "queue";
type DeliveryMode = "foreground" | "background";
type StepKey = "priority" | "ax" | "approve";
type ActiveWindow = "notes" | "queue";
type Tone = "idle" | "warn" | "safe";

interface StepSpec {
  readonly key: StepKey;
  readonly buttonLabel: string;
  readonly actionName: string;
}

interface StepState {
  done: boolean;
  via: DeliveryMode | null;
}

const DEFAULT_NOTE = "Ship macOS driver — focus stays here.";

const STEPS: readonly StepSpec[] = [
  { key: "priority", buttonLabel: "1. Set High", actionName: "Priority → High" },
  { key: "ax", buttonLabel: "2. Check AX", actionName: "Verify AX tree" },
  { key: "approve", buttonLabel: "3. Approve", actionName: "Approve #4821" },
];

const HINTS: readonly string[] = [
  "Check the PIDs in both window bars. Only one window owns the task checklist.",
  "Activating a window pulls the shared cursor away from Notes. The other mode sends input to a process ID without raising it.",
  "Finish all 3 Queue steps in order while keeping text in Notes. If focus was already stolen or Notes was clicked, press Retry first.",
];

const cleanups = new WeakMap<HTMLElement, () => void>();
let uidCounter = 0;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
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

function createCursorSvg(): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("class", "fl__cursor-svg");
  svg.setAttribute("viewBox", "0 0 20 20");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("class", "fl__cursor-path");
  path.setAttribute("d", "M3 2.5 L3 16.5 L7.2 12.6 L10.2 18 L12.4 16.9 L9.4 11.6 L15 11.6 Z");
  svg.append(path);
  return svg;
}

function makeDots(): HTMLSpanElement {
  return el("span", "fl__dots", [
    el("span", "fl__dot"),
    el("span", "fl__dot"),
    el("span", "fl__dot"),
  ]);
}

function wireRadioGroup<T extends string>(
  buttons: readonly { readonly value: T; readonly btn: HTMLButtonElement }[],
  getSelected: () => T | null,
  onSelect: (value: T) => void,
  signal: AbortSignal,
): void {
  buttons.forEach((entry, idx) => {
    entry.btn.addEventListener(
      "click",
      () => {
        onSelect(entry.value);
      },
      { signal },
    );

    entry.btn.addEventListener(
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
        const next = buttons[nextIdx];
        if (!next) return;
        onSelect(next.value);
        next.btn.focus();
      },
      { signal },
    );
  });

  // Ensure initial tabIndex is valid before any selection
  const current = getSelected();
  buttons.forEach((entry, idx) => {
    entry.btn.tabIndex = current === null ? (idx === 0 ? 0 : -1) : entry.value === current ? 0 : -1;
  });
}

export function mountFocusLab(host: HTMLElement, signal: AbortSignal): void {
  cleanups.get(host)?.();

  const ac = new AbortController();
  const timers = new Set<number>();
  let ro: ResizeObserver | null = null;

  const schedule = (fn: () => void, ms: number): void => {
    if (ac.signal.aborted) return;
    const id = window.setTimeout(() => {
      timers.delete(id);
      if (ac.signal.aborted) return;
      fn();
    }, ms);
    timers.add(id);
  };

  const clearTimers = (): void => {
    for (const id of timers) {
      window.clearTimeout(id);
    }
    timers.clear();
  };

  const cleanup = (): void => {
    clearTimers();
    ro?.disconnect();
    ro = null;
    ac.abort();
  };

  cleanups.set(host, cleanup);
  if (signal.aborted) {
    cleanup();
  } else {
    signal.addEventListener("abort", cleanup, { once: true, signal: ac.signal });
  }

  const uid = `fl-${++uidCounter}`;

  // Mission state
  let target: TargetWindow | null = null;
  let delivery: DeliveryMode | null = null;
  let activeWindow: ActiveWindow = "notes";
  let focusSteals = 0;
  let notesCorrupted = false;
  let divertedKeys = "";
  let solved = false;
  let busy = false;
  let tone: Tone = "idle";
  let hintLevel = 0;
  let missingTarget = false;
  let missingDelivery = false;
  let lastCursorAnchor: HTMLElement | null = null;
  let statusMessage =
    "Choose a Target window and Delivery mode, then dispatch all 3 Queue steps without losing focus in Notes.";

  const steps: Record<StepKey, StepState> = {
    priority: { done: false, via: null },
    ax: { done: false, via: null },
    approve: { done: false, via: null },
  };

  // Root container
  const root = el("section", "fl");
  root.setAttribute(
    "aria-label",
    "Interactive focus lab: target and delivery mode mission",
  );

  // Mission brief
  const brief = el("p", "fl__brief", [
    "Keep your line intact in Notes while completing all 3 Queue actions without stealing focus.",
  ]);

  // Decision controls: Target + Delivery
  const decisions = el("div", "fl__decisions");

  const targetGroup = el("div", "fl__choice-group");
  const targetLbl = el("span", "fl__group-label", ["Target window"]);
  targetLbl.id = `${uid}-target-lbl`;
  const targetRadiosWrap = el("div", "fl__radios");
  targetRadiosWrap.setAttribute("role", "radiogroup");
  targetRadiosWrap.setAttribute("aria-labelledby", targetLbl.id);

  const targetNotesBtn = el("button", "fl__radio", ["Notes · 4102"]);
  targetNotesBtn.type = "button";
  targetNotesBtn.setAttribute("role", "radio");
  targetNotesBtn.dataset.choice = "notes";

  const targetQueueBtn = el("button", "fl__radio", ["Queue · 4821"]);
  targetQueueBtn.type = "button";
  targetQueueBtn.setAttribute("role", "radio");
  targetQueueBtn.dataset.choice = "queue";

  targetRadiosWrap.append(targetNotesBtn, targetQueueBtn);
  targetGroup.append(targetLbl, targetRadiosWrap);

  const deliveryGroup = el("div", "fl__choice-group");
  const deliveryLbl = el("span", "fl__group-label", ["Delivery mode"]);
  deliveryLbl.id = `${uid}-delivery-lbl`;
  const deliveryRadiosWrap = el("div", "fl__radios");
  deliveryRadiosWrap.setAttribute("role", "radiogroup");
  deliveryRadiosWrap.setAttribute("aria-labelledby", deliveryLbl.id);

  const deliveryFgBtn = el("button", "fl__radio", ["Foreground"]);
  deliveryFgBtn.type = "button";
  deliveryFgBtn.setAttribute("role", "radio");
  deliveryFgBtn.dataset.choice = "foreground";

  const deliveryBgBtn = el("button", "fl__radio", ["Background"]);
  deliveryBgBtn.type = "button";
  deliveryBgBtn.setAttribute("role", "radio");
  deliveryBgBtn.dataset.choice = "background";

  deliveryRadiosWrap.append(deliveryFgBtn, deliveryBgBtn);
  deliveryGroup.append(deliveryLbl, deliveryRadiosWrap);

  decisions.append(targetGroup, deliveryGroup);

  // Desktop stage with two mini windows + animated cursor
  const stage = el("div", "fl__stage");
  const windowsGrid = el("div", "fl__windows");

  // Window 1: Your Notes
  const notesWin = el("div", "fl__win fl__win--notes");
  const notesDots = makeDots();
  notesDots.setAttribute("aria-hidden", "true");
  const notesPill = el("span", "fl__win-pill", ["Focused"]);
  const notesBar = el("div", "fl__bar", [
    notesDots,
    el("span", "fl__win-title", ["Your Notes"]),
    el("span", "fl__win-pid", ["4102"]),
    notesPill,
  ]);

  const notesLabel = el("label", "fl__sr-only", ["Your notes"]);
  notesLabel.htmlFor = `${uid}-notes`;

  const notesInput = el("textarea", "fl__notes");
  notesInput.id = `${uid}-notes`;
  notesInput.rows = 3;
  notesInput.spellcheck = false;
  notesInput.autocomplete = "off";
  notesInput.placeholder = "Type a note here…";
  notesInput.value = DEFAULT_NOTE;

  const notesHint = el("span", "fl__notes-hint", ["Type freely while working"]);
  const notesPulse = el("span", "fl__pulse-dot");
  notesPulse.setAttribute("aria-hidden", "true");
  const notesFoot = el("div", "fl__notes-foot", [notesHint, notesPulse]);

  const notesBody = el("div", "fl__win-body", [notesLabel, notesInput, notesFoot]);
  notesWin.append(notesBar, notesBody);

  // Window 2: Task Queue
  const agentWin = el("div", "fl__win fl__win--agent");
  const agentDots = makeDots();
  agentDots.setAttribute("aria-hidden", "true");
  const agentPill = el("span", "fl__win-pill", ["Idle"]);
  const agentBar = el("div", "fl__bar", [
    agentDots,
    el("span", "fl__win-title", ["Task Queue"]),
    el("span", "fl__win-pid", ["4821"]),
    agentPill,
  ]);

  const priorityChip = el("span", "fl__chip", ["Normal"]);
  const rowPriority = el("div", "fl__task-row", [
    el("span", "fl__task-label", ["Priority"]),
    priorityChip,
  ]);
  rowPriority.dataset.step = "priority";

  const axCheckBox = el("span", "fl__check", [""]);
  axCheckBox.setAttribute("aria-hidden", "true");
  const rowAx = el("div", "fl__task-row", [
    el("span", "fl__task-left", [
      axCheckBox,
      el("span", "fl__task-label", ["Check AX tree"]),
    ]),
  ]);
  rowAx.dataset.step = "ax";

  const approveText = el("span", "fl__task-label", ["Approve #4821"]);
  const rowApprove = el("div", "fl__task-row fl__task-row--cta", [approveText]);
  rowApprove.dataset.step = "approve";

  const stepRows: Record<StepKey, HTMLDivElement> = {
    priority: rowPriority,
    ax: rowAx,
    approve: rowApprove,
  };

  const tasksCol = el("div", "fl__tasks", [rowPriority, rowAx, rowApprove]);

  const strayKeysEl = el("code", "fl__stray-keys");
  const strayBox = el("div", "fl__stray", [
    el("span", "fl__stray-label", ["Stray keys:"]),
    strayKeysEl,
  ]);
  strayBox.hidden = true;

  const agentBody = el("div", "fl__win-body fl__agent-body", [tasksCol, strayBox]);
  agentWin.append(agentBar, agentBody);

  windowsGrid.append(notesWin, agentWin);

  // Cursor & click ripple overlays
  const cursorTag = el("span", "fl__cursor-tag", ["Cursor"]);
  const cursorEl = el("div", "fl__cursor", [createCursorSvg(), cursorTag]);
  cursorEl.setAttribute("aria-hidden", "true");
  cursorEl.dataset.visible = "false";
  cursorEl.dataset.kind = "shared";
  cursorEl.dataset.hijacked = "false";
  cursorEl.dataset.clicking = "false";

  const rippleEl = el("span", "fl__ripple");
  rippleEl.setAttribute("aria-hidden", "true");
  rippleEl.dataset.active = "false";
  rippleEl.dataset.tone = "safe";

  stage.append(windowsGrid, rippleEl, cursorEl);

  // Dispatch step buttons
  const stepsWrap = el("div", "fl__steps-wrap");
  const stepsLabel = el("span", "fl__group-label", ["Dispatch agent steps"]);
  const stepsBar = el("div", "fl__steps");
  stepsBar.setAttribute("role", "group");
  stepsBar.setAttribute("aria-label", "Dispatch agent steps");

  const stepButtons: Record<StepKey, HTMLButtonElement> = {
    priority: el("button", "fl__step-btn", ["1. Set High"]),
    ax: el("button", "fl__step-btn", ["2. Check AX"]),
    approve: el("button", "fl__step-btn", ["3. Approve"]),
  };

  for (const spec of STEPS) {
    const btn = stepButtons[spec.key];
    btn.type = "button";
    btn.dataset.step = spec.key;
    // Keep Notes focused if the visitor was actively typing there and clicks with a pointer
    btn.addEventListener(
      "mousedown",
      (event) => {
        if (document.activeElement === notesInput) {
          event.preventDefault();
        }
      },
      { signal: ac.signal },
    );
    btn.addEventListener(
      "click",
      () => {
        dispatchStep(spec.key);
      },
      { signal: ac.signal },
    );
    stepsBar.append(btn);
  }
  stepsWrap.append(stepsLabel, stepsBar);

  // Live check pills
  const queueCheckVal = el("span", "fl__check-v", ["0 / 3"]);
  const queueCheckPill = el("div", "fl__check-pill", [
    el("span", "fl__check-k", ["Queue task"]),
    queueCheckVal,
  ]);

  const stealsCheckVal = el("span", "fl__check-v", ["0"]);
  const stealsCheckPill = el("div", "fl__check-pill", [
    el("span", "fl__check-k", ["Focus steals"]),
    stealsCheckVal,
  ]);

  const notesCheckVal = el("span", "fl__check-v", ["Intact"]);
  const notesCheckPill = el("div", "fl__check-pill", [
    el("span", "fl__check-k", ["Notes text"]),
    notesCheckVal,
  ]);

  const checksGrid = el("div", "fl__checks", [
    queueCheckPill,
    stealsCheckPill,
    notesCheckPill,
  ]);
  checksGrid.setAttribute("aria-label", "Mission checks");

  // Status + progressive hint
  const noteEl = el("p", "fl__note");
  noteEl.setAttribute("aria-live", "polite");

  const hintBox = el("p", "fl__hint-box");
  hintBox.hidden = true;

  const statusBox = el("div", "fl__status", [noteEl, hintBox]);

  // Footer controls: Verify, Hint, Retry
  const verifyBtn = el("button", "fl__btn fl__btn--verify", ["Verify"]);
  verifyBtn.type = "button";
  verifyBtn.dataset.act = "verify";

  const hintBtn = el("button", "fl__btn fl__btn--ghost", ["Hint"]);
  hintBtn.type = "button";
  hintBtn.dataset.act = "hint";

  const retryBtn = el("button", "fl__btn fl__btn--ghost", ["Retry"]);
  retryBtn.type = "button";
  retryBtn.dataset.act = "retry";

  const controls = el("div", "fl__controls", [
    verifyBtn,
    el("div", "fl__controls-right", [hintBtn, retryBtn]),
  ]);

  root.append(
    brief,
    decisions,
    stage,
    stepsWrap,
    checksGrid,
    statusBox,
    controls,
  );
  host.replaceChildren(root);

  // Helpers
  const doneCount = (): number =>
    (steps.priority.done ? 1 : 0) +
    (steps.ax.done ? 1 : 0) +
    (steps.approve.done ? 1 : 0);

  const isNotesEmpty = (): boolean => notesInput.value.trim().length === 0;

  const isNotesIntact = (): boolean =>
    !notesCorrupted && divertedKeys.length === 0 && !isNotesEmpty();

  const positionCursorOn = (anchor: HTMLElement, offsetX = 0.55, offsetY = 0.52): { x: number; y: number } => {
    const stageRect = stage.getBoundingClientRect();
    const targetRect = anchor.getBoundingClientRect();
    const cursorRect = cursorEl.getBoundingClientRect();
    const cursorW = Math.max(92, Math.ceil(cursorRect.width));
    const cursorH = Math.max(26, Math.ceil(cursorRect.height));
    const rawX = targetRect.left - stageRect.left + targetRect.width * offsetX;
    const rawY = targetRect.top - stageRect.top + targetRect.height * offsetY;
    const maxX = Math.max(8, stageRect.width - cursorW - 8);
    const maxY = Math.max(8, stageRect.height - cursorH - 6);
    const x = Math.max(8, Math.min(maxX, rawX));
    const y = Math.max(8, Math.min(maxY, rawY));
    cursorEl.style.setProperty("--cx", `${x.toFixed(1)}px`);
    cursorEl.style.setProperty("--cy", `${y.toFixed(1)}px`);
    lastCursorAnchor = anchor;
    return { x, y };
  };

  const triggerRipple = (x: number, y: number, rippleTone: "warn" | "safe"): void => {
    rippleEl.style.setProperty("--rx", `${x.toFixed(1)}px`);
    rippleEl.style.setProperty("--ry", `${y.toFixed(1)}px`);
    rippleEl.dataset.tone = rippleTone;
    rippleEl.dataset.active = "false";
    // Force reflow only when animations are enabled so repeated clicks replay smoothly
    if (!prefersReducedMotion()) {
      void rippleEl.offsetWidth;
    }
    rippleEl.dataset.active = "true";
    schedule(() => {
      rippleEl.dataset.active = "false";
    }, prefersReducedMotion() ? 180 : 420);
  };

  const joltNotes = (): void => {
    if (prefersReducedMotion()) return;
    notesWin.dataset.jolt = "false";
    void notesWin.offsetWidth;
    notesWin.dataset.jolt = "true";
    schedule(() => {
      notesWin.dataset.jolt = "false";
    }, 280);
  };

  const pickHintText = (level: number): string => {
    const idx = Math.max(0, Math.min(HINTS.length - 1, level - 1));
    // Tailor first hint to the user's current mistake when applicable
    if (level === 1) {
      if (target === "notes" || notesCorrupted) {
        return HINTS[0] ?? "";
      }
      if (delivery === "foreground" || focusSteals > 0) {
        return HINTS[1] ?? "";
      }
    }
    return HINTS[idx] ?? HINTS[0] ?? "";
  };

  const render = (): void => {
    const count = doneCount();
    const notesEmpty = isNotesEmpty();
    const notesOk = isNotesIntact();
    const allReady = count === 3 && focusSteals === 0 && activeWindow === "notes" && notesOk;

    root.dataset.tone = tone;
    root.dataset.delivery = delivery ?? "none";

    // Target radios
    targetGroup.dataset.missing = String(missingTarget);
    const targetEntries: readonly [TargetWindow, HTMLButtonElement][] = [
      ["notes", targetNotesBtn],
      ["queue", targetQueueBtn],
    ];
    targetEntries.forEach(([val, btn], idx) => {
      const checked = target === val;
      btn.setAttribute("aria-checked", String(checked));
      btn.tabIndex = target === null ? (idx === 0 ? 0 : -1) : checked ? 0 : -1;
    });

    // Delivery radios
    deliveryGroup.dataset.missing = String(missingDelivery);
    const deliveryEntries: readonly [DeliveryMode, HTMLButtonElement][] = [
      ["foreground", deliveryFgBtn],
      ["background", deliveryBgBtn],
    ];
    deliveryEntries.forEach(([val, btn], idx) => {
      const checked = delivery === val;
      btn.setAttribute("aria-checked", String(checked));
      btn.tabIndex = delivery === null ? (idx === 0 ? 0 : -1) : checked ? 0 : -1;
    });

    // Window 1: Your Notes
    const stolen = activeWindow !== "notes";
    notesWin.dataset.active = String(!stolen);
    notesWin.dataset.stolen = String(stolen);
    notesWin.dataset.corrupted = String(notesCorrupted);

    if (notesCorrupted) {
      notesPill.textContent = "Corrupted";
      notesPill.dataset.tone = "warn";
      notesHint.textContent = "Agent clicked inside Notes!";
      notesHint.dataset.tone = "warn";
      notesPulse.dataset.state = "warn";
    } else if (stolen) {
      notesPill.textContent = "Focus lost";
      notesPill.dataset.tone = "warn";
      notesHint.textContent = "Focus stolen — click Notes to recover";
      notesHint.dataset.tone = "warn";
      notesPulse.dataset.state = "warn";
    } else if (notesEmpty) {
      notesPill.textContent = "Empty";
      notesPill.dataset.tone = "warn";
      notesHint.textContent = "Keep a line of text in Notes";
      notesHint.dataset.tone = "warn";
      notesPulse.dataset.state = "warn";
    } else if (solved || (count > 0 && focusSteals === 0 && delivery === "background")) {
      notesPill.textContent = "Focused";
      notesPill.dataset.tone = "safe";
      notesHint.textContent = "Stayed focused · text intact";
      notesHint.dataset.tone = "safe";
      notesPulse.dataset.state = "safe";
    } else {
      notesPill.textContent = "Focused";
      notesPill.dataset.tone = "blue";
      notesHint.textContent = "Type freely while dispatching";
      notesHint.dataset.tone = "idle";
      notesPulse.dataset.state = "idle";
    }

    // Window 2: Task Queue
    agentWin.dataset.active = String(activeWindow === "queue");
    if (activeWindow === "queue") {
      agentPill.textContent = "Stole focus";
      agentPill.dataset.tone = "warn";
    } else if (count === 3 && focusSteals === 0) {
      agentPill.textContent = "Done · PID";
      agentPill.dataset.tone = "safe";
    } else if (count > 0 && delivery === "background") {
      agentPill.textContent = "By PID";
      agentPill.dataset.tone = "safe";
    } else {
      agentPill.textContent = "Idle";
      agentPill.dataset.tone = "idle";
    }

    // Queue task rows
    rowPriority.dataset.done = String(steps.priority.done);
    rowPriority.dataset.via = steps.priority.via ?? "";
    priorityChip.textContent = steps.priority.done ? "High" : "Normal";

    rowAx.dataset.done = String(steps.ax.done);
    rowAx.dataset.via = steps.ax.via ?? "";
    axCheckBox.textContent = steps.ax.done ? "✓" : "";

    rowApprove.dataset.done = String(steps.approve.done);
    rowApprove.dataset.via = steps.approve.via ?? "";
    approveText.textContent = steps.approve.done ? "Approved ✓" : "Approve #4821";

    // Stray keys tray
    if (divertedKeys.length > 0) {
      strayBox.hidden = false;
      strayKeysEl.textContent = divertedKeys.slice(-18);
    } else {
      strayBox.hidden = true;
      strayKeysEl.textContent = "";
    }

    // Step dispatch buttons
    for (const spec of STEPS) {
      const btn = stepButtons[spec.key];
      const st = steps[spec.key];
      btn.disabled = busy || st.done;
      btn.dataset.done = String(st.done);
      btn.dataset.via = st.via ?? "";
      btn.textContent = st.done ? `${spec.buttonLabel} ✓` : spec.buttonLabel;
    }

    // Live checks
    queueCheckVal.textContent = `${count} / 3`;
    queueCheckPill.dataset.tone =
      count === 3 ? (focusSteals > 0 ? "warn" : "safe") : "idle";

    stealsCheckVal.textContent = String(focusSteals);
    stealsCheckPill.dataset.tone =
      focusSteals > 0 ? "warn" : count > 0 ? "safe" : "idle";

    if (notesCorrupted) {
      notesCheckVal.textContent = "Altered";
      notesCheckPill.dataset.tone = "warn";
    } else if (divertedKeys.length > 0) {
      notesCheckVal.textContent = `${divertedKeys.length} stray`;
      notesCheckPill.dataset.tone = "warn";
    } else if (notesEmpty) {
      notesCheckVal.textContent = "Empty";
      notesCheckPill.dataset.tone = "warn";
    } else {
      notesCheckVal.textContent = "Intact";
      notesCheckPill.dataset.tone = count > 0 ? "safe" : "idle";
    }

    // Status & hint
    noteEl.textContent = statusMessage;
    if (hintLevel > 0) {
      hintBox.hidden = false;
      hintBox.textContent = `Hint ${hintLevel}/${HINTS.length}: ${pickHintText(hintLevel)}`;
      hintBtn.textContent = hintLevel < HINTS.length ? "Next hint" : "Hide hint";
    } else {
      hintBox.hidden = true;
      hintBox.textContent = "";
      hintBtn.textContent = "Hint";
    }

    // Verify button
    verifyBtn.disabled = busy;
    verifyBtn.dataset.ready = String(allReady);
    verifyBtn.textContent = solved ? "Verified ✓" : "Verify";
  };

  const dispatchStep = (stepKey: StepKey): void => {
    if (busy) return;

    const spec = STEPS.find((s) => s.key === stepKey);
    if (!spec) return;

    missingTarget = target === null;
    missingDelivery = delivery === null;
    if (target === null || delivery === null) {
      tone = "warn";
      statusMessage =
        target === null && delivery === null
          ? "Pick both a Target window and a Delivery mode before dispatching a step."
          : target === null
            ? "Pick a Target window first."
            : "Pick a Delivery mode first.";
      render();
      return;
    }

    if (target === "queue" && steps[stepKey].done) {
      statusMessage = `${spec.actionName} is already done.`;
      render();
      return;
    }

    if (
      target === "queue" &&
      stepKey === "approve" &&
      (!steps.priority.done || !steps.ax.done)
    ) {
      tone = "warn";
      statusMessage = "Complete steps 1 and 2 before approving #4821.";
      render();
      return;
    }

    const chosenTarget = target;
    const chosenDelivery = delivery;
    const glideMs = prefersReducedMotion() ? 0 : 300;
    busy = true;

    // Configure cursor appearance
    if (chosenDelivery === "foreground") {
      cursorEl.dataset.kind = "shared";
      cursorEl.dataset.hijacked = "false";
      cursorTag.textContent = "Your cursor";
      if (cursorEl.dataset.visible !== "true") {
        positionCursorOn(notesInput, 0.55, 0.55);
      }
      cursorEl.dataset.visible = "true";
    } else {
      cursorEl.dataset.kind = "ghost";
      cursorEl.dataset.hijacked = "false";
      cursorTag.textContent = "Agent PID";
      if (cursorEl.dataset.visible !== "true") {
        const entryAnchor = chosenTarget === "queue" ? agentBar : notesBar;
        positionCursorOn(entryAnchor, 0.72, 0.9);
      }
      cursorEl.dataset.visible = "true";
    }

    render();

    const destEl = chosenTarget === "queue" ? stepRows[stepKey] : notesInput;

    const moveAndClick = (): void => {
      const pt = positionCursorOn(destEl, 0.58, 0.52);
      if (chosenDelivery === "foreground" && chosenTarget === "queue") {
        cursorEl.dataset.hijacked = "true";
        cursorTag.textContent = "Hijacked";
      }

      const land = (): void => {
        cursorEl.dataset.clicking = "true";
        schedule(() => {
          cursorEl.dataset.clicking = "false";
        }, prefersReducedMotion() ? 80 : 160);

        if (chosenTarget === "notes") {
          // Wrong target: event lands inside Notes
          triggerRipple(pt.x, pt.y, "warn");
          joltNotes();
          notesCorrupted = true;
          if (!notesInput.value.includes("[click]")) {
            notesInput.value = notesInput.value.trimEnd()
              ? `${notesInput.value.trimEnd()} [click]`
              : "[click]";
          }
          tone = "warn";
          statusMessage =
            "Misdirected click landed in Notes (PID 4102) and altered your draft — Task Queue did not change. Check your Target and retry.";
          busy = false;
          render();
          return;
        }

        // Target is Task Queue (PID 4821)
        const row = stepRows[stepKey];
        if (chosenDelivery === "foreground") {
          triggerRipple(pt.x, pt.y, "warn");
          row.dataset.hit = "warn";
          schedule(() => {
            row.dataset.hit = "";
          }, prefersReducedMotion() ? 160 : 420);

          steps[stepKey] = { done: true, via: "foreground" };
          activeWindow = "queue";
          focusSteals += 1;
          joltNotes();
          tone = "warn";
          statusMessage = `${spec.actionName} ran, but Foreground delivery stole focus from Notes (${focusSteals} ${focusSteals === 1 ? "steal" : "steals"}) and pulled your cursor away.`;
          busy = false;
          render();
          return;
        }

        // Background PID delivery to Task Queue (PID 4821)
        triggerRipple(pt.x, pt.y, "safe");
        row.dataset.hit = "safe";
        agentWin.dataset.pidPulse = "true";
        schedule(() => {
          row.dataset.hit = "";
          agentWin.dataset.pidPulse = "false";
        }, prefersReducedMotion() ? 160 : 460);

        steps[stepKey] = { done: true, via: "background" };
        const count = doneCount();
        const cleanSoFar = focusSteals === 0 && activeWindow === "notes" && isNotesIntact();
        if (count === 3 && cleanSoFar) {
          tone = "safe";
          statusMessage =
            "All 3 Queue steps dispatched via PID with 0 focus steals. Press Verify to complete.";
        } else if (count === 3) {
          tone = "warn";
          statusMessage =
            "All 3 Queue steps are done, but an earlier action disrupted Notes. Press Verify to check or Retry for a clean run.";
        } else if (cleanSoFar) {
          tone = "safe";
          statusMessage = `${spec.actionName} sent to PID 4821 in the background — Notes stayed focused (${count}/3).`;
        } else {
          tone = "warn";
          statusMessage = `${spec.actionName} sent by PID (${count}/3), though an earlier focus steal or edit still needs a clean Retry.`;
        }
        busy = false;
        render();
      };

      if (glideMs === 0) {
        land();
      } else {
        schedule(land, glideMs);
      }
    };

    if (glideMs === 0) {
      moveAndClick();
    } else {
      // One short frame delay so the starting transform commits before gliding
      schedule(moveAndClick, 24);
    }
  };

  const verifyMission = (): void => {
    if (busy) return;
    const count = doneCount();
    const queueOk = count === 3;
    const focusOk = focusSteals === 0 && activeWindow === "notes";
    const notesEmpty = isNotesEmpty();
    const notesOk = !notesCorrupted && divertedKeys.length === 0 && !notesEmpty;

    if (queueOk && focusOk && notesOk) {
      tone = "safe";
      hintLevel = 0;
      statusMessage =
        "Verified! All 3 Queue steps finished via background PID delivery with 0 focus steals and your Notes text intact.";
      const shouldEmit = !solved;
      solved = true;
      render();
      if (shouldEmit) {
        host.dispatchEvent(new Event("solved", { bubbles: true }));
      }
      return;
    }

    tone = "warn";
    const issues: string[] = [];
    if (!queueOk) {
      issues.push(`complete all 3 Queue steps (${count}/3 done)`);
    }
    if (!focusOk) {
      issues.push(
        focusSteals > 0
          ? `keep 0 focus steals (${focusSteals} recorded)`
          : "keep focus in Notes",
      );
    }
    if (notesCorrupted) {
      issues.push("keep agent clicks out of Notes");
    } else if (divertedKeys.length > 0) {
      issues.push("avoid stray keystrokes leaking to the other window");
    } else if (notesEmpty) {
      issues.push("keep a line of text inside Notes");
    }

    statusMessage = `Not passed yet — ${issues.join("; ")}. Adjust your setup or press Retry.`;
    render();
  };

  const retryMission = (): void => {
    clearTimers();
    busy = false;
    solved = false;
    activeWindow = "notes";
    focusSteals = 0;
    divertedKeys = "";
    const restoreNote = notesCorrupted || isNotesEmpty();
    notesCorrupted = false;
    if (restoreNote) {
      notesInput.value = DEFAULT_NOTE;
    }
    steps.priority = { done: false, via: null };
    steps.ax = { done: false, via: null };
    steps.approve = { done: false, via: null };
    missingTarget = false;
    missingDelivery = false;
    hintLevel = 0;
    tone = "idle";
    lastCursorAnchor = null;
    cursorEl.dataset.visible = "false";
    cursorEl.dataset.hijacked = "false";
    cursorEl.dataset.clicking = "false";
    rippleEl.dataset.active = "false";
    agentWin.dataset.pidPulse = "false";
    notesWin.dataset.jolt = "false";
    for (const spec of STEPS) {
      stepRows[spec.key].dataset.hit = "";
    }
    statusMessage =
      "Clean slate — pick or adjust Target and Delivery, then dispatch step 1.";
    render();
  };

  // Wire radio groups
  wireRadioGroup<TargetWindow>(
    [
      { value: "notes", btn: targetNotesBtn },
      { value: "queue", btn: targetQueueBtn },
    ],
    () => target,
    (val) => {
      target = val;
      missingTarget = false;
      if (tone === "warn" && focusSteals === 0 && !notesCorrupted) {
        tone = "idle";
      }
      statusMessage =
        val === "notes"
          ? "Target set to Notes (PID 4102)."
          : "Target set to Task Queue (PID 4821).";
      render();
    },
    ac.signal,
  );

  wireRadioGroup<DeliveryMode>(
    [
      { value: "foreground", btn: deliveryFgBtn },
      { value: "background", btn: deliveryBgBtn },
    ],
    () => delivery,
    (val) => {
      delivery = val;
      missingDelivery = false;
      if (tone === "warn" && focusSteals === 0 && !notesCorrupted) {
        tone = "idle";
      }
      statusMessage =
        val === "foreground"
          ? "Delivery set to Foreground (activates target window)."
          : "Delivery set to Background (dispatches directly by PID).";
      render();
    },
    ac.signal,
  );

  // Scoped strictly to Notes textarea — never intercepts keyboard globally
  notesInput.addEventListener(
    "pointerdown",
    () => {
      if (activeWindow === "queue") {
        activeWindow = "notes";
        statusMessage =
          "You clicked back into Notes to recover focus (previous focus steals still count until Retry).";
        render();
      }
    },
    { signal: ac.signal },
  );

  notesInput.addEventListener(
    "beforeinput",
    (event) => {
      if (
        activeWindow === "queue" &&
        event.inputType === "insertText" &&
        typeof event.data === "string" &&
        event.data.length > 0
      ) {
        event.preventDefault();
        divertedKeys += event.data;
        tone = "warn";
        statusMessage = `Focus is still stolen by Task Queue — "${event.data}" spilled into the wrong window.`;
        render();
      }
    },
    { signal: ac.signal },
  );

  notesInput.addEventListener(
    "input",
    () => {
      if (!notesCorrupted && divertedKeys.length === 0 && isNotesEmpty()) {
        tone = "warn";
      } else if (tone === "warn" && focusSteals === 0 && !notesCorrupted && !isNotesEmpty()) {
        tone = "idle";
      }
      render();
    },
    { signal: ac.signal },
  );

  // Footer actions
  verifyBtn.addEventListener("click", verifyMission, { signal: ac.signal });

  hintBtn.addEventListener(
    "click",
    () => {
      hintLevel = hintLevel >= HINTS.length ? 0 : hintLevel + 1;
      render();
    },
    { signal: ac.signal },
  );

  retryBtn.addEventListener("click", retryMission, { signal: ac.signal });

  // Keep visible cursor aligned immediately if the container resizes
  if (typeof ResizeObserver !== "undefined") {
    ro = new ResizeObserver(() => {
      if (lastCursorAnchor && cursorEl.dataset.visible === "true") {
        cursorEl.dataset.snap = "true";
        positionCursorOn(lastCursorAnchor, 0.58, 0.52);
        void cursorEl.offsetWidth;
        cursorEl.dataset.snap = "false";
      }
    });
    ro.observe(stage);
  }

  render();
}
