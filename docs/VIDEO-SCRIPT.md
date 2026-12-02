# Demo video: voice-over, editing and upload scripts

For the Kiroween 2026 submission of **Ancestors' Warning** (https://ancestors-warning.vercel.app, code: https://github.com/y407460986-dev/ancestors-warning). Under 3 minutes, English, public on YouTube.

Written by Claude and Gemini together: Claude's draft and Gemini's independent draft, merged. The picture is finished: it was recorded from the live app by script and checked frame by frame. **The bot only needs to voice it, mix it and upload it.**

Files:
- `ancestors-warning-clean.mp4`: the picture for the voice-over (1600 × 900, 30 fps, 2:38.6, no sound, no captions; sped-up parts carry a small "× speed" label top right).
- `ancestors-warning-demo-captioned.mp4`: the same story with burnt-in captions and no voice (2:39). Use it only if there is no voice-over.
- `VIDEO-CAPTIONS.srt`: English captions for YouTube, timed to the voice-over.

---

## Part 1. Voice-over

**Voice:** warm, calm, intimate documentary storyteller; a little hushed in the dark moments; never a sales or tech-ad tone. About 140 words a minute. Leave the pauses in.

**How to make it:** generate **one audio file per line** (`vo_01.wav` … `vo_18.wav`), not the whole script at once, and place each file at its start time. If a line runs past the next line's start, speed only that line up (at most 1.06×) or shorten the pause before it; never move the picture.

**Say it like this:** 1912 "nineteen twelve"; PaddleOCR "Paddle O-C-R"; Kiro "KEE-roh"; dilatation "dil-uh-TAY-shun"; 12b "twelve B"; Ashdown "ASH-down".

| File | Start | Picture | Line |
|---|---|---|---|
| vo_01 | 0:00.6 | Title card | The dead left us warnings. |
| vo_02 | 0:04.6 | The candlelit 1912 certificate | Almost everyone says family health matters. Only three in ten write it down. Yet the record often exists, like this 1912 death certificate. |
| vo_03 | 0:15.0 | "Read this certificate" | Ancestors' Warning reads it in your browser, with PaddleOCR. |
| vo_04 | 0:19.9 | Reading, 16× speed | No server, no language model. Nothing leaves your device. |
| vo_05 | 0:25.8 | The words fly into the form | Each detail lifts off the paper, into its place. |
| vo_06 | 0:31.2 | Correcting the cause of death | Old handwriting is hard, so you check every detail. Fix the cause, and the dead words speak: an enlarged, weakened heart. |
| vo_07 | 0:40.8 | Correcting the names | Her name. Her father. Her mother: not known. |
| vo_08 | 0:45.9 | Alex, then Ruth, then saving | Start with yourself. Add the relatives you know, even if all you have is a name. Then say who she was to you. |
| vo_09 | 1:03.4 | The tree grows, the portraits turn | One certificate, and the family grows… and the ancestors turn to look at you. |
| vo_10 | 1:13.9 | The fictional example family | Here is a fictional family, four generations deep. |
| vo_11 | 1:19.7 | Old plates, then threads | Every ancestor is an old photographic plate; those behind a question open their eyes. Choose an illness, and threads run down the family, to you. |
| vo_12 | 1:31.4 | Questions for the doctor | Seven cited guideline rules turn your family into questions for your doctor. Never a diagnosis. Consumption, an infection, even gets a reassurance. |
| vo_13 | 1:42.0 | A question's relatives in the tree | Each question names the relatives behind it, right on the tree. |
| vo_14 | 1:49.0 | Elders, then letters | Ask your elders while they can still answer. Write to the living relatives who share the risk. The app never sends a thing. |
| vo_15 | 2:00.5 | Record page, then daylight | And keep it, like the record page of the old family Bible. By candlelight, or by daylight. |
| vo_16 | 2:09.6 | Card "Built with Kiro" | Built spec by spec in Kiro: twelve specs, steering, seven agent hooks, twelve hundred tests. Kiro wrote steps one to twelve. Claude Code checked each one, and built the last. |
| vo_17 | 2:23.6 | Card "How well it reads" | On twenty real certificates, it gets forty-six percent at least half right. So it's a first draft: you check every detail. |
| vo_18 | 2:33.8 | End card | The dead left us warnings. Now we can read them. |

About 300 words. Do not add claims that are not here: nothing about accuracy beyond these numbers, no "diagnoses", no "detects disease", no "AI reads your records".

---

## Part 2. Editing and mixing

1. **Video track:** `ancestors-warning-clean.mp4`, unchanged.
2. **Voice track:** `vo_01` … `vo_18` at their start times (± 0.3 s). Mono, centred, high-pass at 80 Hz, light compression (3:1).
3. **Music track:** royalty-free only (YouTube Audio Library with "Attribution not required", Pixabay Music, or FreePD/CC0). Dark chamber or warm gothic minimal: slow cello drone and sparse felt piano, 62–72 BPM, minor key, no drums, no synth hits, no horror screams. Fade in over 2 s; under the voice keep it about 12–14 dB lower (−26 to −28 LUFS); let it rise 3–4 dB in the pauses at 1:02–1:03 (before the tree) and at the end; fade out over the last 2 s.
4. **Sound effects (optional, CC0 only, very quiet, about −24 dBFS):** a paper rustle at 0:04 (the certificate), a soft low swell at 1:02 (the candle goes out, the ancestors look). Nothing else; no click sounds or whooshes.
5. **Loudness:** whole mix −14 LUFS integrated (−14.5 to −13.5), true peak at most −1 dBTP.
6. **Export:** MP4 with the index at the start ("faststart"); H.264 High, yuv420p, BT.709; 1920 × 1080 (scaled up from 1600 × 900) or 1600 × 900; 30 fps; CRF 18 or 12–15 Mbit/s; keyframe every 2 s; audio AAC-LC 48 kHz stereo 192–256 kbit/s. Length must stay under 3:00 (it is 2:38.6).

