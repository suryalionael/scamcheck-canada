"""Compare both models, pick one and export it.

    python -m scamcheck.train --compare   cross-validation only
    python -m scamcheck.train             also runs the held-out test and writes the site's files
"""

import argparse
import json
from dataclasses import dataclass
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import CountVectorizer, TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.naive_bayes import MultinomialNB

from . import canadian, public_data
from .export import band, score_from_json, to_json
from .metrics import choose_cutoffs, pick_model, rates
from .split import SEED, folds, split
from .tokenize import ngrams, tokenize

ROOT = Path(__file__).parents[2]
WEIGHTS = [1, 5, 10, 20]
SETTINGS = {"lr": [0.3, 1, 3, 10], "nb": [0.1, 0.5, 1]}
RULE_WORDS = {"urgent", "verify", "suspended", "refund", "claim", "prize", "winner", "free", "fee"}


def grams(text: str) -> list[str]:
    return ngrams(tokenize(text))


@dataclass
class Fitted:
    vectorizer: CountVectorizer
    classifier: LogisticRegression | MultinomialNB

    def score(self, texts) -> np.ndarray:
        return self.classifier.predict_proba(self.vectorizer.transform(texts))[:, 1]

    def parts(self) -> tuple[np.ndarray, np.ndarray, float]:
        """Word weights, word rarity (1 for Naive Bayes) and the starting value."""
        c = self.classifier
        if isinstance(c, LogisticRegression):
            return c.coef_[0], self.vectorizer.idf_, c.intercept_[0]
        weights = c.feature_log_prob_[1] - c.feature_log_prob_[0]
        return weights, np.ones_like(weights), c.class_log_prior_[1] - c.class_log_prior_[0]


def fit(kind: str, setting: float, texts, labels, weights) -> Fitted:
    make = TfidfVectorizer if kind == "lr" else CountVectorizer
    vectorizer = make(analyzer=grams, min_df=2, max_features=8000)
    x = vectorizer.fit_transform(texts)
    model = LogisticRegression(alpha=1 / setting, max_iter=2000) if kind == "lr" else MultinomialNB(alpha=setting)
    return Fitted(vectorizer, model.fit(x, labels, sample_weight=weights))


def row_weights(df: pd.DataFrame, weight: float) -> np.ndarray:
    return np.where(df.source == "canadian", weight, 1.0)


def compare(train: pd.DataFrame) -> dict:
    """Best setting for each model, by Canadian scams caught at the false-alarm limit."""
    best = {}
    parts = [(train.iloc[a], train.iloc[b], b) for a, b in folds(train)]
    local = (train.source == "canadian").to_numpy()
    labels = train.label.to_numpy()
    for kind, settings in SETTINGS.items():
        for setting in settings:
            for weight in WEIGHTS:
                scores = np.zeros(len(train))
                for fit_rows, check_rows, where in parts:
                    model = fit(kind, setting, fit_rows.text, fit_rows.label, row_weights(fit_rows, weight))
                    scores[where] = model.score(check_rows.text)
                low, high = choose_cutoffs(scores[local], labels[local])
                recall = rates(scores[local], labels[local], high)["recall"]["value"]
                if kind not in best or recall > best[kind]["recall"]:
                    best[kind] = {"setting": setting, "weight": weight, "recall": recall, "low": low, "high": high}
        print(kind, best[kind], flush=True)
    return best


def keyword_rule(text: str) -> int:
    tokens = set(tokenize(text))
    return int(bool(tokens & {"urltoken", "phonetoken"}) and bool(tokens & RULE_WORDS))


def main(compare_only: bool) -> None:
    public = public_data.load_public(public_data.download())
    data = pd.concat([public, canadian.load_canadian(canadian.PATH)], ignore_index=True)
    train, test = split(data)
    best = compare(train)
    chosen = pick_model(best["lr"]["recall"], best["nb"]["recall"])
    print("chosen:", chosen)
    if compare_only:
        return

    models = {}
    for kind, b in best.items():
        model = fit(kind, b["setting"], train.text, train.label, row_weights(train, b["weight"]))
        models[kind] = to_json(kind, model, b["low"], b["high"])

    sets = {}
    for source, rows in test.groupby("source"):
        labels = rows.label.to_numpy()
        sets[source] = {
            kind: rates(np.array([score_from_json(m, t) for t in rows.text]), labels, m["high"])
            for kind, m in models.items()
        }
        sets[source]["rule"] = rates(rows.text.map(keyword_rule).to_numpy(), labels, 1)

    model = models[chosen]
    local = test[test.source == "canadian"].assign(band=lambda d: [band(model, t) for t in d.text])
    results = {
        "trained": date.today().isoformat(),
        "seed": SEED,
        "chosen": chosen,
        "cv": best,
        "rows": {
            name: {s: {"scam": int((g.label == 1).sum()), "legit": int((g.label == 0).sum())} for s, g in part.groupby("source")}
            for name, part in [("train", train), ("test", test)]
        },
        "sets": sets,
        "bands": {
            name: {b: int(((local.label == label) & (local.band == b)).sum()) for b in ["high", "unclear", "low", "not-enough"]}
            for name, label in [("scam", 1), ("legit", 0)]
        },
        "topics": {
            topic: {
                "scams": int((g.label == 1).sum()), "caught": int(((g.label == 1) & (g.band == "high")).sum()),
                "legit": int((g.label == 0).sum()), "flagged": int(((g.label == 0) & (g.band == "high")).sum()),
            }
            for topic, g in local.groupby("topic")
        },
        "missed": local[(local.label == 1) & (local.band != "high")][["topic", "band", "text"]].to_dict("records"),
        "false_alarms": local[(local.label == 0) & (local.band == "high")][["topic", "text"]].to_dict("records"),
    }
    sample = data[data.source == "canadian"].sample(50, random_state=SEED)
    cases = [{"text": t, "score": score_from_json(model, t)} for t in sample.text]

    (ROOT / "src/data").mkdir(exist_ok=True)
    write = lambda path, value, **kw: (ROOT / path).write_text(json.dumps(value, ensure_ascii=False, **kw) + "\n", "utf-8")
    write("src/data/model.json", model, separators=(",", ":"))
    write("src/data/results.json", results, indent=2)
    write("shared/score-cases.json", cases, indent=2)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--compare", action="store_true", help="skip the held-out test")
    main(parser.parse_args().compare)
