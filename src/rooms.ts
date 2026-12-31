import { locale, t } from "./i18n";
import { orders } from "./orders";

// Each room bugs the visitor until it is fixed. A toy reads `room.fixed` when
// it acts, and gets `onFix` for what should happen the moment that changes.
export interface Room {
  readonly el: HTMLElement;
  readonly fixed: boolean;
  set(fixed: boolean, play?: boolean): void;
}
interface Toy {
  /** Called on every change. `play` is false when everything is fixed at once. */
  change(fixed: boolean, play: boolean): void;
  /** The room came into view, or left it. Never called with reduced motion. */
  seen?(visible: boolean): void;
}
type Say = (text: string) => void;

const still = matchMedia("(prefers-reduced-motion: reduce)");
const find = <T extends HTMLElement>(root: HTMLElement, selector: string) =>
  root.querySelector<T>(selector)!;
const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, still.matches ? Math.min(ms, 60) : ms);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(signal.reason);
    });
  });
/** Runs one script at a time; starting another one stops the last. */
function script() {
  let current = new AbortController();
  return {
    stop: () => current.abort(),
    run(play: (signal: AbortSignal) => Promise<void>) {
      current.abort();
      current = new AbortController();
      const { signal } = current;
      play(signal).catch((error: unknown) => {
        if (!signal.aborted) throw error;
      });
    },
  };
}

function shop(root: HTMLElement, say: Say, fixed: () => boolean): Toy {
  const bill = find(root, ".bill");
  const list = find(root, ".bill ol");
  const stamp = find(root, ".stamp");
  const grid = find(root, ".orders");
  const legend = find(root, ".proof .fine");
  function line(label: string, value: string, bad = false) {
    const item = document.createElement("li");
    const amount = document.createElement("b");
    amount.textContent = value;
    item.append(label, amount);
    item.classList.toggle("bad", bad);
    list.append(item);
  }
  function buy() {
    const price = t("$40.00", "US$ 40,00");
    list.replaceChildren();
    bill.classList.remove("printed");
    void bill.offsetWidth; // Restarts the paper's animation.
    bill.classList.add("printed");
    line(t("Request 1", "Requisição 1"), price);
    if (fixed()) {
      line(t("Request 2", "Requisição 2"), t("refused", "recusada"));
      line("Total", price);
      stamp.textContent = t("PAID ONCE", "PAGO 1×");
      say(
        t(
          "The second request found the order already taken, and left.",
          "A segunda requisição viu que o pedido já tinha dono e foi embora.",
        ),
      );
      return;
    }
    line(t("Request 2", "Requisição 2"), price, true);
    line("Total", t("$80.00", "US$ 80,00"));
    stamp.textContent = t("CHARGED 2×", "COBRADO 2×");
    say(
      t(
        "Your browser sent it again. Both requests saw an unpaid order.",
        "O navegador mandou de novo. As duas requisições viram um pedido em aberto.",
      ),
    );
  }
  find(root, ".buy").onclick = buy;
  return {
    change(isFixed, play) {
      grid.replaceChildren(
        ...orders(isFixed).map((charges, i) => {
          const dot = document.createElement("i");
          dot.className = charges > 1 ? "bad" : "good";
          dot.textContent = charges + "×";
          dot.style.setProperty("--i", String(i));
          return dot;
        }),
      );
      legend.textContent = isFixed
        ? t(
            "Checking and charging are now one step. Only four orders are left, and each one charges once.",
            "Conferir e cobrar agora são um passo só. Sobraram quatro ordens, e cada uma cobra uma vez.",
          )
        : t(
            "The 20 orders in which two requests can run, and how many times each one charges.",
            "As 20 ordens em que duas requisições podem rodar, e quantas vezes cada uma cobra.",
          );
      list.replaceChildren();
      bill.classList.remove("printed");
      say("");
      if (isFixed || play) buy();
      else line(t("Waiting for your click", "Esperando o seu clique"), "…");
    },
  };
}

