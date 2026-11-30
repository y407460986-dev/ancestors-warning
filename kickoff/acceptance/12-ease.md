# Step 12 — ease: interface & acceptance criteria

> 中文说明：第 12 步按一条原则把整个应用改顺手：**复杂留给系统，不留给用户。** 依据是我亲手走完每一页、Gemini 的独立审查、GPT 对第 10 步代码的审查；每条都核对或实测过。
> - **先修会出事的（G）：** 两次保存太快会互相覆盖；刚保存完立刻重开表单会重复写入；页面文件加载失败会整站白屏。
> - **再修第 11 步留下的（P）：** 打印时页头被印出来；首次打开时显卡准备卡住首屏约 0.6 秒；第一次移动鼠标卡一帧；"不算家族风险"的感染类祖先也睁眼盯人；纸上的脸要跟着"看着没错"变清楚。
> - **亲手试出的硬伤：** 只写名字加一个妹妹会被记成已去世；后退键会离开网站；填一半的表单切页就丢；已有父母还能选父母，填完才报错；证书存进家族默认"未连接"，树里看不到，也没有地方补连。
> - **方向：** 关系用六个词，性别自动填，只列能存进去的；生死在年份说不清时才问；所有改动都能撤销；删除不再顺手；导航按真实流程排并带数量；没写自己之前只显示两个入口。
> - 健康内容的文字（规则、出处、医学措辞、六句必须逐字的话）一字不改。

## Why
The user's principle: **complexity belongs to the system, never to the person.** Found by using every page by hand, by Gemini's independent review and by GPT's code review of Step 10. Everything below was checked against the code or measured.

## K — How Kiro must do it
| ID | Requirement |
|---|---|
| K1 | **Spec workflow**: a new spec `.kiro/specs/ease/`: `requirements.md` (EARS), `design.md` (Correctness Properties, a table "Where the work moved from the person to the system" with file:line, "Contract issues found", "Verification"), `tasks.md`. Write all three **before** the code. Do the sections in the order G, P, R, D, B, N, H, S, C, W, M. |
| K2 | A new pure module `src/ui/flow/index.ts` with the exact API of R. No React, no DOM, no clock. |
| K3 | Copy: exactly the changes of W, in `src/content/`. Nothing else in `src/content/` changes: rules, citations, medical wording, the glossary, and the six word-for-word sentences stay as they are. Update the existing copy tests that pin a changed sentence. |
| K4 | Tests: unit and property tests for every R function; a test that a saved change is always based on the latest record (G1); a markup test for the error boundary (G3). |
| K5 | `.kiro/steering/product.md`: add a section `## Ease` with the eight rules in the words of Why and D–C. `structure.md`: add `src/ui/flow/`. |
| K6 | **Only touch** `.kiro/specs/ease/`, `src/ui/**`, `src/App.tsx`, `src/main.tsx`, `src/motion.css`, `src/index.css`, the `src/content/` keys of W and their tests, the two steering files. **Do not change** `src/core/`, `src/demo/`, `src/ocr/` (except N2), `src/storage/`, `src/data/`, `scripts/`, `public/`, `eval/`, `kickoff/`, `.kiro/hooks/`, package files, `vite.config.ts`, `vercel.json`, `index.html`. For N2 only: `src/ocr/engine.ts` may gain a way to cancel. Do not read or change `.claude/` or `.vercel/`. Do not commit. |
| K7 | `npm run typecheck`, `npm test -- --run`, `npm run build` (no 500 kB warning), `npm run validate:glossary`, `npm run check:copy`, `npm run check:repo` all pass; every Step 10 and Step 11 rule still holds. **Last action:** an empty `STEP12_DONE` in the repo root. |

