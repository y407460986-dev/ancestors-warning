# Design Document: ease

## Overview

One principle: **complexity belongs to the system, never to the person.** The work is done in the contract's order G, P, R, D, B, N, H, S, C, W, M. The heart of it is small:

- **One ledger** (`createLedger`, R) in `App` holds the latest family record. Forms no longer build a new record from the snapshot they were opened with; they hand over a *change* `(family) => Result<Family>` and the ledger runs it on the latest record. The save is queued at once; only what is *shown* waits for the view transition (G1).
- **One pure module** `src/ui/flow/index.ts` (R) holds every decision the system now takes for the person: which relation words can be saved, the default word, living or died from the years, undo and redo, the address of each view, what is still to check, what an elder question opens.
- Everything else is the screens using it: one question for a relative, undo in the header, Back that works, nothing typed lost, nothing shown that cannot be used.

Health content does not change. Only the W keys of `src/content/` change (two of them reworded to keep the banned-phrase rule, see "Contract issues found").

## Architecture

```
main.tsx ── App ─┬─ ledger = createLedger(record)          (src/ui/flow, pure)
                 ├─ useFamilyRecord: load · persist(queue) · delete · startOver   (IndexedDB)
                 ├─ undo: UndoEntry | null ── afterCommit / pressUndo (flow)
                 ├─ address: hashOfView / viewOfHash / reachable (flow) + history.pushState / popstate
                 ├─ header: title · nav (navViews, counts, pill, reader mark) · status + Undo · lamp
                 └─ main: one ViewBoundary per view
                      ├─ My family (always mounted, hidden when not shown) + Your data (own boundary)
                      ├─ Family tree · Questions · Ask your elders · Record page · Letters (lazy, retried)
                      └─ Reader (mounted on first visit, then hidden) ── reports reading / ready
```

A change from any form goes: form → `onApply(change, message)` → `ledger.apply(change)` → on error: the error code back to the form, nothing else happens → on success: `persist(after)` (save queued now), `setUndo(afterCommit(before))`, then `runViewTransition(() => show(ledger.current()) …, kind)`.

A certificate is a record change: `onApplyRecord((record) => applyCertificate(record, plan))`, run on `ledger.current()` the same way. Whole-record replacements (open a backup, show or clear the example) go through `replaceRecord` with `kind: 'tab'`.

## Components and Interfaces

### The flow module (R, K2) — `src/ui/flow/index.ts`

Exactly the API of R. Imports only types and pure functions from `src/core/graph`, `src/core/record` and `src/core/insights`. No React, no DOM, no clock: `lifeFromYears` takes `nowYear`, `connectPerson` takes its three ids.

- `relationChoices` = `RELATION_WORDS` minus `mother` / `father` when `canAddParent(family, anchor, female/male)` is false. `canAddParent` mirrors `attachParent`'s placeholder rank (same sex, placeholder unknown, new parent unknown), so what is offered is exactly what `addRelative` can save.
- `connectPerson` sibling: the twin is the person's own fields (name, sex, living, years, place, placeholder) without conditions and sources, so `addRelative` checks the birth years against the anchor's parents; `mergePeople(…, personId, ids[0])` then keeps everything the person had.
- `stillToCheck` accepts `needsReview` and `confirmed` as a predicate, a `Set`, an array or a record of booleans (R does not fix the type).
- `createLedger` keeps one record in a closure. `apply` returns `{ ok: true, before, after }` or `{ ok: false, error }`.

### App and the store (G1, B1, B2, M2, M4)

- `use-family-record.ts`: `persist(next)` queues `storeRecord(next)` and sets the save state; `show(next)` sets the shown record; `deleteEverything` and `startOver` as before. The ledger is replaced when the stored record has loaded.
- `apply`, `applyRecord` and `replaceRecord` in `App` refuse to run while the record is loading or damaged.
- The status line keeps the old text for `--motion-delay` when a save starts, so a quick save never blanks it; then it shows "Saving…" or straight away "Saved in this browser" with `Undo` / `Redo` beside it (outside the live region).
- Ctrl/⌘+Z presses the button when the focus is not in a text field and no dialog is open.

### Views, boundaries and addresses (G3, N1, N3)

- `ViewBoundary` (class component) renders `ViewFailed` (`status.viewFailed`, `Reload` → `location.reload()`) when its view throws, including a rejected lazy chunk. Each lazy view is keyed by its name, so the next visit mounts a new boundary.
- `lazyView` makes a new `React.lazy` after a rejection, so the next mount imports the chunk again.
- My family is always mounted and only hidden; Your data sits in its own boundary under it.
- History state `{ view, scrollY, from?, ruleId? }`: nav and deeper pages push; before a push the current entry gets its scroll position; `popstate` shows the entry's view (`reachable`) with `pop` when leaving a deeper page, `push` when entering one, `tab` otherwise, and restores the scroll. The back buttons of deeper pages call `history.back()` when the app pushed the entry, else replace the entry. `history.scrollRestoration = 'manual'`.
- `beforeunload` asks when `hasUnsaved()` (a registry of open forms with input, a read that was not added, a save in progress).

### The house (P3–P6)

- `renderer.ts`: `mode` is `'pending' | 'webgl' | 'cpu'`. `getRenderer()` returns at once in `pending` and starts two frames later, then on idle. With `KHR_parallel_shader_compile` the shaders are compiled and linked without reading any status; a frame loop reads `COMPLETION_STATUS_KHR` and only then `LINK_STATUS`. `draw` returns false while pending; the stage draws nothing until the mode changes, then redraws everything.
- `stage.ts`: a hidden flame gets opacity `0.01`; `index.css` starts it at `0.01`, off screen.
- `scene.ts`: `watchersOf` skips `ruleId === 'R0'`.

