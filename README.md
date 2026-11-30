# Under the Sink

**Snap your cleaning products once. Ask anytime: can I use these together? What do I do if…? In any
language, offline.**

Bleach and an acidic toilet cleaner often sit a few centimetres apart. Used together they release
chlorine gas, and the warning is in small print on the back. Under the Sink reads each label once,
then answers from what is actually printed on it, with the label photo beside every quote.

|                     |                                                                                       |
| ------------------- | ------------------------------------------------------------------------------------- |
| **Web app**         | https://under-the-sink.web.app (opens on a sample shelf; no sign-in; installable)     |
| **Android APK**     | [v0.1-judge release](https://github.com/4KInc/under-the-sink/releases/tag/v0.1-judge) |
| **Demo video**      | https://youtu.be/Edho8k9IgjY (2:56)                                                   |
| **Evaluation**      | [docs/EVAL.md](docs/EVAL.md)                                                          |
| **Android details** | [docs/ANDROID.md](docs/ANDROID.md)                                                    |

A #BuildHybridAI 2026 entry, built on Firebase AI Logic.

> Not a substitute for the label or for Poison Control. In an emergency, call 911 / 112.

## What it does

- **Snap it once.** Two photos per product, front and back. Gemini reads the label into a record:
  product type, printed ingredients, hazard classes, signal word, EU pictograms and H-statements,
  every printed mixing warning, first aid and storage lines (as printed, with English).
- **Ask anytime, even offline.** "Can I use the bleach and the toilet cleaner together?", "Mag ik
  bleek en ontkalker samen gebruiken?", "¿Qué hago si le cayó lejía en los ojos?"
- **The answer quotes the label.** A clear verdict ("Don't use these together"), one plain reason,
  and the printed line it relied on, with the back-label photo as proof.
- **First aid comes first.** Mention a person or an exposure and the label's first aid plus call
  buttons (911, 112, Poison Control) appear at once, with no model wait. It can read them aloud.
- **It never says a mix is safe.** The best it will say is "No danger is printed on these labels,
  but cleaners shouldn't be mixed." A label with nothing printed about what's inside gets "I can't
  confirm what's in it". A chemical you name that isn't on your shelf ("vinegar") is still answered,
  marked "Not on your shelf".
- **Any language.** Screens in eight languages; safety text hand-written in the five that were
  reviewed (English, Spanish, Dutch, French, German), English elsewhere rather than machine
  translation. Printed label lines always stay as printed.

## How it works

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

1. **Read once, in the cloud.** The photos go to Gemini through Firebase AI Logic with a JSON
   schema. That is the only time a photo leaves the device.
2. **The evidence rule.** Before a record is saved, plain code keeps a hazard class only if the
   label prints evidence for it (a signal word, a pictogram, a hazard statement, a "do not mix"
   warning or a printed ingredient). Anything else becomes unknown, which the answer turns into "I
   can't confirm". It can only remove a class, never add one.
3. **Understand on the device.** Gemini Nano, through Firebase AI Logic hybrid inference with
   `PREFER_ON_DEVICE`, returns only a structured reading of the question from an enum-only schema.
   It never writes a word of the answer.
4. **Plain code answers.** Dangerous pairs come from hazard classes: bleach + acid (chlorine gas),
   bleach + ammonia (chloramine), bleach + alcohol, bleach + hydrogen peroxide, peroxide + acid, any
   two drain cleaners. First aid, storage questions, the answer language and which product you meant
   are decided in code too; products you selected settle an ambiguous name.
5. **Honest labels.** Every answer says "Instant · offline-ready" or "Answered online", from the
   SDK's `inferenceSource`: what actually ran.

| Where                    | Understanding a question                                                | Reading a new label | Offline                                   |
| ------------------------ | ----------------------------------------------------------------------- | ------------------- | ----------------------------------------- |
| **Android app** (native) | Gemini Nano on the phone (AICore, Pixel 9 and newer); else the cloud    | Cloud, once         | Questions and first aid                   |
| **Desktop Chrome** (PWA) | Gemini Nano on the device (Chrome's Prompt API)                         | Cloud, once         | Questions, first aid, both sample shelves |
| **Chrome on Android**    | Online (Chrome gives websites no Gemini Nano on Android); else keywords | Cloud, once         | First aid, your shelf, plain-code answers |

**Privacy.** Photos are sent once, at Scan. The shelf stays on your device. Only the question and a
text list of the shelf can go online, and only when the on-device model isn't there. No accounts, no
analytics.

## Results

From [docs/EVAL.md](docs/EVAL.md) and the Pixel gates in [docs/ANDROID.md](docs/ANDROID.md):

- **27 real products** (16 US, 11 Dutch), 59 photos, read in the cloud: 27/27.
- **All 351 pairs** of those products: the 9 must-"don't" pairs say "Don't use these together"; no
  pair is ever called safe.
- **27 real questions on device** in Chrome: 27/27 in each of 8 runs, 0 safety claims.
- **Judge APK on a Pixel:** 83/83 answers right, 0 answered online, 10/10 in airplane mode; the
  released build retested 9/9 and 7/7.

## Repository

| Path                  | What                                                                                      |
| --------------------- | ----------------------------------------------------------------------------------------- |
| `packages/sink-core`  | The safety core in TypeScript: every rule and every sentence (446 unit tests)             |
| `apps/web`            | The web app: Preact, Vite, a hand-written service worker, Firebase AI Logic               |
| `android/`            | The Android app: Kotlin, Jetpack Compose, CameraX; `core/` is the Kotlin port of the core |
| `shared/sink-vectors` | 12,682 test vectors exported from the TypeScript core; the Kotlin core must match all     |
| `tools/`              | Label reads, pair checks, the ask evaluation, the PWA check, the vector export            |
| `firebase/`           | Hosting config (the site `under-the-sink`)                                                |

Product photos and the label text read from them are never committed (labels carry brand names);
the live site serves the two sample shelves, copied in at deploy time.

## Develop

Web:

```sh
pnpm install
pnpm --filter web dev    # http://localhost:5180
pnpm check               # format, lint, types, tests with coverage
```

Android (JDK 21):

```sh
cd android
./gradlew :core:test :app:testDebugUnitTest   # the Kotlin core against every shared vector
./gradlew :app:assembleDebug
```

Releases need the git-ignored signing and App Check files described in
[docs/ANDROID.md](docs/ANDROID.md).

## License

Apache-2.0. See [LICENSE](LICENSE).
