import "./dictation.css";
import { t } from "./i18n";

type FieldKey = "series" | "issue" | "grade" | "copies";
type FieldState = "idle" | "filled" | "corrected" | "ambiguous";
type Tone = "idle" | "active" | "ambiguous" | "done";

type SheetValues = Record<FieldKey, string>;
type SheetStates = Record<FieldKey, FieldState>;
type SheetTags = Record<FieldKey, string>;

interface SampleOrder {
  readonly label: string;
  readonly text: string;
  readonly hint: string;
}

interface FillAction {
  readonly field: FieldKey;
  readonly value: string;
  readonly tag: string;
  readonly source: string;
  readonly correctedFrom: string | null;
}

interface AmbiguityOption {
  readonly field: FieldKey;
  readonly value: string;
  readonly tag: string;
  readonly label: string;
}

type Ambiguity =
  | {
      readonly kind: "number";
      readonly raw: string;
      readonly numeric: number;
      readonly options: readonly AmbiguityOption[];
    }
  | {
      readonly kind: "series";
      readonly raw: string;
      readonly options: readonly AmbiguityOption[];
    };

interface ParsePlan {
  readonly actions: readonly FillAction[];
  readonly ambiguities: readonly Ambiguity[];
}

interface Snapshot {
  readonly values: SheetValues;
  readonly states: SheetStates;
  readonly tags: SheetTags;
  readonly activeField: FieldKey | null;
  readonly ambiguities: readonly Ambiguity[];
  readonly note: string;
  readonly pill: string;
  readonly tone: Tone;
}

const FIELDS: readonly FieldKey[] = ["series", "issue", "grade", "copies"];

const FIELD_META: Record<
  FieldKey,
  {
    readonly label: string;
    readonly placeholder: string;
    readonly defaultTag: string;
    readonly prefix: string;
    readonly inputMode: string;
  }
> = {
  series: {
    label: t("Series", "Série"),
    placeholder: t("e.g. Solar Drift", "ex.: Solar Drift"),
    defaultTag: t("title", "título"),
    prefix: "",
    inputMode: "text",
  },
  issue: {
    label: t("Issue", "Edição"),
    placeholder: "42",
    defaultTag: t("no.", "nº"),
    prefix: "#",
    inputMode: "numeric",
  },
  grade: {
    label: t("Grade", "Nota"),
    placeholder: t("8.5", "8,5"),
    defaultTag: t("0.5–10", "0,5–10"),
    prefix: "",
    inputMode: "decimal",
  },
  copies: {
    label: t("Copies", "Cópias"),
    placeholder: "1",
    defaultTag: t("qty", "qtd"),
    prefix: "",
    inputMode: "numeric",
  },
};

const CATALOG: readonly string[] = [
  "Solar Drift",
  "Starlight Patrol",
  "Iron Harbor",
  "Harbor Watch",
  "Night Lantern",
  "Red Comet",
  "Glass Orbit",
  "Copper Atlas",
];

const SAMPLES: readonly SampleOrder[] = [
  {
    label: t("1/3 · Standard", "1/3 · Padrão"),
    text: "Solar Drift, issue 42, grade 8.5, 3 copies",
    hint: t(
      "Press Dictate to fill locally, or edit the line first.",
      "Aperte Ditar para preencher aqui mesmo, ou edite a linha antes.",
    ),
  },
  {
    label: t("2/3 · Self-correction", "2/3 · Autocorreção"),
    text: "Night Lantern, issue seven, wait make it twelve, near mint, two copies",
    hint: t(
      "Spoken numbers and live self-corrections update the sheet.",
      "Números falados e autocorreções ao vivo atualizam a ficha.",
    ),
  },
  {
    label: t("3/3 · Ambiguous", "3/3 · Ambíguo"),
    text: "Starlight Patrol, 8, grade 9.4",
    hint: t(
      "Unlabeled numbers pause for a quick disambiguation choice.",
      "Números sem rótulo pausam para você escolher a que campo pertencem.",
    ),
  },
];

const SMALL_WORDS: Record<string, number> = {
  zero: 0,
  one: 1,
  single: 1,
  two: 2,
  pair: 2,
  couple: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  dozen: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
};

const TENS_WORDS: Record<string, number> = {
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};

const GRADE_TERMS: readonly {
  readonly pattern: RegExp;
  readonly value: number;
}[] = [
  { pattern: /\bgem\s+mint\b/i, value: 10.0 },
  { pattern: /\bnear\s+mint\s+plus\b/i, value: 9.6 },
  { pattern: /\bnear\s+mint\s+minus\b/i, value: 9.2 },
  { pattern: /\bnear\s+mint\b/i, value: 9.4 },
  { pattern: /\bvery\s+fine\s+near\s+mint\b/i, value: 9.0 },
  { pattern: /\bvery\s+fine\s+plus\b/i, value: 8.5 },
  { pattern: /\bvery\s+fine\s+minus\b/i, value: 7.5 },
  { pattern: /\bvery\s+fine\b/i, value: 8.0 },
  { pattern: /\bfine\s+plus\b/i, value: 6.5 },
  { pattern: /\bvery\s+good\b/i, value: 4.0 },
  { pattern: /\bnm\/m\b/i, value: 9.8 },
  { pattern: /\bvf\/nm\b/i, value: 9.0 },
  { pattern: /\bfn\/vf\b/i, value: 7.0 },
  { pattern: /\bvg\/fn\b/i, value: 5.0 },
  { pattern: /\bgd\/vg\b/i, value: 3.0 },
  { pattern: /\bnm\+/i, value: 9.6 },
  { pattern: /\bnm-/i, value: 9.2 },
  { pattern: /\bvf\+/i, value: 8.5 },
  { pattern: /\bvf-/i, value: 7.5 },
  { pattern: /\bfn\+/i, value: 6.5 },
  { pattern: /\bgm\b/i, value: 10.0 },
  { pattern: /\bmint\b/i, value: 9.8 },
  { pattern: /\bnm\b/i, value: 9.4 },
  { pattern: /\bvf\b/i, value: 8.0 },
  { pattern: /\bfine\b|\bfn\b/i, value: 6.0 },
  { pattern: /\bvg\b/i, value: 4.0 },
  { pattern: /\bgood\b|\bgd\b/i, value: 2.0 },
  { pattern: /\bfair\b|\bfr\b/i, value: 1.0 },
  { pattern: /\bpoor\b|\bpr\b/i, value: 0.5 },
];

const GRADE_SCALE: readonly { readonly min: number; readonly code: string }[] =
  [
    { min: 9.9, code: "GM" },
    { min: 9.7, code: "NM/M" },
    { min: 9.5, code: "NM+" },
    { min: 9.3, code: "NM" },
    { min: 9.1, code: "NM-" },
    { min: 8.9, code: "VF/NM" },
    { min: 8.4, code: "VF+" },
    { min: 7.9, code: "VF" },
    { min: 7.4, code: "VF-" },
    { min: 6.9, code: "FN/VF" },
    { min: 6.4, code: "FN+" },
    { min: 5.9, code: "FN" },
    { min: 4.9, code: "VG/FN" },
    { min: 3.9, code: "VG" },
    { min: 2.9, code: "GD/VG" },
    { min: 1.9, code: "GD" },
    { min: 0.9, code: "FR" },
    { min: 0.5, code: "PR" },
  ];

