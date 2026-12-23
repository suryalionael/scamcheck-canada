// Same rules as training/scamcheck/tokenize.py, read from one shared file.
import rules from "../../shared/tokenizer.json";

export type Token = { value: string; start: number; end: number };
export type Ngram = { value: string; from: number; to: number };

const PATTERN = new RegExp(rules.patterns.map((p) => `(${p.pattern})`).join("|"), "gi");
const REMOVE = new RegExp(rules.remove, "gu");
const SPACE = new RegExp(rules.space, "g");

export function cleanText(text: string): string {
  return text.replace(REMOVE, "").replace(SPACE, " ").replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
}

export function tokenize(clean: string): Token[] {
  return Array.from(clean.matchAll(PATTERN), (m) => {
    const rule = rules.patterns[m.slice(1).findIndex((group) => group !== undefined)];
    return { value: rule.token ?? m[0].toLowerCase(), start: m.index, end: m.index + m[0].length };
  });
}

export function ngrams(tokens: Token[]): Ngram[] {
  const words = tokens.map((t, i) => ({ value: t.value, from: i, to: i }));
  const pairs = tokens.slice(1).map((t, i) => ({ value: `${tokens[i].value} ${t.value}`, from: i, to: i + 1 }));
  return [...words, ...pairs];
}
