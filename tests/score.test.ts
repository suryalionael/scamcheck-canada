import { expect, test } from "vitest";
import cases from "../shared/score-cases.json";
import trained from "../src/data/model.json";
import { scoreMessage, type Model } from "../src/lib/score";

const model: Model = {
  kind: "lr", normalize: true, bias: -1, low: 0.2, high: 0.8,
  features: {
    claim: [3, 2], your: [0.1, 1], refund: [2, 1], today: [-1, 1], "gift card": [4, 1],
    gift: [0, 1], card: [0, 1], urltoken: [1, 1], hello: [-2, 1],
  },
};
const plain = (over: Partial<Model>): Model => ({ ...model, normalize: false, bias: 0, ...over });
const marked = (text: string, m = model) => {
  const r = scoreMessage(text, m);
  return r.highlights.map((h) => r.clean.slice(h.start, h.end));
};

test("matches a score worked out by hand", () => {
  // claim appears twice: 4 x 3; refund: 1 x 2; length: sqrt(4*4 + 1)
  const z = -1 + (4 * 3 + 1 * 2) / Math.sqrt(17);
  expect(scoreMessage("claim claim refund", model).raw).toBeCloseTo(1 / (1 + Math.exp(-z)), 12);
});

test("no known words leaves only the starting value", () => {
  expect(scoreMessage("zzz", model).raw).toBeCloseTo(1 / (1 + Math.E), 12);
  expect(scoreMessage("", model).band).toBe("not-enough");
});

test("a score exactly on a cut-off goes up a band", () => {
  const text = "claim your refund today";
  const { raw } = scoreMessage(text, model);
  expect(scoreMessage(text, { ...model, high: raw }).band).toBe("high");
  expect(scoreMessage(text, { ...model, low: raw, high: 1 }).band).toBe("unclear");
  expect(scoreMessage(text, { ...model, low: raw + 1e-9, high: 1 }).band).toBe("low");
});

test("needs four different known words, not counting markers", () => {
  const three = scoreMessage("claim your refund refund http://a.com", model);
  expect(three.band).toBe("not-enough");
  expect(three.score).toBeNull();
  expect(three.highlights).toEqual([]);
  expect(scoreMessage("claim your refund today", model).score).toBeTypeOf("number");
});

test("highlights both words of a pair, and only words that raise the score", () => {
  expect(marked("hello your gift card today")).toEqual(["gift card"]);
});

test("merges overlapping highlights", () => {
  const m = plain({ features: { ...model.features, "claim gift": [4, 1] } });
  expect(marked("today your claim gift card", m)).toEqual(["claim gift card"]);
});

test("strongest highlight has strength 1", () => {
  const { highlights } = scoreMessage("claim your refund today", plain({}));
  expect(Math.max(...highlights.map((h) => h.strength))).toBe(1);
});

test("lists at most five words, strongest first, with readable markers", () => {
  const features = Object.fromEntries(["a", "b", "c", "d", "e", "f"].map((w, i) => [w, [i + 1, 1]])) as Model["features"];
  expect(scoreMessage("a b c d e f", plain({ features })).topWords).toEqual(["f", "e", "d", "c", "b"]);
  expect(scoreMessage("claim your refund today www.x.com", plain({})).topWords).toContain("[link]");
});

test("words that share a name with built-in properties are ignored", () => {
  expect(scoreMessage("constructor toString valueOf hello", model).raw).toBeGreaterThan(0);
  expect(scoreMessage("constructor hasownproperty valueof tostring", model).band).toBe("not-enough");
});

test("shown score puts the cut-offs at 33 and 67, whatever the raw values", () => {
  const text = "claim your refund today";
  const { raw } = scoreMessage(text, model);
  expect(scoreMessage(text, { ...model, high: raw }).score).toBe(67);
  expect(scoreMessage(text, { ...model, low: raw, high: 0.99999 }).score).toBe(33);
  expect(scoreMessage(text, { ...model, low: raw + 1e-9, high: 0.99999 }).score).toBe(32);
  expect(scoreMessage(text, { ...model, low: 0.1, high: raw + 1e-9 }).score).toBe(66);
});

const real = trained as unknown as Model;
const logit = (p: number) => Math.log(p / (1 - p));

test.each(cases)("browser matches Python: $text", ({ text, score }) => {
  const { raw } = scoreMessage(text, real);
  expect(raw).toBeCloseTo(score, 6);
  // Raw scores crowd near 0 and 1, so compare them stretched out as well.
  if (Math.abs(logit(score)) < 25) expect(logit(raw)).toBeCloseTo(logit(score), 3);
});

test("shown score always falls inside its band", () => {
  for (const { text } of cases) {
    const { band, score } = scoreMessage(text, real);
    if (band === "high") expect(score).toBeGreaterThanOrEqual(67);
    if (band === "unclear") expect(score! >= 33 && score! <= 66).toBe(true);
    if (band === "low") expect(score).toBeLessThanOrEqual(32);
  }
});

test("a low score marks no words, since nothing pushed it up much", () => {
  const r = scoreMessage("claim your refund today", { ...model, low: 0.9999, high: 0.99999 });
  expect([r.band, r.highlights, r.topWords]).toEqual(["low", [], []]);
});

test("a word already listed inside a pair isn't listed again", () => {
  const features: Model["features"] = { "the keys": [5, 1], keys: [4, 1], deposit: [3, 1], a: [1, 1], b: [1, 1] };
  expect(scoreMessage("the keys deposit a b", plain({ low: 0, features })).topWords).toEqual(["the keys", "deposit", "a", "b"]);
});

test("long messages never score Low, because the total drifts with length", () => {
  const m = { ...model, low: 0.9999, high: 0.99999 };
  const words = (n: number) => "claim your refund today " + "word ".repeat(n - 4);
  expect(scoreMessage(words(80), m)).toMatchObject({ band: "low", long: false });
  expect(scoreMessage(words(81), m)).toMatchObject({ band: "too-long", score: null, long: true, highlights: [] });
  expect(scoreMessage(words(81), { ...m, low: 0.01, high: 0.02 })).toMatchObject({ band: "high", long: true });
});
