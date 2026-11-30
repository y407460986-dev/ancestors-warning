# Step 11 — the haunted house: interface & acceptance criteria

> 中文说明：第 11 步给整个应用穿上恐怖外观（赛道 Costume Contest：haunting, polished, unforgettable; spooky elements that enhance the function）。方向由用户选定。
> - **一句话：** 全黑的旧宅，鼠标是唯一的蜡烛，祖先的脸挂在墙上，有话要提醒你的那几位会睁开眼睛看着你。
> - **恐怖就是功能：** 睁眼 = 这位祖先的记录和"去问医生的问题"有关，点开能看到是哪条；盖布 = 还没记录；在世的人是暖色，去世的人是银色；证书每核对一项，纸背后的脸就清楚一点。
> - **最难忘的一刻：** 存入证书后，蜡烛熄灭，所有祖先睁眼看你；再点亮时，盖着布的那个人有了脸。
> - **底线：** 没有突然惊吓，没有骷髅，疾病旁边的文字保持平实，健康文字一字不改；文字永远看得清；有日光版；系统要求减少动态效果时不动；打印件干干净净。
> - **流畅：** 脸的形状先在后台算好存成图，每一帧只做打光。已在这台 2015 年的电脑上量过，稳定 60 帧。
> - 目标画面在 `kickoff/acceptance/11-haunting/`。

## Why
The app works, but it still looks like a polite old form. The user chose a direction for the Costume Contest category: a dark house where the only light is the candle you hold, and where the ancestors who have a warning for you look at you.

Every spooky element must make something easier to understand:

| Spooky element | What it tells you |
|---|---|
| A dead ancestor opens their eyes and follows the candle | Their record is part of a question for your doctor |
| A linen cloth over a face | This person is not recorded yet |
| Silver face / warm face | Died / living |
| A face pressing through the certificate | How many answers are checked |
| The candle goes out; a new face when it relights | The person you just saved, and where they belong |

Target pictures (made by Claude from the reference, same maths as below): `kickoff/acceptance/11-haunting/night-cover.jpg`, `night-tree.jpg`, `night-paper.jpg` and the `day-*.jpg` ones. They show the light and the mood; the real layout is described in S.

## K — How Kiro must do it
| ID | Requirement |
|---|---|
| K1 | **Spec workflow**: a new spec `.kiro/specs/haunting/`.<ul><li>`requirements.md` (EARS).</li><li>`design.md` with Correctness Properties, a section "How each spooky element helps" (the table above, with file:line of where it is built), "Contract issues found" and "Verification".</li><li>`tasks.md`, all checked. Write all three **before** the code.</li></ul> |
| K2 | A new module `src/ui/haunt/` with the pure files `heights.ts`, `look.ts`, `bake.ts`, `shade.ts`, `scene.ts`, `lamp.ts`, `shader.ts` (exact API and maths of R), plus `bake.worker.ts`, `renderer.ts` and the React pieces of C. `index.ts` re-exports the pure files' API (R) and the React pieces. **No new dependencies.** No pictures or other files: everything is drawn (the font of F is already in `public/`). |
| K3 | The new words of T go in a new `src/content/haunting.ts` and pass `check:copy`. No other copy changes. |
| K4 | Tests: unit and property tests for every R function and for `nearestInView`; a test that the night and day colours of L meet the contrast rules; a test that a portrait never depends on illnesses, names or places. |
| K5 | Steering: `.kiro/steering/visual-style.md`: replace the theme, palette and type lines with the new look (dark house, candle, portraits, cloth, `data-lamp`, `src/ui/haunt`, `prefers-reduced-motion`, what never to do: E). Keep the line "Spooky is the costume, not the content: no skulls next to real diseases, no jump scares." and the `## Motion` section. `structure.md`: add `src/ui/haunt/` and `src/content/haunting.ts`. |
| K6 | **Only touch:** `.kiro/specs/haunting/`, `src/ui/**`, `src/App.tsx`, `src/main.tsx`, `src/index.css`, `src/motion.css` (only new rules for `.haunt*`), the new `src/content/haunting.ts` and its test, `index.html` (only the font preload of F), the two steering files. **Do not change** `src/core/`, other `src/content/` files, `src/demo/`, `src/ocr/`, `src/storage/`, `src/data/`, `scripts/`, `public/`, `eval/`, `kickoff/`, `.kiro/hooks/`, package files, `vite.config.ts`, `vercel.json`. Do not read or change `.claude/` or `.vercel/`. Do not commit. |
| K7 | `npm run typecheck`, `npm test -- --run`, `npm run build` (no 500 kB warning), `npm run validate:glossary`, `npm run check:copy` and `npm run check:repo` all pass. Every Step 10 rule still holds (tokens only, no Tailwind motion utilities, print without motion). **Last action:** create an empty `STEP11_DONE` in the repo root. |