function desk(root: HTMLElement, say: Say, fixed: () => boolean): Toy {
  const table = find(root, ".desk");
  const held = find(root, ".held");
  const ghost = root.querySelector<SVGElement>(".ghost")!;
  const save = find(root, ".ask-save");
  const fields = Array.from(root.querySelectorAll<HTMLInputElement>("input"));
  const voice = script();
  const busy = t(
    "Both your hands are on the comic.",
    "Suas duas mãos estão no gibi.",
  );
  function refuse() {
    if (fixed()) return;
    say(busy);
    if (!still.matches)
      held.animate(
        [{ rotate: "-6deg" }, { rotate: "6deg" }, { rotate: "-6deg" }],
        { duration: 90, iterations: 3 },
      );
  }
  table.addEventListener("pointermove", (event) => {
    if (fixed() || event.pointerType !== "mouse") return;
    const box = table.getBoundingClientRect();
    held.style.left = event.clientX - box.left + "px";
    held.style.top = event.clientY - box.top + "px";
  });
  find(root, ".stock").onsubmit = (event) => event.preventDefault();
  for (const field of fields) {
    field.addEventListener("pointerdown", refuse);
    field.addEventListener("keydown", (event) => {
      if (event.key !== "Tab") refuse();
    });
  }
  const values: Record<string, string> = {
    title: t("The Itch", "Gastura"),
    issue: "12",
    grade: t("Near mint", "Quase nova"),
    price: t("$40", "US$ 40"),
  };
  const fill = () => {
    for (const field of fields) field.value = values[field.dataset.field!];
  };
  const point = (to: HTMLElement) => {
    const box = table.getBoundingClientRect();
    const target = to.getBoundingClientRect();
    ghost.style.translate = `${target.left - box.left + Math.min(90, target.width / 2)}px ${target.top - box.top + target.height / 2}px`;
  };
  for (const button of save.querySelectorAll("button"))
    button.onclick = () => {
      save.hidden = true;
      say(
        button.dataset.save === "yes"
          ? t(
              "Saved. You never let go of the comic.",
              "Salvo. E você nem soltou o gibi.",
            )
          : t("Fine, it stays open.", "Beleza, fica aberto."),
      );
    };
  return {
    change(isFixed, play) {
      voice.stop();
      save.hidden = true;
      held.removeAttribute("style");
      for (const field of fields) {
        field.value = "";
        field.readOnly = !isFixed;
      }
      if (!isFixed) return say("");
      if (!play) return fill();
      voice.run(async (signal) => {
        say(
          t(
            "“The Itch, number twelve, near mint, forty dollars.”",
            "“Gastura, número doze, quase nova, quarenta dólares.”",
          ),
        );
        await wait(1100, signal);
        for (const field of fields) {
          point(field);
          await wait(420, signal);
          for (const letter of values[field.dataset.field!]) {
            field.value += letter;
            await wait(28, signal);
          }
        }
        save.hidden = false;
        point(save);
      });
    },
  };
}

function windows(root: HTMLElement, say: Say, fixed: () => boolean): Toy {
  const yours = find<HTMLTextAreaElement>(root, "textarea");
  const its = find(root, ".its");
  const steps = Array.from(its.querySelectorAll("li"));
  const work = script();
  let thefts = 0;
  let timer = 0;
  // It only grabs the keyboard from someone who is typing, and gives up after
  // three times, so nobody gets stuck here.
  yours.addEventListener("focus", () => root.classList.remove("stolen"));
  yours.addEventListener("input", () => {
    if (fixed()) return;
    clearTimeout(timer);
    if (thefts >= 3) return;
    timer = window.setTimeout(() => {
      if (fixed() || document.activeElement !== yours) return;
      thefts++;
      its.focus({ preventScroll: true });
      root.classList.add("stolen");
      say(
        thefts < 3
          ? t(
              "The agent needed the keyboard. Sorry.",
              "O agente precisou do teclado. Foi mal.",
            )
          : t(
              "Three times. You can fix this now.",
              "Três vezes. Já pode consertar.",
            ),
      );
    }, 700);
  });
  // The empty box types by itself: cut off while broken, whole once fixed.
  const hint = yours.placeholder;
  const sample = t(
    "I was writing something here and nobody took my keyboard.",
    "Eu estava escrevendo aqui e ninguém pegou o meu teclado.",
  );
  const demo = script();
  function type() {
    demo.run(async (signal) => {
      for (;;) {
        const end = fixed() ? sample.length : 24;
        for (let i = 9; i <= end; i++) {
          yours.placeholder = sample.slice(0, i) + "|";
          await wait(65, signal);
        }
        yours.placeholder = sample.slice(0, end) + (fixed() ? "" : "—");
        if (fixed()) return;
        await wait(1600, signal);
      }
    });
  }
  return {
    seen(visible) {
      if (visible) type();
      else demo.stop();
    },
    change(isFixed, play) {
      demo.stop();
      yours.placeholder = isFixed && !play ? sample : hint;
      if (play && !still.matches) type();
      clearTimeout(timer);
      thefts = 0;
      root.classList.remove("stolen");
      work.stop();
      for (const step of steps) step.classList.toggle("done", isFixed && !play);
      if (!isFixed) return say("");
      if (!play) return;
      yours.focus({ preventScroll: true });
      say(
        t(
          "Keep typing. It’s working.",
          "Continua digitando. Ele está trabalhando.",
        ),
      );
      work.run(async (signal) => {
        for (const [i, step] of steps.entries()) {
          its.style.setProperty("--row", String(i));
          await wait(1300, signal);
          step.classList.add("done");
        }
        const n = yours.value.length.toLocaleString(locale);
        say(
          t(
            `Done. It never touched your keyboard, and your ${n} characters are all there.`,
            `Pronto. Ele não encostou no seu teclado, e os seus ${n} caracteres estão aí.`,
          ),
        );
      });
    },
  };
}

