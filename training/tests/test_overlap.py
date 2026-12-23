import numpy as np
import pandas as pd

from scamcheck.overlap import near_copies


def test_near_copies_share_at_least_half_their_words_and_pairs():
    train = pd.Series(["claim your free prize now by calling us", "see you at lunch"])
    test = pd.Series(["claim your free prize now by texting us", "totally different words here"])
    np.testing.assert_array_equal(near_copies(train, test), [True, False])