## P1 — First: fix the long list (open issue of Step 10)
A `change` transition on 40 people freezes for 230–320 ms, because every card takes its own `view-transition-name` (see `10-motion.result.md`). Do this before anything else:
- Add to `src/ui/motion/helpers.ts`: `nearestInView(boxes: ReadonlyArray<{ top: number; bottom: number }>, viewHeight: number, max = 12): number[]`. The indexes of the boxes that touch the view (`bottom > 0` and `top < viewHeight`), at most `max` of them, those whose middle is nearest the middle of the view first (ties: lower index); returned in ascending order. Not finite or not positive `viewHeight`, or `max < 1`: `[]`.
- For the kind `change` only, `runViewTransition` marks with `data-vt` the cards (`.person-card`, `.tree-card`) that `nearestInView` picks: once before the old state is captured and again inside the callback, after `update` (a card marked before stays marked). The marks are removed when the transition finishes. A document without `querySelectorAll` (tests) just skips the marks.
- In `src/motion.css` the per-card names apply only to `[data-vt]` cards. `tree-lines` keeps its name. Everything else cross-fades with the page.
- Result to reach on this machine: renaming one of 40 people, longest frame at most 100 ms and no more than 4 frames over 33 ms.

## E — What must never happen
1. No jump scares: nothing appears suddenly, rushes at the viewer or makes a sound. Light changes take at least 500 ms (the blackout) or use the Step 10 tokens.
2. No flashing: the candle flickers by at most 10 % and nothing blinks more than three times a second.
3. No skulls, blood, wounds or graves. A face is never chosen, aged or coloured because of an illness.
4. The questions page, the Family Record Page, the letters, the glossary notes and the draft notes carry **no** portraits or scenes: medical text stays plain.
5. Text is never darkened below 4.5:1, not even in the blackout, and is never drawn over a lit face.
6. Everything a face says is also said in text.

## L — Night and daylight
Night is the default for everyone; daylight is chosen with the lamp switch, and is also the start for someone whose system asks for `prefers-contrast: more` and who has not chosen yet. `<html data-lamp="night|day">` is set in `main.tsx` before the first render. The choice is kept in `localStorage` (`ancestors-warning.lamp`) and never leaves the browser. Remove every `prefers-color-scheme` rule.

| Token | `:root` (night) | `:root[data-lamp='day']` |
|---|---|---|
| `--page` | `#0b090a` | `#dcd8d1` |
| `--card` | `#191214` | `#ebe8e2` |
| `--ink` | `#efe4d3` | `#211912` |
| `--ink-soft` | `#bfb09b` | `#4f4338` |
| `--rule` | `#7d6a4f` | `#7c6c57` |
| `--warning` | `#f0a596` | `#8a2a24` |
| `--warning-soft` | `#3a1a17` | `#efdcd5` |
| `--ghost` | `#a5c6d3` | `#2c5263` |
| `--ghost-soft` | `#17262c` | `#d0dde2` |
| `--focus` | `#ffcf87` | `#1f4f63` |
| `--group-heart` | `#e79bb1` | `#8a2846` |
| `--group-cancer` | `#c3a8eb` | `#5b3f86` |
| `--group-diabetes` | `#e3bd5f` | `#7a560c` |
| `--group-not-inherited` | `#9fcf9f` | `#35603f` |
| `--group-other` | `#c9bfb2` | `#5f564d` |

