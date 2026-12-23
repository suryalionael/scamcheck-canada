"""How the live model does on public test spam that closely copies training messages.

Added after the final review. It only measures: it doesn't change the model.

    python -m scamcheck.overlap
"""

import json
from pathlib import Path

import numpy as np
import pandas as pd

from . import canadian, public_data
from .export import score_from_json
from .metrics import wilson
from .split import split
from .train import grams

DATA = Path(__file__).parents[2] / "src/data"


def near_copies(train: pd.Series, test: pd.Series) -> np.ndarray:
    """Which test messages share at least half their words and pairs with a training message."""
    seen = [set(grams(t)) for t in train]
    return np.array([any(2 * len(t & s) >= len(t | s) for s in seen) for t in (set(grams(x)) for x in test)])


if __name__ == "__main__":
    public = public_data.load_public(public_data.download())
    train, test = split(pd.concat([public, canadian.load_canadian(canadian.PATH)], ignore_index=True))
    spam = test[(test.source == "uci") & (test.label == 1)]
    model = json.loads((DATA / "model.json").read_text("utf-8"))
    caught = np.array([score_from_json(model, t) >= model["high"] for t in spam.text])
    copy = near_copies(train.text, spam.text)
    results = json.loads((DATA / "results.json").read_text("utf-8"))
    results["public_overlap"] = {
        "near_copies": wilson(int(caught[copy].sum()), int(copy.sum())),
        "others": wilson(int(caught[~copy].sum()), int((~copy).sum())),
    }
    (DATA / "results.json").write_text(json.dumps(results, ensure_ascii=False, indent=2) + "\n", "utf-8")
    print(results["public_overlap"])
