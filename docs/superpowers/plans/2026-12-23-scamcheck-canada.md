# ScamCheck Canada Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A public static site that scores a pasted message for scam risk in the browser, highlights the words behind the score and points to official help.

**Architecture:** Python trains two word models and exports the winner as JSON. A TypeScript scorer bundles that JSON and reproduces the Python score exactly. Astro renders two static pages, and a security policy blocks the page from sending data anywhere.

**Tech Stack:** Python 3.12, uv, scikit-learn, pytest; Node 22+, Astro 7, TypeScript 6, Vitest 5, Playwright; GitHub Actions; Vercel.

**Spec:** `docs/superpowers/specs/2026-12-23-scamcheck-canada-design.md`

## Global Constraints

- The page never calls a message "safe".
- Warning signs never change the score.
- The number is a "risk score", never a probability.
- High cut-off: at most 5% of legitimate Canadian messages flagged. Low cut-off: about 5% of Canadian scams fall below it, and Low never exceeds High.
- Fewer than 4 recognised words gives "Not enough to judge".
- Logistic regression goes live if the two models are within 2 points.
- No family has more than 5 rows, and none straddles a split.
- Python and browser scores agree to 6 decimal places.
- Compressed model is under 300 KB.
- No analytics, cookies, stored history, or message text in the address bar.
- Real messages stay in `private/`, which Git ignores. Only totals and rates are published.
- The site says it is independent and not a government service.
- No Claude attribution in commits or pull requests.

## Review Focus

1. Invisible characters or curly quotes hidden in a word: the score matches the clean version (Task 1).
2. Pasted HTML such as `<img onerror=...>`: shown as text, never run (Task 7).
3. A very long email (50,000 characters): a result within 1 second, and the page stays usable (Task 7).
4. A real organisation's link next to a lookalike such as `canada.ca.refund-claim.com`: only the lookalike triggers a warning (Task 6).
5. Editing the message after checking it: the old result clears, so it can't be mistaken for the new message's result (Task 7).

## File Map

| Path | Responsibility |
|---|---|
| `shared/tokenizer.json`, `shared/tokenizer-cases.json` | One set of text rules and test cases for both languages |
| `training/scamcheck/tokenize.py`, `src/lib/tokenize.ts` | Split text into words and markers |
| `training/scamcheck/public_data.py` | Download and clean the UCI data |
| `data/canadian.csv`, `training/scamcheck/canadian.py` | Drafted messages and their checks |
| `training/scamcheck/split.py`, `metrics.py`, `train.py`, `export.py` | Split, measure, train, export |
| `training/scamcheck/real_test.py` | Score real messages and write totals only |
| `src/data/model.json`, `src/data/results.json` | Generated model and published results |
| `src/lib/score.ts`, `src/lib/warnings.ts`, `src/lib/checker.ts` | Score, warning signs, page behaviour |
| `src/pages/index.astro`, `src/pages/how-it-works.astro` | The two pages |
| `tests/`, `training/tests/`, `e2e/` | Vitest, pytest and Playwright tests |

---

### Task 1: Project setup and shared word splitting

**Files:** Create `package.json`, `astro.config.mjs`, `tsconfig.json`, `.gitignore`, `training/pyproject.toml`, `shared/tokenizer.json`, `shared/tokenizer-cases.json`, `training/scamcheck/tokenize.py`, `src/lib/tokenize.ts`. Test `training/tests/test_tokenize.py`, `tests/tokenize.test.ts`.

**Interfaces — Produces:**
- Python: `clean_text(text: str) -> str`, `tokenize(text: str) -> list[str]`, `ngrams(tokens: list[str]) -> list[str]`
- TypeScript: `cleanText(text: string): string`, `type Token = { value: string; start: number; end: number }`, `tokenize(clean: string): Token[]`, `ngrams(tokens: Token[]): { value: string; from: number; to: number }[]` where `from` and `to` are token positions
- Word pairs are joined by one space. Offsets refer to the cleaned text.

