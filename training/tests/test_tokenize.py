import json
from pathlib import Path

import pytest

from scamcheck.tokenize import ngrams, tokenize

CASES = json.loads((Path(__file__).parents[2] / "shared/tokenizer-cases.json").read_text("utf-8"))


@pytest.mark.parametrize("case", CASES, ids=lambda c: c["text"][:25] or "empty")
def test_shared_cases(case):
    assert tokenize(case["text"]) == case["tokens"]


def test_ngrams_are_words_then_pairs():
    assert ngrams(["pay", "now"]) == ["pay", "now", "pay now"]
