import "./refund.css";

type Mode = "race" | "atomic";
type Worker = "A" | "B";
type Op = "read-ok" | "read-stop" | "credit" | "mark" | "claim-ok" | "claim-stop";
type State = { readonly refunded: boolean; readonly paid: number; readonly pcA: number; readonly pcB: number };
type Step = { readonly worker: Worker; readonly op: Op; readonly state: State };
type Trace = { readonly steps: readonly Step[]; readonly failed: boolean; readonly breach: number };
type Result = { readonly traces: readonly Trace[]; readonly failed: number; readonly safe: number; readonly states: number; readonly pick: number };

const CODE: Record<Mode, readonly string[]> = {
  race: ["if (await isRefunded(id)) return 409;", "await credit(id, 100);", "await markRefunded(id);"],
  atomic: ["if (!(await claimOnce(id))) return 409;", "await credit(id, 100);"],
};
const OP: Record<Op, { readonly label: string; readonly line: number; readonly tone: "run" | "safe" }> = {
  "read-ok": { label: "read", line: 0, tone: "run" },
  "read-stop": { label: "409", line: 0, tone: "safe" },
  credit: { label: "$100", line: 1, tone: "run" },
  mark: { label: "mark", line: 2, tone: "run" },
  "claim-ok": { label: "claim", line: 0, tone: "safe" },
  "claim-stop": { label: "409", line: 0, tone: "safe" },
};
const INIT: State = { refunded: false, paid: 0, pcA: 0, pcB: 0 };
const cleanups = new WeakMap<HTMLElement, () => void>();

function stepWorker(mode: Mode, s: State, w: Worker): { op: Op; next: State } | null {
  const pc = w === "A" ? s.pcA : s.pcB;
  const at = (n: State, npc: number): State => (w === "A" ? { ...n, pcA: npc } : { ...n, pcB: npc });
  if (mode === "race") {
    if (pc === 0) return s.refunded ? { op: "read-stop", next: at(s, 3) } : { op: "read-ok", next: at(s, 1) };
    if (pc === 1) return { op: "credit", next: at({ ...s, paid: s.paid + 100 }, 2) };
    return pc === 2 ? { op: "mark", next: at({ ...s, refunded: true }, 3) } : null;
  }
  if (pc === 0) return s.refunded ? { op: "claim-stop", next: at(s, 2) } : { op: "claim-ok", next: at({ ...s, refunded: true }, 1) };
  return pc === 1 ? { op: "credit", next: at({ ...s, paid: s.paid + 100 }, 2) } : null;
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
      traces.push({ steps: [...path], failed: s.paid > 100, breach: idx >= 0 ? idx + 1 : -1 });
      return;
    }
    for (const [worker, move] of [["A", a], ["B", b]] as const) {
      if (!move) continue;
      path.push({ worker, op: move.op, state: move.next });
      dfs(move.next);
      path.pop();
    }
  };
  dfs(INIT);
  const failed = traces.filter((t) => t.failed).length;
  const pick =
    mode === "race"
      ? traces.findIndex((t) => t.failed && t.breach === 4 && t.steps[0]?.worker === "A" && t.steps[1]?.worker === "B")
      : traces.findIndex((t) => t.steps[0]?.worker === "A" && t.steps[1]?.worker === "B");
  return { traces, failed, safe: traces.length - failed, states: seen.size, pick: Math.max(0, pick) };
}

function narrate(step: Step | undefined, mode: Mode, ran: boolean): string {
  if (!step) {
    if (!ran) return "Two workers try to refund the same $100 order. Run the explorer to check every read/write order.";
    return mode === "race"
      ? "Start: refunded = false, $0 paid. Step forward to trace this schedule."
      : "Start: both workers race for one atomic claim before crediting $100.";
  }
  const w = `Worker ${step.worker}`;
  switch (step.op) {
    case "read-ok": return `${w} reads refunded = false and clears the guard.`;
    case "read-stop": return `${w} reads refunded = true and exits with 409.`;
    case "credit": return step.state.paid > 100 ? `${w} credits $100 again — double refund ($200 paid on a $100 order).` : `${w} credits $100 to the customer ledger.`;
    case "mark": return `${w} writes refunded = true${step.state.paid > 100 ? ", too late to stop the extra $100." : "."}`;
    case "claim-ok": return `${w} wins the atomic claim and flips refunded = true in one step.`;
    case "claim-stop": return `${w} hits the closed atomic claim and exits with 409.`;
    default: { const _exhaustive: never = step.op; return _exhaustive; }
  }
}