- [ ] **Step 1: Scaffold.** Node `>=22`, `astro ^7.4.1`, `typescript ^6.0.3`, `vitest ^5.1.2`, `@astrojs/check ^0.9.12`; scripts `dev`, `build`, `preview`, `test`, `typecheck` as in Student Cost Map. Python package `scamcheck`, with `scikit-learn`, `pandas`, `pytest`. Ignore `node_modules/`, `dist/`, `.astro/`, `.vercel/`, `.venv/`, `.env*`, `private/`, `data/raw/`, `.DS_Store`.
- [ ] **Step 2: Write shared rules.** `shared/tokenizer.json` lists named patterns, tried in this order at each position. Use explicit `[A-Za-z0-9]` classes and lookarounds, with no flags, `\b`, `\w` or `\d`, because Python and JavaScript treat those differently.

| Pattern | Matches | Token |
|---|---|---|
| email | `name@host.tld` | `emailtoken` |
| url | `http(s)://…`, `www.…`, or a bare domain ending in ca, com, net, org, info, xyz, top, co, uk, ly, link, site, online, app, io, with optional path | `urltoken` |
| money | `$` or `£` then an amount | `moneytoken` |
| phone | 10-digit North American number, optional `+1` | `phonetoken` |
| number | any other digit run | `numtoken` |
| word | letters including À–ÿ, optional `'` part | lowercased word |

`clean_text` removes U+200B–U+200D, U+FEFF and U+00AD, and turns curly quotes into straight ones.

- [ ] **Step 3: Write failing tests** that run every shared case in both languages:

```json
[
  {"text": "Your CRA refund of $412.50 is ready: http://cra-refund.xyz/claim", "tokens": ["your","cra","refund","of","moneytoken","is","ready","urltoken"]},
  {"text": "Call 1-416-555-0199 or email help@bank.com", "tokens": ["call","phonetoken","or","email","emailtoken"]},
  {"text": "Don’t wait", "tokens": ["don't","wait"]},
  {"text": "re\u200bfund", "tokens": ["refund"]},
  {"text": "Code 482913", "tokens": ["code","numtoken"]},
  {"text": "Visit canada.ca/taxes", "tokens": ["visit","urltoken"]},
  {"text": "", "tokens": []}
]
```

Also assert `ngrams` of `["pay","now"]` gives `pay`, `now`, `pay now`, and in TypeScript that `clean.slice(start, end).toLowerCase()` equals the value of each word token.

- [ ] **Step 4:** Run `uv run --project training pytest training/tests` and `npm test`. Expected: FAIL, functions missing.
- [ ] **Step 5:** Implement both versions, each reading the shared rules file.
- [ ] **Step 6:** Run both again. Expected: PASS.
- [ ] **Step 7:** Commit `add project setup and shared tokenizer`.

### Task 2: Public dataset

**Files:** Create `training/scamcheck/public_data.py`. Test `training/tests/test_public_data.py`.

**Interfaces — Consumes:** `tokenize`. **Produces:** `load_public(path: Path) -> pd.DataFrame` with columns `id, text, label, source, topic, family`; `label` is 1 for spam, `source` is `uci`, `topic` is `public`, and each row is its own family. CLI: `python -m scamcheck.public_data`.

- [ ] **Step 1: Failing tests** on a small inline sample: `ham`/`spam` map to 0/1; two rows with identical token lists collapse to one; a row with the same tokens but conflicting labels is dropped entirely; a changed checksum raises `ValueError`.
- [ ] **Step 2:** Run pytest. Expected: FAIL.
- [ ] **Step 3:** Implement. Download the UCI zip to `data/raw/`, record its SHA-256 as a constant on first download and check it afterwards. Read as UTF-8, tab-separated, with quoting off.
- [ ] **Step 4:** Run pytest: PASS. Run the CLI: it reports 5,574 raw rows and the count kept.
- [ ] **Step 5:** Commit `load and clean the public SMS dataset`.

### Task 3: Canadian messages, then Lionael's review

**Files:** Create `data/canadian.csv`, `data/README.md`, `training/scamcheck/canadian.py`. Test `training/tests/test_canadian.py`.

**Interfaces — Produces:** `load_canadian(path: Path) -> pd.DataFrame` with the same columns as Task 2 plus `channel, source_url`; `source` is `canadian`. `check_canadian(df) -> list[str]` returns problems, empty when clean.

