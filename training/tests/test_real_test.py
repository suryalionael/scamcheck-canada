import json

import numpy as np
import pandas as pd
import pytest

from scamcheck.export import to_json
from scamcheck.real_test import already_tested, read_rows, summarise
from scamcheck.train import fit

TEXTS = ["claim your refund now please", "claim your prize now please", "see you at lunch today", "lunch at noon then today"]
MODEL = to_json("lr", fit("lr", 1.0, TEXTS * 2, np.array([1, 1, 0, 0] * 2), np.ones(8)), 0.4, 0.6)


def rows(scams, legit):
    return pd.DataFrame({"text": [TEXTS[0]] * scams + [TEXTS[2]] * legit, "label": [1] * scams + [0] * legit})


def test_output_has_totals_and_never_the_messages():
    result = summarise(rows(12, 10), MODEL)
    assert (result["scams"], result["legit"]) == (12, 10)
    assert result["rates"]["recall"]["n"] == 12
    assert sum(result["bands"]["scam"].values()) == 12
    assert "refund" not in json.dumps(result) and "lunch" not in json.dumps(result)


@pytest.mark.parametrize("scams, legit", [(9, 20), (20, 9)])
def test_too_few_of_either_kind_gives_no_rates(scams, legit):
    result = summarise(rows(scams, legit), MODEL)
    assert result["rates"] is None and result["bands"] is None


@pytest.mark.parametrize("line", ['"my secret message",maybe', '"  ",1'])
def test_errors_name_the_row_not_the_message(tmp_path, line):
    path = tmp_path / "real.csv"
    path.write_text(f"text,label\nhello there,0\n{line}\n", "utf-8")
    with pytest.raises(ValueError, match="row 3") as error:
        read_rows(path)
    assert "secret" not in str(error.value)


def test_a_trial_with_too_few_messages_can_be_repeated():
    assert not already_tested({})
    assert not already_tested({"real": summarise(rows(9, 20), MODEL)})
    assert already_tested({"real": summarise(rows(12, 10), MODEL)})