## G — First: what can go wrong (GPT's review of Step 10)
- **G1 No lost changes.** Every change of the family is an operation on the **latest** record, not a snapshot made when a form was opened. `App` owns one `createLedger`; forms hand over `(family) => Result<Family>`; the ledger changes **at once** and the save is queued at once; only what is *shown* waits for the view transition. An error of the operation is shown in the form that sent it, and nothing changes.
- **G2 No double writing.** A form that was saved or cancelled never comes back with its old content. Opening a panel again, also during its closing animation, makes a new form (a new React key) inside the same `Disclosure` element, so the animation still reverses. A submit that is already being handled is ignored until it has finished.
- **G3 No white page.** An error boundary around every view: if a view cannot load or fails, only that view shows `copy.viewFailed` with a button that reloads the page; the header, the nav, the data panel and the save status keep working. A chunk that fails to load is tried once more on the next visit.
- **G4** `Disclosure` forgets its old content when it has closed. Pending scroll timers and the frames of `flashElement` are cancelled on unmount or when repeated. A "When to ask" link keeps Ctrl, ⌘, Shift and middle clicks.

## P — Then: what Step 11 left (measured in `11-haunting.result.md`)
- **P2 The header is not printed.** `.site-header { display: flow-root }` is unlayered CSS, so it beats Tailwind's `print:hidden` on the same element, and the header (title, nav, lamp switch, status) now prints on every page. Fix it so that **no element with `print:hidden` is shown in print**, and make the mistake hard to repeat: in `src/index.css` and `src/motion.css`, a rule that sets `display` on a class that also carries `print:hidden` in the markup is either inside `@media screen` or hidden again in the `@media print` block. Add a test for that rule.
- **P3 The page paints before the light is ready.** Now `createRenderer` makes the context, compiles and links, and reads `LINK_STATUS` at once: one task of 395–450 ms before the first paint, which comes at 1.30–1.47 s instead of 0.80–0.88 s. Start the renderer after the first paint (when the browser is idle, or two frames after the stage starts), and compile in the background with `KHR_parallel_shader_compile` when it is there: read `COMPLETION_STATUS_KHR` once per frame and `LINK_STATUS` only when it is complete. Without the extension, compile at that later time as now. Until the program is ready the pictures stay dark at their final size (as before a bake). Measured with the extension on this machine: no main-thread time, ready after 8–9 frames.
- **P4 The first move of the candle is smooth.** The first time the flame shows, the GPU builds its gradients: one frame of 100–117 ms (trace: a 97 ms raster flush). A hidden flame that is still painted (opacity `0.01`, not `0`, and still off screen) removed it: longest frame 16.8 ms.
- **P5 Reassurance does not stare.** R0 says an infection or injury is *not* usually a family risk, so its relatives keep their eyes closed: `watchersOf(findings, highlighted)` skips findings with `ruleId === 'R0'`; highlighted ids are used as they are. The legend and the words stay.
- **P6 The face follows the checks.** The review sheet's amount is `0.45 + 0.55 · faceAmount(details, stillToCheck(…).length)`, so each `Looks right` (B5) and each correction brings the face closer.

