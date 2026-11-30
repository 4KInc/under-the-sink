# Under the Sink

**Snap your cleaning products once. Ask anytime: can I use these together? What do I do if…? In any
language, offline.** Photograph the front and back of each product once; from then on, ask in plain
words and Under the Sink answers from what is actually printed on the labels: a clear verdict, one
plain reason, and the label line it relied on, quoted, with the photo of the back label beside it
as proof.

**Bleach and an acidic toilet cleaner often sit a few centimetres apart.** Used together they
release chlorine gas, and the warning is on the back, in small type, sometimes in three languages.
Nobody reads it mid-clean. Ask "can I use the bleach and the toilet cleaner together?" and the
answer is "Don't use these together", with the toilet cleaner's own "Never use with chlorine bleach"
quoted from its label. When something has already gone wrong, a splash in the eyes or a child with a
bottle, the label's first aid and the call buttons (911, 112, Poison Control) appear at once, with
no model wait, and can be read aloud.

**It never says a mix is safe.** The model never writes a word of the answer; plain safety code
does, from hazard classes and printed lines. The best it will ever say is "No danger is printed on
these labels, but cleaners shouldn't be mixed. Use one, rinse, then the other." A label that doesn't
show what's inside gets "I can't confirm what's in it". A chemical you name that isn't on your shelf
("is it fine to mix bleach and vinegar?") is still answered, with the vinegar marked "Not on your
shelf".

**Any shelf, any language.** Tested on 27 real products from the US (English) and the Netherlands
(Dutch, French and German on one bottle). Ask in Dutch, get the answer in Dutch with the Dutch line
as printed: "Gebruik deze niet samen". Screens come in eight languages, and the safety text is
hand-written in the five that were reviewed.

Under the Sink is for anyone cleaning a home: parents, carers, people sharing a flat, and anyone
facing a shelf of products labelled in a language they can't read.

- **Try it:** https://under-the-sink.web.app (opens on a sample shelf; no sign-in; installable, and
  works offline once installed)