`color-scheme` is `dark` / `light`. Required contrast in both: text tokens (`ink`, `ink-soft`, `warning`, `ghost`) at least 4.5:1 on `page` and `card`, `ink`/`ink-soft` on `ghost-soft`, `warning` on `warning-soft`, `page` on `ink`, every `group-*` on `card`; `rule` and `focus` at least 3:1 on `page` and `card`. (The old `--rule` was only 2.1–2.7:1.) New tokens for the frames: `--brass` (`#a9803f` / `#7d5c17`) and `--wood` (`#2a1d12` / `#4a3524`).

## F — The heading font
IM Fell English (Igino Marini, SIL Open Font License 1.1) is already in `public/fonts/im-fell-english/`: `IMFeENrm28P.ttf`, `IMFeENit28P.ttf`, `OFL.txt` (the user approved the download; keep the licence beside the files and do not change them).
- Two `@font-face` rules in `src/index.css`: `font-family: 'IM Fell English'`, weight 400, normal and italic, `src: url('/fonts/im-fell-english/…') format('truetype')`, `font-display: swap`. Preload the roman file in `index.html` (`rel="preload" as="font" type="font/ttf" crossorigin`). No request leaves this site.
- `--font-display` starts with `'IM Fell English'` and keeps the old stack behind it. It is used **only** for headings (h1 to h3), the tagline and people's names, at 18 px or more, weight 400 (no fake bold: "me" is marked by the frame). Buttons, labels, form text, chips and all medical text use the body font; take `font-display` out of the button and label classes.
- `html { font-variant-numeric: lining-nums }`, so ages and years are easy to read.
- Give headings a fixed line height, so the page does not jump when the font arrives.

## R — The pure API (exact)
Face units: x to the right, y up, the middle of the face near (0, 0), the eyes at (±0.235, 0.112). `bump(x,y,cx,cy,sx,sy) = exp(−((x−cx)/sx)² − ((y−cy)/sy)²)`. `smooth(a,b,x)`: `t = clamp((x−a)/(b−a), 0, 1)`, result `t²(3−2t)`; it also works when a > b. `ax = |x|`. All `heights.ts` results must match to 1e-9.

### `heights.ts`
- `smooth`, `bump`, and
  - `hash2(ix, iy)`: `n = (imul(ix|0, 374761393) + imul(iy|0, 668265263)) | 0; n = imul(n ^ (n >>> 13), 1274126177); ((n ^ (n >>> 16)) >>> 0) / 2³²`
  - `noise(x, y)`: value noise on that lattice with `u = f²(3−2f)` (x first, then y)
  - `fbm(x, y)`: 4 octaves, amplitude 0.5 halving, after each octave `x = 2.03x + 7.1`, `y = 2.03y + 7.1`
- `interface FaceShape { seed: number; gaunt: number }`
- `faceHeight(x0, y, {seed, gaunt})`: `x = x0 + 0.016·sin(2.7y + 5·seed)`, `ax = |x|`, `jaw = 1 + (0.64 + 0.05·sin(9·seed) − 1)·smooth(0.1, −0.95, y)`, `r = 1 − (x/(0.6·jaw))² − ((y+0.02)/0.9)²`. If `r < −0.6` the height is 0. Otherwise `0.6·√max(r,0)` plus:

