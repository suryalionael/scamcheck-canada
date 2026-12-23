# ScamCheck Canada

**Live: https://scamcheck-canada.vercel.app**

Paste a suspicious text or email and get a scam-risk score, with the words behind it marked. It's for
students and newcomers to Canada, who are often targeted by fake CRA messages, job offers and rental deposits.

Everything runs in your browser. Messages are never sent anywhere.

- [How it works and how well it does](https://scamcheck-canada.vercel.app/how-it-works), including the scams it misses
- [Design](docs/superpowers/specs/2026-12-23-scamcheck-canada-design.md) and [build plan](docs/superpowers/plans/2026-12-23-scamcheck-canada.md)
- [Where the data comes from](data/README.md)

## How it fits together

1. `training/` compares logistic regression and Naive Bayes in Python, then exports the better one to `src/data/model.json`.
2. `src/lib/score.ts` repeats the same sums in the browser. Tests check that both give the same score.
3. `src/lib/warnings.ts` looks for eight warning signs, which never change the score.
4. `vercel.json` sets a policy that blocks the page from connecting to other websites in the background.

## Run it

You need Node 22.22 or later. Training also needs [uv](https://docs.astral.sh/uv/).

```bash
npm install
npm run dev
```

```bash
npm test                                            # scoring, warning signs, repo checks
npx playwright install chromium && npm run test:e2e # pages, privacy, accessibility
uv run --project training pytest training/tests     # data and training
```

Retraining replaces the model and the published results:

```bash
uv run --project training python -m scamcheck.train
uv run --project training python -m scamcheck.overlap
```

## Testing on real messages

Put messages in `private/real-messages.csv`, which Git ignores, with the columns `text` and `label`
(1 for a scam, 0 for legitimate). Remove personal details first. Then run this once:

```bash
uv run --project training python -m scamcheck.real_test
```

Only totals and rates are saved to the site.

## Licence

Code is under the [MIT licence](LICENSE). The SMS Spam Collection (Almeida & Hidalgo, 2011,
[10.24432/C5CC84](https://doi.org/10.24432/C5CC84)) is under CC BY 4.0. Its words shaped the trained model.

This is an independent student project, not a government service.