const FILLER_WORDS = new Set([
  "a",
  "an",
  "and",
  "add",
  "book",
  "comic",
  "enter",
  "for",
  "in",
  "inventory",
  "is",
  "it",
  "of",
  "please",
  "put",
  "series",
  "set",
  "sheet",
  "stock",
  "that",
  "the",
  "title",
  "to",
  "with",
]);

const LISTENING = t("Listening…", "Ouvindo…");

const cleanups = new WeakMap<HTMLElement, () => void>();
let instanceCounter = 0;

function emptyValues(): SheetValues {
  return { series: "", issue: "", grade: "", copies: "" };
}

function emptyStates(): SheetStates {
  return { series: "idle", issue: "idle", grade: "idle", copies: "idle" };
}

function defaultTags(): SheetTags {
  return {
    series: FIELD_META.series.defaultTag,
    issue: FIELD_META.issue.defaultTag,
    grade: FIELD_META.grade.defaultTag,
    copies: FIELD_META.copies.defaultTag,
  };
}

function gradeCode(value: number): string {
  for (const tier of GRADE_SCALE) {
    if (value >= tier.min) return tier.code;
  }
  return "PR";
}

function formatGrade(value: number): string {
  return value.toFixed(1);
}

function isValidGrade(value: number): boolean {
  return Number.isFinite(value) && value >= 0.5 && value <= 10.0;
}

function parseNumberTokens(
  tokens: readonly string[],
  allowGradePair: boolean,
): {
  readonly value: number;
  readonly consumed: number;
  readonly isDecimal: boolean;
} | null {
  if (tokens.length === 0) return null;
  const first = tokens[0] ?? "";

  if (/^#?\d+(?:\.\d+)?$/.test(first)) {
    const clean = first.startsWith("#") ? first.slice(1) : first;
    const num = Number.parseFloat(clean);
    if (!Number.isFinite(num)) return null;
    return { value: num, consumed: 1, isDecimal: clean.includes(".") };
  }

  let idx = 0;
  if (first === "a" || first === "an") {
    const next = tokens[1] ?? "";
    if (
      next === "dozen" ||
      next === "pair" ||
      next === "couple" ||
      next === "single"
    ) {
      return { value: SMALL_WORDS[next] ?? 1, consumed: 2, isDecimal: false };
    }
    if (next === "hundred") {
      idx = 1;
    } else {
      return null;
    }
  }
  if (first === "half" && tokens[1] === "a" && tokens[2] === "dozen") {
    return { value: 6, consumed: 3, isDecimal: false };
  }

  // Spoken decimal: "eight point five" or (for grades) "eight five"
  const headSmall = SMALL_WORDS[tokens[idx] ?? ""];
  if (headSmall !== undefined && headSmall <= 10) {
    if (tokens[idx + 1] === "point" || tokens[idx + 1] === "dot") {
      const fracToken = tokens[idx + 2] ?? "";
      const fracWord = SMALL_WORDS[fracToken];
      const fracNum =
        fracWord !== undefined && fracWord <= 9
          ? fracWord
          : /^\d$/.test(fracToken)
            ? Number.parseInt(fracToken, 10)
            : null;
      if (fracNum !== null) {
        return {
          value: Number.parseFloat(`${headSmall}.${fracNum}`),
          consumed: idx + 3,
          isDecimal: true,
        };
      }
    }
    if (allowGradePair) {
      const secondWord = SMALL_WORDS[tokens[idx + 1] ?? ""];
      if (secondWord !== undefined && secondWord <= 9) {
        const paired = Number.parseFloat(`${headSmall}.${secondWord}`);
        if (isValidGrade(paired)) {
          return { value: paired, consumed: idx + 2, isDecimal: true };
        }
      }
    }
  }

  let total = 0;
  let current = 0;
  let matched = false;

  while (idx < tokens.length) {
    const w = tokens[idx] ?? "";
    if (w === "and" && matched && idx + 1 < tokens.length) {
      const peek = tokens[idx + 1] ?? "";
      if (SMALL_WORDS[peek] !== undefined || TENS_WORDS[peek] !== undefined) {
        idx += 1;
        continue;
      }
      break;
    }
    const small = SMALL_WORDS[w];
    const tens = TENS_WORDS[w];
    if (small !== undefined) {
      current += small;
      matched = true;
      idx += 1;
    } else if (tens !== undefined) {
      current += tens;
      matched = true;
      idx += 1;
    } else if (w === "hundred") {
      current = (current === 0 ? 1 : current) * 100;
      total += current;
      current = 0;
      matched = true;
      idx += 1;
    } else {
      break;
    }
  }

  if (!matched) return null;
  return { value: total + current, consumed: idx, isDecimal: false };
}

function parsePureNumber(
  raw: string,
  allowGradePair: boolean,
): { readonly value: number; readonly isDecimal: boolean } | null {
  const tokens = raw
    .toLowerCase()
    .replace(/-/g, " ")
    .replace(/[^a-z0-9.#\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return null;
  const parsed = parseNumberTokens(tokens, allowGradePair);
  if (!parsed || parsed.consumed !== tokens.length) return null;
  return { value: parsed.value, isDecimal: parsed.isDecimal };
}

function titleCase(text: string): string {
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      if (word.length === 0) return word;
      if (word !== word.toLowerCase() && word !== word.toUpperCase())
        return word;
      return `${word.charAt(0).toUpperCase()}${word.slice(1).toLowerCase()}`;
    })
    .join(" ");
}

