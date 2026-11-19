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
