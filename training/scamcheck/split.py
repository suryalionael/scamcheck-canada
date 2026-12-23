import pandas as pd
from sklearn.model_selection import StratifiedGroupKFold

SEED = 550


def folds(df: pd.DataFrame, seed: int = SEED):
    """Five folds that keep families together and balance label and source."""
    kinds = df.source + df.label.astype(str)
    return list(StratifiedGroupKFold(5, shuffle=True, random_state=seed).split(df, kinds, df.family))


def split(df: pd.DataFrame, seed: int = SEED) -> tuple[pd.DataFrame, pd.DataFrame]:
    train, test = folds(df, seed)[0]
    return df.iloc[train].reset_index(drop=True), df.iloc[test].reset_index(drop=True)