## R — The pure API (exact), `src/ui/flow/index.ts`
```ts
export type RelationWord = 'mother' | 'father' | 'sister' | 'brother' | 'daughter' | 'son';
export const RELATION_WORDS: readonly RelationWord[];            // in that order
export function relationOf(word): { relation: Relation; sex: Sex };
export function canAddParent(family, childId, sex): boolean;
export function relationChoices(family, anchorId): RelationWord[];
export function defaultRelation(family, anchorId): RelationWord;
export function wordsForSex(words, sex): RelationWord[];
export function connectPerson(family, personId, anchorId, word, ids: readonly [PersonId, PersonId, PersonId]): Result<Family>;
export type Life = 'living' | 'died';
export function lifeFromYears(birthYear: string, deathYear: string, nowYear: number): Life | null;
export interface UndoEntry { record: FamilyRecord; kind: 'undo' | 'redo' }
export function afterCommit(before: FamilyRecord): UndoEntry;
export function pressUndo(entry: UndoEntry, current: FamilyRecord): { commit: FamilyRecord; next: UndoEntry };
export type NavView = 'family' | 'tree' | 'reader' | 'questions' | 'elders';
export type View = NavView | 'record' | 'letters';
export function hashOfView(view): string;  export function viewOfHash(hash): View | null;
export function navViews(hasMe: boolean): NavView[];  export function reachable(view: View, hasMe: boolean): View;
export function stillToCheck<K extends string>(keys, needsReview, confirmed): K[];
export function nextToCheck<K extends string>(keys, left, current: K | null): K | null;
export type ElderAction = { panel: 'add-parent' | 'edit-person' | 'add-condition'; personId } | { panel: 'edit-condition'; personId; conditionId };
export function elderAction(question): ElderAction;
export interface Ledger { current(): FamilyRecord; replace(next): FamilyRecord; apply(change: (family: Family) => Result<Family>): { ok: true; before; after } | { ok: false; error: GraphError } }
export function createLedger(initial: FamilyRecord): Ledger;
```
- `relationOf`: mother/father = parent, sister/brother = sibling, daughter/son = child, with the sex of the word.
- `canAddParent`: false for an unknown child; true with fewer than two parents; otherwise only if one of them is a placeholder whose sex is the same, or either sex is unknown. `relationChoices`: every word, without the parents that cannot be added; `[]` for an unknown anchor. **Everything offered can be saved; nothing that cannot be saved is offered.** `defaultRelation`: mother if offered and no real mother is recorded, else father in the same way, else sister. `wordsForSex`: all for `unknown`, else only those of that sex, in order.
- `connectPerson`: makes someone already recorded the `word` of the anchor. Parent: `attachParent(person, anchor)`; child: `attachParent(anchor, person)`; sibling: `addRelative` a twin with the first id (placeholder ids are the other two), then `mergePeople` it into the person. Everything the person had is kept; the family passed in is never changed.
- `lifeFromYears`: a death year (1–4 digits, trimmed) → `'died'`; born more than 110 years before `nowYear` → `'died'`; otherwise `null`: ask.
- `pressUndo`: commits the entry's record; the next entry holds `current` with the other kind.
- Addresses: family `#my-family`, tree `#family-tree`, reader `#read-a-certificate`, questions `#questions`, elders `#ask-your-elders`, record `#record-page`, letters `#letters`; `#finding-…` is `questions`; anything else `null`. `navViews(false)` = family, reader; `navViews(true)` = **family, reader, tree, questions, elders**. `reachable`: without "me" only family and reader, everything else → family.
- `stillToCheck`: keys that need review and were not confirmed. `nextToCheck`: the first of `left` after `current` in key order, wrapping round; `null` when none is left.
- `elderAction`: missing-parents → add-parent; cause-unknown → add-condition; unknown-person, or no condition id → edit-person; otherwise edit-condition.
- `Ledger.apply`: runs the change on the latest family; on success the record is replaced (its other parts stay) and `before`/`after` are returned; on an error nothing changes.

## D — The system decides
- **D1 Relations:** "Add a relative" asks one question, *Who are they?*, with the words of `relationChoices` (default `defaultRelation`); sex is taken from the word and not asked. *of* shows only when more than one person is recorded. After adding, the next default is the next missing one.
- **D2 Living or died:** one choice of two, `Living` / `Has died`, **above** the death year, in every person form. If `lifeFromYears` knows, it is chosen and can still be changed; otherwise nothing is chosen and it is required (`lifeRequired`). Sisters, brothers, daughters and sons of someone living start as `Living`. The death year shows only with `Has died`; typing one chooses it. "Me" is always living. A placeholder stays as it is until edited.
- **D3 The certificate:** the person's word is chosen from `wordsForSex(relationChoices(…), sex read)`; it is **required** and nothing is preselected; `Not sure yet` is the last option and keeps the person unconnected. A father or mother that was not read is not shown; a small button `addFather` / `addMother` shows its fields.
- **D4 No "you" yet:** pressing "Add to my family" before there is a "me" opens, in place, one field (`review.yourName`) and `Continue`; then the review opens. Nobody is sent to another page.
- **D5 Ages:** "Age at death" is not asked for a living person.
- **D6 Permission:** `livingReminder` shows once, at the top of the form for adding or editing an illness of a living person who is not me; not on cards.