With FFmpeg, after mixing to `master.wav`:

```
ffmpeg -i ancestors-warning-clean.mp4 -i master.wav -map 0:v -map 1:a -vf scale=1920:1080:flags=lanczos -c:v libx264 -profile:v high -pix_fmt yuv420p -crf 18 -g 60 -c:a aac -ar 48000 -b:a 192k -af loudnorm=I=-14:TP=-1.0:LRA=7 -movflags +faststart -shortest ancestors-warning-kiroween-2026.mp4
```

---

## Part 3. YouTube upload

1. Upload as **Private** first (uploads from an unverified API app are locked to Private anyway). Upload `VIDEO-CAPTIONS.srt` as English captions.
2. **A person checks** in YouTube Studio: under 3:00, the voice in time with the picture, no clipping, the speed labels readable. Then set visibility to **Public**, and open the link in a private window to make sure it plays signed out.
3. Category: Science & Technology. Audience: not made for kids.
4. Paste the YouTube link into the Devpost form ("Video demo link").

**Title**

```
Ancestors' Warning: reading the health warnings in old death certificates (Kiroween 2026)
```

**Description**

```
The dead left us warnings. We help families read them.

Ancestors' Warning reads century-old handwritten death certificates inside your browser with PaddleOCR, explains their dead medical words with sources (135 archaic terms), rebuilds the family tree from the parents' names, and turns it into questions to ask your doctor, each citing its guideline. It never diagnoses. No server, no account, no language model: nothing leaves your device.

Try it: https://ancestors-warning.vercel.app
Code (MIT): https://github.com/y407460986-dev/ancestors-warning

Chapters
0:00 The dead left us warnings
0:04 A real 1912 certificate by candlelight
0:15 Reading in the browser (16× speed)
0:31 Correcting the reader; the dead words explained
0:45 Building the family from the certificate
1:13 A fictional four-generation family and its threads
1:31 Questions for your doctor
1:48 Questions for your elders, letters, the family record page
2:09 Built with Kiro
2:23 How well it reads
2:33 Try it

How well it reads: on 20 public-domain US death certificates (1906–1955, 225 handwritten answers), 46% are read at least half right, 31% wrong (50 of 69 marked "please check"), 24% missed. The reader is a first draft; a person checks every detail.

How it was built: 12 Kiro specs (EARS requirements, correctness properties), 6 steering files, 7 agent hooks, 1,227 tests including property-based ones, and the PaddleOCR MCP server as a reference reader during development. Kiro wrote Steps 1–12 from the specs; Claude Code (Anthropic) wrote the acceptance tests, finished Step 12b, built Step 13 (the reading room) from its Kiro spec, and wrote the accuracy evaluation.

The certificate shown is public domain (Wikimedia Commons). The example family is fictional. This is not medical advice.
```

**Tags**

```
Kiroween 2026, Kiro, family health history, death certificate, genealogy, family tree, PaddleOCR, in-browser OCR, WebGL, privacy, spec-driven development, hackathon
```

---

## Part 4. Only if the screen must be recorded again

The finished picture is recommended. If a new recording is needed anyway:
- **A real desktop browser, not headless:** Chrome or Edge with the GPU on (the desk is WebGL 2), 1920 × 1080 at 100 %, reduced motion off, the cursor visible, smooth mouse moves (no jumps), typing at 45–65 ms a letter.
- **Two clean private windows:** the example family's button only shows while nobody is recorded.
- **Warm-up:** read the certificate once first and reload (the OCR models, about 50 MB, download once); the recorded read then takes about a minute.
- **Do not scroll while a read finishes:** a word flies only when its box on the certificate and its place in the form are both on screen.

| # | Do this | Hold |
|---|---|---|
| 1 | Open the site. When the certificate on the dark desk is lit, move the pointer slowly over it. | 10 s |
| 2 | Click **Read this certificate**; wait without touching anything until the words have flown in. | read + 5 s |
| 3 | Scroll to **Cause of death**; click into it, select all, type `Acute cardiac dilatation`; wait for "Old words explained". | 10 s |
| 4 | **Full name** → `Margaret Burke`; **Father's name** → `John Kane`; **Mother's maiden name** → `Not Known`. | 12 s |
| 5 | **My family**: type `Alex`, **Start my family record**. **Add a relative**: `Ruth`, **Has died**, add. | 15 s |
| 6 | **Read a certificate** → **Add to my family**; "of": **Ruth (mother)**; relation: **They are the mother**; **Save to my family**. Then do nothing for 10 s. | 20 s |
| 7 | New private window: **Show a fictional example family** → **Family tree**; scroll the tree into view; pass the pointer over 4–5 portraits; click **Cancer and growths**; scroll back to the tree. | 15 s |
| 8 | **Questions for your doctor**: scroll slowly to the end; back to the top; **Show these relatives in the tree**; scroll to the tree. | 20 s |
| 9 | **Ask your elders**; **Questions for your doctor** → **Write to your relatives**; **Questions for your doctor** → **Printable family record**; **Switch to daylight**. | 20 s |

Cut it to the timings of Part 1, label every sped-up part, and add the four cards (title, "Built with Kiro", "How well it reads", end) as in `ancestors-warning-clean.mp4`.