### Screens (D, B, N, H, S, C)

- `AddRelativeForm`: a word group (`relationChoices`, `defaultRelation`), *of* only with more than one person, no sex question, `PersonFields` with the life choice.
- `PersonFields` + `person-form.ts`: `life: Life | null` (the person's own choice); the shown choice is `life ?? lifeFromYears(…) ?? defaultLife`; a missing choice is an error `lifeRequired`.
- `PersonCard`: illnesses as `conditionParts`, `Edit details` / `Add an illness`, `Edit` per illness, `Delete` / `Remove` at the end of the forms, `Connect to the family` for people not connected. Opens a panel on request (tree `editHere`, elders `writeAnswer`).
- `ConnectForm`: *They are the [word] of [person]* with `connectPerson`.
- Reader: `confirmed` keys, `Looks right`, the count as a button, the review folding the details, `Read another certificate` after adding, the last read behind `Back to the last certificate`, `Cancel` while reading, the reading state reported to the nav.
- `CertificateReview`: the word select (`wordsForSex`, nothing preselected, `Not sure yet` last), unread parents behind `Add the father` / `Add the mother`, D4 in `AddToFamily`.
- Small pieces in `src/ui/motion/`: `Chevron`, `Fade` (presence fade for leaving labels), `CrossFade` (two texts in one cell). `use-typing-pause.ts` for N5, `unsaved.ts` for N3, `focus-invalid.ts` for N5.

## Data Models

- `UndoEntry { record: FamilyRecord; kind: 'undo' | 'redo' }` (R).
- `AddressState { view: View; scrollY?: number; from?: NavView; ruleId?: string }` in `history.state` (no names, no health details: a rule id and ids only).
- `PersonFormState.life: Life | null` replaces the "Still living" checkbox.
- Reader: `confirmed: ReadonlySet<FieldKey>`, `previous: Snapshot | null` (image, lines, fields, confirmed, added).

## Correctness Properties

### Property 1: Everything offered can be saved; nothing that cannot be saved is offered (R, D1)
For every family, anchor and word: the word is in `relationChoices(family, anchor)` exactly when `addRelative` with `relationOf(word)` and a new person without years succeeds. `defaultRelation` is always one of the choices or `sister`.
**Validates: Requirements 6.3, 6.4, 6.5, 7.1**

### Property 2: Words follow the sex (R)
`wordsForSex(words, sex)` is a sub-list of `words` in the same order; for `unknown` it is `words`; every word in it has `relationOf(word).sex === sex`.
**Validates: Requirements 6.2, 6.6, 7.5**

### Property 3: Connecting keeps the person and never touches the input (R, S5)
For every family, person, anchor and word, `connectPerson` leaves its input deep-equal to a frozen copy; on success the person keeps every condition, source and field, the twin id is not in the result, and the person is the anchor's parent, child, or shares the anchor's parents.
**Validates: Requirements 6.7, 11.5**

### Property 4: Living or died is decided only from clear years (R, D2)
`lifeFromYears` is `'died'` for every trimmed 1–4 digit death year, `'died'` for a 1–4 digit birth year with `nowYear − birth > 110`, and `null` otherwise (110 exactly is `null`).
**Validates: Requirements 6.8, 7.3**

### Property 5: Undo then redo comes back (R, B1)
For records `a` and `b`: `pressUndo(afterCommit(a), b)` commits `a` and holds `b` as a redo; pressing that commits `b` and holds `a` as an undo again.
**Validates: Requirements 6.9, 8.1**

### Property 6: Addresses round-trip and only reachable views open (R, N1)
`viewOfHash(hashOfView(v)) === v` for every view; `reachable(v, true) === v`; `reachable(v, false)` is `v` for family and reader and `family` otherwise; every view in `navViews(h)` is reachable with `h`.
**Validates: Requirements 6.10, 6.11, 9.1, 9.2, 10.1**

### Property 7: What is still to check, and what comes next (R, B5, P6)
`stillToCheck` is the key-ordered intersection of "needs review" and "not confirmed"; `nextToCheck` returns `null` only for an empty `left`, otherwise a member of `left`, the first after `current` going round the keys.
**Validates: Requirements 6.12, 5.8, 8.8**

### Property 8: A saved change is always based on the latest record (G1)
For every sequence of changes handed to one ledger, the ledger's record equals folding the successful changes over the initial record in order; a failing change leaves the record identical (the same object); `before`/`after` of each success are the record just before and just after it.
**Validates: Requirements 1.1–1.5, 6.14**

### Property 9: Contained failures (G3)
`ViewBoundary` renders its children until one throws, and then only `ViewFailed`: the `viewFailed` text and a `Reload` button.
**Validates: Requirements 3.1, 3.2**

### Property 10: Nothing hidden in print shows in print (P2)
Every rule in `src/index.css` and `src/motion.css` that sets `display` on a class that also carries `print:hidden` in the markup is inside `@media screen`, or the class is hidden again in `@media print`.
**Validates: Requirements 5.1, 5.2**

### Property 11: Reassurance does not stare (P5)
`watchersOf(findings, null)` never contains a person who is only behind R0 findings; with highlighted ids it is exactly those ids.
**Validates: Requirement 5.7**

## Where the work moved from the person to the system

| What the person had to do before | What the system does now | Where |
|---|---|---|
| Pick a relation and a sex, and find out by an error that a third parent cannot be saved | Offers only the words that can be saved, preselects the next missing one, takes the sex from the word | `src/ui/flow/index.ts:60` (`relationChoices`), `:69` (`defaultRelation`); `src/ui/AddRelativeForm.tsx:112` |
| Tick "Still living" (or be recorded as dead by forgetting it) | Decides from the years when it can; brothers, sisters and children of someone living start as Living; asks only otherwise | `src/ui/flow/index.ts:118` (`lifeFromYears`); `src/ui/AddRelativeForm.tsx:120`; `src/ui/person-form.ts:71` |
| Redo a change lost to a second form that saved an older snapshot | Every change runs on the latest record in one ledger | `src/ui/flow/index.ts:239` (`createLedger`); `src/App.tsx:256` (`apply`) |
| Confirm every delete, or retype what was deleted | Undo / Redo for every change, Ctrl/⌘+Z | `src/App.tsx:308` (`pressUndoNow`) |
| Lose the page with Back, lose half-typed forms | Addresses, history entries, scroll restored; My family stays mounted; the browser asks before leaving with unsaved work | `src/App.tsx:494` (`popstate`), `:344` (`beforeunload`) |
| Go to My family to start before adding a certificate | Asks the name in place, then opens the review | `src/ui/AddToFamily.tsx:126`; `src/App.tsx:299` (`startWithMe`) |
| Guess how the certificate's person relates, from every relation | Only words for the sex that was read and that can be saved; nothing preselected; "Not sure yet" last | `src/ui/ReviewParts.tsx:57` |
| Answer "Don't add" for a father or mother that was not read | That part is hidden behind "Add the father / mother" | `src/ui/ReviewParts.tsx:164` |
| Retype a detail that was already right | `Looks right`, then the next detail to check is selected | `src/ui/CertificateReader.tsx:320`; `src/ui/flow/index.ts:202` (`nextToCheck`) |
| Wait on the reader page for a minute | Reading goes on in the background, can be cancelled, the nav says when it is ready | `src/ui/CertificateReader.tsx:248` (`cancelRead`); `src/App.tsx:666` (nav marks) |
| Remember to go back to the answers before saving older ones | The details fold away while the review is open | `src/ui/CertificateReader.tsx:441` |
| Find where to write an elder's answer | `Write down the answer` opens that form on My family | `src/ui/flow/index.ts:219` (`elderAction`); `src/ui/ElderQuestionsView.tsx:16` |
| Delete and re-add someone not connected | `Connect to the family` | `src/ui/ConnectForm.tsx:49` (`connectPerson`, `src/ui/flow/index.ts:90`) |
| Find the person's card again to edit them from the tree | `Edit {name}` in the tree's details | `src/ui/PersonDetails.tsx:29` |
| See "Unknown term" flash red while typing | Waits 800 ms or until the field is left, and 3 letters | `src/ui/use-typing-pause.ts:32` |
| Get a white page when a file failed to load | Only that view shows its message; the next visit tries again | `src/ui/ViewBoundary.tsx:33`; `src/ui/lazy-view.tsx:55` |
| Read the permission reminder on every card | Once, in the illness form of a living relative | `src/ui/ConditionForm.tsx:115` |
| Confirm opening a backup over an empty record | Asks only over someone real | `src/ui/DataPanel.tsx:22` |
| Look for the tree's scroll hint when nothing scrolls | Shown only when the tree is wider than its window | `src/ui/FamilyTreeView.tsx:141` |
| Read an illness differently on cards, tree and register | One summary everywhere | `src/ui/IllnessSummary.tsx:9` |
| Print the header on every page (P2), wait for the first paint (P3), see a stutter on the first candle move (P4), be stared at for an infection (P5) | Fixed in the house | `src/index.css:371`, `:440`; `src/ui/haunt/renderer.ts:132`, `:404`; `src/ui/haunt/scene.ts:67` |

## Contract issues found

1. **W `errors['file-check-failed']` contains "safely".** medical-safety.md forbids "safe", and the Step 05 copy test checks it as a lower-case substring ("so 'safely' fails too"). Kept the rule; the text is *A reading tool did not arrive intact, so it was not used. Please try again.*
2. **W `status.viewFailed` contains "safe"** (*Your family record is safe.*). Same rule; the text is *This page could not be opened. Your family record has not changed.* (true: a view that fails never changes the record).
3. **M5's new token vs Step 10's exact token set.** Step 10's test (and rule) fixes exactly twenty tokens in the top-level `:root` and exactly six reduced-motion values. `--motion-press-scale-large: 0.99` is defined in `:root` inside `@media (prefers-reduced-motion: no-preference)` and used as `var(--motion-press-scale-large, 1)`, so it is `0.99` with motion and `1` under reduced motion while the Step 10 rules still hold. `tokens.ts` is unchanged for the same reason.
4. **"Ways back: `Back to Family tree`, `Back to Questions for your doctor`" names no keys** except `tree.backToQuestions`. Read as part of W: `familyTreeCopy.record.back` → `Back to Family tree`, `familyInsightsCopy.letters.back` → `Back to Questions for your doctor`; the record page opened from Questions uses `tree.backToQuestions`.
5. **C says "Details, never answers", K3 says nothing else in `src/content/` changes.** `certificateReaderCopy.fields.rereadFailed` ("…or type the answer.") is not a W key, so it stays (K3 is the explicit rule).
6. **G3 names `copy.viewFailed`, W puts it in `status`.** Used `familyRecordCopy.status.viewFailed` / `status.reload` as W says.
7. **`letters.copied` was a function with a sentence;** W makes it the button text `Copied`, so it is now a string.
8. **`people.deletedLinks(name, list)`**: `list` is taken as an array of names (joined "A, B and C") or a ready string.
9. **`connectPerson` for a sibling when person and anchor are the same** would "succeed" by R's recipe (and only add placeholder parents). It fails with `self-link`, like the parent and child cases do through `attachParent`.
10. **`stillToCheck` / `nextToCheck` types are not fixed.** `needsReview` and `confirmed` may each be a predicate, a `Set`, an array or a record; going round in `nextToCheck` ends at `current` itself, so a non-empty `left` never gives `null` ("null when none is left").
11. **`viewOfHash`** reads exact hashes with `#`; `#finding-` followed by anything is `questions`.
12. **`lifeFromYears`**: the birth year is read like the death year (1–4 digits, trimmed); "more than 110 years" is strict.
13. **Clearing the example "at once, with Undo"** cannot be Delete everything (which deletes the database and offers no undo). It replaces the record with an empty one, saved in this browser, with Undo.
14. **"The data panel keeps working" (G3) while it lives "at the bottom of My family" (H2).** It has its own boundary under the My family view, so a failing view never takes away saving a backup.
15. **N4 "Back to the details" closes the review**: otherwise the review, which took the details when it opened, could save older details than those on screen.
16. **M5 "person cards 0.99"**: a person card is not a button. It presses to 0.99 only when the press is on the card itself, not on a control inside it (`:has(…:active)`), so a button inside never scales twice.
17. **Saving while the stored record is loading or damaged** would overwrite it without the B2 confirmation ("start over after a damaged record"). The ledger refuses changes then; the reader's add button says the record could not be read (`broken.heading`).
18. **D2 for the father and mother on a certificate.** They are person forms, so they get the choice. A parent is older than the deceased, so `lifeFromYears(<the deceased's birth year>, '', now)` decides it when it can (a 1912 certificate: Has died); otherwise the person chooses.
19. **N2 `Cancel` during the download or start of the reading tools** stops only this read: the tools keep loading for the next read. During a read, `cancel()` stops the reading worker (engine.ts), and the next read starts a new one.
20. **H1 changes the nav order** of Step 07 (family, tree, reader, …) to `navViews`.
21. **S5 *of [person]*** offers everyone except the person being connected.
22. **N1 back buttons** use `history.back()` only for an entry the app pushed; an address opened directly (a new tab) replaces its entry instead, so Back never leaves the site from inside the app.
23. **D1 sex** is not asked in "Add a relative"; the edit form keeps the sex choice so a mistake can be corrected, and the start form keeps it as optional.
24. **D3 sex in the review** comes from the certificate's Sex detail (checked above), else from the word; the review does not ask it again.
25. **P3 "start the renderer after the first paint" was not enough on this machine.** Measured (Verification): `getContext('webgl')` costs 7–14 ms on a quiet page, but 97 ms (`CreateViewCommandBuffer`) plus 61 ms for the first `getExtension` (`GetRequestableExtensionsCHROMIUM`) when it runs while the first frames are rastered, because it waits for the GPU process. The renderer therefore starts after the `load` event, the first contentful paint and the fonts, once three frames in a row took at most 34 ms (at most 3 s), in an idle callback; and creating the context and starting the program are two separate idle tasks. The pictures stay dark at their final size until then, as the contract allows.
26. **G3 retry, found in the browser.** Making a new `React.lazy` in the rejection handler made a view whose chunk returned 404 import it about 150 times and stay on "Opening…": a component that suspends on its first mount never commits, so React runs its `useState` initializer again on each retry and got the new lazy every time. The new lazy is now made only when the view's boundary has caught the error (`retry`, called from `onError`), so the message shows and the next visit tries again (2 requests: the idle prefetch and the visit).

## Decisions

1. **Forms close after a save** (as before) and reopen as a new form; "Add a relative" then preselects the next missing word. Fewer states than a form that stays open, and the toggle keeps the focus.
2. **Undo holds one step.** R's `UndoEntry` is one record; the header offers Undo after a change and Redo after an undo, until the next change. Delete everything and Start over drop it, so no deleted record stays in memory behind a button.
3. **History state carries no names or health details**: the view, the scroll position, where a deeper page came from, and a rule id for "Show these relatives" (the highlight is rebuilt from the current family).
4. **The reader keeps one previous read**, so `Back to the last certificate` and `Cancel` never lose a finished read; older reads are released (their image URLs revoked).
5. **No new dependency.** Everything uses React, the existing motion pieces and the browser.

## Testing Strategy

- `src/ui/flow/flow.test.ts` (examples for every R function) and `flow.property.test.ts` (Properties 1–8) with fast-check, on families built with the core functions.
- `src/ui/ledger-latest.test.ts`: two "forms" opened on the same record, saved one after the other; the second change sees the first (G1, Property 8).
- `src/ui/view-boundary.test.ts`: markup of `ViewFailed` and of a boundary after an error (Property 9); `lazyView` retries after a rejection.
- `src/ui/print-css.test.ts`: Property 10 over the real markup and CSS.
- `src/ui/ease-sources.test.ts`: static checks of G–C, P and M in the sources (ledger in App, `beforeunload`, `popstate`, the R0 skip, the renderer's parallel compile, the flame's `0.01`, the token, the glow).
- Updated copy tests for every W key; `scene.test.ts` gains the R0 case.
- In a real browser (headless Chrome on this machine, the live site's headers): P2, P3, P4 and the Step 11 frame checks, written below.

## Error Handling

- A change that fails returns its `GraphError`; the form shows `copy.errorFor(code)`; nothing is saved.
- A view that throws shows `ViewFailed`; the rest keeps working.
- A WebGL program that fails to link logs the shader logs and falls back to the CPU renderer, as before.
- A read that is cancelled is ignored; a failing read shows the error with `Try again`, as before.

## Verification

2026-11-27, Beijing. Work done in the order G, P, R, D, B, N, H, S, C, W, M; the spec was written before the code.

### Commands (K7)

| Command | Result |
|---|---|
| `npm run typecheck` | exit 0 |
| `npm test -- --run` | 80 files, **1108 passed**, 1 skipped (Step 11: 76 files, 1063) |
| `npm run build` | exit 0, no 500 kB warning; `index` 386.8 kB (Step 11: 401.2 kB), CSS 46.7 kB |
| `npm run validate:glossary` | 135 entries, no problems |
| `npm run check:copy` | 36 tests pass |
| `npm run check:repo` | 8 of 8 checks passed |

### In a real browser (P2, P3, P4 and the Step 11 frame results)

Headless Chrome (`--headless=new`, ANGLE on Direct3D 11) on this machine's Intel HD Graphics 5500, against `vite preview` of the production build (it sends `vercel.json`'s headers, including COOP/COEP and the CSP), each run in a fresh profile, driven over the DevTools protocol by scripts kept outside the repo (`C:\Users\Administrator\ease-measure\`). Only the fictional example family, a generated fictional family of 40 and the public-domain Kane sample were used.

| Check | Result |
|---|---|
| **P2** print media, every view (tree, My family, reader, Questions, elders, Family Record Page, letters) | **0** of the 2–7 `print:hidden` elements per view displayed (Step 11: the header printed on every page) |
| **P3** long tasks on a first visit, 8 traced runs after the final change | longest **98 ms**; the only tasks over 50 ms are the main bundle's module evaluation (82–98 ms, the same as in Step 10) and layout of the first view (50–66 ms). In 16 runs since that change, one run had one 112 ms task with no attributed work in it |
| **P3** the renderer start | one idle task of 51 ms at about 1.05 s, before the fix 165 ms (`CreateViewCommandBuffer` 97 ms + first `getExtension` 61 ms), Step 11 395–450 ms |
| **P3** first paint | `firstPaint` 41–190 ms; first contentful paint **741–923 ms** (Step 10: 0.80–0.88 s, so within 150 ms of it; Step 11: 1.30–1.47 s) |
| **P3** background compile | `KHR_parallel_shader_compile` available; compile and link calls 0.3–0.9 ms, program ready after **8–12 frames**, `LINK_STATUS` read only then |
| **P4** first candle move, header | longest frame **17.3 ms** at 1280 px, **18.1 ms** at 375 px, 0 over 33 ms (Step 11: 100–117 ms); the hidden flame's opacity is 0.01 |
| Header, candle moving (Step 11) | p95 **17.0 ms** (1280), **16.8 ms** (375); longest 17.8–18.2 ms |
| Tree, candle moving (Step 11) | p95 **17.0 ms** at both widths; longest 18.7–18.8 ms |
| At rest (Step 11) | header with the cloth 20 draws a second; tree with the header scrolled away **0 draws** in 3 s |
| P1 (Step 11): renaming one of 40 people, 10 times | longest frame **50–101 ms**, 1–6 frames over 33 ms per rename (Step 11: 34–100 ms, 1–3) |

### The hand flow, scripted (Acceptance 2)

`flow-smoke.mjs` at 1280 and 375 px, **28 of 28** each: first visit (nav: My family, Read a certificate) → name → mother (preselected), father (preselected), sister (starts Living) → nobody recorded as dead → mother and father no longer offered → reopening the form at once is empty → Undo, Redo → nav order family, reader, tree, questions, elders (`Ask your elders 2`) → Back twice stays on the site → Forward, reload stays on the tree and keeps the record → a 404 for the elders' chunk shows `viewFailed` while the nav and My family work → two quick saves from two open forms keep both → a half-filled form survives a change of page → Delete everything asks, with `Keep` → no sideways scroll.

`reader-kane.mjs`, **18 of 18**: the Kane sample button shows only its title → reading says you can go on, with Cancel → on My family the reader's nav button has the working mark; after 66 s the dot and "The certificate is ready to check." → `Looks right` on 9 details to check (8 buttons, one detail empty) confirms one and selects the next (Sex) → Add to my family without a "me" asks the name in place → the review folds the details with "Back to the details"; the word list for the female sex read is mother, sister, daughter, nothing preselected, "Not sure yet" last → saved as the mother, the tree opens with her (OCR: "Koargane Buske", born 1832, died 1912) and the two parents read from the certificate → Undo takes all three out, Redo brings them back → the reader's main button is "Read another certificate".

`g3-404.mjs`: the refused chunk is requested twice (prefetch, visit), the view shows its message, the tree still opens, and the next visit with the chunk served again shows "Questions to ask your older relatives".

### Not checked here

Claude's built-in browser, a real phone's touch drawing (N6 is checked only in the sources), and reduced motion, no WebGL, daylight and `prefers-contrast: more` (unchanged code paths from Step 11, apart from the renderer's later start, which keeps the CPU fallback).

## Step 12b

The fixes of `kickoff/acceptance/12b-ease-fixes.md`, in the order R1–R6, Q1–Q4, R7–R8 (Requirements 16–28). Each fix is small and sits where the fault is; the logic that can be tested without a browser moves into small pure modules under `src/ui/` (not into `src/ui/flow/index.ts`, whose exports stay the exact API of R; only `connectPerson` changes there, for R3).

### Overview of the changes

| Item | Where | What changes |
|---|---|---|
| R1 | `person-form.ts` (`personChanges`), `condition-form.ts` (`conditionChanges`, `patchCondition`), `EditPersonForm.tsx`, `ConditionForm.tsx`, `PersonCard.tsx` | A form compares its values with its opened values and hands over only the changed fields; the change patches the latest person or illness |
| R2 | `highlight.ts` (`highlightFor`), `App.tsx`, `FamilyTreeView.tsx` | `App` keeps only the rule id; the highlight is rebuilt from the shown family every render; it goes when the rule no longer applies |
| R3 | `flow/index.ts` (`connectPerson`) | An unknown sex takes the word's sex before connecting |
| R4 | `relation-word.ts` (`wordShown`), `AddRelativeForm.tsx` | The default only for an untouched form; a touched form whose word stops being offered has none, and submitting asks for one |
| R5 | `example.ts` (`addedToExample`, `holdsSomeoneReal`), `FictionalBanner.tsx`, `DataPanel.tsx`, `App.tsx`, `content/family-tree.ts` (`clearTitle`, `clearText`) | Clearing the example and opening a backup decide on the latest record and ask when someone was added |
| R6 | `save-queue.ts` (`createSaveQueue`), `use-family-record.ts`, `App.tsx` | A deletion closes the queue; every change is refused with `NOT_READY` until it has finished |
| Q1 | `ReviewParts.tsx`, `review-state.ts` (`withAnchor`) | *of* shows whenever more than one person is recorded; changing it keeps the word only if still offered |
| Q2 | `address.ts` (`createAddressBook`), `App.tsx` | One function writes every history entry and records it as shown; the scroll is written only into an entry whose view is its address |
| Q3 | `header-hint.ts`, `App.tsx`, `motion.css`, and what the measurements show | The header waits unseen only when people may be recorded; the rest is found by measuring |
| Q4 | `content/certificate-reader.ts` | `fields.rereadFailed` says "type what it says" |
| R7 | `reader-slots.ts` (`makeRoom`, `bringBack`), `CertificateReader.tsx` | The last finished read moves behind `Back to the last certificate` before the new image is prepared |
| R8 | `condition-form.ts` (`conditionFormChanged`), `ConditionForm.tsx` | Every field counts as unsaved work |

### R1: what the person changed

`personChanges(opened, now, read, rule)` compares the form state the form opened with and the state at submit:

- `name`, `sex`, `birthYear`, `birthplace`: handed over (from the validated `read` person) when their text differs (trimmed, spaces collapsed for name and place).
- living or died: compared as the form shows it (`effectiveLife(state, rule)`), so years that decide it count as a choice. When it differs, `living` and `deathYear` go together (a living person gets `deathYear: undefined`, which clears it).
- `deathYear` alone: handed over when its text changed and the form shows "Has died".
- a placeholder: `placeholder: false` (saving their details records them, D2).

`EditPersonForm` hands `(family) => updatePerson(family, id, patch)` to the ledger, so the latest person is patched; `updatePerson` already answers `unknown-person` for someone who is gone.

`conditionChanges(opened, now, read)` does the same for one illness: `originalText` when the text changed; the meaning group (`category`, `modernTerm`, `heritability`) when the text, the category or the chosen glossary term changed; each age; `certainty`. `patchCondition(latest, changes)` applies it, deleting a key whose value is `undefined`. `PersonCard.saveCondition` patches the latest illness with the same id, keeping its `sourceId`; a new illness is added whole. An illness that is not in the latest record any more is refused (contract issue 27).

### R2: the highlight is rebuilt

`highlightFor(family, ruleId, previous)` evaluates the rules on the family and returns `{ ruleId, question, ids }` of that rule's finding, `null` when there is none, and `previous` itself when nothing differs (so `FamilyTreeView`'s focus effect on `[highlight]` does not run again). `App` holds `highlightRule: string | null`; `const highlight = useMemo(() => highlightFor(family, highlightRule, …))` follows the shown family, which every change (form, certificate, Undo, Redo, backup, example) updates inside its view transition. An effect forgets the rule id once the highlight is `null`. `TreeHighlight` moves to `highlight.ts`; `FamilyTreeView` re-exports the type.

### R3: the word gives the sex

`connectPerson` reads the person; when their sex is `unknown`, it first runs `updatePerson(family, personId, { sex: relationOf(word).sex })` on a copy, then connects as before. `attachParent` then ranks the placeholders by that sex, so a *Mother* replaces "Unknown mother".

### R4: the word of "Add a relative"

`RelativeForm` keeps `chosen` (set to `defaultRelation` when it opens) and `touched` (set by typing in any field or choosing a word). `wordShown(chosen, choices, touched, fallback)`:

- `chosen` while it is offered;
- otherwise `fallback()` (the default for the *of* person) while untouched;
- otherwise `null`.

A submit with `null` shows `review.chooseWord` under the words (the first radio carries `aria-invalid`, so `focusFirstInvalid` focuses it) and saves nothing. Choosing a word removes the error.

### R5: someone added to the example

`addedToExample(record)` returns the people that are not placeholders and either have an id that `createFictionalFamily()` does not use, or carry a source id (none of the example's people do). `holdsSomeoneReal(record) = addedToExample(record).length > 0`; for a real record that is every recorded person, so B2 is unchanged there.

- `FictionalBanner` gets `added: () => string[]` (names on `ledger.current()`). Pressing *Clear the example* reads it: empty → `onClear()` at once (Undo as before); otherwise a `ConfirmDialog` (`clearTitle`, `clearText(names)`, `Keep`, `Clear the example`) whose confirm calls `onClear()`.
- `DataPanel` gets `latest: () => FamilyRecord` and decides after the file has been read, with `holdsSomeoneReal(latest())`.

### R6: the deletion closes the queue

`createSaveQueue(store, report)` holds the save chain: `persist(next)` queues `store(next)` and reports `saving`, then `saved` or `failed` for the latest ticket only; it returns `false` and queues nothing while a deletion runs. `deleteAll(remove, finish)` sets `deleting`, waits for the queued saves, runs `remove()` and `finish()` (the ledger and the view become empty), and clears `deleting` in `finally`. `useFamilyRecord` exposes `deleting()`. `App.canChange()` is `ready && !store.deleting()`, read synchronously, and guards `apply`, `replaceRecord`, `saveCertificate` and `pressUndoNow`, so the ledger never changes during a deletion.

### Q1: *of* from the start

`DeceasedPart` shows the *of* select whenever `personOptions` has more than one person, beside the word select (as in "Add a relative"; on a narrow screen it comes right under it). Changing it goes through `withAnchor(family, state, anchorId)`: the word stays when `wordsForSex(relationChoices(family, anchorId), sex)` still has it (and `Not sure yet` always stays), otherwise nothing is chosen. A sex change is checked against the same list.

### Q2: one way to write an address

`createAddressBook({ history, hash, scrollY })` (`address.ts`) owns `here`, the entry shown, and has:

- `write(how, state, hash?)`: the only place that calls `history.pushState` / `history.replaceState`. A push first writes the scroll position into the entry being left, when that entry's view is its address; `hash === null` keeps the URL. It always sets `here = state`.
- `arrived(state)`: Back or Forward moved to an entry (no write).
- `rememberScroll()`: `write('replace', { ...here, scrollY }, null)`, only when `viewOfHash(hash()) === here.view`.

`App` uses one book for its life; `saveCertificate`, the nav, deeper pages, Back, the start and `popstate` all go through it. A source test checks that `pushState` and `replaceState` appear only inside `write`, and that `App.tsx` has none.

### Q3: the first paint

The Step 12 header waits unseen while the record loads (`.haunt-wait[data-loading] > *`, up to `--motion-delay`), because a returning visit with people recorded would otherwise show the tall, two-button header and then change. On a first visit the record is empty, so the header is already in its final state while it loads. The header hint (`header-hint.ts`, key `ancestors-warning.has-people`, value `1` or absent) is written from the shown record after it has loaded (and removed when it is empty), and read once at start. The header waits only while the record loads **and** the hint says people may be recorded; otherwise it is shown at once. The hint never decides what is loaded or saved; a wrong hint costs at most one wait or one change of the header. The rest of the gap to Step 10 is found by measuring (below, "Verification").

### R7: Cancel keeps the last read

`reader-slots.ts`: `makeRoom(slots, finished)` moves a finished current read into `last` (releasing the read that was there) or lets an unfinished one go; `bringBack(slots)` releases the current read and brings `last` back. `readPage` calls `makeRoom` before `createImageBitmap`, so Cancel while the image is prepared finds the last read in `last`; `cancelRead` and `backToLast` use `bringBack`. Each released image has its object URL revoked and its bitmap closed once.

### R8: every field is unsaved work

`conditionFormChanged(opened, now)` compares the text (trimmed), the category, the chosen term, both ages and the certainty; `ConditionForm` passes it to `useUnsaved`.

### Correctness Properties (Step 12b)

#### Property 12: A form's save keeps every field it did not change (R1)
For any person (or illness) in the latest record and any form opened on an older version of them, applying `personChanges` (or `conditionChanges`) leaves every field whose form value equals its opened value at the latest record's value, and sets every changed field to the form's value.
**Validates: Requirements 16.1–16.4**

#### Property 13: The highlight is the latest finding (R2)
`highlightFor(family, ruleId)` is `null` exactly when `evaluateRules(family)` has no finding of `ruleId`, and otherwise has that finding's question and the ids of its relatives.
**Validates: Requirements 17.1–17.3**

#### Property 14: A connected person of unknown sex takes the word's sex (R3)
For every family, person, anchor and word: on success, the person's sex is the word's sex when it was `unknown`, and unchanged otherwise; the input is never changed.
**Validates: Requirements 18.1, 18.2**

#### Property 15: Only the person changes the word (R4)
`wordShown` never returns a word that is not offered; for a touched form it returns `chosen` or `null`, never another word.
**Validates: Requirements 19.2, 19.3**

#### Property 16: No save during a deletion (R6)
Between `deleteAll` starting and finishing, `persist` returns `false` and calls `store` zero times; saves queued before run before `remove`.
**Validates: Requirements 21.1–21.3**

#### Property 17: Every entry shows the view of its address (Q2)
Over any sequence of writes, scroll rests, Back and Forward on the address book, every history entry with a state has `state.view === viewOfHash(its hash)`.
**Validates: Requirements 23.1–23.3, 23.5**

### Contract issues found (Step 12b)

27. **R1 "If the person or the illness no longer exists, the error is shown as now."** Today a person who is gone gives `unknown-person`, but an illness that is gone is silently appended again by its edit form, which would bring back what Remove or Undo took away. The safe reading: an illness that is gone is never re-added; the save is refused with the existing `unknown-person` error (its text tells the person to close the form and try again; no new copy is allowed). In practice the edit form sits inside the illness's own row, so it closes with it; only a save racing the view transition can reach this.
28. **R1 "only the fields the person changed".** Living or died is compared as the form shows it (the years can choose it), and a changed choice hands over the death year with it, because a living person has none. Saving a placeholder's details also hands over `placeholder: false` (D2: a placeholder becomes a recorded person when it is edited). The meaning of an illness (category, modern term, heritability) goes as one group, because the modern term and heritability come from the glossary entry and are kept only while its category is chosen.
29. **R2 "when that rule no longer applies, the highlight goes".** It goes for good (Redo does not bring it back); Back to that history entry rebuilds it from the latest family, as a reload does, because the entry holds only the rule id.
30. **R4 "once the person typed or chose".** Choosing a word or typing in any field counts; changing *of* alone does not, so an untouched form opened for one person and moved to another takes the other person's default, as if it had opened for them.
31. **R5 "anyone who is not one of `createFictionalFamily()`'s people".** People are matched by id. An example person who now carries a source is also counted, because saving a real certificate as an existing example person brings real details into the example (the contract's own case, "saves a real certificate into the example"). Placeholders are not counted: "Unknown father" stands for nobody. The list in `clearText` names the people counted.
32. **R5 `clearText(list)`** accepts an array of names (joined "A, B and C") or a ready string, like `deletedLinks`; the dialog opens only with at least one name.
33. **R6 "every change is refused, as while the record loads".** The refusal happens before the ledger changes (not only in the save queue), so the shown record, the ledger and the stored record never disagree. The queue refuses as well, as a second guard.
34. **Q1 "before or beside the word".** Beside it, after it in reading order, as in "Add a relative" (C: the same thing is the same everywhere); on a narrow screen it comes right under the word.
35. **Q3 "a single yes/no in `localStorage`".** The yes/no says whether the shown record had people; the header waits only while the record loads and the yes/no is yes. A returning visit with people still waits up to `--motion-delay` (the reason the header waits: the nav and its counts change once the record is known); the 465 ms target is for fresh profiles, which have no yes/no.

36. **R4's scenario "Redo adds the father after the person chose *Father*".** With only a father recorded, a second
    father may still be added (two parents of any sex, `canAddParent`), so the word stays offered and stays chosen. The
    scenario holds as written once both parents are recorded: then *Father* is no longer offered and nothing is chosen.

### Decisions (Step 12b)

6. **Pure helpers beside the screens, not in the flow module.** `src/ui/flow/index.ts` keeps exactly the exports of R; the new helpers (`address.ts`, `save-queue.ts`, `example.ts`, `highlight.ts`, `relation-word.ts`, `reader-slots.ts`, `header-hint.ts`) are small, pure (or take their browser objects as arguments), and tested in Node.
7. **No new dependency, no new copy** beyond Q4's key and R5's two keys.

### Testing Strategy (Step 12b)

- `src/ui/form-changes.test.ts` (+ a property test): R1 with the ledger (a form opened on a record, another change to the same person, the save keeps both), for the person and for one illness; R8.
- `src/ui/highlight.test.ts`: R2 (bowel cancer at 42, Undo, the highlight goes; a changed age changes the question).
- `src/ui/flow/flow.test.ts`, `flow.property.test.ts`: R3 and Property 14 (Property 3 updated: the sex is kept unless it was unknown).
- `src/ui/relation-word.test.ts`: R4.
- `src/ui/example.test.ts`, `family-tree-copy.test.ts`: R5 and its two keys.
- `src/ui/save-queue.test.ts`: R6.
- `src/ui/review-anchor.test.ts`: Q1, as markup of `DeceasedPart` and with `withAnchor`.
- `src/ui/address.test.ts`: Q2 with a fake history (Property 17), and the source test.
- `src/ui/copy.test.ts`: Q4.
- `src/ui/reader-slots.test.ts`: R7.
- `src/ui/ease-sources.test.ts`: the wiring in the sources (R2, R5, R6, Q2, Q3).
- In a real browser: Q3, the Step 12 first-visit and frame results that the change could touch.

### Verification (Step 12b)

Finished and measured by Claude on 2026-11-30 (Kiro stopped after R1–R6 and most of Q1–Q4, R7 and R8; Claude fixed two of
its tests — a type error in `first-paint.test.ts` and a count that also matched the interface — and verified the rest).

- `npm run typecheck`, `npm run build` (no 500 kB warning; `index` 390.3 kB), `npm run validate:glossary` (135 entries),
  `npm run check:copy`, `npm run check:repo` (8 of 8) pass; `npm test -- --run`: 89 files, 1169 passed, 1 skipped.
- By real clicks in headless Chrome at 1280 and 375 px: the Step 12 hand path, 32 of 32 each, now with Q1 (*of* first,
  then *mother*: saved as my mother's mother) and Q2 (Back through 8 entries, every view matches its address); R1, R2,
  R4 and R5 as the contract writes them, 9 of 9 each.
- Q3, 6 fresh-profile runs each, interleaved with Step 10's build, the live headers: DOMContentLoaded → first
  contentful paint median **406.5 ms** (target ≤ 465; Step 10: 305; Step 12: 519–557). First contentful paint median
  1049.5 ms against Step 10's 855.5 ms (the rest of the gap comes before DOMContentLoaded: the larger script of Steps
  11–12). Longest task 99 ms. Layout shift 0 on a first visit and on returning visits to My family, the tree and
  Questions.
