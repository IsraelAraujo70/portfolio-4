import { t, lang } from "./content";
import { arrow, pointer } from "./marks";
import type { Destination } from "../shared/pingo";
import "./proofs.css";
import enClip from "./dictation-en.mp3";
import ptClip from "./dictation-pt.mp3";

const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const again = t("Replay", "Repetir");
const key = (label: string, cls = "run") =>
  `<button type="button" class="${cls}">${label} ${arrow()}</button>`;
const option = (label: string, on = false) =>
  `<label class="mode"><input type="checkbox" ${on ? "checked" : ""}><span>${label}</span></label>`;
const status = '<p class="state" role="status"></p>';
// The tabular set also widens punctuation. Keep only the digits monospaced.
const seconds = (ms: number) =>
  (ms / 1000).toFixed(2).replace(".", `<span>${t(".", ",")}</span>`);

// One clock per mounted proof. Pointer flight and the model stop together when
// hidden. A manual action replaces its pending automatic counterpart.
type Tick = (ms: number) => boolean;
class Scene {
  root: HTMLElement;
  actor = document.createElement("div");
  clip?: HTMLAudioElement;
  private visible = false;
  private resumeClip = false;
  private frame = 0;
  private previous = 0;
  private elapsed = 0;
  private tick?: Tick;
  private observer: IntersectionObserver;
  private events = new AbortController();
  constructor(root: HTMLElement) {
    this.root = root;
    this.actor.className = "actor";
    this.actor.setAttribute("aria-hidden", "true");
    this.actor.innerHTML = `<svg viewBox="0 0 40 42"><path d="${pointer}"/></svg>`;
    document.body.append(this.actor);
    this.observer = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      this.sync();
    });
    this.observer.observe(root);
    document.addEventListener("visibilitychange", this.sync, {
      signal: this.events.signal,
    });
    reduced.addEventListener("change", this.sync, {
      signal: this.events.signal,
    });
  }
  find<T extends HTMLElement = HTMLElement>(selector: string) {
    return this.root.querySelector<T>(selector)!;
  }
  report(text: string) {
    const line = this.find(".state");
    if (line.textContent !== text) line.textContent = text;
  }
  private sync = () => {
    cancelAnimationFrame(this.frame);
    if (this.clip) {
      if (document.hidden || !this.visible) {
        if (!this.clip.paused) {
          this.resumeClip = true;
          this.clip.pause();
        }
      } else if (this.resumeClip) {
        this.resumeClip = false;
        void this.clip.play().catch(() => {});
      }
    }
    this.previous = performance.now();
    if (!document.hidden && this.visible && this.tick)
      this.frame = requestAnimationFrame(this.step);
  };
  private step = (now: number) => {
    this.elapsed += Math.max(0, now - this.previous);
    this.previous = now;
    const done = this.tick?.(reduced.matches ? Infinity : this.elapsed);
    if (done) this.rest();
    else if (this.tick) this.frame = requestAnimationFrame(this.step);
  };
  rest() {
    this.tick = undefined;
    cancelAnimationFrame(this.frame);
    this.actor.removeAttribute("style");
    this.root.querySelector(".pressed")?.classList.remove("pressed");
  }
  point(el: HTMLElement, progress = 1, fx = 0.82, fy = 0.8) {
    if (reduced.matches) return;
    const start = document.querySelector("#tag")!.getBoundingClientRect();
    const end = el.getBoundingClientRect();
    const f = progress * progress * (3 - 2 * progress);
    const x = start.left + (end.left + end.width * fx - start.left) * f;
    const y =
      start.top +
      (end.top + end.height * fy - start.top) * f -
      50 * Math.sin(f * Math.PI);
    const right =
      this.root.getBoundingClientRect().right - this.actor.offsetWidth;
    this.actor.style.transform = `translate(${Math.min(right, x) + scrollX}px,${y + scrollY}px)`;
    this.actor.style.opacity = "1";
  }
  play(target: HTMLElement, auto: boolean, run: Tick) {
    this.rest();
    this.root.dataset.phase = auto ? "before" : "during";
    this.elapsed = 0;
    this.tick = (ms) => {
      if (auto && ms < 860) {
        if (ms > 180)
          this.point(target, Math.min(1, (ms - 180) / 530), 0.78, 0.6);
        if (ms > 710) target.classList.add("pressed");
        return false;
      }
      target.classList.remove("pressed");
      if (this.root.dataset.phase !== "during")
        this.root.dataset.phase = "during";
      const done = run(ms - (auto ? 860 : 0));
      if (done) this.root.dataset.phase = "after";
      return done;
    };
    this.sync();
  }
  dispose() {
    this.clip?.pause();
    this.rest();
    this.events.abort();
    this.observer.disconnect();
    this.actor.remove();
  }
}