| Part | Term |
|---|---|
| brow | `+0.055·bump(ax,y, 0.21,0.28, 0.18,0.05)` |
| socket | `−(0.1+0.12·gaunt)·bump(ax,y, 0.235,0.13, 0.15,0.105)` |
| eyeball | `+0.085·bump(ax,y, 0.235,0.115, 0.095,0.062)` |
| cheekbone | `+(0.03+0.06·gaunt)·bump(ax,y, 0.41,−0.03, 0.12,0.075)` |
| hollow cheek | `−0.13·gaunt·bump(ax,y, 0.36,−0.33, 0.12,0.18)` |
| temple | `−0.06·gaunt·bump(ax,y, 0.52,0.34, 0.1,0.17)` |
| nose, `t = clamp((0.24−y)/0.42, 0, 1)` | `+(0.03+0.17t)·exp(−(ax/(0.04+0.045t))²)·smooth(−0.265,−0.185,y)·smooth(0.36,0.18,y)` |
| nostril wing, nostril | `+0.07·bump(ax,y, 0.083,−0.19, 0.045,0.04)`, `−0.06·bump(ax,y, 0.048,−0.232, 0.022,0.014)` |
| fold beside the mouth | `−0.03·bump(ax,y, 0.2−0.14(y+0.3),−0.33, 0.035,0.14)` |
| lips | `+0.045·bump(x,y, 0,−0.395, 0.16,0.032)`, `+0.055·bump(x,y, 0,−0.5, 0.13,0.036)`, `−0.06·bump(x,y, 0,−0.447, 0.17,0.013)` |
| chin | `+0.06·bump(x,y, 0,−0.72, 0.13,0.09)` |

- `bodyHeight(x, y)`: the larger of `0.3·√max(0, 1−(x/0.27)²)·smooth(−0.35,−0.6,y) − 0.12` (neck) and `0.42·√max(0, 1−(x/1.12)²−((y+1.72)/0.8)²)` (shoulders)
- `hairHeight(x, y, woman)`: 0 if `y < −0.28`; else the larger of `0.5·√max(0, 1−(x/a)²−((y−0.1)/b)²)` with `a,b = 0.7,0.96` (woman) or `0.645,0.93`, and, for a woman only, the bun `0.3·√max(0, 1−(x/0.2)²−((y−1.02)/0.174)²)`; times `smooth(−0.28,−0.05,y)`
- `clothHeight(x, y, seed, breath)`:
  - `rx = 0.6 + 0.42·smooth(−0.25,−1.25,y)`; `head = 0.64·√max(0, 1−(x/rx)²−((y+0.16)/k)²)`, `k = 1.12` if `y > −0.16` else `1.75`; `shoulders = 0.4·√max(0, 1−(x/1.25)²−((y+1.75)/0.95)²)`
  - `m = clamp(0.5 + 0.5(head−shoulders)/0.22, 0, 1)`; `on = smooth(0, 0.1, max(head, shoulders))`; if `on` is 0 the height is 0
  - `h = shoulders + (head−shoulders)m + 0.11·m(1−m)`, then, each times `on`: `−0.2·bump(ax,y, 0.23,0.14, 0.135,0.105)`; `+(0.02+0.13t)·exp(−(ax/(0.06+0.05t))²)·smooth(−0.3,−0.17,y)·smooth(0.36,0.18,y)` with `t = clamp((0.28−y)/0.45,0,1)`; `−(0.1+0.16·breath)·bump(x,y, 0,−0.5, 0.125, 0.165+0.02·breath)`; `+0.04·bump(ax,y, 0.38,−0.05, 0.13,0.1)`; folds `+0.045·sin(46·atan2(x, y+1.9) + 3·noise(3x+seed, 3y+seed) + 8·seed)·smooth(0.3,−1.1,y)`; `+0.02·sin(13x + 9y + 4·noise(2.2x+seed, 2.2y+seed))·smooth(0.9,0.2,y)·(1 − 0.8·bump(x,y, 0,−0.05, 0.42,0.6))`; `+0.01·(noise(9x,9y) − 0.5)`. Never below 0.
- `paperHeight(x, y, seed, amount)`: `paper = 0.01·noise(9x,9y)`; if `amount` is 0 that; else `f = max(0, faceHeight(x,y,{seed, gaunt: 0.95}) − 0.1·bump(x,y, 0,−0.48, 0.11,0.13))` and the result is `f·smooth(0,0.34,f)·amount·0.62 + paper`

