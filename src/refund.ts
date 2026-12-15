import "./refund.css";
import { t } from "./i18n";

type Mode = "race" | "atomic";
type Worker = "A" | "B";
type Op =
  "read-ok" | "read-stop" | "credit" | "mark" | "claim-ok" | "claim-stop";
type State = {
  readonly refunded: boolean;
  readonly paid: number;
  readonly pcA: number;
  readonly pcB: number;
};
type Step = { readonly worker: Worker; readonly op: Op; readonly state: State };
type Trace = {
  readonly steps: readonly Step[];
  readonly failed: boolean;
  readonly breach: number;
};
type Result = {
  readonly traces: readonly Trace[];
  readonly failed: number;
  readonly safe: number;
  readonly states: number;
  readonly pick: number;
};

const CODE: Record<Mode, readonly string[]> = {
  race: [
    "if (await isRefunded(id)) return 409;",
    "await credit(id, 100);",
    "await markRefunded(id);",
  ],
  atomic: ["if (!(await claimOnce(id))) return 409;", "await credit(id, 100);"],
};
const OP: Record<
  Op,
  {
    readonly label: string;
    readonly line: number;
    readonly tone: "run" | "safe";
  }
> = {
  "read-ok": { label: t("read", "ler"), line: 0, tone: "run" },
  "read-stop": { label: "409", line: 0, tone: "safe" },
  credit: { label: "$100", line: 1, tone: "run" },
  mark: { label: t("mark", "marcar"), line: 2, tone: "run" },
  "claim-ok": { label: t("claim", "reservar"), line: 0, tone: "safe" },
  "claim-stop": { label: "409", line: 0, tone: "safe" },
};
const INIT: State = { refunded: false, paid: 0, pcA: 0, pcB: 0 };
const cleanups = new WeakMap<HTMLElement, () => void>();

function stepWorker(
  mode: Mode,
  s: State,
  w: Worker,
): { op: Op; next: State } | null {
  const pc = w === "A" ? s.pcA : s.pcB;
  const at = (n: State, npc: number): State =>
    w === "A" ? { ...n, pcA: npc } : { ...n, pcB: npc };
  if (mode === "race") {
    if (pc === 0)
      return s.refunded
        ? { op: "read-stop", next: at(s, 3) }
        : { op: "read-ok", next: at(s, 1) };
    if (pc === 1)
      return { op: "credit", next: at({ ...s, paid: s.paid + 100 }, 2) };
    return pc === 2
      ? { op: "mark", next: at({ ...s, refunded: true }, 3) }
      : null;
  }
  if (pc === 0)
    return s.refunded
      ? { op: "claim-stop", next: at(s, 2) }
      : { op: "claim-ok", next: at({ ...s, refunded: true }, 1) };
  return pc === 1
    ? { op: "credit", next: at({ ...s, paid: s.paid + 100 }, 2) }
    : null;
}

function explore(mode: Mode): Result {
  const seen = new Set<string>();
  const traces: Trace[] = [];
  const path: Step[] = [];
  const dfs = (s: State): void => {
    seen.add(`${s.refunded ? 1 : 0}:${s.paid}:${s.pcA}:${s.pcB}`);
    const a = stepWorker(mode, s, "A");
    const b = stepWorker(mode, s, "B");
    if (!a && !b) {
      const idx = path.findIndex((p) => p.state.paid > 100);
      traces.push({
        steps: [...path],
        failed: s.paid > 100,
        breach: idx >= 0 ? idx + 1 : -1,
      });
      return;
    }
    for (const [worker, move] of [
      ["A", a],
      ["B", b],
    ] as const) {
      if (!move) continue;
      path.push({ worker, op: move.op, state: move.next });
      dfs(move.next);
      path.pop();
    }
  };
  dfs(INIT);
  const failed = traces.filter((trace) => trace.failed).length;
  const pick =
    mode === "race"
      ? traces.findIndex(
          (trace) =>
            trace.failed &&
            trace.breach === 4 &&
            trace.steps[0]?.worker === "A" &&
            trace.steps[1]?.worker === "B",
        )
      : traces.findIndex(
          (trace) =>
            trace.steps[0]?.worker === "A" && trace.steps[1]?.worker === "B",
        );
  return {
    traces,
    failed,
    safe: traces.length - failed,
    states: seen.size,
    pick: Math.max(0, pick),
  };
}