function shop(s: Scene, fixed: boolean) {
  const refund = t("Refund $40", "Devolver US$ 40");
  const check = t("Check", "Conferir");
  const refunded = t("Already refunded", "Já devolvido");
  s.root.innerHTML = `<div class="checkout">
    ${key(refund)}
    <svg class="fork" viewBox="0 0 90 110" preserveAspectRatio="none" aria-hidden="true"><path d="M0 55 C55 55 35 6 90 6 M0 55 C55 55 35 104 90 104" fill="none" stroke="currentColor" stroke-width="2"/></svg>
    <div class="ledger"><span></span><span></span></div><strong class="total"></strong>
    </div><div class="row">${option(t("Look and mark in one step", "Conferir e marcar num passo só"), fixed)}${status}</div>`;
  const mode = s.find<HTMLInputElement>(".mode input");
  const btn = s.find("button");
  const [one, two] = s.root.querySelectorAll<HTMLSpanElement>(".ledger span");
  const total = s.find(".total");
  function run(auto = false) {
    one.textContent = two.textContent = check;
    total.textContent = "$0";
    s.report(t("One payment", "Um pagamento"));
    two.classList.remove("double");
    const atomic = mode.checked;
    // The two requests can read before either writes. With the atomic
    // claim, marking the refund happens inside that first read.
    let claimed = false,
      refunds = 0;
    const claim = () => {
      if (claimed) return false;
      if (atomic) claimed = true;
      return true;
    };
    const credit = (row: HTMLElement, authorized: boolean) => {
      if (!authorized) {
        row.textContent = refunded;
        return;
      }
      claimed = true;
      refunds++;
      row.textContent = t("$40 refunded", "US$ 40 devolvidos");
      row.classList.toggle("double", refunds > 1);
      total.textContent = "$" + refunds * 40;
    };
    let authorized: boolean[] = [];
    let applied = 0;
    s.play(btn, auto, (ms) => {
      if (!authorized.length) {
        authorized = [claim(), claim()];
        one.textContent = t("Not refunded", "Sem reembolso");
        two.textContent = authorized[1] ? one.textContent : refunded;
        s.report(t("Two requests", "Dois pedidos"));
      }
      if (ms >= 420 && applied === 0) {
        credit(one, authorized[0]);
        applied++;
      }
      if (ms < 860) return false;
      credit(two, authorized[1]);
      s.report(
        refunds === 1
          ? t("One refund", "Um reembolso")
          : t("Two refunds", "Dois reembolsos"),
      );
      return true;
    });
  }
  btn.onclick = () => run();
  mode.onchange = () => run();
  run(true);
}

