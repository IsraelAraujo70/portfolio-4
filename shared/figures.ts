// A figure's values, units and scope travel together. The guide can choose a
// series, but it never supplies the measurements or the scale of the bars.
// `near` lists the stops where the figure belongs, so a chart about one
// project never shows up beside another.
import type { Destination } from "../server/protocol.ts";

export const figures = {
  bid: {
    near: ["latency"],
    scope: "BID · p50 · AWS staging · 1,000 invited",
    scopePt: "BID · p50 · homologação AWS · 1.000 convidados",
    values: [21.6, 0.69],
    unit: "s",
    digits: 2,
  },
  join: {
    near: ["latency"],
    scope: "JOIN · p50 · AWS staging · 1,000 invited",
    scopePt: "JOIN · p50 · homologação AWS · 1.000 convidados",
    values: [18.14, 0.55],
    unit: "s",
    digits: 2,
  },
  recall: {
    near: ["latency"],
    scope: "Recall decision · AWS staging · 1,000 invited",
    scopePt: "Decisão de recall · homologação AWS · 1.000 convidados",
    values: [46.22, 0.24],
    unit: "s",
    digits: 2,
  },
  terra: {
    near: ["agents"],
    scope: "Terra · Linux · 12 hard tasks",
    scopePt: "Terra · Linux · 12 tarefas difíceis",
    values: [69, 100],
    unit: "%",
    digits: 0,
  },
  sonnet: {
    near: ["agents"],
    scope: "Sonnet 5.5 · Linux · 12 hard tasks",
    scopePt: "Sonnet 5.5 · Linux · 12 tarefas difíceis",
    values: [75, 100],
    unit: "%",
    digits: 0,
  },
  checker: {
    near: ["refund", "fix"],
    scope: "TLC → everystate · CI · 27 configs",
    scopePt: "TLC → everystate · CI · 27 configurações",
    values: [390, 63],
    unit: "s",
    digits: 0,
  },
  display: {
    near: ["monitor"],
    scope: "InstantView → OpenSM768 · 1080p60 · M2",
    scopePt: "InstantView → OpenSM768 · 1080p60 · M2",
    values: [114, 11],
    unit: "%",
    digits: 0,
  },
  queue: {
    near: ["work", "experience"],
    scope: "Moneria · CI queue",
    scopePt: "Moneria · fila do CI",
    values: [105, 1.9],
    unit: "s",
    digits: 1,
  },
} as const satisfies Record<
  string,
  {
    near: readonly Destination[];
    scope: string;
    scopePt: string;
    values: readonly [number, number];
    unit: string;
    digits: number;
  }
>;

export type FigureId = keyof typeof figures;
