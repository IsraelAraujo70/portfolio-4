import { parseFragment, type DefaultTreeAdapterTypes } from "parse5";
import { figures, type FigureId } from "../shared/figures.ts";
import { destination, type Destination } from "./protocol.ts";

type Element = DefaultTreeAdapterTypes.Element;
type Block =
  | { kind: "p" | "code"; text: string }
  | { kind: "ol" | "ul"; items: string[] }
  | { kind: "details"; label: string; text: string }
  | { kind: "button"; label: string; target: Destination }
  | { kind: "figure"; plot: FigureId }
  | { kind: "range"; label: string; value: number; factor: number };

export type Card = { title: string; blocks: Block[] };

function elements(node: DefaultTreeAdapterTypes.ParentNode) {
  return node.childNodes.filter(
    (n): n is Element =>
      "tagName" in n && n.namespaceURI === "http://www.w3.org/1999/xhtml",
  );
}

function attr(node: Element, key: string) {
  return node.attrs.find((a) => a.name === key)?.value.trim();
}

function text(node: Element, limit = 180) {
  return node.childNodes
    .map((n) => ("value" in n ? n.value : ""))
    .join("")
    .trim()
    .slice(0, limit);
}

function isFigure(key: string | undefined): key is FigureId {
  return !!key && Object.hasOwn(figures, key);
}

function block(node: Element): Block | undefined {
  const kind = node.tagName;
  switch (kind) {
    case "p":
    case "code": {
      const value = text(node);
      if (value) return { kind, text: value };
      break;
    }
    case "ol":
    case "ul": {
      const items = elements(node)
        .filter((el) => el.tagName === "li")
        .map((n) => text(n, 85))
        .filter(Boolean)
        .slice(0, 6);
      if (items.length) return { kind, items };
      break;
    }
    case "details": {
      const [summary, body] = elements(node);
      if (
        summary?.tagName === "summary" &&
        body?.tagName === "p" &&
        text(summary) &&
        text(body)
      )
        return { kind, label: text(summary, 60), text: text(body) };
      break;
    }
    case "button": {
      const target = destination.safeParse(attr(node, "data-go"));
      if (target.success && text(node))
        return { kind, label: text(node, 40), target: target.data };
      break;
    }
    case "figure": {
      const plot = attr(node, "data-plot");
      if (isFigure(plot)) return { kind, plot };
      break;
    }
    case "input": {
      const label = attr(node, "aria-label")?.slice(0, 40);
      const value = Number(attr(node, "value"));
      const factor = Number(attr(node, "data-factor"));
      if (
        attr(node, "type") === "range" &&
        label &&
        Number.isInteger(value) &&
        value >= 1 &&
        value <= 1000 &&
        factor >= 0.01 &&
        factor <= 100
      )
        return { kind: "range", label, value, factor };
    }
  }
}

// Parse off the page and project only supported content into plain data.
// Neither model HTML, arbitrary attributes nor caller-supplied URLs reach the DOM.
export function readCards(markup: string): Card[] {
  if (!markup || markup.length > 3200) return [];
  const cards: Card[] = [];
  for (const section of elements(parseFragment(markup))) {
    if (section.tagName !== "section") continue;
    const [heading, ...children] = elements(section);
    if (heading?.tagName !== "h3") continue;
    const title = text(heading, 54);
    const blocks = children
      .map(block)
      .filter((b) => b !== undefined)
      .slice(0, 5);
    if (title && blocks.length) cards.push({ title, blocks });
    if (cards.length === 3) break;
  }
  return cards;
}