### `look.ts`
- `seedOf(id)`: 32-bit FNV-1a over UTF-16 code units, divided by 2³²
- `type PortraitKind = 'living' | 'dead' | 'covered'`; `portraitKind(person)`: a placeholder is `'covered'` (whatever `living` says), else living or dead
- `interface PortraitLook extends FaceShape { kind; woman: boolean; beard: boolean }`; `portraitLook(person)`:
  - `seed = seedOf(person.id)`; `woman`: sex female, or sex unknown and `seed < 0.5`
  - `gaunt`: 0.12 for the living, else 0.95
  - `beard`: a dead man, born before 1900 (or, with no birth year, died before 1930), and `(seed·7) mod 1 < 0.6`
  - nothing else about the person may change it
- `type Eyes = 'closed' | 'open' | 'staring'`; `eyesOf(kind, watching, blackout)`: covered → closed; living → open; dead → staring when watching or in the blackout, else closed. `EYE_OPENNESS = { closed: 0, open: 0.82, staring: 1.45 }`

### `bake.ts`
- `type Picture = 'face' | 'cloth' | 'cloth-breath' | 'paper' | 'paper-face'`; `HEIGHT_SCALE = 1.02`
- `heightAt(picture, look, x, y)`: face = `max(faceHeight, bodyHeight, hairHeight, 0)`; cloth = `clothHeight(…, 0)` / `(…, 1)`; paper = `paperHeight(…, 0)` / `(…, 1)`
- `paleAt(picture, look, x, y)`, how pale the surface is:
  - **cloth:** where `clothHeight(x,y,seed,0) < 0.004`: `0.05 + 0.05·fbm(2.2x+seed, 2.2y+seed)`; else `0.82·(0.95+0.1(noise(60x,60y)−0.5))·(0.86+0.28(fbm(3.5x+seed,3.5y+seed)−0.5))·(1−0.45·smooth(−0.5,−1.35,y))`, times `1 − c·bump(x,y, 0,−0.5, 0.1,0.13)` with `c` = 0.22 (cloth) or 0.55 (cloth-breath), times `1 − 0.4·bump(ax,y, 0.23,0.13, 0.11,0.085)`
  - **paper:** `0.62 + 0.2(fbm(14x,14y)−0.5) − 0.26·smooth(0.45,0.75, fbm(1.6x+3, 1.6y+3)) − line`; `line = 0.12·smooth(0.012, 0, |v − ⌊v⌋ − 0.5|·0.2)`, `v = 5(y + 0.02·noise(4x,4y))`
  - **face:** in this order, with `fh = faceHeight`, `bh = bodyHeight`, `strands = fbm(26x+3·seed, 5y+3·seed)`:
    1. `pale = 0.8 + 0.1(fbm(9x+seed, 9y+seed) − 0.5)`, times `1 − 0.28·gaunt·bump(ax,y, 0.235,0.1, 0.15,0.09)`, times `1 − 0.55·bump(ax,y, 0.225, 0.285+0.02·sin(11·seed), 0.125,0.022)`, times `1 − 0.65·bump(x,y, 0,−0.447, 0.15,0.01)`
    2. where `bh > fh`: `coat = 0.1 + 0.05·strands`; `collar` = 0 unless `−1.2 < y < −0.8`, then `smooth(0.035, 0, |ax − (0.16+0.3(−0.8−y))|)`; `pale` = 0.66 if `y > −0.86` and `ax < 0.26`, else `coat + (0.72−coat)·collar`
    3. where `max(fh, bh) < 0.004`: `0.05 + 0.06·fbm(2.2x+seed, 2.2y+seed)`
    4. hair: `edge` = `0.46 − 1.25·max(ax−0.05, 0)^1.35` (woman) or `0.5 − 0.75x² + 0.04·sin(9x+4·seed)`; `head = smooth(0, 0.03, 1−(x/a)²−((y−0.1)/b)²)` with `a,b` as in `hairHeight`; `hair = head·smooth(edge−0.02, edge+0.03, y)`, at least `head·smooth(0.44,0.49,ax)·smooth(−0.28,−0.18,y)` (woman) or `head·smooth(0.49,0.53,ax)·smooth(−0.02,0.06,y)` (man), at least the bun `smooth(0.205, 0.19, hypot(x, 1.15(y−1.02)))` (woman); with a beard, where `fh > 0.004` and `y < −0.22`, at least `smooth(−0.3,−0.4, y−0.45ax²)·(1−bump(x,y, 0,−0.44, 0.12,0.05))·(0.55+0.45·strands)`
    5. `hairPale` = `0.55+0.25·strands` with a beard, else `0.1+0.2·strands`; result `pale + (hairPale−pale)·hair`
