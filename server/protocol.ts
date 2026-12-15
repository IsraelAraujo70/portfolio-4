import { z } from "zod";
import type { Card } from "./cards.ts";

export const destination = z.enum([
  "refund",
  "fix",
  "hail",
  "local-voice",
  "terra",
  "sonnet",
  "ablation",
  "latency",
  "compute",
  "assistant",
  "work",
  "experience",
  "open-source",
  "contact",
  "night",
  "sunset",
  "day",
]);
export type Destination = z.infer<typeof destination>;

const line = z.string().trim().min(1);
export const requestSchema = z.strictObject({
  mode: z.enum(["ask", "tour"]),
  text: line.max(600),
  // The page's language. Pingo answers in it, whatever language the visitor types.
  lang: z.enum(["en", "pt"]).default("en"),
  focus: destination.nullable(),
  recent: z
    .array(z.strictObject({ question: line.max(600), answer: line.max(700) }))
    .max(4),
});
export type Question = z.infer<typeof requestSchema>;

export const planSchema = z.strictObject({
  reply: line.max(700),
  steps: z
    .array(z.strictObject({ target: destination, caption: line.max(280) }))
    .max(4),
  html: z.string().max(3200),
});
export type Plan = Omit<z.infer<typeof planSchema>, "html"> & { cards: Card[] };
