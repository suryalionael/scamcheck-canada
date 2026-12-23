import pytest

from scamcheck.public_data import check_sha256, load_public


@pytest.fixture
def sample(tmp_path):
    path = tmp_path / "sms.txt"
    path.write_text(
        'ham\tSee you at "noon\n'
        "spam\tWin $100 now! Call 416-555-0100\n"
        "spam\tWIN $250 now. call 416-555-0123\n"
        "ham\tfree lunch\n"
        "spam\tFree lunch!\n"
        "ham\tok\n",
        "utf-8",
    )
    return path


def test_labels_and_columns(sample):
    df = load_public(sample)
    assert list(df.columns) == ["id", "text", "label", "source", "topic", "family"]
    assert df.set_index("text").label['See you at "noon'] == 0
    assert set(df.source) == {"uci"} and set(df.topic) == {"public"}
    assert df.family.is_unique


def test_same_words_collapse_to_one_row(sample):
    assert load_public(sample).label.sum() == 1


def test_conflicting_labels_are_dropped(sample):
    assert not load_public(sample).text.str.contains("lunch", case=False).any()


def test_changed_download_is_rejected():
    with pytest.raises(ValueError, match="checksum"):
        check_sha256(b"something else")