## B — Press it and it answers; press again and it goes back
- **B1 Undo.** After every change of the record (add, edit, delete, remove, connect, save a certificate, open a backup, show or clear the example) the status line in the header reads `Saved in this browser` with a button `Undo` (then `Redo`). It stays until the next change. Ctrl/⌘+Z does the same when no text field has the focus. Delete everything offers no undo.
- **B2 Confirmations only where undo cannot help:** delete everything; start over after a damaged record; opening a backup over a record that holds someone real (not empty, not the example). Deleting a person, removing an illness and clearing the example happen at once, with Undo. (When deleting a person, the message names the links that went with them: `people.deletedLinks`.)
- **B3** Every control that opens something shows it: a small chevron that turns (`--motion-quick`), and an open style for `aria-expanded="true"`. Escape closes the panel that has the focus and returns the focus to its control.
- **B4** Pressing the selected card in the tree again closes its details. The first filter chip is `Show everyone`, pressed when no group is chosen.
- **B5 Looks right:** an answer that needs checking and is not empty has a button `looksRight`; it confirms it as it is (kept in the reader, the stored field is unchanged), and the selection moves to the next one to check (`nextToCheck`) with its box in view. The count line is a button that jumps to the next one while any is left.
- **B6** Copying a letter and saving a backup answer on the button itself for two seconds (`copied`, `savedFile`, with a `CheckMark`).

## N — Never interrupt
- **N1 Back works.** Every view has its address (R). Nav, deeper pages and "Show these relatives" push a history entry; Back and Forward move with the same transitions (pop for deeper pages) and restore the scroll position; a reload stays on the page. Unreachable addresses open My family.
- **N2 Reading goes on.** The progress panel says the person can go on (`progress.goOn`) and has `Cancel`, which stops this read and returns to the picker. While reading, the nav button of the reader carries a small working mark; when it is done and another view is open, a dot and the status `readerReady`. The reading tools start loading when the reader view opens, unless the connection asks to save data.
- **N3 Nothing typed is lost.** My family stays mounted when another view is shown (hidden, like the reader), so half-filled forms survive. Leaving the page with an unsaved form or a read that was not added asks the browser's own question (`beforeunload`).
- **N4 One thing at a time.** While the review is open, the answers above fold into a one-line summary with `review.backToAnswers`; so the review can never save older answers than those on screen. After it was added, the main button is `Read another certificate`; picking a new image keeps the last read behind `picker.backToLast`.
- **N5 No red while typing.** "Unknown term" notes wait until typing has paused for 800 ms or the field loses the focus, and at least 3 letters are there; a match shows at once. An error goes as soon as its field is changed. A failed submit scrolls to and focuses the first invalid field.
- **N6 Drawing on a phone:** starting to draw brings the image into view; the instruction has its own `Cancel` and does not mention a key.

## H — What is no use now is not there
- **H1** Nav: `navViews`, in that order; `Questions for your doctor` and `Ask your elders` show their count when above 0 (a number in the button, and in its accessible name).
- **H2** Your data: at the bottom of My family. With no people: only `Open a saved backup`, as a link under the start form. With people: save a backup, open a backup; `Delete everything` apart from them, at the far end.
- **H3** Empty pages have no useless buttons: no letters → no `Write to your relatives`; one letter → no `Print all letters`; no elder questions → no print button; no record → no export.
- **H4** Reader: after a read the picker is one button `Read another certificate` with the samples behind `trySample`; "Draw a box" shows only on the selected card and on answers that need checking.
- **H5** The scroll hint of the tree shows only when the tree is wider than its window.

## S — Often used is easy; what loses something is hard to hit
- **S1** My family begins with two buttons: `Add a relative` and `Read a certificate` (the second goes to the reader).
- **S2** A person card shows the name, who they are, the years, and the illnesses with age and how it is known; two buttons, `Edit details` and `Add an illness`; each illness has `Edit`. `Delete` is at the end of the edit form of the person, `Remove` at the end of the edit form of the illness.
- **S3** The tree's details have `editHere` (My family opens, the card comes into view, its edit form opens and gets the focus); a placeholder's details offer it as the main button. The highlight banner has `backToQuestions`. Choosing a colour clears the highlight, and the other way round.
- **S4** Every elder question has `writeAnswer` (not printed), which opens the form of `elderAction` on My family in the same way; add-parent opens "Add a relative" with that person as *of*.
- **S5** People not connected: in the tree's list and on their card, `connect` opens *They are the [word] of [person]* (`relationChoices`, `wordsForSex`) and uses `connectPerson`.
- **S6** "Show a fictional example family" opens the Family tree.
- **S7** The sample buttons show only the title (the long text stays as the accessible name).

