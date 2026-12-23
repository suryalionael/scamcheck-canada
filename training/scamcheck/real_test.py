"""Score real messages once and publish totals only. The messages never leave private/.

    python -m scamcheck.real_test
"""

import csv
import json
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd

from .export import band, score_from_json
from .metrics import rates

ROOT = Path(__file__).parents[2]
PATH = ROOT / "private/real-messages.csv"
RESULTS = ROOT / "src/data/results.json"
MIN_ROWS = 10


def read_rows(path: Path) -> pd.DataFrame:
    rows = []
    with path.open(encoding="utf-8-sig", newline="") as file:
        for number, row in enumerate(csv.DictReader(file), start=2):
            text, label = (row.get("text") or "").strip(), (row.get("label") or "").strip()
            if not text or label not in ("0", "1"):
                raise ValueError(f"row {number}: needs a message, and a label of 1 (scam) or 0 (legitimate)")
            rows.append({"text": text, "label": int(label)})
    return pd.DataFrame(rows, columns=["text", "label"])


def summarise(rows: pd.DataFrame, model: dict) -> dict:
    labels = rows.label.to_numpy()
    counts = {"tested": date.today().isoformat(), "scams": int((labels == 1).sum()), "legit": int((labels == 0).sum())}
    if min(counts["scams"], counts["legit"]) < MIN_ROWS:
        return {**counts, "rates": None, "bands": None}
    # Same rule as the site: a message with too few known words is never called High.
    bands = np.array([band(model, t) for t in rows.text])
    scores = np.array([score_from_json(model, t) for t in rows.text])
    scores[bands == "not-enough"] = -1
    return {
        **counts,
        "rates": rates(scores, labels, model["high"]),
        "bands": {
            name: {b: int(((labels == label) & (bands == b)).sum()) for b in ["high", "unclear", "low", "not-enough"]}
            for name, label in [("scam", 1), ("legit", 0)]
        },
    }


def already_tested(results: dict) -> bool:
    return bool(results.get("real", {}).get("rates"))


if __name__ == "__main__":
    results = json.loads(RESULTS.read_text("utf-8"))
    if already_tested(results):
        raise SystemExit("Real messages have already been tested. The test should only be run once.")
    model = json.loads((ROOT / "src/data/model.json").read_text("utf-8"))
    results["real"] = summarise(read_rows(PATH), model)
    RESULTS.write_text(json.dumps(results, ensure_ascii=False, indent=2) + "\n", "utf-8")
    print(json.dumps(results["real"], indent=2))
