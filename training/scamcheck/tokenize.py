"""Split messages into words and markers. src/lib/tokenize.ts follows the same shared rules."""

import json
import re
from pathlib import Path

RULES = json.loads((Path(__file__).parents[2] / "shared/tokenizer.json").read_text("utf-8"))
# ASCII makes Python ignore case the same way JavaScript does.
FLAGS = re.IGNORECASE | re.ASCII
PATTERN = re.compile("|".join(f"({p['pattern']})" for p in RULES["patterns"]), FLAGS)
NAMES = [p["token"] for p in RULES["patterns"]]
QUOTES = str.maketrans({"‘": "'", "’": "'", "“": '"', "”": '"'})


def clean_text(text: str) -> str:
    text = re.sub(RULES["remove"], "", text)
    return re.sub(RULES["space"], " ", text).translate(QUOTES)


def tokenize(text: str) -> list[str]:
    return [NAMES[m.lastindex - 1] or m.group().lower() for m in PATTERN.finditer(clean_text(text))]


def ngrams(tokens: list[str]) -> list[str]:
    return tokens + [f"{a} {b}" for a, b in zip(tokens, tokens[1:])]