- `bake({ picture, look, width, height, scale, centerX, centerY }) → Uint8ClampedArray` (RGBA). `step = scale/height`. Pixel (i, j), **row 0 at the top**, is the face point `((i+0.5−width/2)·step + centerX, (height/2−j−0.5)·step + centerY)`. With central differences of `heightAt` one pixel either side (`dx`, `dy`, y up) and `len = hypot(dx, dy, 1)`: R = `0.5−0.5dx/len`, G = `0.5−0.5dy/len`, B = `height/HEIGHT_SCALE`, A = `paleAt`; each clamped to 0..1 and rounded to 0..255. Must match the reference within 1.

### `shade.ts` and `shader.ts`
One light, two ways: `FRAGMENT`/`VERTEX` for WebGL 1, and `shade(baked, options) → Uint8ClampedArray` (opaque RGBA) for browsers without WebGL. `ShadeOptions = { width, height, scale, centerX, centerY, light: [x,y], lit, ambient, open: number | null, tone: 'silver'|'warm'|'paper', day }`. For each pixel, with N from R/G (`nz = √max(0.02, 1−nx²−ny²)`), height `h`, paleness `p`, face point P:
1. `L` = from (P, h) to (light, 0.95); `d` its length; `fall = 1/(1+0.34d²)`.
2. Shadow `s`: 6 steps `t = 0.075·k` along L (normalised); `s = min(s, clamp(0.5 + 8(h + Lz·t − height there), 0, 1))`.
3. `lit' = lit·max(N·L, 0)·(0.1+0.9s)·fall·1.75`; `under = max(N·(0,−0.9216,0.3871), 0)·ambient + (0.5+0.5ny)·ambient·0.12`; `lum = (lit'+under)·p`; where `h < 0.004` and the tone is not paper, `lum = lit·fall·p·1.1 + (day ? 0.34 : 0)`.
4. Eyes (when `open` is not null), centred at (sign(x)·0.235, 0.112): lids `top = 0.052·open·w`, `bottom = −0.038·open·w`, `w = 1 − ex²/0.0156`, `|ex| ≤ 0.122`, shown when `open ≥ 0.05`; white, then an iris of radius 0.05 that moves with the gaze by (0.052, 0.030), a pin-point pupil (0.011–0.015 silver, 0.020–0.024 warm), a dark lash line. **Silver** irises are pale and keep a glint in the dark; warm ones are dark.
5. Tone: paper `mix((.02,.012,.006),(1,.83,.58), 1.15·lum)`; others `t = 1−exp(−1.55·lum)`, silver `mix((.012,.016,.020),(.83,.92,.94),t)`, warm `mix((.030,.016,.008),(1,.84,.62),t)`.

The WebGL program also: mixes two baked pictures (`uMix`); slides the texture by `gaze·(h−0.25)·turn/units` so the head seems to follow (`turn` 0.34); masks to an oval and darkens its rim; eats the rim of silver pictures a little; adds film grain that changes 12 times a second. **It only reads the baked bytes: one loop of at most 8 steps, no noise functions, no `pow` (a negative base is undefined on real GPUs), one `uniform sampler2D` line.**

