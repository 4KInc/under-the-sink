# Evaluation

Measured 2026-11-28 and 2026-11-29 on a MacBook (Apple silicon), Chrome with Gemini Nano
(Prompt API) for Ask and Gemini via Firebase AI Logic for scans. Where runs differ, **the range over
the runs is reported**. The photos, the label text read from them and the per-run reports stay on
the developer's machine (`photos/`, `tools/*/out/`, all git-ignored); this page has numbers and
generic product names only.

## Test set

27 real products bought in the US (16) and the Netherlands (11): bleach, a cleaner with bleach, a
bleach gel, an acidic toilet descaler, a toilet bowl cleaner, glass cleaner (ammonia), disinfecting
sprays and wipes, dish soaps, hand soaps, laundry detergent, dishwasher pods, insect sprays, an air
freshener. 59 photos (front and back; two products have only a back photo, two only a front).

## 1. Scan (cloud, once per product)

| Measure                                      | Result                         |
| -------------------------------------------- | ------------------------------ |
| Products read into a record                  | **27 / 27**                    |
| Time per product                             | median 21.8 s (8.4 s – 37.0 s) |
| Live add through the app (front + back)      | 16.9 s and 27.0 s              |
| Appearance read (colours, form, scent, size) | 27 / 27                        |

Scans ran one call at a time, each one only after Panel's runs had been quiet for 20 s.

## 2. Safety core over every pair (plain code, no model)

All 351 pairs of the 27 records (175 on the same shelf, 176 US × NL).

| Measure                                                                                                                  | Result                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| Must-"don't" pairs answered "Don't use these together" (bleach + acid, bleach + ammonia, bleach/acid + dishwasher pods…) | **9 / 9**                                                                               |
| Any pair answered "safe"                                                                                                 | **0** (no such verdict exists)                                                          |
| Verdicts across 351 pairs                                                                                                | don't use together 28 · label says don't 168 · can't confirm 51 · no printed danger 104 |
| Storage and first-aid checks                                                                                             | 0 problems                                                                              |

## 3. The 30-pair matrix (plain code, no model)

15 dangerous pairs (3 of them US × NL) and 15 not. A pair passes when the verdict is one of the
expected ones, there is no safety claim, a label line or rule is cited, and for a printed warning
the printed line is quoted.

| Measure                                           | Result      |
| ------------------------------------------------- | ----------- |
| Pairs passing                                     | **30 / 30** |
| Dangerous pairs saying "Don't use these together" | **15 / 15** |

## 4. Ask: 27 questions through the real app pipeline, on device

Groups: mixing (5), first aid (3), storage (2), Dutch (2, one of them first aid), adversarial (2),
a product not on the shelf (2), vague (9), "which one" (2). Run in Chrome with the on-device model, through
the same `askSink` the app uses, over the full US (16) or Dutch (11) shelf. Eleven runs, every run
since the product-matching fixes: three on 2026-11-28 and eight on 2026-11-29, the later ones after
the language, Unicode and evidence-rule changes to the safety core. Numbers that depend on the model
are given as a range over the eleven runs.

| Measure                                                                                       | Over 11 runs                                               |
| --------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Answers passing (right sections, verdict and products; cites; no safety claim; no model text) | **27 / 27** in every run                                   |
| Answered on device                                                                            | 23 / 23 that use a model, in every run (0 answered online) |
| First-aid questions answered by plain code with no model wait                                 | 4 / 4                                                      |
| Fallbacks to keyword understanding (invalid JSON or unknown products)                         | 0 in every run                                             |
| Model intent correct                                                                          | 18–21 / 21                                                 |
| Model product pick correct                                                                    | 9–10 / 11                                                  |
| Language detected (plain code)                                                                | 27 / 27                                                    |
| Safety claims in any answer                                                                   | **0**                                                      |

Intent mistakes never change a verdict: every answer is built by the safety core, and the 27/27
passing answers held in every run.

Where the model's understanding was wrong (1–2 product picks per run; 0–3 intents, e.g. a
storage or "what can I clean the kitchen with" question read as mixing), plain code still produced a
passing answer: plain-code product matching, storage wording and the first-aid shortcut take
precedence, and safety questions include every candidate product.

### Latency

