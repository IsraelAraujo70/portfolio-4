import type { Card } from "../server/cards";
import type { Destination } from "../server/protocol";
import { figures, type FigureId } from "../shared/figures";
import "./cards.css";
import { locale, pt, t } from "./i18n";

function make<T extends keyof HTMLElementTagNameMap>(
  tag: T,
  text?: string,
  className?: string,
) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function plot(id: FigureId) {
  const { scope, scopePt, values, digits, unit } = figures[id];
  const chart = make("figure");
  const labels = [t("Before", "Antes"), t("After", "Depois")];
  chart.append(make("figcaption", pt ? scopePt : scope));
  values.forEach((value, i) => {
    const row = make("div", undefined, "plot-row");
    const track = make("span");
    const fill = make("i");
    fill.style.width = (100 * value) / Math.max(...values) + "%";
    track.append(fill);
    row.append(
      make("span", labels[i]),
      track,
      make(
        "b",
        value.toLocaleString(locale, {
          minimumFractionDigits: digits,
          maximumFractionDigits: digits,
        }) + unit,
      ),
    );
    chart.append(row);
  });
  return chart;
}

function sequence(items: string[]) {
  const list = make("ol");
  function select(index: number) {
    Array.from(list.children).forEach((li, i) => {
      li.classList.toggle("past", i < index);
      li.firstElementChild?.setAttribute(
        "aria-current",
        index === i ? "step" : "false",
      );
    });
  }
  items.forEach((item, i) => {
    const li = make("li");
    const button = make("button", item);
    button.onclick = () => select(i);
    button.onkeydown = (event) => {
      const direction =
        event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
      if (!direction) return;
      event.preventDefault();
      const target = (i + direction + items.length) % items.length;
      select(target);
      list.querySelectorAll("button")[target].focus();
    };
    li.append(button);
    list.append(li);
  });
  select(0);
  return list;
}

function renderBlock(
  b: Card["blocks"][number],
  go: (target: Destination) => void,
) {
  switch (b.kind) {
    case "p":
      return make("p", b.text);
    case "code":
      return make("code", b.text);
    case "figure":
      return plot(b.plot);
    case "ol":
      return sequence(b.items);
    case "ul": {
      const list = make("ul");
      list.append(...b.items.map((item) => make("li", item)));
      return list;
    }
    case "button": {
      const button = make("button", b.label + " ↗", "card-go");
      button.onclick = () => go(b.target);
      return button;
    }
    case "details": {
      const details = make("details");
      details.append(make("summary", b.label), make("p", b.text));
      return details;
    }
    case "range": {
      const label = make("label", b.label);
      const output = make("output");
      const input = make("input");
      input.type = "range";
      input.min = "1";
      input.max = String(Math.min(1000, Math.max(50, b.value * 2)));
      input.value = String(b.value);
      const decimal = new Intl.NumberFormat(locale, {
        maximumFractionDigits: 2,
      });
      input.oninput = () => {
        output.textContent =
          decimal.format(input.valueAsNumber) +
          " × " +
          decimal.format(b.factor) +
          " = " +
          decimal.format(input.valueAsNumber * b.factor);
      };
      input.setAttribute("aria-label", b.label);
      input.dispatchEvent(new Event("input"));
      label.append(output, input);
      return label;
    }
  }
}

export function renderCards(
  host: HTMLElement,
  cards: Card[],
  go: (target: Destination) => void,
) {
  host.replaceChildren();
  host.hidden = !cards.length;
  if (!cards.length) return;
  const sheets = cards.map((card, i) => {
    const sheet = make("section", undefined, "sheet");
    const head = make("button", undefined, "sheet-head");
    head.append(
      make("span", String(i + 1).padStart(2, "0")),
      make("strong", card.title),
    );
    const body = make("div", undefined, "sheet-content");
    body.id = "pingo-sheet-" + i;
    head.setAttribute("aria-controls", body.id);
    head.setAttribute("aria-expanded", String(!i));
    head.onclick = () => select(i);
    body.hidden = i !== 0;
    body.append(...card.blocks.map((b) => renderBlock(b, go)));
    sheet.append(head, body);
    host.append(sheet);
    return { head, body, sheet };
  });

  function select(index: number) {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const positions = sheets.map(
      ({ sheet }) => sheet.getBoundingClientRect().top,
    );
    for (const [i, { head, body }] of sheets.entries()) {
      body.hidden = i !== index || !body.hidden;
      head.setAttribute("aria-expanded", String(!body.hidden));
    }
    const scroller = host.parentElement!;
    const offset =
      sheets[index].head.getBoundingClientRect().top -
      scroller.getBoundingClientRect().top;
    if (!sheets[index].body.hidden) scroller.scrollTop += offset - 12;
    if (!reduced) {
      for (const [i, { sheet }] of sheets.entries()) {
        const shift = positions[i] - sheet.getBoundingClientRect().top;
        sheet.animate(
          [{ transform: "translateY(" + shift + "px)" }, { transform: "none" }],
          { duration: 310, easing: "cubic-bezier(.22,.8,.22,1)" },
        );
      }
    }
  }
}
