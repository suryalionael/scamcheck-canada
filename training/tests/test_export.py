import numpy as np
import pytest

from scamcheck.export import band, score_from_json, to_json
from scamcheck.train import fit, keyword_rule

TEXTS = ["claim your refund now", "claim your prize now", "see you at lunch", "lunch at noon then", "refund now claim it",
         "are you home now", "your prize refund", "you are at home"]
LABELS = np.array([1, 1, 0, 0, 1, 0, 1, 0])


@pytest.mark.parametrize("kind, setting", [("lr", 1.0), ("nb", 0.5)])
def test_export_matches_sklearn(kind, setting):
    model = fit(kind, setting, TEXTS, LABELS, np.ones(8))
    exported = to_json(kind, model, 0.2, 0.8)
    for text in TEXTS + ["claim claim refund lunch", "nothing known here", ""]:
        assert score_from_json(exported, text) == pytest.approx(model.score([text])[0], abs=1e-9)


def test_band_needs_four_known_words():
    model = to_json("lr", fit("lr", 1.0, TEXTS, LABELS, np.ones(8)), 0.0, 0.0)
    assert band(model, "claim your refund refund") == "not-enough"
    assert band(model, "claim your refund now") == "high"


def test_keyword_rule_needs_a_link_or_phone_and_a_word():
    assert keyword_rule("Claim your refund: http://a.example") == 1
    assert keyword_rule("Claim your refund") == 0
    assert keyword_rule("See http://a.example") == 0
