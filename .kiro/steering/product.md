---
inclusion: always
---

# Product: Ancestors' Warning

Ancestors' Warning helps families recover their health history from elders' memories and old death certificates, translate archaic causes of death into modern terms, rebuild the family tree from the parents' names on each certificate, and turn it into "questions to ask your doctor" — each backed by a cited clinical guideline.

- Kiroween 2026 entry, category **Resurrection**: we resurrect the family record page and the dead medical vocabulary of old death certificates.
- Primary user: an adult who wants to know "what runs in my family?"; secondary: genealogists holding scans of ancestors' certificates.
- Tone: warm, respectful, a little gothic (it is Kiroween) — but these are real people's dead relatives. Never mock a death or a disease.

The full brief (problem evidence, scope, rules, data model, demo, eval plan) is here and is the source of truth:

#[[file:kickoff/project-brief.md]]

## Non-negotiables (details in medical-safety.md and privacy.md)

1. No large language model ever reads, transcribes, or fills in text from a document. Text comes from OCR (PaddleOCR, running in the user's browser) and from the user only.
2. Unknown archaic terms are shown as "Unknown term — please check". Never guessed.
3. No diagnosis, no risk percentages. Output only questions for a doctor, each with a citation.
4. Nothing leaves the user's browser — not the family data, not the certificate images. There is no server.
5. Demo/test data is public-domain or clearly labelled fictional.

## Ease

Step 12 (`.kiro/specs/ease/`). One principle: **complexity belongs to the system, never to the person.** Eight rules, for every screen:

1. **The system decides what it can.** Ask one question where it used to ask three: *Who are they?* (a word, and the sex follows); *Living* or *Has died* only when the years do not say; a certificate's person is connected with a word the system knows can be saved. Never offer what cannot be saved.
2. **Every change can be undone.** After each change the status line reads `Saved in this browser` with `Undo` (then `Redo`). Only what undo cannot help gets a confirmation: delete everything, start over after a damaged record, open a backup over someone real.
3. **Never lose what was typed or changed.** Every change is an operation on the latest record (one ledger), never a snapshot from when a form opened. A saved or cancelled form never comes back; half-filled forms survive a change of page; leaving with unsaved work asks the browser's own question.
4. **Back works.** Every view has an address; Back, Forward and reload stay in the app and restore the scroll position.
5. **Nothing interrupts.** Reading a certificate goes on while the person uses other pages and can be cancelled. No red while typing. A page that fails shows its own message and the rest keeps working.
6. **What is no use now is not there.** The nav follows the real flow and shows counts; empty pages have no useless buttons; there is no "Draw a box" where nothing needs checking.
7. **Often used is easy; what loses something is hard to hit.** The common actions are in front; `Delete` and `Remove` sit at the end of their edit forms, away from the rest.
8. **The same thing is the same everywhere.** Destructive dialogs offer `Keep` and the named action; every way back names its place; what is on a certificate is "details", never "answers"; an illness looks the same on cards, in the tree and on the register.

Health content does not change in this step: rules, citations, medical wording, the glossary and the six word-for-word sentences stay exactly as they are.
