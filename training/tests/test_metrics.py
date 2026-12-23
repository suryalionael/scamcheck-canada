import numpy as np
import pytest

from scamcheck.metrics import choose_cutoffs, pick_model, rates, wilson


@pytest.mark.parametrize("seed", range(5))
def test_cutoffs_respect_both_limits(seed):
    rng = np.random.default_rng(seed)
    labels = np.repeat([0, 1], 100)
    scores = np.clip(rng.normal(0.35 + 0.3 * labels, 0.15), 0, 1)
    low, high = choose_cutoffs(scores, labels)
    assert (scores[labels == 0] >= high).mean() <= 0.05
    assert (scores[labels == 1] < low).mean() <= 0.05
    assert low <= high


def test_cutoffs_when_legitimate_scores_tie_at_the_top():
    low, high = choose_cutoffs(np.array([0.9] * 10 + [0.95] * 10), np.repeat([0, 1], 10))
    assert 0.9 < high <= 0.95 and low <= high


def test_close_models_prefer_logistic_regression():
    assert pick_model(0.90, 0.92) == "lr"
    assert pick_model(0.90, 0.93) == "nb"
    assert pick_model(0.95, 0.80) == "lr"


def test_rates():
    r = rates(np.array([0.9, 0.8, 0.2, 0.7, 0.1]), np.array([1, 1, 1, 0, 0]), 0.5)
    assert r["precision"]["value"] == pytest.approx(2 / 3)
    assert r["recall"]["value"] == pytest.approx(2 / 3) and r["recall"]["n"] == 3
    assert r["fpr"]["value"] == pytest.approx(1 / 2) and r["fpr"]["n"] == 2


def test_wilson_matches_published_value():
    r = wilson(9, 10)
    assert (r["low"], r["high"]) == pytest.approx((0.5958, 0.9821), abs=1e-3)
    assert wilson(0, 0) == {"value": None, "low": None, "high": None, "n": 0}
