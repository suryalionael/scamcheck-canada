from math import sqrt

import numpy as np

LIMIT = 0.05


def choose_cutoffs(scores: np.ndarray, labels: np.ndarray) -> tuple[float, float]:
    """High flags at most 5% of legitimate messages. At most 5% of scams score below low."""
    legit = np.sort(scores[labels == 0])[::-1]
    scams = np.sort(scores[labels == 1])
    top_allowed = legit[int(LIMIT * len(legit))]
    above = scores[scores > top_allowed]
    high = float((top_allowed + above.min()) / 2) if len(above) else float(np.nextafter(top_allowed, 2))
    low = float(scams[int(LIMIT * len(scams))])
    return min(low, high), high


def pick_model(lr_recall: float, nb_recall: float) -> str:
    return "nb" if round(nb_recall - lr_recall, 9) > 0.02 else "lr"


def wilson(hits: int, n: int) -> dict:
    """A share with its 95% Wilson range."""
    if n == 0:
        return {"value": None, "low": None, "high": None, "n": 0}
    z, p = 1.96, hits / n
    middle = (p + z * z / (2 * n)) / (1 + z * z / n)
    half = z * sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / (1 + z * z / n)
    return {"value": p, "low": max(0.0, middle - half), "high": min(1.0, middle + half), "n": int(n)}


def rates(scores: np.ndarray, labels: np.ndarray, cutoff: float) -> dict:
    flagged = scores >= cutoff
    scam = labels == 1
    return {
        "precision": wilson(int((flagged & scam).sum()), int(flagged.sum())),
        "recall": wilson(int((flagged & scam).sum()), int(scam.sum())),
        "fpr": wilson(int((flagged & ~scam).sum()), int((~scam).sum())),
    }