- [ ] **Step 1: Failing tests:** `check_canadian` reports a missing field, duplicate token list, family over 5 rows, family with mixed labels, scam without an official `source_url`, and a phone number outside the reserved 555-01XX range. A test on the real file asserts no problems, 140–160 rows per label, and each topic (`cra`, `jobs`, `rentals`, `banks`, `delivery`, `immigration-tuition`) having at least 20 of each label.
- [ ] **Step 2:** Run pytest. Expected: FAIL.
- [ ] **Step 3:** Implement the checks.
- [ ] **Step 4:** Open the official page for each scam type, then draft the messages. Write fresh text. Scam links use reserved `.example` hosts, or lookalikes confirmed not to resolve. Legitimate rows may use real official domains. Median word count per topic differs by no more than 25% between labels.
- [ ] **Step 5:** Run pytest: PASS. Commit `draft Canadian scam and legitimate messages`.
- [ ] **Step 6: STOP for Lionael's review.** Apply edits, rerun the checks and commit. Task 4 waits for this, because its held-out test is used only once. Tasks 5 and 6 can continue with test data.

### Task 4: Train, compare and export

**Files:** Create `training/scamcheck/split.py`, `metrics.py`, `train.py`, `export.py`; generate `src/data/model.json`, `src/data/results.json`, `shared/score-cases.json`. Test `training/tests/test_split.py`, `test_metrics.py`, `test_export.py`.

**Interfaces — Consumes:** both loaders, `tokenize`, `ngrams`. **Produces:**
- `split(df, seed=550) -> tuple[pd.DataFrame, pd.DataFrame]` (80/20)
- `choose_cutoffs(scores, labels) -> tuple[float, float]` (low, high)
- `rates(scores, labels, cutoff) -> dict` with `precision, recall, fpr`, each as `{value, low, high, n}` using 95% Wilson ranges
- `pick_model(lr_recall: float, nb_recall: float) -> Literal["lr", "nb"]`
- `model.json`: `{ kind: "lr"|"nb", normalize: boolean, bias: number, low: number, high: number, features: Record<string, [weight: number, idf: number]> }`; for Naive Bayes, `normalize` is false and `idf` is 1
- Score: `sigmoid(bias + Σ count × idf × weight / norm)`, where `norm` is the L2 length of `count × idf` when `normalize` is true, otherwise 1
- `score-cases.json`: 50 drafted messages as `{ text, score }`

- [ ] **Step 1: Failing tests**

```python
def test_families_stay_together():
    train, test = split(df)
    assert set(train.family).isdisjoint(test.family)

def test_cutoffs():
    low, high = choose_cutoffs(scores, labels)
    assert (scores[labels == 0] >= high).mean() <= 0.05
    assert (scores[labels == 1] < low).mean() <= 0.05
    assert low <= high

def test_close_models_prefer_lr():
    assert pick_model(0.90, 0.92) == "lr"
    assert pick_model(0.90, 0.93) == "nb"

def test_export_matches_sklearn():
    assert abs(score_from_json(model, text) - pipeline_score) < 1e-9
```

- [ ] **Step 2:** Run pytest. Expected: FAIL.
- [ ] **Step 3:** Implement. Split by family, stratified by label and source. Use 5-fold grouped cross-validation on the training part. Search Canadian row weight {1, 5, 10, 20}, logistic `C` {0.3, 1, 3, 10}, Naive Bayes `alpha` {0.1, 0.5, 1}, `min_df=2`, at most 8,000 features. Select by Canadian scam recall at the 5% limit, using out-of-fold scores. Set the cut-offs from those same scores, then refit on the whole training part.
- [ ] **Step 4:** Include the simple rule for comparison: flag a message with a link or phone number plus any of `urgent, verify, suspended, refund, claim, prize, winner, free, fee`.
- [ ] **Step 5:** Run pytest: PASS. Commit code before touching the held-out set: `add training, model selection and export`.
- [ ] **Step 6:** Run `python -m scamcheck.train` once. It writes results for both models and the simple rule, separately for `uci` and `canadian`, plus counts per topic, band counts and the missed drafted scams. Do not tune afterwards. If something is broken and must be rerun, record why in the model card.
- [ ] **Step 7:** Check that gzip size of `model.json` is under 300 KB. Commit `train and export the first model`.

### Task 5: Browser scoring

