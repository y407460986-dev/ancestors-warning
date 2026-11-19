---
inclusion: always
---

# Medical safety rules

This app talks about real people's illnesses and deaths. It is **not** a medical device and must never act like one.

## Language
- Never write: "you have", "you will get", "you are at high risk", "diagnosis", "% chance", "guaranteed", "safe".
- Always frame outputs as **questions to ask a doctor**: "Ask your doctor whether…", "You may want to discuss… with a doctor or genetic counselor."
- Every recommendation shows: (1) the cited guideline, (2) which relatives triggered it, (3) a certainty level and why.
- Use plain words a 12-year-old can follow. Explain any medical term the first time it appears.
- A visible note on every results screen: "This is not medical advice. Bring these questions to a doctor."

## Rules and glossary
- Each rule lives in `src/core/rules/` with a `citation` object: `{ title, organization, year, url, quote_or_section }`. Thresholds must match the cited source; if unsure, say so in a code comment and ask the user to verify.
- Each glossary entry in `src/data/archaic-terms.json` has `source` (prefer public-domain historical medical dictionaries, e.g., Dunglison's *Medical Lexicon*, or reputable genealogy references) and a `heritability` class: `may_run_in_families` | `unclear` | `not_a_family_risk`.
- Infections and injuries (e.g., consumption/tuberculosis, typhoid, influenza, accident) are `not_a_family_risk` and produce reassurance (rule R0).
- Records from before about 1950 lower the certainty of any rule that uses them, and the UI says why ("old diagnoses were often imprecise").

## What the app must never do
- Guess an unknown term, or let an AI model "fill in" unreadable text.
- Give treatment, medication, or dosage advice.
- Suggest genetic determinism ("your family is doomed") or eugenic framing. Families are not defined by disease.
- Show a frightening result without the reassurance that many people with a family history never get the disease and that screening helps find problems early. (Never say "most" — for some inherited conditions that is not true.)