function narrate(step: Step | undefined, mode: Mode, ran: boolean): string {
  if (!step) {
    if (!ran)
      return t(
        "Two workers try to refund the same $100 order. Run the explorer to check every read/write order.",
        "Duas tarefas tentam reembolsar o mesmo pedido de $100. Rode o explorador para checar todas as ordens de execução de leitura e escrita.",
      );
    return mode === "race"
      ? t(
          "Start: refunded = false, $0 paid. Step forward to trace this schedule.",
          "Início: refunded = false, $0 pagos. Avance passo a passo para acompanhar esta ordem de execução.",
        )
      : t(
          "Start: both workers race for one atomic claim before crediting $100.",
          "Início: as duas tarefas disputam uma única reserva atômica antes de creditar $100.",
        );
  }
  const w = t(`Worker ${step.worker}`, `Tarefa ${step.worker}`);
  switch (step.op) {
    case "read-ok":
      return t(
        `${w} reads refunded = false and clears the guard.`,
        `${w} lê refunded = false e passa pela verificação.`,
      );
    case "read-stop":
      return t(
        `${w} reads refunded = true and exits with 409.`,
        `${w} lê refunded = true e encerra com 409.`,
      );
    case "credit":
      return step.state.paid > 100
        ? t(
            `${w} credits $100 again — double refund ($200 paid on a $100 order).`,
            `${w} credita $100 de novo — reembolso duplicado ($200 pagos em um pedido de $100).`,
          )
        : t(
            `${w} credits $100 to the customer ledger.`,
            `${w} credita $100 na conta do cliente.`,
          );
    case "mark":
      return t(
        `${w} writes refunded = true${step.state.paid > 100 ? ", too late to stop the extra $100." : "."}`,
        `${w} grava refunded = true${step.state.paid > 100 ? ", tarde demais para evitar os $100 extras." : "."}`,
      );
    case "claim-ok":
      return t(
        `${w} wins the atomic claim and flips refunded = true in one step.`,
        `${w} vence a reserva atômica e muda refunded = true em um único passo.`,
      );
    case "claim-stop":
      return t(
        `${w} hits the closed atomic claim and exits with 409.`,
        `${w} encontra a reserva atômica já fechada e encerra com 409.`,
      );
    default: {
      const _exhaustive: never = step.op;
      return _exhaustive;
    }
  }
}

function makeBtn(
  cls: string,
  label: string,
  pressed: boolean,
  data: Record<string, string>,
  text = "",
): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.className = cls;
  b.textContent = text;
  b.setAttribute("aria-label", label);
  b.setAttribute("aria-pressed", String(pressed));
  for (const [k, v] of Object.entries(data)) b.dataset[k] = v;
  return b;
}

