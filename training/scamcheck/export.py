"""Turn a trained model into the JSON the website uses. src/lib/score.ts does the same sums."""

from collections import Counter
from math import exp, sqrt

from .tokenize import NAMES, ngrams, tokenize

MARKERS = {name for name in NAMES if name}
MIN_KNOWN_WORDS = 4


def to_json(kind: str, model, low: float, high: float) -> dict:
    weights, idf, bias = model.parts()
    names = model.vectorizer.get_feature_names_out()
    features = {str(n): [float(w), float(i)] for n, w, i in zip(names, weights, idf)}
    return {"kind": kind, "normalize": kind == "lr", "bias": float(bias), "low": low, "high": high, "features": features}


def score_from_json(model: dict, text: str) -> float:
    counts = Counter(g for g in ngrams(tokenize(text)) if g in model["features"])
    total = length = 0.0
    for gram, count in counts.items():
        weight, idf = model["features"][gram]
        total += count * idf * weight
        length += (count * idf) ** 2
    norm = (sqrt(length) or 1.0) if model["normalize"] else 1.0
    return 1 / (1 + exp(-(model["bias"] + total / norm)))


def band(model: dict, text: str) -> str:
    known = {t for t in tokenize(text) if t in model["features"] and t not in MARKERS}
    if len(known) < MIN_KNOWN_WORDS:
        return "not-enough"
    score = score_from_json(model, text)
    return "high" if score >= model["high"] else "low" if score < model["low"] else "unclear"