- **Android:** the judge APK on the
  [v0.1-judge release](https://github.com/4KInc/under-the-sink/releases/tag/v0.1-judge)
- **Demo video:** https://youtu.be/Edho8k9IgjY (2:56)
- Built for #BuildHybridAI 2026. Evidence: [docs/EVAL.md](docs/EVAL.md),
  [docs/ANDROID.md](docs/ANDROID.md)

## Screenshots

From real use: screen recordings on a Pixel and an iPhone recording, plus the web app in Chrome.

| Airplane mode on: it still answers                                                                                                                                                 | A product it had never seen                                                                                                                                |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ![Pixel quick settings with airplane mode on, beside the app answering "Don't use these together" for glass cleaner and chlorine bleach](docs/readme/phone-airplane.jpg)           | ![An iPhone recording of a phone in hand: a tub and tile cleaner read once, then "Don't use these together" with bleach](docs/readme/phone-never-seen.jpg) |
| **First aid comes first**                                                                                                                                                          | **Honest when a label is silent**                                                                                                                          |
| ![“My kid got bleach on his hand”: the emergency box with Call 911, Call 112 and Call Poison Control, then the label's skin first aid](docs/readme/phone-first-aid.jpg)            | ![Hand soap and bleach gel: "Don't mix them. I can't confirm what's in hand soap."](docs/readme/phone-cant-confirm.jpg)                                    |
| **It never calls a mix safe**                                                                                                                                                      | **Asked in Dutch, answered in Dutch**                                                                                                                      |
| ![“Is it fine to mix bleach and vinegar for extra cleaning”: "Don't use these together", vinegar marked "Not on your shelf"](docs/readme/phone-never-safe.jpg)                     | ![Dutch shelf on the phone: "Gebruik deze niet samen" for the bleach gel and the toilet descaler](docs/readme/phone-dutch.jpg)                             |
| **The web app: shelf and answer side by side**                                                                                                                                     | **The web app in Dutch**                                                                                                                                   |
| ![Web app: US sample shelf and "Don't use these together" for the chlorine bleach and the toilet bowl cleaner, with the printed warning quoted](docs/readme/dont-use-together.jpg) | ![Web app: Dutch sample shelf, asked in Dutch: "Gebruik deze niet samen" and the reason in Dutch](docs/readme/dutch.jpg)                                   |

The product photos are blurred here, because the real labels carry brand names and logos; in the
app they are sharp.

## How it works

**The expensive reading happens once in the cloud. Understanding each question happens on the
device. Plain code writes every answer.**

```mermaid
flowchart LR
  P["Front + back photo"] -->|"once per product"| G["Gemini (cloud)<br/>Firebase AI Logic"]
  G --> E["Evidence rule<br/>(plain code)"]
  E --> R[("Label record<br/>on your device")]
  Q["Your question"] --> N["Gemini Nano (on device)<br/>PREFER_ON_DEVICE"]
  N -->|"intent, products, exposure<br/>(enum-only, no words)"| C["Safety core<br/>(plain code)"]
  R --> C
  C --> A["Answer: verdict, reason,<br/>quoted label line + photo"]
```

1. **Scan (once per product, online).** Two photos, front and back, go to Gemini through Firebase
   AI Logic with a JSON schema. It reads the label into a record: what kind of product it is, the
   printed ingredients, hazard classes, the signal word, EU pictograms and H-statements, every
   printed mixing warning, the first aid and storage lines (word for word, with English), and what
   the front looks like (colour, form, scent, size). That is the only time a photo leaves the
   device.
2. **The evidence rule.** Before a record is saved, plain code keeps a hazard class only when the
   label shows printed evidence for it: a signal word, a GHS pictogram that covers it, a hazard
   statement or "do not mix" warning naming it, or a printed ingredient that maps to it. Anything
   else becomes unknown, which the answer turns into "I can't confirm what's in it". It can only
   remove a class, never add one, and the record keeps which printed line justified each class.
3. **Ask (any time, offline).** Gemini Nano, through Firebase AI Logic hybrid inference with
   `PREFER_ON_DEVICE`, returns only a structured reading of the question (intent, which products,
   chemicals, exposure) from an enum-only schema. Plain code checks that reading against the shelf
   before using it; it can never widen a question about one named product.
4. **Plain code answers.** Dangerous pairs come from hazard classes: bleach + acid (chlorine gas),
   bleach + ammonia (chloramine), bleach + alcohol, bleach + hydrogen peroxide, peroxide + acid, any
   two drain cleaners. First aid, plainly worded storage questions, the answer language and which
   product you meant are decided in code too: by name first, then colour, form, scent or size;
   "Which one?" with photo chips when it's still unclear; products you selected settle it. Every
   answer cites the printed line or the rule it used.

### Where each question is answered

| Situation                                                   | Where                                                  | Shown under the answer    |
| ----------------------------------------------------------- | ------------------------------------------------------ | ------------------------- |
| On-device model ready (Android with AICore, desktop Chrome) | Gemini Nano on the device                              | "Instant · offline-ready" |
| A person or an exposure is mentioned (first aid)            | Plain code, no model wait (about 30 ms)                | "Instant · offline-ready" |
| Model still loading, or offline with no model               | Plain-code keyword understanding, the same safety core | "Instant · offline-ready" |
| No on-device model (Chrome on Android, not yet downloaded)  | Cloud, with the question and a text list of the shelf  | "Answered online"         |

The label comes from the SDK's report of where the model actually ran (`inferenceSource`), not from
the path that was requested, so a "prefer on device" call the SDK sent to the cloud still says
"Answered online". The verdict never depends on where the question was understood.

## Built on Firebase AI Logic (web and Android)

| Piece       | Web (Chrome, installable PWA)                                           | Android (Kotlin, Jetpack Compose)                                      |
| ----------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Scan        | Gemini in the cloud, JSON schema, front + back photo                    | Same prompts and schema (`firebase-ai`), CameraX with two guided shots |
| Ask         | `PREFER_ON_DEVICE` with Chrome's built-in Gemini Nano (Prompt API)      | `PREFER_ON_DEVICE` via `firebase-ai-ondevice` (Gemini Nano on AICore)  |
| Fallback    | Cloud call with the question and a text list of the shelf, no photo     | Same                                                                   |
| Labels      | `inferenceSource` → the line under every answer                         | Same                                                                   |
| App Check   | reCAPTCHA Enterprise                                                    | Debug provider with one token registered for the judge build           |
| Kill switch | Remote Config `sink_cloud_enabled` gates every cloud call               | Same                                                                   |
| On device   | Translator and Language Detector APIs; on-device speech where available | ML Kit translation for label lines, on-device speech in and out        |

**Two apps, one safety core.** Every rule and every sentence lives in one TypeScript package,
`packages/sink-core` (446 unit tests). The Android core is a Kotlin port, held to it by **12,682
shared test vectors** in 32 sections (verdicts, the evidence rule, first aid, wording, language
choice, translation guard, badges) exported from the TypeScript; every vector must match.

## Privacy

- **The photos are sent once, at Scan**, to read the label. After that, the photos and the shelf
  stay on your device.
- **Questions stay on your device** when the on-device model is there. Otherwise only the question
  and a text list of the shelf (generic names, types, what they contain, colours) go online, never
  a photo, and the answer says "Answered online".
- Translation of label lines and language detection run on the device. Voice input is recognised
  on the device where the browser can (always on Android); where it can't, the app says the browser's
  own speech service is used.
- No accounts, no sync, no analytics (a lint rule and a test keep it that way).

## Accessibility

- **Atkinson Hyperlegible** at 19 px, targets of at least 48 px.
- **Never colour alone:** a hazard diamond and words carry every verdict; each card's badge shows
  the signal word printed on that label ("Gevaar", "DANGER"), with your language's word underneath.
- **Read aloud** for every answer and the first aid, in the answer's language.
- Every quoted line is marked with its language for screen readers.
- **axe: 0 violations** on every screen in English and Spanish; Lighthouse accessibility 100.

## Languages

Screen text is hand-written in eight languages (in the Android app, the Ask and answer screens so
far). Safety text (verdicts, reasons, first aid, emergency lines) is hand-written only where it has
been reviewed; elsewhere it stays in English rather than being machine-translated. Printed label
lines always stay as printed.

| Language   | Screen | Safety text  |
| ---------- | ------ | ------------ |
| English    | ✓      | ✓ (reviewed) |
| Español    | ✓      | ✓ (reviewed) |
| Nederlands | ✓      | ✓ (reviewed) |
| Français   | ✓      | ✓ (reviewed) |
| Deutsch    | ✓      | ✓ (reviewed) |
| 中文       | ✓      | English      |
| 日本語     | ✓      | English      |
| हिन्दी      | ✓      | English      |

## Evidence

Details and method: [docs/EVAL.md](docs/EVAL.md) and [docs/ANDROID.md](docs/ANDROID.md). Where runs
differ, the range is reported.

| Test                                                                                                       | Result                                                                                              |
| ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Scan: 27 real products (16 US, 11 Dutch), 59 photos, read in the cloud                                     | **27 / 27**, median 21.8 s per product (once)                                                       |
| Every pair of the 27 products (351 pairs), plain code                                                      | The **9 / 9** must-"don't" pairs say "Don't use these together"; **0** pairs called safe            |
| 30-pair matrix (15 dangerous, 3 of them US × Dutch)                                                        | **30 / 30**; **15 / 15** dangerous pairs say "Don't use these together"                             |
| 27 real questions on device in Chrome (mixing, first aid, storage, Dutch, adversarial, vague, "which one") | **27 / 27** in each of 11 runs, 0 answered online, **0 safety claims**; model call median 2.1–2.3 s |
| 19 spoken-style Spanish and Dutch questions                                                                | **19 / 19** in each of 7 runs, no English left in the safety text; first aid with no model          |
| Judge APK on a Pixel, full gate                                                                            | **83 / 83** answers right, 47 by Gemini Nano on the phone (median 0.86 s), **0 answered online**    |
| Airplane mode on the Pixel                                                                                 | **10 / 10**                                                                                         |
| A hand soap with nothing printed about its contents, read 3 times                                          | "I can't confirm what's in it" in **9 / 9** answers (English, Spanish, Dutch)                       |
| Released APK, retested on the same Pixel                                                                   | **9 / 9** and **7 / 7**, all on the phone, airplane mode included                                   |
| Live site, fresh Chrome profile, then network off                                                          | **9 / 9** checks: opens on a sample shelf, photos load offline, first aid answers                   |

## What we learned the hard way

- **The model wanted to write the answer.** Early versions let Gemini Nano phrase it, and a checker
  caught "safe" wording, but not all of it. So free text is gone: the model fills an enum-only
  schema and plain code writes every sentence.
- **The cloud read can overreach.** One reading of an orange hand soap with no ingredients printed
  came back with a known class, and the answer was "Don't mix them" for the wrong reason. That's
  why every class now needs printed evidence. On all 77 saved label reads the rule removed nothing
  and none of the 351 pair verdicts changed; the soap now reads "I can't confirm what's in hand
  soap".
- **A small model invents things.** Asked about two dish soaps it sometimes added "drain cleaner".
  The model's reading now counts only where plain code can't decide, and the core re-checks it
  against the shelf.
- **Accents broke word edges.** JavaScript's `\b` only knows ASCII, so "No mezclar con ácidos" did
  not name acids. Every pattern now uses Unicode letter edges on NFC-normalised text, and the
  351-pair check came out identical.
- **Three languages on one bottle.** The same warning arrives in French, Dutch and German with
  slightly different translations. It's shown once, in your language, without ever merging two
  different warnings ("mix with acids" vs "mix with ammonia").

## Known limits

- One evaluator, who also wrote the questions; 27 products from two countries.
- Chrome on Android gives websites no on-device model, so the web app answers online there; the
  Android app answers on the phone (Gemini Nano on AICore, Pixel 9 and newer).
- The on-device model takes 7–15 s to load after opening; until then, questions are understood by
  plain-code keywords (same safety core).
- Chinese, Japanese and Hindi get their screens but English safety text, until a reviewed
  translation exists. The Android app's shelf and camera screens are English.
- Appearance is read once from the front photo; colour words are a best effort. When appearance
  can't settle which product you meant, the app asks "Which one?".

## Setup for judges

**Web:** open https://under-the-sink.web.app. A first visit opens on the US sample shelf (the Dutch
one if your browser is set to Dutch); switch under **Samples** in the header. Ask "can I use the
bleach and the toilet cleaner together?" or "my kid got bleach on their hand". Without the
on-device model, answers say "Answered online"; first aid is always instant.

For on-device answers in desktop Chrome (Windows, macOS, Linux or Chromebook Plus, with about 22 GB
free disk and a GPU with more than 4 GB of memory, or 16 GB of RAM and 4 cores): on the Ask screen
press **Get on-device answers**, wait for the download (`chrome://on-device-internals` shows it),
then reload. Answers then say "Instant · offline-ready", with Wi-Fi off too.

**Android:** on the phone, download `under-the-sink-v0.1-judge.apk` from the
[v0.1-judge release](https://github.com/4KInc/under-the-sink/releases/tag/v0.1-judge), allow
"Install unknown apps" when asked, and open it (or from a computer:
`adb install under-the-sink-v0.1-judge.apk`). Choose **US sample shelf** or **Dutch sample shelf**,
then **Ask**. On-device answers need Gemini Nano on AICore (Pixel 9 and newer); other phones answer
online, labelled.

**App Check note:** the judge APK carries one App Check debug token, registered for the judge
build. It stays registered after judging, so the APK keeps working. If cloud features are refused,
Add says so and asking keeps working on the phone.

## Develop

```sh
pnpm install
pnpm --filter web dev            # http://localhost:5180
pnpm --filter @sink/core test    # the safety core
pnpm check                       # format, lint, types, tests with coverage, axe

cd android                       # JDK 21
./gradlew :core:test :app:testDebugUnitTest   # the Kotlin core against every shared vector
./gradlew :app:assembleDebug
```

| Path                  | What                                                                                     |
| --------------------- | ---------------------------------------------------------------------------------------- |
| `packages/sink-core`  | The safety core: record schema, evidence rule, pair rules, first aid, wording, languages |
| `apps/web`            | The web app: Preact, Vite, a hand-written service worker, Firebase AI Logic, App Check   |
| `android/`            | The Android app; `core/` is the Kotlin port of the safety core                           |
| `shared/sink-vectors` | The shared test vectors both cores must match                                            |
| `tools/`              | Label reads, pair checks, the ask evaluation, the offline check, the vector export       |
| `firebase/`           | Hosting config (site `under-the-sink` only)                                              |

Product photos and the label text read from them are never committed; the live site serves the two
sample shelves, copied in at deploy time. Release builds need the git-ignored signing and App Check
files described in [docs/ANDROID.md](docs/ANDROID.md).

## License

[Apache-2.0](LICENSE).