function voice(s: Scene) {
  const fields = [
    t("Title", "Título"),
    t("Issue", "Edição"),
    t("Price", "Preço"),
  ];
  const values = ["Pingo", "7", t("$40", "US$ 40")];
  const tokens = [
    t("Add ", "Cadastre "),
    values[0],
    t(", issue ", ", edição "),
    t("seven", "sete"),
    t(", for ", ", por "),
    t("forty dollars.", "quarenta dólares."),
  ];
  s.root.innerHTML = `<div class="speech"><button type="button" class="speak" aria-label="${t("Play example", "Reproduzir exemplo")}">${Array.from({ length: 11 }, (_, i) => `<i style="--i:${i};height:${[22, 53, 79, 51, 97, 64, 37, 82, 69, 40, 20][i]}%"></i>`).join("")}</button>
    <p>“${tokens.map((v) => `<span>${v}</span>`).join("")}”</p></div>
    <div class="stock">${fields.map((name, i) => `<label>${name}<input maxlength="32" autocomplete="off" placeholder="…" name="stock-${i}"></label>`).join("")}</div>
    <div class="row">${key(t("Listen", "Ouvir"))}${status}${key(t("Save", "Salvar"), "save")}</div>`;
  const inputs = [...s.root.querySelectorAll("input")];
  const words = [...s.root.querySelectorAll(".speech span")];
  const save = s.find<HTMLButtonElement>(".save");
  const mic = s.find(".speak");
  const clip = (s.clip = new Audio(lang === "en" ? enClip : ptClip));
  const times =
    lang === "en"
      ? [0, 300, 880, 1290, 1900, 2150, 3210]
      : [0, 570, 1150, 1510, 1840, 2110, 2890];
  const changed = new Set<number>();
  inputs.forEach(
    (field, i) =>
      (field.oninput = () => {
        changed.add(i);
        save.disabled = inputs.some((el) => !el.value);
        if (!save.disabled) s.report(t("Save this issue?", "Salvar edição?"));
      }),
  );
  function play(auto = false) {
    changed.clear();
    if (!auto) {
      clip.currentTime = 0;
      void clip
        .play()
        .catch(() => s.report(t("Audio unavailable", "Áudio indisponível")));
    }
    inputs.forEach((el) => {
      el.value = "";
    });
    save.disabled = true;
    s.report(t("Voice example", "Exemplo de voz"));
    s.play(mic, auto, (ms) => {
      const n = ms < times[2] ? 0 : ms < times[4] ? 1 : ms < times[6] ? 2 : 3;
      words.forEach((word, i) =>
        word.classList.toggle("spoken", ms >= times[i]),
      );
      inputs.forEach((field, i) => {
        if (!changed.has(i) && document.activeElement !== field) {
          const start = times[2 * i + 1];
          const count = Math.max(
            0,
            Math.ceil(
              ((ms - start) / (times[2 * i + 2] - start)) * values[i].length,
            ),
          );
          field.value = values[i].slice(0, count);
        }
      });
      if (n < 3) s.point(inputs[n], 1, 0.82, 0.85);
      if (n === 3) {
        save.disabled = inputs.some((el) => !el.value);
        s.report(
          save.disabled
            ? t("Fill all fields", "Preencha os campos")
            : t("Save this issue?", "Salvar edição?"),
        );
      }
      return n === 3;
    });
  }
  s.find(".run").onclick = mic.onclick = () => play();
  save.onclick = () => {
    clip.pause();
    s.rest();
    s.report(t("Saved in this model", "Salvo só no modelo"));
    save.disabled = true;
  };
  play(true);
}