function splitClauses(input: string): readonly string[] {
  // Split on commas, semicolons, or periods not inside decimals (e.g. keep 8.5 intact)
  const rough = input
    .split(/(?:,|;|\.(?!\d)|\n)+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const inlineCue =
    /\s+(?=(?:wait|actually|sorry|scratch\s+that|i\s+mean|correction|make\s+it|change(?:\s+that|\s+it)?\s+to)\b)/i;

  const clauses: string[] = [];
  for (const part of rough) {
    const pieces = part.split(inlineCue);
    for (let i = 0; i < pieces.length; i += 1) {
      const piece = (pieces[i] ?? "").trim();
      if (!piece) continue;
      // Merge consecutive standalone cue words like "wait" + "make it twelve"
      const prev = clauses[clauses.length - 1];
      if (
        prev !== undefined &&
        /^(?:wait|sorry|actually|no|scratch\s+that|i\s+mean|correction)$/i.test(
          prev,
        )
      ) {
        clauses[clauses.length - 1] = `${prev} ${piece}`;
      } else {
        clauses.push(piece);
      }
    }
  }
  return clauses;
}

function stripCorrectionCue(
  clause: string,
  hasPriorField: boolean,
): { readonly isCorrection: boolean; readonly text: string } {
  const compound =
    /^(?:(?:wait|sorry|actually|scratch\s+that|i\s+mean|correction)(?:\s+(?:no|make\s+it|change(?:\s+that|\s+it)?\s+to|set(?:\s+it)?\s+to))?|make\s+it|change(?:\s+that|\s+it)?\s+to|set(?:\s+it)?\s+to)\b\s*/i;
  const hit = compound.exec(clause);
  if (hit) {
    return { isCorrection: true, text: clause.slice(hit[0].length).trim() };
  }
  if (hasPriorField) {
    // Allow "no 9.2" or "no grade 9.2", but never steal "no. 42" (issue abbreviation)
    const noHit = /^no(?!\.)\s+/i.exec(clause);
    if (noHit) {
      return { isCorrection: true, text: clause.slice(noHit[0].length).trim() };
    }
  }
  return { isCorrection: false, text: clause };
}

interface MatchSpan {
  readonly start: number;
  readonly end: number;
  readonly field: FieldKey;
  readonly value: string;
  readonly tag: string;
  readonly source: string;
}

function consumeFollowingNumber(
  text: string,
  offset: number,
  allowGradePair: boolean,
): {
  readonly value: number;
  readonly end: number;
  readonly isDecimal: boolean;
} | null {
  const slice = text.slice(offset);
  const wordRegex = /#?\d+(?:\.\d+)?|[a-z]+(?:-[a-z]+)*/gi;
  const hits: {
    readonly raw: string;
    readonly start: number;
    readonly end: number;
    readonly pieces: readonly string[];
  }[] = [];
  let m = wordRegex.exec(slice);
  while (m !== null && hits.length < 6) {
    const raw = m[0];
    const start = m.index;
    // Stop if there is punctuation gap between tokens
    if (hits.length === 0) {
      if (slice.slice(0, start).trim() !== "") break;
    } else {
      const prevEnd = hits[hits.length - 1]?.end ?? 0;
      const between = slice.slice(prevEnd, start);
      if (/[^ \t-]/.test(between)) break;
    }
    hits.push({
      raw,
      start,
      end: start + raw.length,
      pieces: raw.toLowerCase().split("-").filter(Boolean),
    });
    m = wordRegex.exec(slice);
  }
  if (hits.length === 0) return null;

  const flatTokens: string[] = [];
  const tokenToHitEnd: number[] = [];
  for (const h of hits) {
    for (const p of h.pieces) {
      flatTokens.push(p);
      tokenToHitEnd.push(h.end);
    }
  }
  const parsed = parseNumberTokens(flatTokens, allowGradePair);
  if (!parsed) return null;
  const endOffset = tokenToHitEnd[parsed.consumed - 1];
  if (endOffset === undefined) return null;
  return {
    value: parsed.value,
    end: offset + endOffset,
    isDecimal: parsed.isDecimal,
  };
}

function extractClauseSpans(clause: string): {
  readonly spans: readonly MatchSpan[];
  readonly remainder: string;
} {
  const spans: MatchSpan[] = [];
  const occupied = new Array<boolean>(clause.length).fill(false);

  const isFree = (start: number, end: number): boolean => {
    for (let i = start; i < end; i += 1) {
      if (occupied[i]) return false;
    }
    return true;
  };
  const claim = (span: MatchSpan): void => {
    for (let i = span.start; i < span.end; i += 1) occupied[i] = true;
    spans.push(span);
  };

  // 1. Explicit issue ("issue 42", "issue seven", "no. 14", "#42")
  const issueLead = /\b(?:issue|iss\.?|number|no\.?)\s+|#(?=\d)/gi;
  let m = issueLead.exec(clause);
  while (m !== null) {
    const start = m.index;
    const after = m.index + m[0].length;
    const num = consumeFollowingNumber(clause, after, false);
    if (
      num &&
      Number.isInteger(num.value) &&
      num.value >= 1 &&
      num.value <= 9999 &&
      isFree(start, num.end)
    ) {
      claim({
        start,
        end: num.end,
        field: "issue",
        value: String(num.value),
        tag: "✓",
        source: clause.slice(start, num.end).trim(),
      });
    }
    m = issueLead.exec(clause);
  }

  // 2. Explicit grade keyword ("grade 8.5", "grade near mint", "cgc 9.4", "grade eight five")
  const gradeLead = /\b(?:grade|graded|condition|cgc)\s+(?:is\s+|at\s+)?/gi;
  m = gradeLead.exec(clause);
  while (m !== null) {
    const start = m.index;
    const after = m.index + m[0].length;
    const rest = clause.slice(after);
    let matchedTerm = false;
    for (const term of GRADE_TERMS) {
      const tm = term.pattern.exec(rest);
      if (tm && tm.index === 0) {
        const end = after + tm[0].length;
        if (isFree(start, end)) {
          claim({
            start,
            end,
            field: "grade",
            value: formatGrade(term.value),
            tag: gradeCode(term.value),
            source: clause.slice(start, end).trim(),
          });
          matchedTerm = true;
        }
        break;
      }
    }
    if (!matchedTerm) {
      const num = consumeFollowingNumber(clause, after, true);
      if (num && isValidGrade(num.value) && isFree(start, num.end)) {
        claim({
          start,
          end: num.end,
          field: "grade",
          value: formatGrade(num.value),
          tag: gradeCode(num.value),
          source: clause.slice(start, num.end).trim(),
        });
      }
    }
    m = gradeLead.exec(clause);
  }

  // 3. Standalone comic grade terms ("near mint", "VF+", "very fine")
  for (const term of GRADE_TERMS) {
    const g = new RegExp(term.pattern.source, "gi");
    m = g.exec(clause);
    while (m !== null) {
      const start = m.index;
      const end = start + m[0].length;
      if (isFree(start, end)) {
        claim({
          start,
          end,
          field: "grade",
          value: formatGrade(term.value),
          tag: gradeCode(term.value),
          source: clause.slice(start, end).trim(),
        });
      }
      m = g.exec(clause);
    }
  }

  // 4. Explicit copies: keyword-first ("copies 3", "qty 2", "quantity three")
  const qtyLead = /\b(?:copies|copy|qty|quantity)\s*[:=]?\s*/gi;
  m = qtyLead.exec(clause);
  while (m !== null) {
    const start = m.index;
    const after = m.index + m[0].length;
    const num = consumeFollowingNumber(clause, after, false);
    if (
      num &&
      Number.isInteger(num.value) &&
      num.value >= 1 &&
      num.value <= 999 &&
      isFree(start, num.end)
    ) {
      claim({
        start,
        end: num.end,
        field: "copies",
        value: String(num.value),
        tag: "✓",
        source: clause.slice(start, num.end).trim(),
      });
    }
    m = qtyLead.exec(clause);
  }

  // 5. Explicit copies: count-first ("3 copies", "two copies", "a dozen copies", "1 copy", "3x")
  const qtyUnit = /\b(?:copies|copy|books|units)\b/gi;
  m = qtyUnit.exec(clause);
  while (m !== null) {
    const unitStart = m.index;
    const unitEnd = unitStart + m[0].length;
    if (isFree(unitStart, unitEnd)) {
      const before = clause.slice(0, unitStart);
      const wordRegex = /\d+|[a-z]+(?:-[a-z]+)*/gi;
      const prevHits: {
        readonly raw: string;
        readonly start: number;
        readonly end: number;
      }[] = [];
      let bm = wordRegex.exec(before);
      while (bm !== null) {
        prevHits.push({
          raw: bm[0],
          start: bm.index,
          end: bm.index + bm[0].length,
        });
        bm = wordRegex.exec(before);
      }
      // Try suffixes of 1..4 words immediately preceding unitStart
      for (let len = Math.min(4, prevHits.length); len >= 1; len -= 1) {
        const firstHit = prevHits[prevHits.length - len];
        const lastHit = prevHits[prevHits.length - 1];
        if (!firstHit || !lastHit) continue;
        if (/[^ \t-]/.test(before.slice(lastHit.end))) continue;
        const phrase = before.slice(firstHit.start, lastHit.end);
        const parsed = parsePureNumber(phrase, false);
        if (
          parsed &&
          Number.isInteger(parsed.value) &&
          parsed.value >= 1 &&
          parsed.value <= 999 &&
          isFree(firstHit.start, unitEnd)
        ) {
          claim({
            start: firstHit.start,
            end: unitEnd,
            field: "copies",
            value: String(parsed.value),
            tag: "✓",
            source: clause.slice(firstHit.start, unitEnd).trim(),
          });
          break;
        }
      }
    }
    m = qtyUnit.exec(clause);
  }

  // 6. Bare decimal numbers in comic grade range (e.g. "8.5", "9.4")
  const bareDec = /\b(\d+\.\d+)\b/g;
  m = bareDec.exec(clause);
  while (m !== null) {
    const start = m.index;
    const end = start + m[0].length;
    const num = Number.parseFloat(m[1] ?? "");
    if (isValidGrade(num) && isFree(start, end)) {
      claim({
        start,
        end,
        field: "grade",
        value: formatGrade(num),
        tag: gradeCode(num),
        source: m[0],
      });
    }
    m = bareDec.exec(clause);
  }

  spans.sort((a, b) => a.start - b.start);

  let remainder = "";
  for (let i = 0; i < clause.length; i += 1) {
    remainder += occupied[i] ? " " : clause[i];
  }
  return { spans, remainder: remainder.replace(/\s+/g, " ").trim() };
}

function cleanResidualTitle(raw: string): string {
  const words = raw
    .replace(/^[^a-z0-9]+|[^a-z0-9]+$/gi, "")
    .split(/\s+/)
    .filter(Boolean);
  while (words.length > 0 && FILLER_WORDS.has((words[0] ?? "").toLowerCase())) {
    words.shift();
  }
  while (
    words.length > 0 &&
    FILLER_WORDS.has((words[words.length - 1] ?? "").toLowerCase())
  ) {
    words.pop();
  }
  return words.join(" ");
}

function matchCatalog(
  query: string,
):
  | { readonly kind: "exact"; readonly title: string }
  | { readonly kind: "ambiguous"; readonly matches: readonly string[] }
  | { readonly kind: "custom"; readonly title: string } {
  const norm = query.toLowerCase().trim();
  const exact = CATALOG.find((c) => c.toLowerCase() === norm);
  if (exact) return { kind: "exact", title: exact };

  const partial = CATALOG.filter((c) => {
    const lc = c.toLowerCase();
    return lc.includes(norm) || lc.split(/\s+/).some((part) => part === norm);
  });
  if (partial.length === 1 && partial[0]) {
    return { kind: "exact", title: partial[0] };
  }
  if (partial.length > 1) {
    return { kind: "ambiguous", matches: partial };
  }
  return { kind: "custom", title: titleCase(query) };
}

export function parseUtterance(input: string): ParsePlan {
  const clauses = splitClauses(input);
  const actions: FillAction[] = [];
  const latest: Partial<Record<FieldKey, string>> = {};
  const bareNumbers: { readonly raw: string; readonly value: number }[] = [];
  const ambiguities: Ambiguity[] = [];
  let lastField: FieldKey | null = null;

  const pushAction = (
    field: FieldKey,
    value: string,
    tag: string,
    source: string,
  ): void => {
    const prev = latest[field];
    const correctedFrom = prev !== undefined && prev !== value ? prev : null;
    latest[field] = value;
    lastField = field;
    actions.push({ field, value, tag, source, correctedFrom });
  };

  for (const rawClause of clauses) {
    const { isCorrection, text } = stripCorrectionCue(
      rawClause,
      lastField !== null,
    );
    if (!text) continue;

    const { spans, remainder } = extractClauseSpans(text);
    for (const span of spans) {
      pushAction(span.field, span.value, span.tag, rawClause);
    }

    if (!remainder) continue;

    // Pure number left over (e.g. "twelve" in "wait make it twelve", or bare "8")
    const pureNum = parsePureNumber(remainder, lastField === "grade");
    if (pureNum !== null) {
      if (isCorrection) {
        if (pureNum.isDecimal && isValidGrade(pureNum.value)) {
          pushAction(
            "grade",
            formatGrade(pureNum.value),
            gradeCode(pureNum.value),
            rawClause,
          );
        } else if (
          lastField === "issue" &&
          Number.isInteger(pureNum.value) &&
          pureNum.value >= 1
        ) {
          pushAction("issue", String(pureNum.value), "✓", rawClause);
        } else if (
          lastField === "copies" &&
          Number.isInteger(pureNum.value) &&
          pureNum.value >= 1
        ) {
          pushAction("copies", String(pureNum.value), "✓", rawClause);
        } else if (lastField === "grade" && isValidGrade(pureNum.value)) {
          pushAction(
            "grade",
            formatGrade(pureNum.value),
            gradeCode(pureNum.value),
            rawClause,
          );
        }
      } else if (pureNum.isDecimal && isValidGrade(pureNum.value)) {
        pushAction(
          "grade",
          formatGrade(pureNum.value),
          gradeCode(pureNum.value),
          rawClause,
        );
      } else if (
        Number.isInteger(pureNum.value) &&
        pureNum.value >= 1 &&
        pureNum.value <= 9999
      ) {
        bareNumbers.push({ raw: remainder, value: pureNum.value });
      }
      continue;
    }

    // Check for trailing integer attached to a series name (e.g. "Solar Drift 42")
    let titleCandidate = remainder;
    const trailingInt = /\s+(\d{1,4})$/.exec(remainder);
    if (trailingInt && trailingInt[1]) {
      const n = Number.parseInt(trailingInt[1], 10);
      if (n >= 1 && n <= 9999) {
        bareNumbers.push({ raw: trailingInt[1], value: n });
        titleCandidate = remainder.slice(0, trailingInt.index).trim();
      }
    }

    const cleanedTitle = cleanResidualTitle(titleCandidate);
    if (cleanedTitle.length >= 2 && /[a-z]/i.test(cleanedTitle)) {
      if (!latest.series || isCorrection) {
        const match = matchCatalog(cleanedTitle);
        if (match.kind === "exact") {
          pushAction(
            "series",
            match.title,
            t("catalog", "catálogo"),
            rawClause,
          );
        } else if (match.kind === "custom") {
          pushAction(
            "series",
            match.title,
            t("custom", "personalizado"),
            rawClause,
          );
        } else {
          const catalogOptions: AmbiguityOption[] = match.matches.map(
            (title) => ({
              field: "series",
              value: title,
              tag: t("catalog", "catálogo"),
              label: title,
            }),
          );
          catalogOptions.push({
            field: "series",
            value: titleCase(cleanedTitle),
            tag: t("custom", "personalizado"),
            label: t(
              `Keep "${titleCase(cleanedTitle)}"`,
              `Manter "${titleCase(cleanedTitle)}"`,
            ),
          });
          ambiguities.push({
            kind: "series",
            raw: cleanedTitle,
            options: catalogOptions,
          });
        }
      }
    }
  }

  // Resolve or flag bare numbers against currently-unset numeric fields
  for (const bare of bareNumbers) {
    const options: AmbiguityOption[] = [];
    if (latest.issue === undefined) {
      options.push({
        field: "issue",
        value: String(bare.value),
        tag: "✓",
        label: t(`Issue #${bare.value}`, `Edição #${bare.value}`),
      });
    }
    if (latest.copies === undefined && bare.value <= 500) {
      options.push({
        field: "copies",
        value: String(bare.value),
        tag: "✓",
        label:
          bare.value === 1
            ? t("1 copy", "1 cópia")
            : t(`${bare.value} copies`, `${bare.value} cópias`),
      });
    }
    if (latest.grade === undefined && isValidGrade(bare.value)) {
      options.push({
        field: "grade",
        value: formatGrade(bare.value),
        tag: gradeCode(bare.value),
        label: t(
          `Grade ${formatGrade(bare.value)}`,
          `Nota ${formatGrade(bare.value).replace(".", ",")}`,
        ),
      });
    }

    if (options.length === 1 && options[0]) {
      const only = options[0];
      pushAction(only.field, only.value, only.tag, bare.raw);
    } else if (options.length > 1) {
      ambiguities.push({
        kind: "number",
        raw: bare.raw,
        numeric: bare.value,
        options,
      });
    }
  }

  return { actions, ambiguities };
}

function countFilled(values: SheetValues): number {
  return FIELDS.filter((k) => values[k].trim().length > 0).length;
}

function describeAction(action: FillAction): string {
  const display =
    action.field === "issue"
      ? `#${action.value}`
      : action.field === "grade"
        ? `${action.value} (${action.tag})`
        : action.value;
  if (action.correctedFrom !== null) {
    const prev =
      action.field === "issue"
        ? `#${action.correctedFrom}`
        : action.correctedFrom;
    return t(
      `Self-corrected ${FIELD_META[action.field].label} ${prev} → ${display}.`,
      `Autocorreção: ${FIELD_META[action.field].label} ${prev} → ${display}.`,
    );
  }
  return t(
    `Filled ${FIELD_META[action.field].label} → ${display}.`,
    `Preenchido: ${FIELD_META[action.field].label} → ${display}.`,
  );
}

function getSpeechConstructor(): (new () => SpeechRecognition) | null {
  if (typeof window === "undefined") return null;
  const ctor = window.SpeechRecognition ?? window.webkitSpeechRecognition;
  return typeof ctor === "function" ? ctor : null;
}

export function mountDictation(root: HTMLElement, signal: AbortSignal): void {
  cleanups.get(root)?.();
  if (signal.aborted) return;

  instanceCounter += 1;
  const uid = `dc-${instanceCounter}`;
  const ac = new AbortController();
  let timer: number | null = null;
  let recognition: SpeechRecognition | null = null;

  const stopTimer = (): void => {
    if (timer !== null) {
      window.clearTimeout(timer);
      timer = null;
    }
  };

  const stopRecognition = (): void => {
    if (!recognition) return;
    const current = recognition;
    recognition = null;
    current.onresult = null;
    current.onerror = null;
    current.onend = null;
    try {
      current.abort();
    } catch {
      // Ignore already-ended recognition sessions
    }
  };

  const cleanup = (): void => {
    stopTimer();
    stopRecognition();
    ac.abort();
  };

  cleanups.set(root, cleanup);
  signal.addEventListener("abort", cleanup, { once: true, signal: ac.signal });

  // Build isolated DOM
  const section = document.createElement("section");
  section.className = "dc";
  section.setAttribute(
    "aria-label",
    t(
      "Interactive comic sheet dictation demo",
      "Demo interativa de ditado para a ficha de HQs",
    ),
  );

  const head = document.createElement("div");
  head.className = "dc__head";
  const kicker = document.createElement("span");
  kicker.className = "dc__kicker";
  kicker.textContent = t(
    "Comic sheet · Local demo",
    "Ficha de HQs · Demo local",
  );
  const pill = document.createElement("span");
  pill.className = "dc__pill";
  head.append(kicker, pill);

  // Editable utterance bar
  const bar = document.createElement("div");
  bar.className = "dc__bar";
  const barHead = document.createElement("div");
  barHead.className = "dc__bar-head";
  const barLabel = document.createElement("label");
  barLabel.className = "dc__bar-label";
  barLabel.htmlFor = `${uid}-utterance`;
  barLabel.textContent = t("Spoken order", "Pedido falado (em inglês)");
  const sampleTag = document.createElement("span");
  sampleTag.className = "dc__sample-tag";
  barHead.append(barLabel, sampleTag);

  const utteranceInput = document.createElement("input");
  utteranceInput.type = "text";
  utteranceInput.id = `${uid}-utterance`;
  utteranceInput.className = "dc__utterance";
  utteranceInput.autocomplete = "off";
  utteranceInput.spellcheck = false;
  utteranceInput.placeholder = t(
    "e.g. Issue 42, grade 8.5, 3 copies",
    "ex.: Issue 42, grade 8.5, 3 copies",
  );
  bar.append(barHead, utteranceInput);

  // Mini comic inventory form
  const sheet = document.createElement("div");
  sheet.className = "dc__sheet";
  sheet.setAttribute("role", "group");
  sheet.setAttribute(
    "aria-label",
    t("Comic inventory sheet", "Ficha de estoque de HQs"),
  );

  interface FieldRefs {
    readonly card: HTMLDivElement;
    readonly input: HTMLInputElement;
    readonly tag: HTMLSpanElement;
  }

  const buildField = (key: FieldKey): FieldRefs => {
    const meta = FIELD_META[key];
    const card = document.createElement("div");
    card.className = "dc__field";
    card.dataset.field = key;
    card.dataset.state = "idle";

    const fHead = document.createElement("div");
    fHead.className = "dc__field-head";
    const lbl = document.createElement("label");
    lbl.className = "dc__label";
    lbl.htmlFor = `${uid}-${key}`;
    lbl.textContent = meta.label;
    const tag = document.createElement("span");
    tag.className = "dc__tag";
    tag.textContent = meta.defaultTag;
    fHead.append(lbl, tag);

    const wrap = document.createElement("div");
    wrap.className = "dc__input-wrap";
    if (meta.prefix) {
      const pre = document.createElement("span");
      pre.className = "dc__prefix";
      pre.setAttribute("aria-hidden", "true");
      pre.textContent = meta.prefix;
      wrap.append(pre);
    }
    const input = document.createElement("input");
    input.type = "text";
    input.id = `${uid}-${key}`;
    input.className = "dc__input";
    input.name = key;
    input.autocomplete = "off";
    input.spellcheck = false;
    input.placeholder = meta.placeholder;
    input.inputMode = meta.inputMode;
    wrap.append(input);

    card.append(fHead, wrap);
    sheet.append(card);
    return { card, input, tag };
  };

  const fields: Record<FieldKey, FieldRefs> = {
    series: buildField("series"),
    issue: buildField("issue"),
    grade: buildField("grade"),
    copies: buildField("copies"),
  };

  // Status + disambiguation bar
  const statusBox = document.createElement("div");
  statusBox.className = "dc__status";
  const noteEl = document.createElement("p");
  noteEl.className = "dc__note";
  noteEl.setAttribute("aria-live", "polite");
  const choicesEl = document.createElement("div");
  choicesEl.className = "dc__choices";
  choicesEl.setAttribute("role", "group");
  choicesEl.setAttribute(
    "aria-label",
    t("Disambiguation choices", "Opções para esclarecer"),
  );
  choicesEl.hidden = true;
  statusBox.append(noteEl, choicesEl);

  // Controls
  const controls = document.createElement("div");
  controls.className = "dc__controls";

  const actionsGroup = document.createElement("div");
  actionsGroup.className = "dc__actions";

  const dictateBtn = document.createElement("button");
  dictateBtn.type = "button";
  dictateBtn.className = "dc__btn dc__btn--primary";
  dictateBtn.dataset.dictate = "";
  dictateBtn.textContent = t("Dictate", "Ditar");

  const SpeechCtor = getSpeechConstructor();
  const micBtn = document.createElement("button");
  micBtn.type = "button";
  micBtn.className = "dc__btn dc__btn--mic";
  micBtn.dataset.mic = "";
  micBtn.setAttribute("aria-pressed", "false");
  micBtn.setAttribute(
    "aria-label",
    t(
      "Dictate using browser microphone",
      "Ditar usando o microfone do navegador",
    ),
  );
  const micDot = document.createElement("span");
  micDot.className = "dc__mic-dot";
  micDot.setAttribute("aria-hidden", "true");
  const micLabel = document.createElement("span");
  micLabel.textContent = t("Mic", "Mic");
  micBtn.append(micDot, micLabel);
  micBtn.hidden = SpeechCtor === null;

  actionsGroup.append(dictateBtn, micBtn);

  const navGroup = document.createElement("div");
  navGroup.className = "dc__nav";

  const backBtn = document.createElement("button");
  backBtn.type = "button";
  backBtn.className = "dc__btn";
  backBtn.dataset.act = "back";
  backBtn.textContent = t("← Back", "← Voltar");

  const anotherBtn = document.createElement("button");
  anotherBtn.type = "button";
  anotherBtn.className = "dc__btn";
  anotherBtn.dataset.act = "another";
  anotherBtn.textContent = t("Try another", "Tentar outro");

  navGroup.append(backBtn, anotherBtn);
  controls.append(actionsGroup, navGroup);

  const foot = document.createElement("p");
  foot.className = "dc__foot";
  foot.textContent = t(
    "This demo parses text locally. The optional mic uses your browser’s speech service.",
    "Esta demo analisa o texto localmente. O microfone opcional usa o serviço de voz do seu navegador. Os comandos são em inglês, como na loja de HQs.",
  );

  section.append(head, bar, sheet, statusBox, controls, foot);
  root.replaceChildren(section);

  // Reactive state
  let sampleIdx = 0;
  let customEdited = false;
  let hasRun = false;
  let state: Snapshot = {
    values: emptyValues(),
    states: emptyStates(),
    tags: defaultTags(),
    activeField: null,
    ambiguities: [],
    note: SAMPLES[0]?.hint ?? "",
    pill: t("Ready", "Pronto"),
    tone: "idle",
  };
  let undoStack: Snapshot[] = [];

  const cloneSnapshot = (s: Snapshot): Snapshot => ({
    values: { ...s.values },
    states: { ...s.states },
    tags: { ...s.tags },
    activeField: s.activeField,
    ambiguities: s.ambiguities,
    note: s.note,
    pill: s.pill,
    tone: s.tone,
  });

  const render = (): void => {
    section.dataset.tone = state.tone;
    pill.textContent = state.pill;

    const currentSample = SAMPLES[sampleIdx] ?? SAMPLES[0];
    sampleTag.textContent = customEdited
      ? t("Custom order", "Pedido personalizado")
      : (currentSample?.label ?? "");

    const activeAmbiguity = state.ambiguities[0];
    const ambiguousFields = new Set<FieldKey>(
      activeAmbiguity ? activeAmbiguity.options.map((o) => o.field) : [],
    );

    for (const key of FIELDS) {
      const { card, input, tag } = fields[key];
      if (input.value !== state.values[key]) {
        input.value = state.values[key];
      }
      const visualState: FieldState =
        ambiguousFields.has(key) && state.values[key] === ""
          ? "ambiguous"
          : state.states[key];
      card.dataset.state = visualState;
      card.dataset.focus = state.activeField === key ? "active" : "none";
      tag.textContent = visualState === "ambiguous" ? "?" : state.tags[key];
    }

    noteEl.textContent = state.note;

    if (activeAmbiguity) {
      choicesEl.hidden = false;
      const buttons: HTMLButtonElement[] = activeAmbiguity.options.map(
        (opt, idx) => {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "dc__choice";
          b.dataset.choice = String(idx);
          b.textContent = opt.label;
          return b;
        },
      );
      const skip = document.createElement("button");
      skip.type = "button";
      skip.className = "dc__choice dc__choice--muted";
      skip.dataset.choice = "skip";
      skip.textContent = t("Skip", "Pular");
      choicesEl.replaceChildren(...buttons, skip);
    } else {
      choicesEl.hidden = true;
      choicesEl.replaceChildren();
    }

    const listening = recognition !== null;
    micBtn.setAttribute("aria-pressed", String(listening));
    micLabel.textContent = listening ? LISTENING : t("Mic", "Mic");
    dictateBtn.textContent =
      timer !== null
        ? t("Filling…", "Preenchendo…")
        : hasRun
          ? t("Replay", "Repetir")
          : t("Dictate", "Ditar");
    backBtn.disabled = undoStack.length === 0;
  };

  const applyFinalStatus = (
    values: SheetValues,
    states: SheetStates,
    tags: SheetTags,
    ambiguities: readonly Ambiguity[],
    highlightNote: string | null,
  ): Snapshot => {
    const filled = countFilled(values);
    const firstAmb = ambiguities[0];
    if (firstAmb) {
      return {
        values,
        states,
        tags,
        activeField: null,
        ambiguities,
        note:
          firstAmb.kind === "number"
            ? t(
                `Clarify "${firstAmb.raw}" — pick a field:`,
                `Esclareça "${firstAmb.raw}" — escolha um campo:`,
              )
            : t(
                `Multiple series match "${firstAmb.raw}":`,
                `Várias séries combinam com "${firstAmb.raw}":`,
              ),
        pill: t("Needs choice", "Precisa de escolha"),
        tone: "ambiguous",
      };
    }
    if (filled === 0) {
      return {
        values,
        states,
        tags,
        activeField: null,
        ambiguities: [],
        note: t(
          'No fields detected. Try "Issue 42, grade 8.5, 3 copies".',
          'Nenhum campo detectado. Tente, em inglês, "Issue 42, grade 8.5, 3 copies".',
        ),
        pill: t("0/4 filled", "0/4 preenchidos"),
        tone: "idle",
      };
    }
    return {
      values,
      states,
      tags,
      activeField: null,
      ambiguities: [],
      note: highlightNote
        ? t(
            `${filled}/4 filled · ${highlightNote}`,
            `${filled}/4 preenchidos · ${highlightNote}`,
          )
        : t(
            `${filled}/4 filled locally. Edit any field or step Back.`,
            `${filled}/4 preenchidos localmente. Edite qualquer campo ou volte um passo.`,
          ),
      pill: t(`${filled}/4 filled`, `${filled}/4 preenchidos`),
      tone: "done",
    };
  };

  const applyActionTo = (
    base: Snapshot,
    action: FillAction,
    stepNum: number,
    total: number,
  ): Snapshot => {
    const values: SheetValues = {
      ...base.values,
      [action.field]: action.value,
    };
    const states: SheetStates = {
      ...base.states,
      [action.field]: action.correctedFrom !== null ? "corrected" : "filled",
    };
    const nextDisplay =
      action.field === "issue" ? `#${action.value}` : action.value;
    const prevDisplay =
      action.correctedFrom !== null
        ? action.field === "issue"
          ? `#${action.correctedFrom}`
          : action.correctedFrom
        : "";
    const tags: SheetTags = {
      ...base.tags,
      [action.field]:
        action.correctedFrom !== null
          ? `${prevDisplay}→${nextDisplay}`
          : action.tag,
    };
    return {
      values,
      states,
      tags,
      activeField: action.field,
      ambiguities: [],
      note: describeAction(action),
      pill: t(`Filling ${stepNum}/${total}`, `Preenchendo ${stepNum}/${total}`),
      tone: "active",
    };
  };

  const runDictation = (): void => {
    stopTimer();
    stopRecognition();
    hasRun = true;

    const raw = utteranceInput.value.trim();
    const plan = parseUtterance(raw);

    const startState: Snapshot = {
      values: emptyValues(),
      states: emptyStates(),
      tags: defaultTags(),
      activeField: null,
      ambiguities: [],
      note: raw
        ? t(
            "Extracting spoken order locally…",
            "Extraindo o pedido falado localmente…",
          )
        : t(
            "Type or load an English order first.",
            "Digite ou carregue primeiro um pedido em inglês.",
          ),
      pill: raw ? t("Parsing", "Analisando") : t("Ready", "Pronto"),
      tone: raw ? "active" : "idle",
    };

    undoStack = [];
    state = startState;

    if (plan.actions.length === 0 && plan.ambiguities.length === 0) {
      state = applyFinalStatus(
        startState.values,
        startState.states,
        startState.tags,
        [],
        null,
      );
      render();
      return;
    }

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const formatCorrection = (action: FillAction): string => {
      const prev =
        action.field === "issue"
          ? `#${action.correctedFrom}`
          : (action.correctedFrom ?? "");
      const next = action.field === "issue" ? `#${action.value}` : action.value;
      return t(
        `corrected ${FIELD_META[action.field].label} ${prev} → ${next}.`,
        `corrigido: ${FIELD_META[action.field].label} ${prev} → ${next}.`,
      );
    };

    if (reducedMotion || plan.actions.length === 0) {
      let cur = startState;
      let correctionSummary: string | null = null;
      plan.actions.forEach((action, idx) => {
        undoStack.push(cloneSnapshot(cur));
        cur = applyActionTo(cur, action, idx + 1, plan.actions.length);
        if (action.correctedFrom !== null)
          correctionSummary = formatCorrection(action);
      });
      state = applyFinalStatus(
        cur.values,
        cur.states,
        cur.tags,
        plan.ambiguities,
        correctionSummary,
      );
      render();
      return;
    }

    // Animated field-by-field filling with visual focus (preserving keyboard focus)
    render();
    let idx = 0;
    let correctionSummary: string | null = null;

    const step = (): void => {
      if (!root.isConnected || ac.signal.aborted) return;
      const action = plan.actions[idx];
      if (!action) {
        timer = null;
        state = applyFinalStatus(
          state.values,
          state.states,
          state.tags,
          plan.ambiguities,
          correctionSummary,
        );
        render();
        return;
      }
      undoStack.push(cloneSnapshot(state));
      state = applyActionTo(state, action, idx + 1, plan.actions.length);
      if (action.correctedFrom !== null)
        correctionSummary = formatCorrection(action);
      idx += 1;
      render();
      timer = window.setTimeout(step, idx < plan.actions.length ? 260 : 280);
    };

    timer = window.setTimeout(step, 120);
  };

  const resolveAmbiguity = (choiceAttr: string): void => {
    const currentAmb = state.ambiguities[0];
    if (!currentAmb) return;
    stopTimer();
    undoStack.push(cloneSnapshot(state));

    const remaining = state.ambiguities.slice(1);
    if (choiceAttr === "skip") {
      state = applyFinalStatus(
        { ...state.values },
        { ...state.states },
        { ...state.tags },
        remaining,
        t(`skipped "${currentAmb.raw}".`, `ignorado "${currentAmb.raw}".`),
      );
      render();
      return;
    }

    const optIdx = Number.parseInt(choiceAttr, 10);
    const chosen = currentAmb.options[optIdx];
    if (!chosen) return;

    const nextValues: SheetValues = {
      ...state.values,
      [chosen.field]: chosen.value,
    };
    const nextStates: SheetStates = {
      ...state.states,
      [chosen.field]: "filled",
    };
    const nextTags: SheetTags = { ...state.tags, [chosen.field]: chosen.tag };

    // Filter out options in subsequent ambiguities that collide with the newly filled field
    const prunedRemaining: Ambiguity[] = [];
    for (const amb of remaining) {
      if (amb.kind === "number") {
        const opts = amb.options.filter((o) => nextValues[o.field] === "");
        if (opts.length === 1 && opts[0]) {
          nextValues[opts[0].field] = opts[0].value;
          nextStates[opts[0].field] = "filled";
          nextTags[opts[0].field] = opts[0].tag;
        } else if (opts.length > 1) {
          prunedRemaining.push({ ...amb, options: opts });
        }
      } else {
        prunedRemaining.push(amb);
      }
    }

    const nextStatus = applyFinalStatus(
      nextValues,
      nextStates,
      nextTags,
      prunedRemaining,
      t(
        `resolved "${currentAmb.raw}" → ${chosen.label}.`,
        `resolvido "${currentAmb.raw}" → ${chosen.label}.`,
      ),
    );
    state = { ...nextStatus, activeField: chosen.field };
    render();
  };

  const loadSample = (index: number): void => {
    stopTimer();
    stopRecognition();
    sampleIdx = ((index % SAMPLES.length) + SAMPLES.length) % SAMPLES.length;
    customEdited = false;
    hasRun = false;
    undoStack = [];
    const sample = SAMPLES[sampleIdx] ?? SAMPLES[0];
    utteranceInput.value = sample?.text ?? "";
    state = {
      values: emptyValues(),
      states: emptyStates(),
      tags: defaultTags(),
      activeField: null,
      ambiguities: [],
      note: sample?.hint ?? "",
      pill: t("Ready", "Pronto"),
      tone: "idle",
    };
    render();
  };

  const startLiveMic = (): void => {
    if (!SpeechCtor) return;
    if (recognition) {
      stopRecognition();
      state = {
        ...state,
        note: t("Microphone stopped.", "Microfone parado."),
        pill: t("Ready", "Pronto"),
        tone: "idle",
      };
      render();
      return;
    }
    stopTimer();
    const rec = new SpeechCtor();
    recognition = rec;
    rec.lang = "en-US";
    rec.continuous = false;
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onresult = (event) => {
      if (recognition !== rec) return;
      const transcript = event.results[0]?.[0]?.transcript?.trim() ?? "";
      stopRecognition();
      if (transcript) {
        utteranceInput.value = transcript;
        customEdited = true;
        runDictation();
      } else {
        state = {
          ...state,
          note: t(
            "Heard nothing clear. Edit the text above or try Dictate.",
            "Não entendi nada com clareza. Edite o texto acima ou use Ditar.",
          ),
          pill: t("Ready", "Pronto"),
          tone: "idle",
        };
        render();
      }
    };

    rec.onerror = () => {
      if (recognition !== rec) return;
      stopRecognition();
      state = {
        ...state,
        note: t(
          "Browser mic unavailable. You can still edit the line and press Dictate.",
          "Microfone do navegador indisponível. Você ainda pode editar a linha e apertar Ditar.",
        ),
        pill: t("Mic off", "Mic desligado"),
        tone: "idle",
      };
      render();
    };

    rec.onend = () => {
      if (recognition !== rec) return;
      recognition = null;
      if (state.pill === LISTENING) {
        state = {
          ...state,
          note: t(
            "No speech detected. Try again or press Dictate.",
            "Nenhuma fala detectada. Tente de novo ou aperte Ditar.",
          ),
          pill: t("Ready", "Pronto"),
          tone: "idle",
        };
      }
      render();
    };

    state = {
      ...state,
      note: t(
        'Listening in browser… say e.g. "Solar Drift, issue 42, grade 8.5, 3 copies".',
        'Ouvindo no navegador… diga, em inglês, por exemplo "Solar Drift, issue 42, grade 8.5, 3 copies".',
      ),
      pill: LISTENING,
      tone: "active",
    };
    render();

    try {
      rec.start();
    } catch {
      stopRecognition();
      state = {
        ...state,
        note: t(
          "Browser mic unavailable. Edit the line above and press Dictate.",
          "Microfone do navegador indisponível. Edite a linha acima e aperte Ditar.",
        ),
        pill: t("Mic off", "Mic desligado"),
        tone: "idle",
      };
      render();
    }
  };

  // Event listeners
  dictateBtn.addEventListener("click", runDictation, { signal: ac.signal });
  micBtn.addEventListener("click", startLiveMic, { signal: ac.signal });

  backBtn.addEventListener(
    "click",
    () => {
      stopTimer();
      const prev = undoStack.pop();
      if (!prev) return;
      state = prev;
      if (undoStack.length === 0 && countFilled(state.values) === 0) {
        hasRun = false;
      }
      render();
    },
    { signal: ac.signal },
  );

  anotherBtn.addEventListener(
    "click",
    () => {
      loadSample(sampleIdx + 1);
    },
    { signal: ac.signal },
  );

  choicesEl.addEventListener(
    "click",
    (e) => {
      const btn =
        e.target instanceof Element ? e.target.closest("button") : null;
      if (!(btn instanceof HTMLButtonElement)) return;
      const choice = btn.dataset.choice;
      if (choice !== undefined) resolveAmbiguity(choice);
    },
    { signal: ac.signal },
  );

  utteranceInput.addEventListener(
    "input",
    () => {
      customEdited = true;
      render();
    },
    { signal: ac.signal },
  );

  utteranceInput.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        runDictation();
      }
    },
    { signal: ac.signal },
  );

  for (const key of FIELDS) {
    fields[key].input.addEventListener(
      "input",
      () => {
        stopTimer();
        undoStack.push(cloneSnapshot(state));
        const val = fields[key].input.value;
        const trimmed = val.trim();
        let nextTag = FIELD_META[key].defaultTag;
        if (trimmed) {
          if (key === "grade") {
            const n = Number.parseFloat(trimmed);
            nextTag = isValidGrade(n) ? gradeCode(n) : t("manual", "manual");
          } else {
            nextTag = t("edited", "editado");
          }
        }
        const nextValues: SheetValues = { ...state.values, [key]: val };
        const nextStates: SheetStates = {
          ...state.states,
          [key]: trimmed ? "filled" : "idle",
        };
        const nextTags: SheetTags = { ...state.tags, [key]: nextTag };
        const filled = countFilled(nextValues);
        state = {
          ...state,
          values: nextValues,
          states: nextStates,
          tags: nextTags,
          activeField: null,
          pill:
            filled > 0
              ? t(`${filled}/4 filled`, `${filled}/4 preenchidos`)
              : t("Ready", "Pronto"),
          tone: filled > 0 ? "done" : "idle",
          note: t(
            `Updated ${FIELD_META[key].label} manually.`,
            `Atualização manual: ${FIELD_META[key].label}.`,
          ),
        };
        render();
      },
      { signal: ac.signal },
    );
  }

  loadSample(0);
}
