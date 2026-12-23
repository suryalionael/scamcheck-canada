import { expect, test } from "vitest";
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