function agents(s: Scene) {
  const yours = t("Your keyboard", "Seu teclado");
  s.root.innerHTML = `<div class="duet"><label><span>${yours}</span><input class="yours" maxlength="100" autocomplete="off" placeholder="${t("Type here", "Digite aqui")}"></label>
    <label><span>Pingo</span><input class="theirs" readonly placeholder="…" aria-label="${t("Pingo’s text", "Texto do Pingo")}"></label></div>
    <div class="row">${option(t("Separate cursors", "Cursores separados"), true)}${key(again)}</div>${status}`;
  const yoursField = s.find<HTMLInputElement>(".yours");
  const theirs = s.find<HTMLInputElement>(".theirs");
  const mode = s.find<HTMLInputElement>(".mode input");
  const phrase = t("Still typing…", "Digitando…");
  // A second caret and key marks follow the model, never the browser focus.
  const caret = document.createElement("i");
  caret.className = "caret";
  caret.setAttribute("aria-hidden", "true");
  theirs.after(caret);
  const marks = [yoursField, theirs].map((el) => {
    const ticks = document.createElement("b");
    ticks.className = "keys";
    ticks.setAttribute("aria-hidden", "true");
    el.after(ticks);
    return ticks;
  });
  const beat = (line: HTMLElement) => {
    const tick = document.createElement("i");
    if (line.childElementCount >= 18) line.firstElementChild?.remove();
    line.append(tick);
  };
  let typing = false;
  let armed = false;
  function play(auto = false) {
    typing = true;
    theirs.value = "";
    marks[1].replaceChildren();
    let printed = 0;
    s.report(
      mode.checked
        ? t("Type while I write.", "Digite enquanto eu escrevo.")
        : t(
            "Type to let me take focus once.",
            "Digite para eu pegar o foco uma vez.",
          ),
    );
    s.play(theirs, auto, (ms) => {
      const count = Math.min(phrase.length, Math.floor(ms / 290) + 1);
      if (count !== printed) {
        theirs.value = phrase.slice(0, count);
        caret.textContent = theirs.value;
        while (printed < count) {
          printed++;
          beat(marks[1]);
        }
      }
      s.point(theirs, 1, 0.92, 0.9);
      typing = count < phrase.length;
      if (!typing && mode.checked)
        s.report(
          yoursField.value
            ? t(
                "Both fields kept their own text.",
                "Cada campo ficou com o seu texto.",
              )
            : t(
                "Your turn. I’ll start again when you type.",
                "Sua vez. Quando digitar, eu recomeço.",
              ),
        );
      return !typing;
    });
  }
  // Deliberately opt-in and single shot. Never intercept Tab, Escape or keys
  // outside the example, and never focus the second field on an automatic run.
  yoursField.oninput = (event) => {
    if ((event as InputEvent).isComposing) return;
    beat(marks[0]);
    if (!typing) play();
    if (!mode.checked && armed && document.activeElement === yoursField) {
      armed = false;
      theirs.focus({ preventScroll: true });
      s.report(
        t(
          "I took focus. Shift+Tab goes back.",
          "Peguei o foco. Shift+Tab volta.",
        ),
      );
    }
  };
  mode.onchange = () => {
    armed = !mode.checked;
    play();
  };
  s.find(".run").onclick = () => {
    armed = !mode.checked;
    play();
  };
  play(true);
}

function auction(s: Scene) {
  const slow = 21600,
    fast = 690;
  const labels = [
    t("Shared queue", "Fila única"),
    t("Two queues", "Duas filas"),
  ];
  s.root.innerHTML = `<div class="races">${labels.map((label, i) => `<div class="lane"><span>${label}</span><div class="rail">${Array.from({ length: 23 }, () => "<i></i>").join("")}<b></b></div><strong>${seconds([slow, fast][i])} s</strong></div>`).join("")}</div>
    <div class="row">${key(t("Bid", "Dar lance"))}${status}${key(t("Skip wait", "Pular espera"), "skip-wait")}</div>`;
  const [shared, split] = s.root.querySelectorAll<HTMLElement>(".lane");
  const skip = s.find<HTMLButtonElement>(".skip-wait");
  const bid = s.find(".run");
  const rail = s.find(".rail");
  const express = s.find(".lane:last-child .rail");
  function run(auto = false, skipFirst = false) {
    shared.classList.remove("done");
    split.classList.remove("done");
    skip.disabled = false;
    shared.style.setProperty("--progress", "0%");
    split.style.setProperty("--progress", "0%");
    s.report(t("Bid ready", "Lance pronto"));
    s.play(bid, auto, (ms) => {
      const elapsed = ms + (skipFirst ? slow : 0);
      const finished = elapsed >= slow + fast;
      const second = elapsed >= slow;
      if (auto && !second) s.point(rail, 1, Math.min(1, elapsed / slow), 0.7);
      if (auto && second && !finished)
        s.point(express, 1, (elapsed - slow) / slow, 0.75);
      shared.style.setProperty(
        "--progress",
        Math.min(100, (100 * elapsed) / slow) + "%",
      );
      split.style.setProperty(
        "--progress",
        Math.max(0, (100 * Math.min(fast, elapsed - slow)) / slow) + "%",
      );
      shared.classList.toggle("done", second);
      split.classList.toggle("done", finished);
      if (skip.disabled !== second) skip.disabled = second;
      if (finished) s.report(t("Both answered", "Respondidos"));
      else if (second) s.report(t("Bid sent", "Lance enviado"));
      else {
        const remaining = Math.ceil((slow - elapsed) / 1000);
        s.report(
          t(
            remaining + " s left",
            remaining === 1 ? "Falta 1 s" : "Faltam " + remaining + " s",
          ),
        );
      }
      return finished;
    });
  }
  bid.onclick = () => run();
  skip.onclick = () => run(false, true);
  run(true);
}