**Files:** Create `src/lib/score.ts`. Test `tests/score.test.ts`.

**Interfaces — Consumes:** `Token`, `cleanText`, `tokenize`, `ngrams`, `model.json`. **Produces:**

```ts
type Band = "high" | "unclear" | "low" | "not-enough";
type Highlight = { start: number; end: number; strength: number }; // strength 0–1
type Result = { clean: string; band: Band; score: number | null; raw: number; highlights: Highlight[]; topWords: string[] };
function scoreMessage(text: string, model: Model): Result;
```

- [ ] **Step 1: Failing tests** with a tiny hand-made model: the raw score equals a hand-calculated value; exactly `high` gives band `high`; exactly `low` gives `unclear`; 3 recognised words gives `not-enough` with `score: null`, and 4 gives a score; markers do not count as recognised words; a word pair highlights both words; only positive contributions are highlighted; overlapping highlights merge; `topWords` has at most 5 entries. Add a parity test, once Task 4 is done: every entry in `score-cases.json` matches within `1e-6`.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement. `score` is `Math.round(raw * 100)`, and bands use `raw`.
- [ ] **Step 4:** Run `npm test`: PASS. Commit `score messages in the browser`.

### Task 6: Warning signs

**Files:** Create `src/lib/warnings.ts`. Test `tests/warnings.test.ts`.

**Interfaces — Produces:** `type Warning = { id: WarningId; title: string; reason: string }`; `findWarnings(clean: string): Warning[]`, in the spec's order, each at most once. IDs: `gift-card-crypto`, `lookalike-link`, `short-link`, `threat`, `asks-secret`, `deposit-before-viewing`, `pay-for-job`, `moves-chat`.

- [ ] **Step 1: Failing tests**, one pair per sign:

| ID | Triggers | Does not trigger |
|---|---|---|
| `gift-card-crypto` | "Pay the balance with Apple gift cards" | "Your gift card order has shipped" |
| `lookalike-link` | "CRA: http://canada.ca.refund-claim.com" | "CRA: https://www.canada.ca/en/revenue-agency.html" |
| `short-link` | "Track it: bit.ly/3xYz" | "Track it: canadapost.ca/track" |
| `threat` | "A warrant will be issued for your arrest" | "Police made an arrest downtown" |
| `asks-secret` | "Reply with your SIN and password" | "Never share your password with anyone" |
| `deposit-before-viewing` | "I'm abroad, send the deposit and I'll mail the keys" | "Deposit is due when you sign, after the viewing" |
| `pay-for-job` | "Deposit the cheque and send back the rest" | "Your pay is deposited every second Friday" |
| `moves-chat` | "Message our hiring manager on WhatsApp" | "Meet me at the library" |

Also: a message with both `canada.ca` and `canada.ca.refund-claim.com` gives exactly one `lookalike-link`; a plain chat message gives an empty list.

- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement. For lookalikes, compare the link's actual host with an allowlist for each named organisation: CRA and IRCC, Canada Post, Interac and the five largest banks. Trigger when the message or host names one but the host is not that organisation's domain or a subdomain of it. Confirm each official domain by opening it.
- [ ] **Step 4:** Run `npm test`: PASS. Run over `data/canadian.csv` and record how often signs appear on legitimate rows in the model card. Commit `add warning signs`.

### Task 7: Checker page

**Files:** Create `src/pages/index.astro`, `src/layouts/Base.astro`, `src/lib/checker.ts`, `src/styles/global.css`, `playwright.config.ts`. Test `e2e/checker.spec.ts`.

**Interfaces — Consumes:** `scoreMessage`, `findWarnings`. **Produces:** `mountChecker(root: HTMLElement): void`.

- [ ] **Step 1: Failing Playwright tests:** the CRA example shows a result, highlights and next steps; a pasted `<img src=x onerror="window.hit=1">` appears as text and `window.hit` stays undefined; 50,000 characters finish within 1 second; editing the message hides the old result; empty input asks for a message; `not-enough` shows no number; the address never changes; everything works by keyboard at 375 px wide with no sideways scrolling.
- [ ] **Step 2:** Run `npx playwright test`. Expected: FAIL.
- [ ] **Step 3:** Choose the visual direction using the frontend-design skill, then build the layout in the spec. Create highlights with text nodes and `<mark>`, underlined as well as coloured. Announce results to screen readers. Keep the button disabled until the script loads, with a "refresh the page" note if it doesn't.