export function mountRefund(host: HTMLElement): void {
  cleanups.get(host)?.();
  const ac = new AbortController();
  let timer: number | null = null;
  const stop = (): void => {
    if (timer !== null) {
      window.clearTimeout(timer);
      timer = null;
    }
  };
  cleanups.set(host, () => {
    stop();
    ac.abort();
  });

  const cache: Partial<Record<Mode, Result>> = {};
  const resultOf = (m: Mode): Result => (cache[m] ??= explore(m));
  let mode: Mode = "race";
  const ran: Record<Mode, boolean> = { race: false, atomic: false };
  let traceIdx = resultOf("race").pick;
  let stepIdx = 0;

  const root = document.createElement("section");
  root.className = "rf";
  root.setAttribute(
    "aria-label",
    t(
      "Interactive refund race explorer",
      "Explorador interativo da condição de corrida no reembolso",
    ),
  );
  root.innerHTML = /* HTML */ `<div class="rf__head">
      <span class="rf__kicker"
        >${t("$100 refund · 2 workers", "Reembolso de $100 · 2 tarefas")}</span
      >
      <div
        class="rf__tabs"
        role="tablist"
        aria-label="${t("Refund guard", "Proteção do reembolso")}"
      >
        <button type="button" class="rf__tab" role="tab" data-mode="race">
          ${t("Check-then-act", "Verificar e depois agir")}</button
        ><button type="button" class="rf__tab" role="tab" data-mode="atomic">
          ${t("Atomic claim", "Reserva atômica")}
        </button>
      </div>
    </div>
    <div class="rf__readout">
      <div>
        <p class="rf__money"></p>
        <p class="rf__sub"></p>
      </div>
      <div class="rf__verdict">
        <p class="rf__tally"></p>
        <p class="rf__states"></p>
      </div>
    </div>
    <div class="rf__controls">
      <div class="rf__actions">
        <button
          type="button"
          class="rf__btn rf__btn--primary"
          data-act="run"
        ></button
        ><button type="button" class="rf__btn rf__btn--mint" data-act="fix">
          ${t("Apply atomic fix →", "Aplicar a correção atômica →")}
        </button>
      </div>
      <div class="rf__stepper">
        <button type="button" class="rf__btn" data-act="prev">
          ${t("← Prev", "← Anterior")}</button
        ><span class="rf__step-num"></span
        ><button type="button" class="rf__btn" data-act="next">
          ${t("Next →", "Próximo →")}
        </button>
      </div>
    </div>
    <div class="rf__tape">
      <div class="rf__tape-head">
        <span>${t("All interleavings", "Todas as ordens de execução")}</span
        ><span class="rf__tape-meta"></span>
      </div>
      <div
        class="rf__bars"
        role="group"
        aria-label="${t("Explored interleavings", "Ordens de execução exploradas")}"
      ></div>
    </div>
    <div class="rf__stage">
      <div class="rf__timeline"></div>
      <p class="rf__narration" aria-live="polite"></p>
      <pre class="rf__code"></pre>
    </div>`;
  host.replaceChildren(root);

  const q = <T extends HTMLElement>(s: string): T => root.querySelector<T>(s)!;
  const tabs = Array.from(root.querySelectorAll<HTMLButtonElement>(".rf__tab"));

  const render = (): void => {
    const res = resultOf(mode);
    const trace = res.traces[traceIdx] ?? res.traces[0];
    if (!trace) return;
    const isRan = ran[mode];
    const step = stepIdx > 0 ? trace.steps[stepIdx - 1] : undefined;
    const cur = step ? step.state : INIT;
    const violated = cur.paid > 100;
    const safeEnd =
      isRan &&
      !violated &&
      (stepIdx === trace.steps.length || mode === "atomic");

    root.dataset.tone = violated ? "fail" : safeEnd ? "safe" : "idle";
    tabs.forEach((tab) => {
      const on = tab.dataset.mode === mode;
      tab.setAttribute("aria-selected", String(on));
      tab.tabIndex = on ? 0 : -1;
    });

    q(".rf__money").textContent = `$${cur.paid}`;
    q(".rf__sub").textContent = violated
      ? t("Double refund · $100 lost", "Reembolso duplicado · $100 perdidos")
      : cur.refunded
        ? t("Order $100 · refunded", "Pedido $100 · reembolsado")
        : t(
            "Order $100 · not refunded yet",
            "Pedido $100 · ainda não reembolsado",
          );
    q(".rf__tally").textContent = !isRan
      ? t("Unchecked", "Não verificado")
      : res.failed > 0
        ? t(
            `${res.failed} of ${res.traces.length} orders double-refund`,
            `${res.failed} de ${res.traces.length} ordens de execução com reembolso duplicado`,
          )
        : t(
            `0 of ${res.traces.length} orders fail`,
            `0 de ${res.traces.length} ordens de execução falham`,
          );
    q(".rf__states").textContent = !isRan
      ? t(
          "Exhaustive browser search ready",
          "Busca exaustiva no navegador pronta",
        )
      : t(
          `${res.safe} safe · ${res.states} reachable states`,
          `${res.safe} seguras · ${res.states} estados alcançáveis`,
        );
    q(".rf__tape-meta").textContent = isRan
      ? t(
          `Order #${traceIdx + 1} · ${trace.failed ? "$200 fail" : "$100 safe"}`,
          `Ordem #${traceIdx + 1} · ${trace.failed ? "$200 falha" : "$100 seguro"}`,
        )
      : t(
          `${res.traces.length} possible orders`,
          `${res.traces.length} ordens de execução possíveis`,
        );

    q(".rf__bars").replaceChildren(
      ...res.traces.map((tr, i) =>
        makeBtn(
          "rf__bar",
          t(
            `Order ${i + 1} of ${res.traces.length}: ${tr.failed ? "double refund ($200)" : "safe ($100)"}`,
            `Ordem ${i + 1} de ${res.traces.length}: ${tr.failed ? "reembolso duplicado ($200)" : "seguro ($100)"}`,
          ),
          isRan && i === traceIdx,
          {
            trace: String(i),
            kind: !isRan ? "idle" : tr.failed ? "fail" : "safe",
          },
        ),
      ),
    );

    const cols = trace.steps.length;
    const timeline = q(".rf__timeline");
    timeline.style.setProperty("--cols", String(cols));
    timeline.replaceChildren(
      ...(["A", "B"] as const).map((worker) => {
        const lane = document.createElement("div");
        lane.className = "rf__lane";
        const tag = document.createElement("span");
        tag.className = "rf__worker";
        tag.textContent = worker;
        tag.setAttribute("aria-hidden", "true");
        lane.append(
          tag,
          ...trace.steps.map((s, i) => {
            const col = i + 1;
            const own = s.worker === worker;
            const tone =
              isRan && s.state.paid > 100 && s.op === "credit"
                ? "fail"
                : OP[s.op].tone;
            return makeBtn(
              own ? "rf__cell rf__cell--op" : "rf__cell rf__cell--wait",
              t(
                `Step ${col}: Worker ${s.worker} ${OP[s.op].label}`,
                `Passo ${col}: Tarefa ${s.worker} ${OP[s.op].label}`,
              ),
              isRan && col === stepIdx,
              {
                step: String(col),
                pos:
                  !isRan || col > stepIdx
                    ? "future"
                    : col === stepIdx
                      ? "now"
                      : "past",
                ...(own ? { tone } : {}),
              },
              own ? OP[s.op].label : "",
            );
          }),
        );
        return lane;
      }),
    );

    q(".rf__narration").textContent = narrate(step, mode, isRan);
    const activeLine = step ? OP[step.op].line : -1;
    q(".rf__code").replaceChildren(
      ...CODE[mode].map((text, i) => {
        const line = document.createElement("div");
        line.className = "rf__code-line";
        line.textContent = text;
        if (i === activeLine)
          line.dataset.active = violated
            ? "fail"
            : mode === "atomic"
              ? "safe"
              : "run";
        return line;
      }),
    );

    const runBtn = q<HTMLButtonElement>('[data-act="run"]');
    runBtn.textContent = isRan
      ? t("Replay order", "Repetir ordem de execução")
      : t("Explore all orders", "Explorar todas as ordens de execução");
    runBtn.className = isRan ? "rf__btn" : "rf__btn rf__btn--primary";
    q<HTMLButtonElement>('[data-act="fix"]').hidden = !(
      mode === "race" && isRan
    );
    q<HTMLButtonElement>('[data-act="prev"]').disabled = stepIdx <= 0;
    q<HTMLButtonElement>('[data-act="next"]').disabled = stepIdx >= cols;
    q(".rf__step-num").textContent = `${stepIdx}/${cols}`;
  };

  const run = (target: Mode, immediate: boolean, keepTrace = false): void => {
    stop();
    mode = target;
    const res = (cache[mode] = explore(mode));
    ran[mode] = true;
    if (!keepTrace) traceIdx = res.pick;
    const trace = res.traces[traceIdx] ?? res.traces[0];
    if (!trace) return;
    const goal =
      trace.failed && trace.breach > 0 ? trace.breach : trace.steps.length;
    if (
      immediate ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      stepIdx = goal;
      render();
      return;
    }
    stepIdx = 0;
    render();
    const tick = (): void => {
      if (!host.isConnected) return;
      stepIdx += 1;
      render();
      timer = stepIdx < goal ? window.setTimeout(tick, 220) : null;
    };
    timer = window.setTimeout(tick, 140);
  };

  root.addEventListener(
    "click",
    (e) => {
      const btn =
        e.target instanceof Element ? e.target.closest("button") : null;
      if (!(btn instanceof HTMLButtonElement)) return;
      if (btn.dataset.mode === "race" || btn.dataset.mode === "atomic") {
        run(btn.dataset.mode, true);
      } else if (btn.dataset.trace !== undefined) {
        stop();
        const idx = Number.parseInt(btn.dataset.trace, 10);
        const picked = resultOf(mode).traces[idx];
        if (!picked) return;
        ran[mode] = true;
        traceIdx = idx;
        stepIdx =
          picked.failed && picked.breach > 0
            ? picked.breach
            : picked.steps.length;
        render();
      } else if (btn.dataset.step !== undefined) {
        stop();
        const col = Number.parseInt(btn.dataset.step, 10);
        if (!Number.isNaN(col)) {
          ran[mode] = true;
          stepIdx = col;
          render();
        }
      } else if (btn.dataset.act === "run") run(mode, false, ran[mode]);
      else if (btn.dataset.act === "fix") run("atomic", true);
      else if (btn.dataset.act === "prev" && stepIdx > 0) {
        stop();
        stepIdx -= 1;
        render();
      } else if (btn.dataset.act === "next") {
        stop();
        ran[mode] = true;
        if (stepIdx < (resultOf(mode).traces[traceIdx]?.steps.length ?? 0)) {
          stepIdx += 1;
          render();
        }
      }
    },
    { signal: ac.signal },
  );

  q(".rf__tabs").addEventListener(
    "keydown",
    (e) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      const next: Mode = mode === "race" ? "atomic" : "race";
      run(next, true);
      tabs.find((tab) => tab.dataset.mode === next)?.focus();
    },
    { signal: ac.signal },
  );

  render();
}