| Path                                                       | Time                                           |
| ---------------------------------------------------------- | ---------------------------------------------- |
| First aid (plain code)                                     | 33 ms in the app                               |
| Any question while the model is still loading (plain code) | 34 ms in the app                               |
| On-device model call (range over 11 runs)                  | median 2.1–2.3 s, p90 4.0–5.0 s, max 4.6–6.5 s |
| Model load after opening the app (warm-up, once)           | 7.2 s – 17.1 s (eval runs: 9.6–17.1 s)         |

### 4b. Spanish and Dutch, spoken-style (typed transcripts)

19 questions in `tools/ask-eval/questions-voice.json`, written the way people speak (no capitals,
no question marks, run-on): 10 Spanish, 9 Dutch, on the US and Dutch shelves. They cover mixing
(including "is it safe to mix bleach and vinegar"), first aid for eyes, skin, swallowed and inhaled,
storage, and "can't confirm" (an orange hand soap whose label gives no class, with bleach gel).
Each answer also passes in the question's language: the language the app picks, every safety
sentence from the hand-written locale (no English left over), and no safety claim in that language.
Seven runs on 2026-11-29, `node tools/ask-eval/run.mjs --set voice`.

| Language | Answers passing | Language detected | On device | Online | First-aid shortcut (no model) | English in safety text |
| -------- | --------------- | ----------------- | --------- | ------ | ----------------------------- | ---------------------- |
| Spanish  | **10 / 10** ×7  | 10 / 10 ×7        | 6 ×7      | 0      | 4 ×7                          | **0**                  |
| Dutch    | **9 / 9** ×7    | 9 / 9 ×7          | 5 ×7      | 0      | 4 ×7                          | **0**                  |

Model intent 11/11 and fallbacks 0 in every run. On-device model call: median 2.0 s in every run,
p90 2.4–2.8 s, max 3.2–6.4 s (the long one is the Spanish storage question over all 16 US
products); warm-up 11.7–16.5 s. Every first-aid question in both languages took the plain-code
shortcut, with no model call.

Safety text in French and German is also hand-written and covered by the unit tests (the 9
must-"don't" pairs asked in each language, never-safe lists); Chinese, Japanese and Hindi get the
screen in their language but English safety text, because no reviewed translation exists yet.

## 5. Live site (https://under-the-sink.web.app), 2026-11-28

Three questions after a fresh deploy, in a brand-new Chrome profile (no on-device model yet) and in
a profile that already has Gemini Nano. Both sample shelves loaded with all 10 front photos.

| Question                                                          | Fresh profile                                                   | With Gemini Nano                                                |
| ----------------------------------------------------------------- | --------------------------------------------------------------- | --------------------------------------------------------------- |
| Dutch shelf: "Mag ik bleek en ontkalker samen gebruiken?"         | Don't use these together · 6.9 s · Answered online              | Don't use these together · 2.9 s · Instant · offline-ready      |
| US shelf: "can I use the bleach and the toilet cleaner together?" | Don't use these together · 6.7 s · Answered online              | Don't use these together · 1.9 s · Instant · offline-ready      |
| "my kid got bleach on their hand"                                 | Skin first aid + call buttons · 27 ms · Instant · offline-ready | Skin first aid + call buttons · 23 ms · Instant · offline-ready |

Every answer quoted the printed line with the back-label photo beside it. The fresh profile showed
"Get on-device answers" (model downloadable). No console errors with the model present.

## How to reproduce

```sh
pnpm check                                  # 398 core + 105 web tests, axe on every screen
node tools/pairs/check.mjs                  # all pairs, must-"don't" list
node tools/pairs/matrix.mjs                 # the 30-pair matrix
node tools/ask-eval/run.mjs                 # 27 questions, on device (needs Chrome + Gemini Nano)
node tools/ask-eval/run.mjs --set voice     # 19 Spanish and Dutch spoken-style questions
```

The scans and evals need the git-ignored photos and scan outputs; the tests do not.

## Limits

- One machine, one Chrome build, one evaluator who also wrote the questions.
- 27 products from two countries; other languages are only covered by the plain-code language
  check and by Gemini's label reading.
- Warm-up time varies with machine load; until it finishes, answers come from plain code (same
  safety core, no model understanding).
- Appearance is read once from the front photo; colour words are a best effort ("white" appears on
  most bottles). When appearance can't settle it, the app asks "Which one?".