Exact copy:
- Privacy: "Your message stays on this device."
- Low: "Low score. This doesn't prove the message is genuine. If it asks for money or information, check with the sender another way."
- Low with a sign: "The score is low, but this message has warning signs. Check with the sender another way."
- Unclear: "The score can't settle this one. Check with the sender another way before you act."
- Not enough: "Not enough to judge. Paste the whole message, in English if you can."
- Footer: "ScamCheck Canada is an independent student project. It is not a government service."

Next steps use the channels in the spec. High and any warning sign show all steps; other results show how to verify first, then how to report.

- [ ] **Step 4:** Run Playwright: PASS. Check screenshots on phone and desktop. Commit `add the checker page`.

### Task 8: How it works page and README

**Files:** Create `src/pages/how-it-works.astro`, `README.md`, `LICENSE` (MIT for code; dataset credit kept separate). Test `e2e/how-it-works.spec.ts`.

**Interfaces — Consumes:** `results.json`, whose optional `real` section comes from Task 11.

- [ ] **Step 1: Failing tests:** the page shows separate public and Canadian tables for both models and the simple rule; values equal `results.json`; it credits Almeida and Hidalgo with the DOI `10.24432/C5CC84` and CC BY 4.0; without `real`, it says "Not yet tested on real messages".
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Write the model card from the spec's list. Numbers are read from `results.json`, never typed in. State plainly that Canadian examples were drafted with AI help, that their scores may flatter the model, and whether the simple rule did as well. List actual misses.
- [ ] **Step 4:** Run: PASS. Commit `publish the model card and README`.

### Task 9: Privacy checks and continuous testing

**Files:** Create `vercel.json`, `.github/workflows/ci.yml`, `e2e/privacy.spec.ts`, `tests/repo.test.ts`.

- [ ] **Step 1: Failing tests:** after page load, checking a message makes zero requests; cookies, `localStorage` and `sessionStorage` stay empty; no Git-tracked path starts with `private/` or `data/raw/`; compressed `model.json` is under 300 KB; built pages contain no result copy calling a message "safe".
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Preview and Vercel both send this policy, so tests exercise the real one: `default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'`. Also send `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer`. Build scripts and styles as separate files so the policy needs no exceptions.
- [ ] **Step 4:** CI runs pytest, type checks, Vitest, build and Playwright on pushes and pull requests. It does not retrain.
- [ ] **Step 5:** All pass locally and on GitHub. Commit `enforce the privacy policy and add CI`.

### Task 10: Go live on Vercel

- [ ] **Step 1:** Recheck every official link and phone number, including whether the Anti-Fraud Centre's phone line is working.
- [ ] **Step 2:** Create the Vercel project `scamcheck-canada`, connect the GitHub repo and deploy `main`.
- [ ] **Step 3:** Set the live address in `astro.config.mjs`, the README and the GitHub repo page. Commit `add the live address` and redeploy.
- [ ] **Step 4:** Run Playwright against the live address: PASS. Confirm the security policy header with `curl -I`.
- [ ] **Step 5:** Try one scam and one legitimate example on the live phone layout.

### Task 11: Real-message test, when Lionael's messages are ready

**Files:** Create `training/scamcheck/real_test.py`. Modify `src/data/results.json`. Test `training/tests/test_real_test.py`.

**Interfaces — Consumes:** `model.json`, `rates`. **Produces:** `summarise(rows: pd.DataFrame, model: dict) -> dict`. Input is `private/real-messages.csv` with columns `text,label`.

- [ ] **Step 1: Failing tests:** output holds only counts, rates and ranges, with no message text; fewer than 10 of either label gives counts and no rates; errors name a row number, never its text.
- [ ] **Step 2:** Run pytest: FAIL. Implement, then PASS. Commit `add the real-message test`. This part can be done before launch.
- [ ] **Step 3: When the file exists:** Lionael confirms personal details are removed. Run once, without changing the model or cut-offs.
- [ ] **Step 4:** Rebuild and check that the page shows the results. Commit `publish real-message results` and confirm the live site updates.