// The player decides which worker advances. This uses the same transitions
// as the exhaustive explorer below it, one operation at a time.
export function mountRefundChallenge(host: HTMLElement) {
  host.classList.add("exercise", "race-game");
  host.innerHTML = `
    <div class="exercise-line"><b class="phase"></b><button class="reset-game">${t("Start over", "Recomeçar")}</button></div>
    <p class="goal"></p>
    <div class="payout"><div><small>${t("Paid out", "Valor pago")}</small><strong>$0</strong></div><div class="receipt"></div></div>
    <div class="workers"><button data-worker="A"><b>${t("Worker A", "Tarefa A")}</b><span></span></button><button data-worker="B"><b>${t("Worker B", "Tarefa B")}</b><span></span></button></div>
    <div class="patches" hidden><button>${t("Wait before paying", "Esperar antes de pagar")}</button><button>${t("Reserve before paying", "Reservar antes de pagar")}</button><button>${t("Mark after paying", "Marcar depois de pagar")}</button></div>
    <p class="outcome" role="status"></p>
    <div class="exercise-line"><button class="rewind">${t("↩ Undo move", "↩ Desfazer jogada")}</button><button class="hint">${t("Pingo’s hint", "Dica do Pingo")}</button></div>`;
  const find = (s: string) => host.querySelector<HTMLElement>(s)!;
  const workers = host.querySelectorAll<HTMLButtonElement>("[data-worker]");
  const undo = host.querySelector<HTMLButtonElement>(".rewind")!;
  const moves: Step[] = [];
  let mode: Mode = "race";
  const current = () => moves.at(-1)?.state ?? INIT;
  const labels: Record<Op, string> = {
    "read-ok": t("Check order", "Verificar pedido"),
    "read-stop": t("Check order", "Verificar pedido"),
    credit: t("Pay $100", "Pagar $100"),
    mark: t("Mark refunded", "Marcar como reembolsado"),
    "claim-ok": t("Claim order", "Reservar pedido"),
    "claim-stop": t("Claim order", "Reservar pedido"),
  };
  function render(note: string) {
    const state = current();
    const broken = state.paid > 100;
    const patch = mode === "atomic";
    find(".phase").textContent = patch
      ? t("03 / 03 · Test the fix", "03 / 03 · Teste a correção")
      : broken
        ? t("02 / 03 · Patch the bug", "02 / 03 · Corrija o bug")
        : t("01 / 03 · Break the rule", "01 / 03 · Quebre a regra");
    find(".goal").textContent = patch
      ? t(
          "Give both workers a turn. Can you keep the payout at $100?",
          "Dê a vez às duas tarefas. Consegue manter o pagamento em $100?",
        )
      : broken
        ? t(
            "Both workers paid. Which change would stop that from happening?",
            "As duas tarefas pagaram. Qual mudança impediria isso?",
          )
        : t(
            "Get two $100 refunds on a single order. Choose who takes each next action.",
            "Consiga dois reembolsos de $100 em um único pedido. Escolha quem executa cada próxima ação.",
          );
    find(".payout strong").textContent = "$" + state.paid;
    find(".receipt").replaceChildren(
      ...moves.map((step) => {
        const chip = document.createElement("span");
        chip.textContent = step.worker + " · " + OP[step.op].label;
        return chip;
      }),
    );
    if (!moves.length)
      find(".receipt").textContent = t("One order · $100", "Um pedido · $100");
    find(".workers").hidden = broken;
    find(".patches").hidden = !broken;
    for (const button of workers) {
      const move = stepWorker(
        mode,
        state,
        button.dataset.worker === "A" ? "A" : "B",
      );
      button.disabled = !move;
      button.querySelector("span")!.textContent = move
        ? labels[move.op]
        : t("Finished", "Concluída");
    }
    const finished = Array.from(workers).every((b) => b.disabled);
    const won = finished && patch && state.paid === 100;
    host.dataset.result = won ? "won" : broken ? "broken" : "playing";
    undo.disabled = !moves.length;
    find(".outcome").textContent = won
      ? t(
          "One payment. The claim blocks the other worker. All four possible orders are safe.",
          "Um só pagamento. A reserva bloqueia a outra tarefa. As quatro ordens de execução possíveis são seguras.",
        )
      : finished && !broken
        ? t(
            "Only one refund. You marked the order before the second check. Undo a few moves and try a different order.",
            "Só um reembolso. Você marcou o pedido antes da segunda verificação. Desfaça algumas jogadas e tente outra ordem de execução.",
          )
        : note;
    if (won) host.dispatchEvent(new Event("solved", { bubbles: true }));
  }
  for (const button of workers) {
    button.onclick = () => {
      const worker = button.dataset.worker === "A" ? "A" : "B";
      const move = stepWorker(mode, current(), worker);
      if (!move) return;
      const step: Step = { worker, op: move.op, state: move.next };
      moves.push(step);
      render(narrate(step, mode, true));
    };
  }
  host
    .querySelectorAll<HTMLButtonElement>(".patches button")
    .forEach((button, i) => {
      button.onclick = () => {
        if (i !== 1) {
          find(".outcome").textContent =
            i === 0
              ? t(
                  "A delay changes the timing. Both workers can still pass the check.",
                  "Um atraso só muda o tempo. As duas tarefas ainda podem passar pela verificação.",
                )
              : t(
                  "That’s the original bug. After the payment, the other worker may already have checked.",
                  "Esse é o bug original. Depois do pagamento, a outra tarefa pode já ter verificado.",
                );
          return;
        }
        mode = "atomic";
        moves.length = 0;
        render(
          t(
            "Now a worker must reserve the refund in one step before it can pay.",
            "Agora uma tarefa precisa reservar o reembolso em um único passo antes de poder pagar.",
          ),
        );
        workers[0].focus({ preventScroll: true });
      };
    });
  undo.onclick = () => {
    moves.pop();
    render(
      t(
        "Move undone. Choose who goes next.",
        "Jogada desfeita. Escolha quem vai agora.",
      ),
    );
  };
  find(".reset-game").onclick = () => {
    moves.length = 0;
    mode = "race";
    render(t("Both workers are ready.", "As duas tarefas estão prontas."));
  };
  find(".hint").onclick = () =>
    (find(".outcome").textContent =
      mode === "atomic"
        ? t(
            "Try claiming the same order with each worker.",
            "Tente reservar o mesmo pedido com cada tarefa.",
          )
        : current().paid > 100
          ? t(
              "What could you lock before money moves?",
              "O que você poderia travar antes de o dinheiro sair?",
            )
          : t(
              "Both workers need to see an unmarked order. A check alone does not mark it.",
              "As duas tarefas precisam ver um pedido ainda não marcado. Só verificar não o marca.",
            ));
  render(t("Both workers are ready.", "As duas tarefas estão prontas."));
}
