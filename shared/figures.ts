// A figure's values, units and scope travel together. The guide can choose a
// series, but it never supplies the measurements or the scale of the bars.
// `near` lists the stops where the figure belongs, so a chart about one
// project never shows up beside another.
import type { Destination } from "../server/protocol.ts";

export const figures = {
  bid: {
    near: ["latency", "compute", "assistant"],
    scope: "BID · p50 · AWS staging · 1,000 invited",
    values: [21.6, 0.69],
    unit: "s",
    digits: 2,
  },
  join: {
    near: ["latency", "compute", "assistant"],
    scope: "JOIN · p50 · AWS staging · 1,000 invited",
    values: [18.14, 0.55],
    unit: "s",
    digits: 2,
  },
  recall: {
    near: ["latency", "compute", "assistant"],
    scope: "Recall decision · AWS staging · 1,000 invited",
    values: [46.22, 0.24],
    unit: "s",
    digits: 2,
  },
  terra: {
    near: ["terra", "sonnet", "ablation"],
    scope: "Terra · Linux · 12 hard tasks",
    values: [69, 100],
    unit: "%",
    digits: 0,
  },
  sonnet: {
    near: ["terra", "sonnet", "ablation"],
    scope: "Sonnet 5.5 · Linux · 12 hard tasks",
    values: [75, 100],
    unit: "%",
    digits: 0,
  },
  checker: {
    near: ["refund", "fix"],
    scope: "TLC → everystate · CI · 27 configs",
    values: [390, 63],
    unit: "s",
    digits: 0,
  },
  queue: {
    near: ["work", "experience"],
    scope: "Moneria · CI queue",
    values: [105, 1.9],
    unit: "s",
    digits: 1,
  },
} as const satisfies Record<
  string,
  {
    near: readonly Destination[];
    scope: string;
    values: readonly [number, number];
    unit: string;
    digits: number;
  }
>;

export type FigureId = keyof typeof figures;
