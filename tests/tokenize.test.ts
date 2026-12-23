import { expect, test } from "vitest";
import cases from "../shared/tokenizer-cases.json";
import { cleanText, ngrams, tokenize } from "../src/lib/tokenize";

test.each(cases)("splits: $text", ({ text, tokens }) => {
  expect(tokenize(cleanText(text)).map((t) => t.value)).toEqual(tokens);
});

test("offsets point at the words in the cleaned text", () => {
  const clean = cleanText("Don’t re\u200bfund ME");
  for (const t of tokenize(clean)) {
    expect(clean.slice(t.start, t.end).toLowerCase()).toBe(t.value);
  }
});

test("ngrams are words then pairs, with token positions", () => {
  expect(ngrams(tokenize("pay now"))).toEqual([
    { value: "pay", from: 0, to: 0 },
    { value: "now", from: 1, to: 1 },
    { value: "pay now", from: 0, to: 1 },
  ]);
});

test("long hyphenated text stays fast", () => {
  const start = performance.now();
  tokenize("a-".repeat(25_000));
  expect(performance.now() - start).toBeLessThan(500);
});