## C — The same thing is the same everywhere
Every destructive dialog: `Keep` and the named action. Every way back names its place (`Back to Family tree`, `Back to Questions for your doctor`). "Details" for what is on a certificate, never "answers". Illnesses look the same on cards, in the tree's details and on the register.

## W — Words (exactly these keys; `…` = unchanged part)
| Key | New text |
|---|---|
| `certificateReaderCopy.intro` | `Choose a photo or scan of a death certificate. This page reads it on your device, and you check every detail before anything is kept.` |
| `…picker.fileTypes` / `dropHint` | `Phone photos or scans (JPEG, PNG, WebP)` / `or drop one here` |
| `…picker.trySample`, `backToLast` (new) | `Try a sample` / `Back to the last certificate` |
| `…progress.goOn`, `cancel`, `ready` (new) | `You can use the other pages while this finishes.` / `Cancel` / `The certificate is ready to check.` |
| `…errors['file-check-failed']` | `A reading tool did not arrive safely, so it was not used. Please try again.` |
| `…image.legend` | `Solid boxes: read clearly. Dashed boxes: please check.` |
| `…image.drawing(title)` | `Drag across the image around “{title}”.` |
| `…image.alt(…)` | the same with `each detail` for `each answer` |
| `…fields.intro` | `Check each detail against the image. To fix one, type it, or draw a box around it on the image to read that part again.` |
| `…fields.needsCheckCount(n)` | `Every detail was read clearly. Please still compare them with the image.` / `1 detail needs checking.` / `{n} details need checking.` |
| `…fields.looksRight`, `looksRightLabel(title)` (new) | `Looks right` / `Looks right: {title}` |
| `…fields.notFound` | `Nothing was found here. Type it, or draw a box around it on the image.` |
| `hauntingCopy.paper.check` | `Each detail you check makes the face clearer.` |
| `familyRecordCopy.status.unavailable` | `This browser cannot save here (for example, in a private window). You can still use this page, then save a backup file before you close it.` |
| `…status.undo`, `redo`, `viewFailed`, `reload` (new) | `Undo` / `Redo` / `This page could not be opened. Your family record is safe.` / `Reload` |
| `…broken.text` | `The family record saved in this browser could not be opened. Nothing has been deleted. Download a copy first, then start over with an empty record.` |
| `…errors['unknown-person']`, `['invalid-schema']` | `That person is no longer in your family record. Please close this form and try again.` / `Some details are missing. Please check them and try again.` |
| `…personFields.life`, `living`, `died`, `lifeRequired` (new) | `Are they living?` / `Living` / `Has died` / `Please choose: living, or has died.` |
| `…personFields.yearInvalid`, `ageInvalid` | `Please write the year in numbers, such as 1923.` / `Please write the age in numbers, such as 52.` |
| `…start.intro` | `Everything here is arranged around you. Start with your name. The rest is optional.` |
| `…start.openBackup` (new) | `Open a saved backup` |
| `…add.relation`, `words` (new), `siblingNote` | `Who are they?` / `Mother`, `Father`, `Sister`, `Brother`, `Daughter`, `Son` / `If their parents are not recorded yet, “Unknown father” and “Unknown mother” are added so the brothers and sisters stay together. You can fill in their names later.` |
| `…people.deceased` | `has died` |
| `…people.readCertificate`, `connect`, `connectHeading(name)`, `deletedLinks(name, list)` (new) | `Read a certificate` / `Connect to the family` / `How is {name} related?` / `{name} was deleted, with the links to {list}.` |
| `…conditions.textLabel`, `textHint`, `certainty` | `Illness or cause of death` / `Use the words of the record or of the family, such as “dropsy” or “sugar diabetes”.` / `How do you know?` |
| `…data.export`, `exportNote`, `savedFile` (new), `import`, `importInvalid`, `importTitle`, `importConfirm` | `Save a backup file` / `Saves one file to your device. You can open it again on this or another computer.` / `Saved` / `Open a saved backup` / `This file is not a backup that this page can read. Nothing was changed.` / `Replace your family record?` / `Replace` |
| `…common.keep` (new) | `Keep` |
| `…review.whoDied`, `notConnectedOption`, `chooseWord` (new), `yourName`, `continue`, `addFather`, `addMother`, `backToAnswers` (new) | `Who is this certificate for?` / `Not sure yet` / `Choose how they are related` / `First, your name. The family is arranged around you.` / `Continue` / `Add the father` / `Add the mother` / `Back to the details` |
| `…review.intro` | `Check who this certificate is about, and how they fit into your family. Only the details you checked are used. The image itself is not kept.` |
| `…review.notOnCertificate`, `noCauses`, `ageAtDeathUnknown` | `Not found on this certificate.` / `No cause of death was found. You can add one later on “My family”.` / `Age at death: not found` |
| `familyTreeCopy.example.offer` | `Or look around first with a sample family of four generations, the Ashdowns. They are invented, and you can clear them at any time.` |
| `…tree.openRecord`, `stopHighlighting`, `editHere(name)`, `backToQuestions` (new) | `Printable family record` / `Clear the highlight` / `Edit {name}` / `Back to Questions for your doctor` |
| `familyInsightsCopy.elders.intro` | `Older relatives often remember what no record says. These questions point to the gaps that matter most in your family record.` |
| `…elders.why['unknown-person']`, `none`, `writeAnswer` (new) | `This relative has no name or details in your family record yet.` / `Nothing is missing in what is recorded so far. As you add relatives, questions to ask will appear here.` / `Write down the answer` |
| `…letters.copied` on the button, `copyFailed` | `Copied` / `The letter could not be copied here. Please select its text and copy it yourself.` |
| `…groups.heading` | `Highlight by illness` |