function monitor(s: Scene) {
  s.root.innerHTML = `<div class="screen"><div class="track"><button type="button" class="window" aria-label="${t("Move window with arrows or drag", "Mova a janela com as setas ou arraste")}"><span>${t("Drag", "Arraste")}</span></button></div><div class="load"><span>InstantView</span><strong>114%</strong><span>${t("of one CPU core", "de um núcleo da CPU")}</span></div></div>
  <div class="row">${option(t("Hardware JPEG", "JPEG por hardware"))}${key(again)}</div>${status}`;
  const windowButton = s.find(".window");
  const track = s.find(".track");
  const mode = s.find<HTMLInputElement>(".mode input");
  const load = s.find(".load strong");
  const driver = s.find(".load span");
  let x = 0.02,
    y = 0.36,
    drag = false;
  const move = (left: number, top: number) => {
    x = Math.min(1, Math.max(0, left));
    y = Math.min(1, Math.max(0, top));
    windowButton.style.left = x * 58 + "%";
    windowButton.style.top = y * 35 + "%";
    const name = mode.checked ? "OpenSM768" : "InstantView";
    const value = mode.checked ? 8 + Math.round(x * 3) + "%" : "114%";
    if (driver.textContent !== name) driver.textContent = name;
    if (load.textContent !== value) load.textContent = value;
  };
  const hint = t(
    "Drag or use the arrow keys. Hardware uses 8–11%.",
    "Arraste ou use as setas. Com hardware, 8 a 11%.",
  );
  function play(auto = false) {
    mode.checked = false;
    s.report(hint);
    move(0.02, 0.36);
    if (reduced.matches) {
      s.root.dataset.phase = "manual";
      return;
    }
    s.play(windowButton, auto, (ms) => {
      const firstPass = 3000;
      const second = ms >= firstPass;
      mode.checked = second;
      const p = Math.min(1, second ? (ms - firstPass) / 1500 : ms / firstPass);
      move(second ? 1 - p * 0.74 : p, 0.5 + 0.44 * Math.sin(p * Math.PI * 2));
      s.point(windowButton, 1, 0.58, 0.43);
      return ms >= firstPass + 1500;
    });
  }
  function manual() {
    s.rest();
    s.root.dataset.phase = "manual";
    s.report(hint);
  }
  mode.onchange = () => {
    manual();
    move(x, y);
  };
  windowButton.onpointerdown = (e) => {
    manual();
    drag = true;
    const r = windowButton.getBoundingClientRect();
    const ax = e.clientX - r.x,
      ay = e.clientY - r.y;
    windowButton.setPointerCapture(e.pointerId);
    windowButton.onpointermove = (event) => {
      if (!drag) return;
      const area = track.getBoundingClientRect();
      move(
        (event.clientX - area.x - ax) /
          (track.clientWidth - windowButton.offsetWidth),
        (event.clientY - area.y - ay) /
          (track.clientHeight - windowButton.offsetHeight),
      );
    };
  };
  windowButton.onlostpointercapture = () => {
    drag = false;
  };
  windowButton.onkeydown = (e) => {
    if (!["ArrowUp", "ArrowDown", "ArrowRight", "ArrowLeft"].includes(e.key))
      return;
    e.preventDefault();
    manual();
    move(
      x + (e.key === "ArrowRight" ? 0.14 : e.key === "ArrowLeft" ? -0.14 : 0),
      y + (e.key === "ArrowDown" ? 0.2 : e.key === "ArrowUp" ? -0.2 : 0),
    );
  };
  windowButton.onclick = (e) => {
    if (e.detail === 0) {
      manual();
      move(x > 0.5 ? 0.02 : 0.97, y);
    }
  };
  s.find(".run").onclick = () => play();
  play(true);
}
export function mount(root: HTMLElement, id: Destination) {
  const s = new Scene(root);
  switch (id) {
    case "fix":
    case "refund":
      shop(s, id === "fix");
      break;
    case "divein":
      voice(s);
      break;
    case "agents":
      agents(s);
      break;
    case "latency":
      auction(s);
      break;
    case "monitor":
      monitor(s);
      break;
  }
  return () => s.dispose();
}