### `scene.ts`
- `approach(current, goal, dtMs, tauMs)`: `current` if `dtMs` is not above 0; else `current + (goal−current)(1−exp(−dtMs/tauMs))`, and exactly `goal` when within 0.001
- `lightIn(box, pointer, scale, centerX, centerY)`: the pointer in the picture's face units (`unit = scale/box.height`); `gazeTo(box, pointer, reach = 320)`: each axis clamped to −1..1, y up
- `watchersOf(findings, highlighted | null)`: the highlighted ids when there are any, else every `relatives[].personId` of every finding
- `faceAmount(answers, needChecking)`: 0 unless `answers > 0`; else the checked share, 0..1
- `BLACKOUT = { dim: 500, dark: 900, relight: 800, total: 2200 }`; `blackoutAt(ms)` → `{ phase, lit, eyes, reveal }`: **dim** `lit` 1→0, eyes false, reveal 0; **dark** `lit` 0, eyes true, reveal 0; **relight** `lit` and `reveal` 0→1 (linear), eyes true; **done** 1, false, 1. Times before 0 count as 0.
- `needsFrame({ pageVisible, reducedMotion, anyOnScreen, settling, blackout, breathing, msSincePointer, msSinceDraw })`: false when the page is hidden, nothing is on screen or motion is reduced; true in a blackout, while settling, or within 1500 ms of the pointer; otherwise only `breathing && msSinceDraw >= 48`

### `lamp.ts`
`type Lamp = 'night' | 'day'`; `LAMP_KEY = 'ancestors-warning.lamp'`; `readLamp(storage: () => LampStorage)`: `'day'` only for exactly `'day'`, else `'night'`, also when anything throws; `writeLamp(storage, lamp)` never throws; `otherLamp`.

## C — The pieces
- **`renderer.ts`**: the only `getContext('webgl')` in the app: one canvas off the page, `preserveDrawingBuffer`, shared by everything; each portrait has its own 2D `<canvas aria-hidden="true">` and copies from it (`drawImage`). On `webglcontextlost` (prevent the default) or without WebGL, pictures are drawn once with `shade()`.
- **`bake.worker.ts`** through `new Worker(new URL('./bake.worker.ts', import.meta.url), { type: 'module' })`: baking (50–150 ms a picture) never blocks the page. Bytes are cached by everything that changes them. If a worker cannot start, bake on the main thread when idle. Until a picture is ready its frame is simply dark, at its final size; then it fades in with the tokens.
- **A single stage** (one `requestAnimationFrame` loop) draws what is on screen, only when `needsFrame` says so. It measures boxes once per frame, reads the pointer in one passive listener and never sets React state per frame. With no pointer yet, the light drifts slowly near the middle of the page; on touch the light stays where it was last touched. Reduced motion: no loop; pictures are drawn once per change with the light at (0.6, 0.9), no gaze, eyes simply open or closed.
- **`Portrait`** (`person`, `watching`, `size: 'tree' | 'list'`, `dimmed`): `size="tree"` 150 × 196 px, `"list"` 76 × 99 px (60 × 78 below 420 px), oval, wooden frame with a thin brass line. Baked at 160 × 208, `scale` 2.28, centre (0, 0.1). Lights: `lit` 1.1 (+0.18 for the living) × flicker; `ambient` at night: dead 0.3, covered 0.5, living 0.42; in daylight 0.95. `dimmed` (a colour group is chosen and this person is not in it): `lit × 0.25`, `ambient × 0.35`. Tone: living warm, others silver. Gaze, eyelids and reveals move with `approach` (tau about 180 ms). Watching people (dead or living) look at the candle; others look straight ahead.
- **`CoveredFace`**: the breathing cloth behind the page header, at night only. Baked twice (`cloth`, `cloth-breath`, seed 0.4, 400 × 220, `scale` 2.5, centre (0, −0.35)), mixed by `0.5 + 0.5·sin(1.25·seconds)`, drawn at half resolution, turning towards the candle. With no people recorded the header is tall (about 30 rem) and the title stands below the face on a scrim that reaches the page colour; otherwise the scene sits behind the normal header, its light multiplied by 0.38 so header text keeps at least 4.5:1, and the header does not grow.
- **`PaperFace`** (`amount`): a sheet of paper, 220 px high (260 from 640 px), with the face on the right (or centred when the sheet is narrower than 2.6 face units); `paper` and `paper-face` mixed by `amount`, which moves with `approach` (tau 400 ms).
- **`LampSwitch`**: a 44 px text button in the header: the words say what it switches to.
- **The flame** (`.haunt-flame`): a small flame that follows a fine pointer over the header scene and the tree only, at night, when motion is welcome; `pointer-events: none`; it hides over controls. Its flicker loops with `--motion-sweep` and `--motion-ease-in-out` (no literal times), under `prefers-reduced-motion: no-preference`.