Names in the table that end in "(new)" are new keys; put them where the table says. Ways back: `Back to Family tree`, `Back to Questions for your doctor`.

## M — Motion polish (Gemini; measured where it could be)
1. The nav pill glides as an empty background behind the text (`nav-current` on that element), so letters are never stretched.
2. Showing the example, opening a backup and deleting everything use the `tab` transition; `change` is for one person.
3. `push`/`pop` keep the fictional banner still (its own transition name), and `pop` restores the scroll position.
4. The save status never goes blank during a quick save: the old text stays until the new one shows (measured today: invisible at 189 ms).
5. Pressing: small buttons `0.97` as now; `.tree-card` and person cards `0.99` (new token `--motion-press-scale-large: 0.99`, `1` under reduced motion); text links use opacity instead of scale.
6. A certificate arriving in the tree is scrolled into place **before** its entrance starts.
7. The highlight glow becomes `0 0 12px 2px`; the count of details to check fades to its colour (`motion-colors`) and gets a `CheckMark` at 0; leaving notes and labels fade instead of vanishing (the samples, "Please check", the filter status).
8. The stage texts of the progress panel cross-fade in one bar; the sweep has soft ends.

Not done, with the reason: `display: flow-root` in `Disclosure` (measured: no jump at the end of the animation, 650 px stays 650 px); a fixed height for "Behind this question" (measured: the tree keeps 978 px with and without the highlight).

## Acceptance (Claude verifies)
1. Hidden tests for R (against the reference, including "everything offered can be saved") and for W; static checks for G–C and P; all hidden suites of Steps 2–11 (their pinned sentences updated for W).
2. By hand in a browser, at 1280 px and 375 px: first visit → name → mother, father, sister (none of them recorded as dead by mistake) → a third parent cannot be chosen → read Kane without a "me" → Looks right → save as a grandmother → she is in the tree → Undo → Redo → Back through every page → reload. Two quick saves from two open forms keep both changes; reopening a form at once is empty; a view whose file returns 404 shows the message and the rest keeps working; a half-filled form survives; Delete everything needs its dialog.
3. Measured like Step 11 (headless Chrome on this machine, the live site's headers): no element with `print:hidden` shown in print on any view; on a first visit no task above 100 ms and the first paint within 150 ms of Step 10's; the first candle move's longest frame at most 33 ms; every Step 11 frame result still holds (P1 on 40 people, header, tree and sheet p95 at most 20 ms, 0 draws at rest).
4. GPT reviews the whole change before it goes live.
