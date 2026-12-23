# Data

## `canadian.csv`

300 made-up messages: 150 scams and 150 legitimate messages that look similar. They cover taxes,
jobs, rentals, banks, deliveries, and immigration and tuition.

- Drafted with AI help from official descriptions of common scams. The project owner accepted them for training without edits.
  They are not real messages, so results on them may look better than results in real life.
- `label` is 1 for a scam and 0 for a legitimate message.
- `family` groups messages about the same scenario, so they stay together when testing.
- `source_url` is the closest official page describing that type of scam.
- Names are invented. Phone numbers use the 555-01XX range reserved for fiction, and scam links use
  `.example` addresses that can't be registered. Some legitimate messages link to real organisations.

## Public dataset

`python -m scamcheck.public_data` downloads the SMS Spam Collection to `data/raw/`, which is not
committed. Almeida, T. & Hidalgo, J. (2011). UCI Machine Learning Repository.
https://doi.org/10.24432/C5CC84. Licensed under CC BY 4.0.