function gavel(root: HTMLElement, say: Say, fixed: () => boolean): Toy {
  const clock = find(root, ".clock");
  const unit = find(root, ".unit");
  const queue = find(root, ".queue");
  const bid = find<HTMLButtonElement>(root, ".bid");
  const slow = 21.6;
  const fast = 0.69;
  let frame = 0;
  const people = Array.from({ length: 22 }, () => document.createElement("i"));
  const you = document.createElement("b");
  you.textContent = t("you", "você");
  queue.append(...people, you);
  function show(seconds: number) {
    clock.textContent = seconds.toLocaleString(locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    const limit = fixed() ? fast : slow;
    const done = seconds >= limit;
    unit.textContent = done
      ? t("seconds, answered", "segundos, respondido")
      : t("seconds, still in line", "segundos, e ainda na fila");
    const served = fixed() ? people.length : (seconds / slow) * people.length;
    people.forEach((one, i) => one.classList.toggle("served", i < served));
    you.classList.toggle("served", done);
  }
  // `asked` is false when the wait goes on by itself, to bug whoever scrolls by.
  function start(asked = true) {
    cancelAnimationFrame(frame);
    const from = performance.now() - (asked ? 0 : 14_000);
    bid.disabled = asked;
    if (asked)
      say(
        t(
          "Waiting for the auction to answer…",
          "Esperando o leilão responder…",
        ),
      );
    const tick = (now: number) => {
      const limit = fixed() ? fast : slow;
      const passed = Math.max(0, (now - from) / 1000);
      show(Math.min(passed, limit));
      if (passed < limit) {
        frame = requestAnimationFrame(tick);
        return;
      }
      bid.disabled = false;
      if (!asked) return;
      bid.textContent = t("Bid again", "Dar outro lance");
      say(
        fixed()
          ? t("“You’re the highest bidder.”", "“O maior lance é o seu.”")
          : t(
              "“You’re the highest bidder.” You were, 21 seconds ago.",
              "“O maior lance é o seu.” Era, há 21 segundos.",
            ),
      );
    };
    frame = requestAnimationFrame(tick);
  }
  bid.onclick = () => start();
  return {
    change(isFixed, play) {
      cancelAnimationFrame(frame);
      bid.disabled = false;
      say("");
      bid.textContent = t("Bid $500", "Dar lance de US$\u00a0500");
      show(isFixed ? (play ? 0 : fast) : 14);
      if (isFixed && play) start();
    },
    seen(visible) {
      if (fixed() || bid.disabled) return;
      if (visible) start(false);
      else cancelAnimationFrame(frame);
    },
  };
}

function screen(root: HTMLElement, say: Say, fixed: () => boolean): Toy {
  const area = find(root, ".screen");
  const pane = find(root, ".pane");
  const meter = find(root, ".load");
  const number = find(root, ".load b");
  let x = 0.5;
  let y = 0.4;
  let load = 0;
  let work = 0; // How long the screen keeps changing, in frames.
  let frame = 0;
  let drifting = false;
  let way = { x: 0.0042, y: 0.0063 };
  let grip: { x: number; y: number } | undefined;
  let last = 0;
  function place(nextX: number, nextY: number) {
    x = Math.max(0, Math.min(1, nextX));
    y = Math.max(0, Math.min(1, nextY));
    pane.style.left = x * 100 + "%";
    pane.style.top = y * 100 + "%";
    pane.style.translate = `${-x * 100}% ${-y * 100}%`;
  }
  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    // Broken, the picture only keeps up a few times a second.
    const pause = fixed() ? 15 : 110;
    if (drifting && !grip && now - last > pause) {
      const by = Math.min(8, (now - last) / 16);
      last = now;
      if (x + way.x * by > 0.86 || x + way.x * by < 0) way.x *= -1;
      if (y + way.y * by > 1 || y + way.y * by < 0) way.y *= -1;
      place(x + way.x * by, y + way.y * by);
      work = 30;
    }
    const busy = work-- > 0;
    const goal = busy ? (fixed() ? 10 : 114) : 0;
    load += (goal - load) * 0.2;
    number.textContent = Math.round(load) + "%";
    meter.style.setProperty("--turn", (load / 114).toFixed(3));
    meter.style.setProperty(
      "--angle",
      ((parseFloat(meter.style.getPropertyValue("--angle") || "0") +
        (fixed() ? 0 : load / 5)) %
        360) +
        "deg",
    );
    area.classList.toggle("hot", load > 60);
    if (!busy && load < 0.5) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }
  function wake() {
    if (!frame) frame = requestAnimationFrame(tick);
  }
  function move(nextX: number, nextY: number) {
    drifting = false;
    place(nextX, nextY);
    work = 30;
    wake();
    say(
      fixed()
        ? t(
            "The hardware encoder does the work now.",
            "Agora quem trabalha é o codificador do hardware.",
          )
        : t(
            "More than a whole CPU core, to move one window.",
            "Mais de um núcleo inteiro da CPU, para mexer uma janela.",
          ),
    );
  }
  const room = () => ({
    w: area.clientWidth - pane.offsetWidth,
    h: area.clientHeight - pane.offsetHeight,
  });
  pane.addEventListener("pointerdown", (event) => {
    pane.setPointerCapture(event.pointerId);
    grip = { x: event.clientX - x * room().w, y: event.clientY - y * room().h };
  });
  pane.addEventListener("pointermove", (event) => {
    if (!grip) return;
    const { w, h } = room();
    move((event.clientX - grip.x) / w, (event.clientY - grip.y) / h);
  });
  const drop = () => (grip = undefined);
  pane.addEventListener("pointerup", drop);
  pane.addEventListener("pointercancel", drop);
  pane.addEventListener("keydown", (event) => {
    const by = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }[event.key];
    if (!by) return;
    event.preventDefault();
    move(x + by[0] * 0.08, y + by[1] * 0.12);
  });
  return {
    change(isFixed, play) {
      load = Math.min(load, isFixed ? 11 : load);
      say("");
      if (!play) return;
      move(x, y);
      drifting = !still.matches;
    },
    seen(visible) {
      drifting = visible;
      if (visible) wake();
    },
  };
}

const toys = {
  anabasis: shop,
  divein: desk,
  agents: windows,
  auction: gavel,
  monitor: screen,
};
export type RoomId = keyof typeof toys;

export function mountRooms(changed: () => void) {
  const rooms = {} as Record<RoomId, Room>;
  for (const id of Object.keys(toys) as RoomId[]) {
    const el = document.getElementById(id)!;
    const says = find(el, ".says");
    const button = find(el, ".fix");
    const label = find(button, "span");
    let fixed = false;
    const toy = toys[id](
      el,
      (text) => (says.textContent = text),
      () => fixed,
    );
    rooms[id] = {
      el,
      get fixed() {
        return fixed;
      },
      set(next, play = true) {
        fixed = next;
        el.classList.toggle("fixed", next);
        label.textContent = next
          ? t("Break it again", "Quebra de novo")
          : t("Fix it", "Conserta");
        toy.change(next, play);
        changed();
      },
    };
    button.onclick = () => rooms[id].set(!fixed);
    toy.change(false, false);
    if (toy.seen && !still.matches)
      new IntersectionObserver(([entry]) => toy.seen!(entry.isIntersecting), {
        threshold: 0.15,
      }).observe(find(el, ".toy"));
  }
  return rooms;
}