## S — Where everything goes
| Place | What |
|---|---|
| Header (`App.tsx`) | `CoveredFace`, `LampSwitch`. The nav, title and status line keep their words and order. |
| My family (`PersonCard`) | A `list` portrait beside the name. |
| Family tree | The dark wall. `TreePersonButton`: a `tree` portrait on the left and the text on the right, straight on the wall (no card box); `CARD` becomes 328 wide (`gapX` 16, smallest height 214) and the whole tree still shares one height. Who watches: `watchersOf(evaluateRules(family), highlight ids)`. A watching card that is not highlighted also shows `copy.card.watching`; a highlighted one keeps "Behind this question". States: me = a wider frame line in `--focus`; selected = `--ghost-soft` behind the text; placeholder keeps its words; faded = `dimmed` and soft ink; a chosen group keeps its band. Above the tree, a small legend with the three lines of `copy.tree`. |
| Person details (`PersonDetails`) | When the person is behind any finding: `copy.details.heading`, the titles of those findings, and the button `copy.details.open`, which opens Questions for your doctor at that finding (Step 10 class M: scroll, focus, flash). |
| Reading (`ProgressPanel`, whole page only) | `PaperFace`: `amount` 0.25 × the downloaded share while downloading, 0.3 while starting, 0.45 while reading. |
| Review (`CertificateReview`) | `PaperFace` above the answers with `amount = 0.45 + 0.55·faceAmount(answers, need checking)`, and the line `copy.paper.check`. |
| Ask your elders | A `list` portrait beside each person's name, not printed. |
| Saving a certificate | The **blackout**, once, when the tree opens with a newly recorded dead person (including a placeholder that now has a name): `blackoutAt` drives the candle, every dead portrait's eyes and the new portrait's change from cloth to face. The page behind is dimmed by at most 45 % (text keeps 4.5:1), the status line "added" is there from the start, and the card does not also play Step 10's develop. Any key, press, wheel or touch ends it at once. In daylight, with reduced motion or without WebGL: no blackout, the new portrait just cross-fades. |
| Dialogs | At night the backdrop is darker (`rgb(0 0 0 / 0.78)`). |
| Print | No portraits, scenes, flame or dark colours: `.haunt` is `display: none` and the printed pages look as before. |

## T — The new words (`src/content/haunting.ts`, exactly)
```ts
export const hauntingCopy = {
  lamp: { toDay: 'Switch to daylight', toNight: 'Switch to candlelight' },
  tree: {
    watching: 'Silver face, open eyes: their record is part of a question for your doctor.',
    covered: 'Under a cloth: not recorded yet.',
    drawn: 'All faces are drawings. They are not real photos of your family.',
  },
  card: { watching: 'Part of a question for your doctor' },
  details: { heading: 'Part of these questions for your doctor', open: 'Open Questions for your doctor' },
  paper: { check: 'Each answer you check makes the face clearer.' },
} as const;
```

## Acceptance (Claude verifies)
1. Hidden tests: every R function against the reference (heights to 1e-9, baked bytes within 1), the colours and contrast of L, privacy (no requests, no randomness or clocks in the pure files, only `look.ts` reads the person), one WebGL context, worker, print, wiring, T, E4. All earlier hidden suites (Steps 2–10) still pass.
2. P1 measured on 40 people. In a browser at 1280 × 800 on this machine (Intel HD 5500), example family, candle moving: the header, the tree and the review sheet each keep a 95th-percentile frame of at most 20 ms; a resting page with nothing breathing on screen draws no frames; no layout shift when portraits appear; no long task above 100 ms from baking.
3. The path: first visit (tall header, breathing face) → example family → tree (the right people stare; legend; details list their questions) → read the Kane sample → check answers (the face comes through) → save → blackout → the new face; skipping it with a key.
4. Daylight, 375 px, wide, reduced motion, no WebGL, keyboard only, print preview, `prefers-contrast: more`.
