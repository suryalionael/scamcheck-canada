import pandas as pd

from scamcheck.canadian import PATH, load_canadian
from scamcheck.split import split


def test_families_stay_together_and_sizes_are_right():
    df = load_canadian(PATH)
    train, test = split(df)
    assert set(train.family).isdisjoint(test.family)
    assert len(train) + len(test) == len(df)
    assert 0.15 <= len(test) / len(df) <= 0.25
    assert 0.4 <= test.label.mean() <= 0.6


def test_split_is_repeatable():
    df = load_canadian(PATH)
    pd.testing.assert_frame_equal(split(df)[1], split(df)[1])
