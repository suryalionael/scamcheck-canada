import rules from "../../shared/tokenizer.json";
import { cleanText, ngrams, tokenize } from "./tokenize";

export type Model = {
  kind: "lr" | "nb";
  normalize: boolean;
  bias: number;
  low: number;
  high: number;
  features: Record<string, [weight: number, idf: number]>;
};
export type Band = "high" | "unclear" | "low" | "not-enough" | "too-long";
export type Highlight = { start: number; end: number; strength: number };
export type Result = {
  clean: string;
  band: Band;
  score: number | null;
  raw: number;
  long: boolean;
  highlights: Highlight[];
  topWords: string[];
};

const MIN_KNOWN_WORDS = 4;
// The model learned from short messages, and its total drifts as a message gets longer.
const MAX_WORDS_FOR_LOW = 80;
const MIN_HIGHLIGHT = 0.35; // share of the strongest word's push
const MARKERS = new Set(rules.patterns.flatMap((p) => p.token ?? []));
const LABELS: Record<string, string> = {
  urltoken: "[link]",
  emailtoken: "[email]",
  moneytoken: "[amount]",
  phonetoken: "[phone number]",
  numtoken: "[number]",
};

const logit = (p: number) => Math.log(p / (1 - p));

/** Raw scores bunch up near 0 and 1, so stretch them: Low ends at 33 and High starts at 67. */
function shownScore(sum: number, band: Band, model: Model): number {
  const low = logit(model.low);
  const place = (sum - low) / (logit(model.high) - low || 1);
  if (band === "low") return Math.min(32, Math.floor(33 * Math.exp(place)));
  if (band === "high") return Math.max(67, Math.round(100 - 33 * Math.exp(1 - place)));
  return Math.min(66, Math.max(33, Math.floor(33 + 34 * place)));
}

export function scoreMessage(text: string, model: Model): Result {
  const clean = cleanText(text);
  const tokens = tokenize(clean);
  // hasOwn stops words like "constructor" matching JavaScript's built-in properties.
  const known = ngrams(tokens).filter((g) => Object.hasOwn(model.features, g.value));

  const counts = new Map<string, number>();
  for (const g of known) counts.set(g.value, (counts.get(g.value) ?? 0) + 1);

  let length = 0;
  let total = 0;
  for (const [value, count] of counts) {
    const [weight, idf] = model.features[value];
    length += (count * idf) ** 2;
    total += count * idf * weight;
  }
  const norm = model.normalize ? Math.sqrt(length) || 1 : 1;
  const sum = model.bias + total / norm;
  const raw = 1 / (1 + Math.exp(-sum));

  const long = tokens.length > MAX_WORDS_FOR_LOW;
  const words = new Set(known.filter((g) => g.from === g.to && !MARKERS.has(g.value)).map((g) => g.value));
  if (words.size < MIN_KNOWN_WORDS) {
    return { clean, band: "not-enough", score: null, raw, long, highlights: [], topWords: [] };
  }

  const band: Band = raw >= model.high ? "high" : raw < model.low ? "low" : "unclear";
  const score = shownScore(sum, band, model);
  if (band === "low") {
    const none = { clean, raw, long, highlights: [], topWords: [] };
    return long ? { ...none, band: "too-long", score: null } : { ...none, band, score };
  }

  const push = (value: string) => model.features[value][0] * model.features[value][1];
  const strongest = known.reduce((max, g) => Math.max(max, push(g.value)), 0);
  const highlights: (Highlight & { to: number })[] = [];
  const raising = known.filter((g) => push(g.value) > 0 && push(g.value) >= strongest * MIN_HIGHLIGHT);
  for (const g of raising.sort((a, b) => a.from - b.from)) {
    const strength = push(g.value) / strongest;
    const last = highlights.at(-1);
    if (last && g.from <= last.to) {
      last.to = Math.max(last.to, g.to);
      last.end = tokens[last.to].end;
      last.strength = Math.max(last.strength, strength);
    } else {
      highlights.push({ start: tokens[g.from].start, end: tokens[g.to].end, to: g.to, strength });
    }
  }

  const topWords = [...counts]
    .map(([value, count]) => ({ value, push: count * push(value) }))
    .filter((w) => w.push > 0)
    .sort((a, b) => b.push - a.push)
    .filter((w, i, all) => !all.slice(0, i).some((above) => above.value.split(" ").includes(w.value)))
    .slice(0, 5)
    .map((w) => w.value.split(" ").map((word) => LABELS[word] ?? word).join(" "));

  return {
    clean,
    band,
    score,
    raw,
    long,
    highlights: highlights.map(({ start, end, strength }) => ({ start, end, strength })),
    topWords,
  };
}
