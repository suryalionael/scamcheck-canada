"""Load and check the drafted Canadian messages."""

import re
from pathlib import Path
from urllib.parse import urlparse

import pandas as pd

from .tokenize import tokenize

PATH = Path(__file__).parents[2] / "data/canadian.csv"
TOPICS = ["cra", "jobs", "rentals", "banks", "delivery", "immigration-tuition"]
COLUMNS = ["id", "text", "label", "source", "topic", "family", "channel", "source_url"]
OFFICIAL = ("canada.ca", "gc.ca", "rcmp.ca", "antifraudcentre-centreantifraude.ca", "canadapost-postescanada.ca")
PHONE = re.compile(r"(?<!\d)(?:1[ .-]?)?\(?\d{3}\)?[ .-]?\d{3}[ .-]?\d{4}(?!\d)")
LINK = re.compile(r"https?://[^\s<>\"]+")


def load_canadian(path: Path) -> pd.DataFrame:
    df = pd.read_csv(path, keep_default_na=False)
    df["source"] = "canadian"
    return df[COLUMNS]


def is_official(url: str) -> bool:
    host = urlparse(url).hostname or ""
    return any(host == site or host.endswith("." + site) for site in OFFICIAL)


def check_canadian(df: pd.DataFrame) -> list[str]:
    problems = []
    for row in df.itertuples():
        for column in ["id", "text", "topic", "family", "channel"]:
            if not str(getattr(row, column)).strip():
                problems.append(f"{row.id}: missing {column}")
        if row.label == 1 and not is_official(row.source_url):
            problems.append(f"{row.id}: scam has no official source")
        for phone in PHONE.findall(row.text):
            if not re.search(r"555[ .-]?01\d\d$", phone):
                problems.append(f"{row.id}: phone number {phone} is not reserved for fiction")
        for link in LINK.findall(row.text):
            if row.label == 1 and not (urlparse(link).hostname or "").endswith(".example"):
                problems.append(f"{row.id}: scam link {link} is not a .example address")
    keys = df.text.map(lambda text: " ".join(tokenize(text)))
    problems += [f"{i}: duplicate text" for i in df.id[keys.duplicated()]]
    for family, rows in df.groupby("family"):
        if len(rows) > 5:
            problems.append(f"{family}: over 5 rows")
        if rows.label.nunique() > 1:
            problems.append(f"{family}: mixed labels")
    return problems
