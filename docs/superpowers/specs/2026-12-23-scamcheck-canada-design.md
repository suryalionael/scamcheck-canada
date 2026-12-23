# ScamCheck Canada: design

Status: approved 2026-12-23. Items marked **(my call)** were proposed by Claude and can be changed.

## Intent

A free page where anyone pastes a suspicious text or email and gets a scam-risk score, the words that drove it, and what to do next. It is for students and newcomers to Canada, who are targeted by fake CRA messages, fake job offers and rental deposit scams. It also extends FraudLens into text as a portfolio project.

## Goals

- Score a pasted message entirely in the browser, at no running cost.
- Show which words raised the score, taken from the model itself.
- Point people to official reporting channels.
- Publish honest results, including where the model fails.
- Public GitHub repo with gradual commits, live on Vercel.

## Non-goals (first version)

- French or other languages, live calls, screenshots, browser extensions, accounts.
- Collecting messages from visitors, even to improve the model.

## What would make this a failure

- Telling someone a scam is safe. The page never uses the word "safe" as a result.
- Flagging most real CRA, bank, landlord or employer messages.
- Headline accuracy that comes only from the old public dataset or from invented examples.
- Looking like a government site. The page says it is independent.

## Approaches

| Option | Trade-off |
|---|---|
| 1. Word model only | Simplest; misses clues that are not about words |
| **2. Word model plus a separate warning list (chosen)** | A little more to build; clearer reasons for people |
| 3. Small language model in the browser | Large download, harder to explain, too few examples |

Option 2 was chosen. The warning list never changes the score, so published results describe the model alone.

## Data

| Set | Size | Used for |
|---|---|---|
| UCI SMS Spam Collection (CC BY 4.0, credited) | 5,574 | Training and testing |
| Drafted Canadian scams | about 150 | Training and testing |
| Drafted legitimate Canadian lookalikes | about 150 | Training and testing |
| Real messages collected by Lionael | 30–50 | Final test only |

- The public dataset is mostly old UK phone spam and casual Singapore student chats. The legitimate lookalikes stop the model learning that "CRA", "Interac" or "deposit" always means scam.
- Drafted topics: CRA and government, jobs, rentals, banks and Interac, parcel delivery, immigration and tuition. Each topic has both scams and legitimate messages, with similar lengths and tone.
- Claude drafts, Lionael reviews. Each scam row records the official page describing that scam type. Messages are written fresh, not copied. They use invented names and non-working links and phone numbers.
- Each row has a family ID. A family is one scenario and its rewordings, with at most 5 rows **(my call)**.
- Exact and near-exact duplicates in the public dataset are removed before splitting.

### Real messages

- Lionael removes names, addresses, account numbers and other personal details before adding them.
- They live in a `private/` folder that Git ignores. Only overall counts and rates are published.
- They are scored once, after the model and cut-offs are fixed. They never influence training.
- With this few messages, results are shown with a 95% range. With fewer than 10 of either kind, no rate is published **(my call)**.
- Until they exist, the site says "Not yet tested on real messages".

## Model

- Compare TF-IDF with logistic regression against word counts with Naive Bayes. Both use single words and word pairs.
- Web addresses, phone numbers and amounts become general markers, so the model does not memorise specific ones.
- 20% of the data is held out and used once at the end. Families never straddle the split. All choices use 5-fold cross-validation on the rest.
- Canadian examples count for more in training, so the larger public dataset does not drown them out. The weight is chosen in cross-validation.
- **Which goes live:** the model that catches more Canadian scams while flagging at most 5% of legitimate Canadian messages. If they are within 2 points, logistic regression goes live **(my call)**.
- Report precision, recall and false-positive rate for both models, separately for the public dataset, drafted Canadian messages and real messages.
- If a simple keyword rule does as well, the model card says so, as FraudLens did.

### Results shown to people

- **High:** at or above the cut-off that meets the 5% false-alarm limit.
- **Low:** below the point where about 5% of Canadian scams would be missed. It never sits above the High cut-off.
- **Unclear:** everything between.
- **Not enough to judge:** fewer than 4 words the model recognises. This also catches most text in other languages **(my call)**.

The number is labelled a risk score, not a probability that the message is a scam.

## Warning signs

A separate list, each with a one-line reason:

1. Asks for gift cards or cryptocurrency
2. Link imitates a known organisation, such as a CRA link that is not on `canada.ca`
3. Shortened link that hides its destination
4. Threatens arrest, deportation or account closure
5. Asks for a SIN, password or one-time code
6. Asks for a rental deposit before a viewing
7. Job asks you to pay first, or to deposit a cheque and send money back
8. Moves the conversation to WhatsApp or Telegram

If the score is Low but a warning sign appears, the score stays the same and the page says: "The score is low, but this message has warning signs. Check with the sender another way."

## The site

```
ScamCheck Canada                         How it works
-----------------------------------------------------
Got a suspicious message?
[ Paste the text or email here                      ]
[                                                   ]
[ Check message ]   Try an example: CRA  Job  Rental
Your message stays on this device.

HIGH RISK                                    87 / 100
"Your [CRA refund] is ready. [Claim] [now] at ..."

Warning signs
 ! The link is not a real canada.ca address

What to do next
 1. Don't reply or open links
 2. Contact the organisation using a number you look up
 3. Report it: 7726 / Canadian Anti-Fraud Centre
 Already sent money or details? Call your bank first.
```

- Two pages: the checker, and "How it works", which holds the model card.
- Built with Astro and TypeScript, like Student Cost Map. The look is settled during the build **(my call)**.
- Works on phones and by keyboard. Highlights do not rely on colour alone.
- Pasted text is always displayed as plain text, never run as page code.

### Privacy

- The model ships inside the page's own code, so checking a message needs no network request.
- The site's security policy blocks outgoing data connections from the page.
- No analytics, cookies, saved history or message text in the address bar.
- The page is precise about this: Vercel can still see that someone visited, but not what they pasted.

### Official channels

Checked on 2026-12-23, and to be rechecked before launch:

- Canadian Anti-Fraud Centre: report at `reportcyberandfraud.canada.ca` or 1-888-495-8501.
- Forward scam texts to 7726.
- Local police if you have lost money or information.
- CRA guidance on verifying that a contact is real.

## Model card

Data sources and credit, how drafted examples were made, both models' results, the cut-offs, known limits and the scams it misses. Expected misses include friendly first messages with no request yet, scams inside images, very short texts, other languages and new scam types. Final wording uses misses actually seen in testing.

## Checks before launch

- The browser and Python give the same score, to 6 decimal places, on a shared set of messages.
- Every warning sign has examples that should and should not trigger it.
- A browser test confirms that checking a message makes no network request.
- Data checks cover missing fields, duplicate rows, families split across sets and private files in Git.
- Compressed model is under 300 KB **(my call)**.

## Delivery

- Public repo `suryalionael/scamcheck-canada`; Python for training, Astro for the site.
- Small commits in this order: design and plan, data, training and results, browser scoring, warning signs, pages, model card, deployment.
- Vercel deployment, then checks on the live address.
- Launch does not wait for the real messages. Their results are added when ready.

## Left to the builder

Exact file layout, text-cleaning rules, search ranges for training, visual styling and page copy within the rules above.
