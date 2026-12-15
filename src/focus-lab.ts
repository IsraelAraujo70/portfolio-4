import "./focus-lab.css";
import { t } from "./i18n";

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

const DEFAULT_NOTE = t(
  "Ship macOS driver — focus stays here.",
  "Lançar o driver do macOS — o foco fica aqui.",
);

const STEPS: readonly StepSpec[] = [
  {
    key: "priority",
    buttonLabel: t("1. Set High", "1. Definir Alta"),
    actionName: t("Priority → High", "Prioridade → Alta"),
  },
  {
    key: "ax",
    buttonLabel: t("2. Check AX", "2. Verificar AX"),
    actionName: t("Verify AX tree", "Verificar árvore AX"),
  },
  {
    key: "approve",
    buttonLabel: t("3. Approve", "3. Aprovar"),
    actionName: t("Approve #4821", "Aprovar #4821"),
  },
];

const HINTS: readonly string[] = [
  t(
    "Check the PIDs in both window bars. Only one window owns the task checklist.",
    "Confira os PIDs nas barras das duas janelas. Só uma delas é dona da lista de tarefas.",
  ),
  t(
    "Activating a window pulls the shared cursor away from Notes. The other mode sends input to a process ID without raising it.",
    "Ativar uma janela tira o cursor compartilhado do Notas. O outro modo envia a entrada para um ID de processo sem trazê-lo para a frente.",
  ),
  t(
    "Finish all 3 Queue steps in order while keeping text in Notes. If focus was already stolen or Notes was clicked, press Retry first.",
    "Conclua as 3 etapas da Fila em ordem, mantendo o texto no Notas. Se o foco já foi roubado ou você clicou no Notas, aperte Tentar de novo primeiro.",
  ),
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
  path.setAttribute(
    "d",
    "M3 2.5 L3 16.5 L7.2 12.6 L10.2 18 L12.4 16.9 L9.4 11.6 L15 11.6 Z",
  );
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
    entry.btn.tabIndex =
      current === null
        ? idx === 0
          ? 0
          : -1
        : entry.value === current
          ? 0
          : -1;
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
    signal.addEventListener("abort", cleanup, {
      once: true,
      signal: ac.signal,
    });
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
  let statusMessage = t(
    "Choose a Target window and Delivery mode, then dispatch all 3 Queue steps without losing focus in Notes.",
    "Escolha uma janela de destino e um modo de envio, depois dispare as 3 etapas da Fila sem perder o foco no Notas.",
  );

  const steps: Record<StepKey, StepState> = {
    priority: { done: false, via: null },
    ax: { done: false, via: null },
    approve: { done: false, via: null },
  };

  // Root container
  const root = el("section", "fl");
  root.setAttribute(
    "aria-label",
    t(
      "Interactive focus lab: target and delivery mode mission",
      "Laboratório de foco interativo: missão de janela de destino e modo de envio",
    ),
  );

  // Mission brief
  const brief = el("p", "fl__brief", [
    t(
      "Keep your line intact in Notes while completing all 3 Queue actions without stealing focus.",
      "Mantenha sua linha intacta no Notas enquanto conclui as 3 ações da Fila sem roubar o foco.",
    ),
  ]);

  // Decision controls: Target + Delivery
  const decisions = el("div", "fl__decisions");

  const targetGroup = el("div", "fl__choice-group");
  const targetLbl = el("span", "fl__group-label", [
    t("Target window", "Janela de destino"),
  ]);
  targetLbl.id = `${uid}-target-lbl`;
  const targetRadiosWrap = el("div", "fl__radios");
  targetRadiosWrap.setAttribute("role", "radiogroup");
  targetRadiosWrap.setAttribute("aria-labelledby", targetLbl.id);

  const targetNotesBtn = el("button", "fl__radio", [
    t("Notes · 4102", "Notas · 4102"),
  ]);
  targetNotesBtn.type = "button";
  targetNotesBtn.setAttribute("role", "radio");
  targetNotesBtn.dataset.choice = "notes";

  const targetQueueBtn = el("button", "fl__radio", [
    t("Queue · 4821", "Fila · 4821"),
  ]);
  targetQueueBtn.type = "button";
  targetQueueBtn.setAttribute("role", "radio");
  targetQueueBtn.dataset.choice = "queue";

  targetRadiosWrap.append(targetNotesBtn, targetQueueBtn);
  targetGroup.append(targetLbl, targetRadiosWrap);

  const deliveryGroup = el("div", "fl__choice-group");
  const deliveryLbl = el("span", "fl__group-label", [
    t("Delivery mode", "Modo de envio"),
  ]);
  deliveryLbl.id = `${uid}-delivery-lbl`;
  const deliveryRadiosWrap = el("div", "fl__radios");
  deliveryRadiosWrap.setAttribute("role", "radiogroup");
  deliveryRadiosWrap.setAttribute("aria-labelledby", deliveryLbl.id);

  const deliveryFgBtn = el("button", "fl__radio", [
    t("Foreground", "Primeiro plano"),
  ]);
  deliveryFgBtn.type = "button";
  deliveryFgBtn.setAttribute("role", "radio");
  deliveryFgBtn.dataset.choice = "foreground";

  const deliveryBgBtn = el("button", "fl__radio", [
    t("Background", "Segundo plano"),
  ]);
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
  const notesPill = el("span", "fl__win-pill", [t("Focused", "Em foco")]);
  const notesBar = el("div", "fl__bar", [
    notesDots,
    el("span", "fl__win-title", [t("Your Notes", "Suas Notas")]),
    el("span", "fl__win-pid", ["4102"]),
    notesPill,
  ]);

  const notesLabel = el("label", "fl__sr-only", [
    t("Your notes", "Suas notas"),
  ]);
  notesLabel.htmlFor = `${uid}-notes`;

  const notesInput = el("textarea", "fl__notes");
  notesInput.id = `${uid}-notes`;
  notesInput.rows = 3;
  notesInput.spellcheck = false;
  notesInput.autocomplete = "off";
  notesInput.placeholder = t("Type a note here…", "Digite uma nota aqui…");
  notesInput.value = DEFAULT_NOTE;

  const notesHint = el("span", "fl__notes-hint", [
    t("Type freely while working", "Digite à vontade enquanto trabalha"),
  ]);
  const notesPulse = el("span", "fl__pulse-dot");
  notesPulse.setAttribute("aria-hidden", "true");
  const notesFoot = el("div", "fl__notes-foot", [notesHint, notesPulse]);

  const notesBody = el("div", "fl__win-body", [
    notesLabel,
    notesInput,
    notesFoot,
  ]);
  notesWin.append(notesBar, notesBody);

  // Window 2: Task Queue
  const agentWin = el("div", "fl__win fl__win--agent");
  const agentDots = makeDots();
  agentDots.setAttribute("aria-hidden", "true");
  const agentPill = el("span", "fl__win-pill", [t("Idle", "Ocioso")]);
  const agentBar = el("div", "fl__bar", [
    agentDots,
    el("span", "fl__win-title", [t("Task Queue", "Fila de tarefas")]),
    el("span", "fl__win-pid", ["4821"]),
    agentPill,
  ]);

  const priorityChip = el("span", "fl__chip", [t("Normal", "Normal")]);
  const rowPriority = el("div", "fl__task-row", [
    el("span", "fl__task-label", [t("Priority", "Prioridade")]),
    priorityChip,
  ]);
  rowPriority.dataset.step = "priority";

  const axCheckBox = el("span", "fl__check", [""]);
  axCheckBox.setAttribute("aria-hidden", "true");
  const rowAx = el("div", "fl__task-row", [
    el("span", "fl__task-left", [
      axCheckBox,
      el("span", "fl__task-label", [t("Check AX tree", "Verificar árvore AX")]),
    ]),
  ]);
  rowAx.dataset.step = "ax";

  const approveText = el("span", "fl__task-label", [
    t("Approve #4821", "Aprovar #4821"),
  ]);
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
    el("span", "fl__stray-label", [t("Stray keys:", "Teclas desviadas:")]),
    strayKeysEl,
  ]);
  strayBox.hidden = true;

  const agentBody = el("div", "fl__win-body fl__agent-body", [
    tasksCol,
    strayBox,
  ]);
  agentWin.append(agentBar, agentBody);

  windowsGrid.append(notesWin, agentWin);

  // Cursor & click ripple overlays
  const cursorTag = el("span", "fl__cursor-tag", [t("Cursor", "Cursor")]);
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
  const stepsLabel = el("span", "fl__group-label", [
    t("Dispatch agent steps", "Disparar etapas do agente"),
  ]);
  const stepsBar = el("div", "fl__steps");
  stepsBar.setAttribute("role", "group");
  stepsBar.setAttribute(
    "aria-label",
    t("Dispatch agent steps", "Disparar etapas do agente"),
  );

  const stepButtons: Record<StepKey, HTMLButtonElement> = {
    priority: el("button", "fl__step-btn", [
      t("1. Set High", "1. Definir Alta"),
    ]),
    ax: el("button", "fl__step-btn", [t("2. Check AX", "2. Verificar AX")]),
    approve: el("button", "fl__step-btn", [t("3. Approve", "3. Aprovar")]),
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
    el("span", "fl__check-k", [t("Queue task", "Tarefa da Fila")]),
    queueCheckVal,
  ]);

  const stealsCheckVal = el("span", "fl__check-v", ["0"]);
  const stealsCheckPill = el("div", "fl__check-pill", [
    el("span", "fl__check-k", [t("Focus steals", "Roubos de foco")]),
    stealsCheckVal,
  ]);

  const notesCheckVal = el("span", "fl__check-v", [t("Intact", "Intacto")]);
  const notesCheckPill = el("div", "fl__check-pill", [
    el("span", "fl__check-k", [t("Notes text", "Texto do Notas")]),
    notesCheckVal,
  ]);

  const checksGrid = el("div", "fl__checks", [
    queueCheckPill,
    stealsCheckPill,
    notesCheckPill,
  ]);
  checksGrid.setAttribute(
    "aria-label",
    t("Mission checks", "Verificações da missão"),
  );

  // Status + progressive hint
  const noteEl = el("p", "fl__note");
  noteEl.setAttribute("aria-live", "polite");

  const hintBox = el("p", "fl__hint-box");
  hintBox.hidden = true;

  const statusBox = el("div", "fl__status", [noteEl, hintBox]);

  // Footer controls: Verify, Hint, Retry
  const verifyBtn = el("button", "fl__btn fl__btn--verify", [
    t("Verify", "Verificar"),
  ]);
  verifyBtn.type = "button";
  verifyBtn.dataset.act = "verify";

  const hintBtn = el("button", "fl__btn fl__btn--ghost", [t("Hint", "Dica")]);
  hintBtn.type = "button";
  hintBtn.dataset.act = "hint";

  const retryBtn = el("button", "fl__btn fl__btn--ghost", [
    t("Retry", "Tentar de novo"),
  ]);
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

  const positionCursorOn = (
    anchor: HTMLElement,
    offsetX = 0.55,
    offsetY = 0.52,
  ): { x: number; y: number } => {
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

  const triggerRipple = (
    x: number,
    y: number,
    rippleTone: "warn" | "safe",
  ): void => {
    rippleEl.style.setProperty("--rx", `${x.toFixed(1)}px`);
    rippleEl.style.setProperty("--ry", `${y.toFixed(1)}px`);
    rippleEl.dataset.tone = rippleTone;
    rippleEl.dataset.active = "false";
    // Force reflow only when animations are enabled so repeated clicks replay smoothly
    if (!prefersReducedMotion()) {
      void rippleEl.offsetWidth;
    }
    rippleEl.dataset.active = "true";
    schedule(
      () => {
        rippleEl.dataset.active = "false";
      },
      prefersReducedMotion() ? 180 : 420,
    );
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
    const allReady =
      count === 3 && focusSteals === 0 && activeWindow === "notes" && notesOk;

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
      btn.tabIndex =
        delivery === null ? (idx === 0 ? 0 : -1) : checked ? 0 : -1;
    });

    // Window 1: Your Notes
    const stolen = activeWindow !== "notes";
    notesWin.dataset.active = String(!stolen);
    notesWin.dataset.stolen = String(stolen);
    notesWin.dataset.corrupted = String(notesCorrupted);

    if (notesCorrupted) {
      notesPill.textContent = t("Corrupted", "Corrompido");
      notesPill.dataset.tone = "warn";
      notesHint.textContent = t(
        "Agent clicked inside Notes!",
        "O agente clicou dentro do Notas!",
      );
      notesHint.dataset.tone = "warn";
      notesPulse.dataset.state = "warn";
    } else if (stolen) {
      notesPill.textContent = t("Focus lost", "Foco perdido");
      notesPill.dataset.tone = "warn";
      notesHint.textContent = t(
        "Focus stolen — click Notes to recover",
        "Foco roubado — clique no Notas para recuperar",
      );
      notesHint.dataset.tone = "warn";
      notesPulse.dataset.state = "warn";
    } else if (notesEmpty) {
      notesPill.textContent = t("Empty", "Vazio");
      notesPill.dataset.tone = "warn";
      notesHint.textContent = t(
        "Keep a line of text in Notes",
        "Mantenha uma linha de texto no Notas",
      );
      notesHint.dataset.tone = "warn";
      notesPulse.dataset.state = "warn";
    } else if (
      solved ||
      (count > 0 && focusSteals === 0 && delivery === "background")
    ) {
      notesPill.textContent = t("Focused", "Em foco");
      notesPill.dataset.tone = "safe";
      notesHint.textContent = t(
        "Stayed focused · text intact",
        "Seguiu em foco · texto intacto",
      );
      notesHint.dataset.tone = "safe";
      notesPulse.dataset.state = "safe";
    } else {
      notesPill.textContent = t("Focused", "Em foco");
      notesPill.dataset.tone = "blue";
      notesHint.textContent = t(
        "Type freely while dispatching",
        "Digite à vontade durante o envio",
      );
      notesHint.dataset.tone = "idle";
      notesPulse.dataset.state = "idle";
    }

    // Window 2: Task Queue
    agentWin.dataset.active = String(activeWindow === "queue");
    if (activeWindow === "queue") {
      agentPill.textContent = t("Stole focus", "Roubou o foco");
      agentPill.dataset.tone = "warn";
    } else if (count === 3 && focusSteals === 0) {
      agentPill.textContent = t("Done · PID", "Pronto · PID");
      agentPill.dataset.tone = "safe";
    } else if (count > 0 && delivery === "background") {
      agentPill.textContent = t("By PID", "Por PID");
      agentPill.dataset.tone = "safe";
    } else {
      agentPill.textContent = t("Idle", "Ocioso");
      agentPill.dataset.tone = "idle";
    }

    // Queue task rows
    rowPriority.dataset.done = String(steps.priority.done);
    rowPriority.dataset.via = steps.priority.via ?? "";
    priorityChip.textContent = steps.priority.done
      ? t("High", "Alta")
      : t("Normal", "Normal");

    rowAx.dataset.done = String(steps.ax.done);
    rowAx.dataset.via = steps.ax.via ?? "";
    axCheckBox.textContent = steps.ax.done ? "✓" : "";

    rowApprove.dataset.done = String(steps.approve.done);
    rowApprove.dataset.via = steps.approve.via ?? "";
    approveText.textContent = steps.approve.done
      ? t("Approved ✓", "Aprovado ✓")
      : t("Approve #4821", "Aprovar #4821");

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
      notesCheckVal.textContent = t("Altered", "Alterado");
      notesCheckPill.dataset.tone = "warn";
    } else if (divertedKeys.length > 0) {
      notesCheckVal.textContent = t(
        `${divertedKeys.length} stray`,
        `${divertedKeys.length} desviada${divertedKeys.length === 1 ? "" : "s"}`,
      );
      notesCheckPill.dataset.tone = "warn";
    } else if (notesEmpty) {
      notesCheckVal.textContent = t("Empty", "Vazio");
      notesCheckPill.dataset.tone = "warn";
    } else {
      notesCheckVal.textContent = t("Intact", "Intacto");
      notesCheckPill.dataset.tone = count > 0 ? "safe" : "idle";
    }

    // Status & hint
    noteEl.textContent = statusMessage;
    if (hintLevel > 0) {
      hintBox.hidden = false;
      hintBox.textContent = t(
        `Hint ${hintLevel}/${HINTS.length}: ${pickHintText(hintLevel)}`,
        `Dica ${hintLevel}/${HINTS.length}: ${pickHintText(hintLevel)}`,
      );
      hintBtn.textContent =
        hintLevel < HINTS.length
          ? t("Next hint", "Próxima dica")
          : t("Hide hint", "Ocultar dica");
    } else {
      hintBox.hidden = true;
      hintBox.textContent = "";
      hintBtn.textContent = t("Hint", "Dica");
    }

    // Verify button
    verifyBtn.disabled = busy;
    verifyBtn.dataset.ready = String(allReady);
    verifyBtn.textContent = solved
      ? t("Verified ✓", "Verificado ✓")
      : t("Verify", "Verificar");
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
          ? t(
              "Pick both a Target window and a Delivery mode before dispatching a step.",
              "Escolha uma janela de destino e um modo de envio antes de disparar uma etapa.",
            )
          : target === null
            ? t(
                "Pick a Target window first.",
                "Escolha primeiro uma janela de destino.",
              )
            : t(
                "Pick a Delivery mode first.",
                "Escolha primeiro um modo de envio.",
              );
      render();
      return;
    }

    if (target === "queue" && steps[stepKey].done) {
      statusMessage = t(
        `${spec.actionName} is already done.`,
        `${spec.actionName} já foi feito.`,
      );
      render();
      return;
    }

    if (
      target === "queue" &&
      stepKey === "approve" &&
      (!steps.priority.done || !steps.ax.done)
    ) {
      tone = "warn";
      statusMessage = t(
        "Complete steps 1 and 2 before approving #4821.",
        "Conclua as etapas 1 e 2 antes de aprovar #4821.",
      );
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
      cursorTag.textContent = t("Your cursor", "Seu cursor");
      if (cursorEl.dataset.visible !== "true") {
        positionCursorOn(notesInput, 0.55, 0.55);
      }
      cursorEl.dataset.visible = "true";
    } else {
      cursorEl.dataset.kind = "ghost";
      cursorEl.dataset.hijacked = "false";
      cursorTag.textContent = t("Agent PID", "Agente PID");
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
        cursorTag.textContent = t("Hijacked", "Sequestrado");
      }

      const land = (): void => {
        cursorEl.dataset.clicking = "true";
        schedule(
          () => {
            cursorEl.dataset.clicking = "false";
          },
          prefersReducedMotion() ? 80 : 160,
        );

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
          statusMessage = t(
            "Misdirected click landed in Notes (PID 4102) and altered your draft — Task Queue did not change. Check your Target and retry.",
            "O clique mal direcionado caiu no Notas (PID 4102) e alterou seu rascunho — a Fila de tarefas não mudou. Confira o destino e tente de novo.",
          );
          busy = false;
          render();
          return;
        }

        // Target is Task Queue (PID 4821)
        const row = stepRows[stepKey];
        if (chosenDelivery === "foreground") {
          triggerRipple(pt.x, pt.y, "warn");
          row.dataset.hit = "warn";
          schedule(
            () => {
              row.dataset.hit = "";
            },
            prefersReducedMotion() ? 160 : 420,
          );

          steps[stepKey] = { done: true, via: "foreground" };
          activeWindow = "queue";
          focusSteals += 1;
          joltNotes();
          tone = "warn";
          statusMessage = t(
            `${spec.actionName} ran, but Foreground delivery stole focus from Notes (${focusSteals} ${focusSteals === 1 ? "steal" : "steals"}) and pulled your cursor away.`,
            `${spec.actionName} rodou, mas o envio em primeiro plano roubou o foco do Notas (${focusSteals} ${focusSteals === 1 ? "roubo" : "roubos"}) e puxou o seu cursor.`,
          );
          busy = false;
          render();
          return;
        }

        // Background PID delivery to Task Queue (PID 4821)
        triggerRipple(pt.x, pt.y, "safe");
        row.dataset.hit = "safe";
        agentWin.dataset.pidPulse = "true";
        schedule(
          () => {
            row.dataset.hit = "";
            agentWin.dataset.pidPulse = "false";
          },
          prefersReducedMotion() ? 160 : 460,
        );

        steps[stepKey] = { done: true, via: "background" };
        const count = doneCount();
        const cleanSoFar =
          focusSteals === 0 && activeWindow === "notes" && isNotesIntact();
        if (count === 3 && cleanSoFar) {
          tone = "safe";
          statusMessage = t(
            "All 3 Queue steps dispatched via PID with 0 focus steals. Press Verify to complete.",
            "As 3 etapas da Fila foram enviadas por PID com 0 roubos de foco. Aperte Verificar para concluir.",
          );
        } else if (count === 3) {
          tone = "warn";
          statusMessage = t(
            "All 3 Queue steps are done, but an earlier action disrupted Notes. Press Verify to check or Retry for a clean run.",
            "As 3 etapas da Fila estão feitas, mas uma ação anterior atrapalhou o Notas. Aperte Verificar para conferir ou Tentar de novo para uma rodada limpa.",
          );
        } else if (cleanSoFar) {
          tone = "safe";
          statusMessage = t(
            `${spec.actionName} sent to PID 4821 in the background — Notes stayed focused (${count}/3).`,
            `${spec.actionName} foi enviado ao PID 4821 em segundo plano — o Notas continuou em foco (${count}/3).`,
          );
        } else {
          tone = "warn";
          statusMessage = t(
            `${spec.actionName} sent by PID (${count}/3), though an earlier focus steal or edit still needs a clean Retry.`,
            `${spec.actionName} foi enviado por PID (${count}/3), mas um roubo de foco ou edição anterior ainda exige um Tentar de novo limpo.`,
          );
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
      statusMessage = t(
        "Verified! All 3 Queue steps finished via background PID delivery with 0 focus steals and your Notes text intact.",
        "Verificado! As 3 etapas da Fila terminaram por envio em segundo plano via PID, com 0 roubos de foco e o texto do Notas intacto.",
      );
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
      issues.push(
        t(
          `complete all 3 Queue steps (${count}/3 done)`,
          `conclua as 3 etapas da Fila (${count}/3 feitas)`,
        ),
      );
    }
    if (!focusOk) {
      issues.push(
        focusSteals > 0
          ? t(
              `keep 0 focus steals (${focusSteals} recorded)`,
              `mantenha 0 roubos de foco (${focusSteals} registrados)`,
            )
          : t("keep focus in Notes", "mantenha o foco no Notas"),
      );
    }
    if (notesCorrupted) {
      issues.push(
        t(
          "keep agent clicks out of Notes",
          "impeça cliques do agente no Notas",
        ),
      );
    } else if (divertedKeys.length > 0) {
      issues.push(
        t(
          "avoid stray keystrokes leaking to the other window",
          "evite que teclas vazem para a outra janela",
        ),
      );
    } else if (notesEmpty) {
      issues.push(
        t(
          "keep a line of text inside Notes",
          "mantenha uma linha de texto dentro do Notas",
        ),
      );
    }

    statusMessage = t(
      `Not passed yet — ${issues.join("; ")}. Adjust your setup or press Retry.`,
      `Ainda não passou — ${issues.join("; ")}. Ajuste a configuração ou aperte Tentar de novo.`,
    );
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
    statusMessage = t(
      "Clean slate — pick or adjust Target and Delivery, then dispatch step 1.",
      "Recomeço limpo — escolha ou ajuste o destino e o modo de envio, depois dispare a etapa 1.",
    );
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
          ? t(
              "Target set to Notes (PID 4102).",
              "Destino definido como Notas (PID 4102).",
            )
          : t(
              "Target set to Task Queue (PID 4821).",
              "Destino definido como Fila de tarefas (PID 4821).",
            );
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
          ? t(
              "Delivery set to Foreground (activates target window).",
              "Envio definido como primeiro plano (ativa a janela de destino).",
            )
          : t(
              "Delivery set to Background (dispatches directly by PID).",
              "Envio definido como segundo plano (dispara direto pelo PID).",
            );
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
        statusMessage = t(
          "You clicked back into Notes to recover focus (previous focus steals still count until Retry).",
          "Você clicou de volta no Notas para recuperar o foco (os roubos de foco anteriores continuam contando até Tentar de novo).",
        );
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
        statusMessage = t(
          `Focus is still stolen by Task Queue — "${event.data}" spilled into the wrong window.`,
          `O foco ainda está com a Fila de tarefas — "${event.data}" caiu na janela errada.`,
        );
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
      } else if (
        tone === "warn" &&
        focusSteals === 0 &&
        !notesCorrupted &&
        !isNotesEmpty()
      ) {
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
