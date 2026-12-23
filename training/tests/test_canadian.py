import pandas as pd
import pytest

from scamcheck.canadian import PATH, TOPICS, check_canadian, load_canadian

GOOD = {
    "id": "a-1", "text": "Pay the fee at http://refund.example", "label": 1, "source": "canadian",
    "topic": "cra", "family": "a", "channel": "sms", "source_url": "https://www.canada.ca/en/x.html",
}


def problems(*changes):
    rows = [{**GOOD, "id": f"a-{i}", "text": GOOD["text"] + " now" * i, **c} for i, c in enumerate(changes)]
    return " ".join(check_canadian(pd.DataFrame(rows)))


def test_clean_rows_have_no_problems():
    assert problems({}) == ""


@pytest.mark.parametrize("changes, expected", [
    ([{"channel": ""}], "missing channel"),
    ([{"text": "Same words!"}, {"text": "same words"}], "duplicate"),
    ([{}] * 6, "over 5 rows"),
    ([{}, {"label": 0}], "mixed labels"),
    ([{"source_url": ""}], "official source"),
    ([{"source_url": "https://canada.ca.fake.com/"}], "official source"),
    ([{"text": "Call 416-555-0199 or 416-967-1111"}], "phone number"),
    ([{"text": "Go to http://refund-claim.com/x"}], "scam link"),
])
def test_problem_is_reported(changes, expected):
    assert expected in problems(*changes)


def test_real_file():
    df = load_canadian(PATH)
    assert check_canadian(df) == []
    assert df.label.value_counts().between(140, 160).all()
    counts = df.groupby(["topic", "label"]).size()
    assert set(df.topic) == set(TOPICS) and counts.min() >= 20
    words = df.assign(n=df.text.str.split().str.len()).groupby(["topic", "label"]).n.median().unstack()
    assert ((words[1] / words[0]).between(0.75, 1.25)).all(), words


def test_legitimate_messages_also_contain_links():
    df = load_canadian(PATH)
    assert df[df.label == 0].text.str.contains("https://").mean() >= 0.2
