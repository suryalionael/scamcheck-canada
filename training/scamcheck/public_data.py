"""Download and clean the UCI SMS Spam Collection (Almeida & Hidalgo, CC BY 4.0)."""

import hashlib
import io
import urllib.request
import zipfile
from pathlib import Path

import pandas as pd

from .tokenize import tokenize

URL = "https://archive.ics.uci.edu/static/public/228/sms+spam+collection.zip"
SHA256 = "1587ea43e58e82b14ff1f5425c88e17f8496bfcdb67a583dbff9eefaf9963ce3"
PATH = Path(__file__).parents[2] / "data/raw/SMSSpamCollection"


def check_sha256(content: bytes) -> None:
    if hashlib.sha256(content).hexdigest() != SHA256:
        raise ValueError("The downloaded dataset's checksum has changed")


def download(path: Path = PATH) -> Path:
    if not path.exists():
        content = urllib.request.urlopen(URL, timeout=60).read()
        check_sha256(content)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(zipfile.ZipFile(io.BytesIO(content)).read("SMSSpamCollection"))
    return path


def load_public(path: Path) -> pd.DataFrame:
    # Split on newlines only: some messages contain unusual line separators.
    lines = [line.split("\t", 1) for line in path.read_text("utf-8").split("\n") if line]
    df = pd.DataFrame(lines, columns=["label", "text"])
    df["label"] = df.label.map({"ham": 0, "spam": 1})
    df["id"] = [f"uci-{i}" for i in range(len(df))]
    df["source"], df["topic"], df["family"] = "uci", "public", df.id

    key = df.text.map(lambda text: " ".join(tokenize(text)))
    conflicting = df.groupby(key).label.transform("nunique") > 1
    df = df[~conflicting & ~key.duplicated()]
    return df[["id", "text", "label", "source", "topic", "family"]].reset_index(drop=True)


if __name__ == "__main__":
    path = download()
    df = load_public(path)
    raw = sum(1 for line in path.read_text("utf-8").split("\n") if line)
    print(f"{raw} raw rows, {len(df)} kept, {df.label.sum()} spam")