function makeBtn(cls: string, label: string, pressed: boolean, data: Record<string, string>, text = ""): HTMLButtonElement {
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
  const stop = (): void => { if (timer !== null) { window.clearTimeout(timer); timer = null; } };
  cleanups.set(host, () => { stop(); ac.abort(); });

  const cache: Partial<Record<Mode, Result>> = {};
  const resultOf = (m: Mode): Result => (cache[m] ??= explore(m));
  let mode: Mode = "race";
  const ran: Record<Mode, boolean> = { race: false, atomic: false };
  let traceIdx = resultOf("race").pick;
  let stepIdx = 0;

  const root = document.createElement("section");
  root.className = "rf";
  root.setAttribute("aria-label", "Interactive refund race explorer");
  root.innerHTML = /* HTML */ `<div class="rf__head"><span class="rf__kicker">$100 refund · 2 workers</span><div class="rf__tabs" role="tablist" aria-label="Refund guard"><button type="button" class="rf__tab" role="tab" data-mode="race">Check-then-act</button><button type="button" class="rf__tab" role="tab" data-mode="atomic">Atomic claim</button></div></div><div class="rf__readout"><div><p class="rf__money"></p><p class="rf__sub"></p></div><div class="rf__verdict"><p class="rf__tally"></p><p class="rf__states"></p></div></div><div class="rf__controls"><div class="rf__actions"><button type="button" class="rf__btn rf__btn--primary" data-act="run"></button><button type="button" class="rf__btn rf__btn--mint" data-act="fix">Apply atomic fix →</button></div><div class="rf__stepper"><button type="button" class="rf__btn" data-act="prev">← Prev</button><span class="rf__step-num"></span><button type="button" class="rf__btn" data-act="next">Next →</button></div></div><div class="rf__tape"><div class="rf__tape-head"><span>All interleavings</span><span class="rf__tape-meta"></span></div><div class="rf__bars" role="group" aria-label="Explored interleavings"></div></div><div class="rf__stage"><div class="rf__timeline"></div><p class="rf__narration" aria-live="polite"></p><pre class="rf__code"></pre></div>`;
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
    const safeEnd = isRan && !violated && (stepIdx === trace.steps.length || mode === "atomic");

    root.dataset.tone = violated ? "fail" : safeEnd ? "safe" : "idle";
    tabs.forEach((tab) => {
      const on = tab.dataset.mode === mode;
      tab.setAttribute("aria-selected", String(on));
      tab.tabIndex = on ? 0 : -1;
    });

    q(".rf__money").textContent = `$${cur.paid}`;
    q(".rf__sub").textContent = violated ? "Double refund · $100 lost" : `Order $100 · refunded ${cur.refunded}`;
    q(".rf__tally").textContent = !isRan ? "Unchecked" : res.failed > 0 ? `${res.failed} of ${res.traces.length} orders double-refund` : `0 of ${res.traces.length} orders fail`;
    q(".rf__states").textContent = !isRan ? "Exhaustive browser search ready" : `${res.safe} safe · ${res.states} reachable states`;
    q(".rf__tape-meta").textContent = isRan ? `Order #${traceIdx + 1} · ${trace.failed ? "$200 fail" : "$100 safe"}` : `${res.traces.length} possible orders`;

    q(".rf__bars").replaceChildren(...res.traces.map((t, i) =>
      makeBtn("rf__bar", `Order ${i + 1} of ${res.traces.length}: ${t.failed ? "double refund ($200)" : "safe ($100)"}`, isRan && i === traceIdx, { trace: String(i), kind: !isRan ? "idle" : t.failed ? "fail" : "safe" }),
    ));

    const cols = trace.steps.length;
    const timeline = q(".rf__timeline");
    timeline.style.setProperty("--cols", String(cols));
    timeline.replaceChildren(...(["A", "B"] as const).map((worker) => {
      const lane = document.createElement("div");
      lane.className = "rf__lane";
      const tag = document.createElement("span");
      tag.className = "rf__worker";
      tag.textContent = worker;
      tag.setAttribute("aria-hidden", "true");
      lane.append(tag, ...trace.steps.map((s, i) => {
        const col = i + 1;
        const own = s.worker === worker;
        const tone = isRan && s.state.paid > 100 && s.op === "credit" ? "fail" : OP[s.op].tone;
        return makeBtn(own ? "rf__cell rf__cell--op" : "rf__cell rf__cell--wait", `Step ${col}: Worker ${s.worker} ${OP[s.op].label}`, isRan && col === stepIdx, { step: String(col), pos: !isRan || col > stepIdx ? "future" : col === stepIdx ? "now" : "past", ...(own ? { tone } : {}) }, own ? OP[s.op].label : "");
      }));
      return lane;
    }));

    q(".rf__narration").textContent = narrate(step, mode, isRan);
    const activeLine = step ? OP[step.op].line : -1;
    q(".rf__code").replaceChildren(...CODE[mode].map((text, i) => {
      const line = document.createElement("div");
      line.className = "rf__code-line";
      line.textContent = text;
      if (i === activeLine) line.dataset.active = violated ? "fail" : mode === "atomic" ? "safe" : "run";
      return line;
    }));

    const runBtn = q<HTMLButtonElement>('[data-act="run"]');
    runBtn.textContent = isRan ? "Replay order" : "Explore all orders";
    runBtn.className = isRan ? "rf__btn" : "rf__btn rf__btn--primary";
    q<HTMLButtonElement>('[data-act="fix"]').hidden = !(mode === "race" && isRan);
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
    const goal = trace.failed && trace.breach > 0 ? trace.breach : trace.steps.length;
    if (immediate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { stepIdx = goal; render(); return; }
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

  root.addEventListener("click", (e) => {
    const btn = e.target instanceof Element ? e.target.closest("button") : null;
    if (!(btn instanceof HTMLButtonElement)) return;
    if (btn.dataset.mode === "race" || btn.dataset.mode === "atomic") {
      run(btn.dataset.mode, true);
    } else if (btn.dataset.trace !== undefined) {
      stop();
      const idx = Number.parseInt(btn.dataset.trace, 10);
      const t = resultOf(mode).traces[idx];
      if (!t) return;
      ran[mode] = true;
      traceIdx = idx;
      stepIdx = t.failed && t.breach > 0 ? t.breach : t.steps.length;
      render();
    } else if (btn.dataset.step !== undefined) {
      stop();
      const col = Number.parseInt(btn.dataset.step, 10);
      if (!Number.isNaN(col)) { ran[mode] = true; stepIdx = col; render(); }
    } else if (btn.dataset.act === "run") run(mode, false, ran[mode]);
    else if (btn.dataset.act === "fix") run("atomic", true);
    else if (btn.dataset.act === "prev" && stepIdx > 0) { stop(); stepIdx -= 1; render(); }
    else if (btn.dataset.act === "next") {
      stop();
      ran[mode] = true;
      if (stepIdx < (resultOf(mode).traces[traceIdx]?.steps.length ?? 0)) { stepIdx += 1; render(); }
    }
  }, { signal: ac.signal });

  q(".rf__tabs").addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const next: Mode = mode === "race" ? "atomic" : "race";
    run(next, true);
    tabs.find((t) => t.dataset.mode === next)?.focus();
  }, { signal: ac.signal });

  render();
}
