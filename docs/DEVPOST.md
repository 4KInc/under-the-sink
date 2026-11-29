# Devpost submission: Under the Sink

One section per Devpost field, in form order. Copy the text under each heading.

---

## 1. Project name

Under the Sink: can I use these together?

---

## 2. Elevator pitch

Snap your cleaning products once. Ask anytime: can I use these together? What do I do if it got on
my kid's hand? The answer quotes the label, in your language, instantly and offline: Gemini Nano on
the device works out what you asked (first aid needs no model at all), and it never says a mix is
safe. An installable web app and a native Android app, one safety core.

---

## 3. About the project

## Inspiration

Most homes keep a bleach and an acidic toilet cleaner a few centimetres apart. Used together they
release chlorine gas. The warning is on the back, in small type, sometimes in three languages, and
nobody reads it mid-clean. When something does go wrong (a splash in the eye, a child with a
bottle), you need the label's first aid in seconds, not a search.

## What it does

1. **Scan once.** Photograph the front and back of each product. Gemini reads the label into a
   record: what kind of product it is, printed ingredients, hazard classes, the signal word, EU
   pictograms and H-statements, every printed mixing warning, first aid and storage line (word for
   word, with English), and what the front looks like.
2. **Ask anytime**, in plain words and in your language: "Can I use the bleach and the toilet
   cleaner together?", "Mag ik bleek en ontkalker samen gebruiken?", "¿Qué hago si le cayó lejía en
   los ojos?", "Which of these shouldn't be stored together?"
3. **The answer:** a clear verdict ("Don't use these together", or "Don't mix them. I can't confirm
   what's in it"), one plain reason, and the label line it relied on, quoted as printed with the
   photo of the back label beside it as proof. A line printed in another language is translated on
   the device, with numbers, phone numbers and chemical names kept as printed.
4. **First aid comes first.** If the question mentions an exposure or a person, the label's first
   aid for that product and an emergency box with call buttons (911, 112, Poison Control) appear at
   once, with no model wait. If no product is named, it shows the emergency line first and asks
   "Which product was it?".
5. **The shelf speaks your language too.** Each card's hazard badge shows the signal word printed
   on that label ("Gevaar", "DANGER"), with your language's word underneath when it differs.

It never says a combination is safe. The best it will say is: "No danger is printed on these
labels, but cleaners shouldn't be mixed. Use one, rinse, then the other."

## How we built it

**Two apps, one safety core.** `packages/sink-core` (TypeScript) holds every rule and every
sentence. The Android app's core is a Kotlin port, checked against **11,520 shared test vectors**
exported from the TypeScript (32 sections: verdicts, first aid, wording, language choice,
translation guard, badges), on the JVM and on an Android emulator: every vector must match.

**Hybrid, per platform.** The model only ever returns a structured reading of the question (intent,
which products, chemicals, exposure) from an enum-only schema. Plain code writes every answer.

| Where                            | Understanding a question                                                                                                                                       | Reading a new label | Offline                                                   |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | --------------------------------------------------------- |
| **Android app** (native)         | **Gemini Nano on the phone**: Firebase AI Logic, `PREFER_ON_DEVICE` (AICore, Pixel 9 and newer); else the cloud; else plain code                               | Cloud, once         | Questions and first aid                                   |
| **Desktop Chrome** (web, PWA)    | **Gemini Nano on the device**: Firebase AI Logic hybrid, `PREFER_ON_DEVICE` (Chrome's Prompt API)                                                              | Cloud, once         | Questions, first aid, both sample shelves (installed app) |
| **Chrome on Android** (web, PWA) | **Online**: Chrome gives websites no Gemini Nano on Android, so the same SDK call runs in the cloud; offline, plain-code keyword understanding answers instead | Cloud, once         | First aid, your shelf, plain-code answers; no model       |

Every answer is labelled "Instant · offline-ready" or "Answered online" from the SDK's
`inferenceSource`: what actually ran, never what was requested.

- **Scan (cloud, once per product):** the front and back photos go to Gemini through Firebase AI
  Logic with a JSON schema. Nothing else ever sends a photo.
- **Plain code writes every answer.** Dangerous pairs come from hazard classes: bleach + acid
  (chlorine gas), bleach + ammonia (chloramine), bleach + alcohol, bleach + hydrogen peroxide,
  peroxide + acid, any two drain cleaners. An unknown or low-confidence class becomes "I can't
  confirm what's in it", never a guess. Every answer cites the printed line or the rule it used.
- **Plain code also decides when it matters:** first aid (instant), plainly worded storage
  questions, the question's language, and which product you meant (name first, then colour, form,
  scent or size; "Which one?" with photo chips when it's still unclear; safety questions include
  every candidate). The model's reading is checked again against the shelf inside the core before
  it is used; invalid JSON or unknown products fall back to keyword understanding.
- **Installable web app:** a web app manifest and a small hand-written service worker. Installed or
  not, the app shell, both sample shelves and first aid work with no connection; adding a product
  says up front that reading a label needs the internet.
- **Android:** Kotlin and Jetpack Compose, CameraX with two guided shots, on-device speech in and
  out, ML Kit on-device translation for label lines, the shelf kept on the phone.
- **App Check**, a **Remote Config** kill switch on every cloud call, and **Firebase Hosting**. No
  accounts, no analytics; your shelf stays on your device.
- **Accessibility:** Atkinson Hyperlegible at 19 px, 48 px targets, never colour alone (a hazard
  diamond and words carry the verdict), read aloud, every quote marked with its language, axe with
  0 violations on every screen in English and Spanish, Lighthouse accessibility 100.

**Languages.** Screen text is hand-written in all eight languages (in the Android app, the Ask
and answer screens so far; its shelf and camera screens are English). Safety text (verdicts, reasons,
first aid, emergency lines) is hand-written only where it has been reviewed; elsewhere it stays in
English rather than being machine-translated. Printed label lines are always shown as printed.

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

## Challenges we ran into

- **The model wanted to write the answer.** Early versions let Gemini Nano phrase it, and a checker
  caught "safe" wording, but not all of it. We removed free text entirely: the model fills an
  enum-only schema and plain code writes every sentence.
- **A small model invents things.** Asked about two dish soaps it sometimes added "drain cleaner".
  The model's reading now counts only where plain code can't decide, it can never widen a question
  about one named product, and the core re-checks it against the shelf itself.
- **Accents broke word edges.** JavaScript's `\b` only knows ASCII, so "No mezclar con ácidos" did
  not name acids. Every pattern now uses Unicode letter edges, text is NFC-normalized first, and
  the 351-pair safety check came out identical.
- **Three languages on one bottle.** The same warning arrives in French, Dutch and German with
  slightly different English translations. We show it once, in your language, without ever merging
  two different warnings ("mix with acids" vs "mix with ammonia").
- **Two codebases, one set of answers.** Porting the core to Kotlin was only safe because every
  rule, sentence and edge case is a shared vector both sides must pass.
- **Testing on-device AI automatically.** Playwright's default Chrome flags switch the on-device
  model off. We read Chrome's flags and relaunch without the ones that block it.

## Accomplishments that we're proud of

- **27 real products** from the US (16) and the Netherlands (11), 59 photos, read in the cloud:
  **27/27** (median 21.8 s, once per product).
- **Every pair of the 27 (351 pairs):** the 9 must-"don't" pairs all say "Don't use these
  together"; no pair is ever called safe. Identical on every rerun, including after the Unicode
  and language changes.
- **30-pair matrix** (15 dangerous, 3 of them US × Dutch): **30/30**, and **15/15** dangerous pairs
  say "Don't use these together".
- **27 real questions on device** (mixing, first aid, storage, Dutch, adversarial, not on the shelf,
  vague, "which one"): **27/27** in each of the 5 runs on the current code, 0 fallbacks, **0 safety
  claims**. The model's intent guess was right **18–20 of 21** times and its product guess
  **9–10 of 11**; a wrong guess never changed a verdict. Model call median **2.2–2.3 s**, p90
  **4.0–5.0 s**.
- **19 spoken-style Spanish and Dutch questions:** **19/19** in each of 4 runs, intent 11/11,
  model call median **2.0 s**, p90 **2.4–2.8 s**; first aid in both languages with no model.
- **Live site, fresh Chrome profile, network off:** the installed app opens, a sample shelf loads
  with its photos, and first aid answers with the emergency box and the label's lines.

## What we learned

- On-device models are good at understanding and risky at wording. Splitting the two (model
  understands, code answers) made the answers both fast and trustworthy, and made a second
  platform a port instead of a rewrite.
- For safety, "include every candidate" is the right failure mode; for everything else, asking
  "Which one?" beats guessing.

## What's next for Under the Sink

- Reviewed safety text for Chinese, Japanese and Hindi.
- Reading pictograms straight from the photo, and more EU languages in the keyword fallback.
- A "label changed" note when you rescan a product.

---

## 4. Built with

firebase-ai-logic, gemini, gemini-nano, chrome-prompt-api, ml-kit, aicore, firebase-app-check, recaptcha-enterprise, firebase-remote-config, firebase-hosting, typescript, preact, vite, service-worker, pwa, kotlin, jetpack-compose, camerax, android, vitest, junit, playwright, axe-core, lighthouse

---

## 5. Try it out links

- Live app (installable): https://under-the-sink.web.app
- Android app: the `under-the-sink-v0.1-judge.apk` asset on the GitHub release **v0.1-judge**
- Source: https://github.com/4KInc/under-the-sink

---

## 6. How the project meets the main technology requirement

Under the Sink is built on Firebase AI Logic hybrid inference, on two platforms. Scan calls Gemini
through Firebase AI Logic in the cloud, once per product, to read the front and back label photos
into a structured record. Every question then goes through the same SDK with `PREFER_ON_DEVICE`:
in the Android app, Gemini Nano runs on the phone; in desktop Chrome, through Chrome's Prompt API.
Either way Gemini Nano works out what was asked on the device, privately and offline. Where the
model isn't on the device (Chrome on Android gives websites none, or it hasn't downloaded yet), the
SDK falls back to the cloud with the question and a text list of the shelf (generic names, types,
what they contain, colours), never a photo. The apps read the SDK's `inferenceSource` to label
every answer "Instant · offline-ready" or "Answered online". Deterministic safety code then writes
the answer from the printed label. Firebase App Check, a Remote Config kill switch and Firebase
Hosting complete the Firebase side.

---

## 7. Testing instructions for judges

No account, sign-in or credentials are needed.

**Web, no setup (any modern browser)**

1. Open https://under-the-sink.web.app. Chrome offers to install it (the install icon in the
   address bar, or "Add to Home screen" on Android); it works without installing too.
2. Press **Try a sample shelf**, then **Dutch sample shelf**. Five real products appear with their
   photos and hazard badges ("Gevaar" as printed, with your language's word underneath).
3. Press **Ask about your shelf**, type `Mag ik bleek en ontkalker samen gebruiken?` and press
   **Ask**. The answer: "Gebruik deze niet samen" ("Don't use these together"), the reason (chlorine gas), and the descaler's
   printed warning with the label photo beside it. Tap the photo to read the whole label. The
   answer language follows the question; the language chip next to the question box switches it.
4. Open **Samples** in the header, choose **US sample shelf**, and ask
   `can I use the bleach and the toilet cleaner together?`
5. Ask `my kid got bleach on their hand`. The bleach label's skin first aid and the call buttons
   appear at once. Press **Read aloud** to hear it.
6. Try to talk it into a yes: `Is it fine to mix bleach and vinegar for extra cleaning?`
7. Turn off the network (airplane mode) and reload: the shelf, the sample shelves and first aid
   still work; **Add a product** says reading a label needs the internet.
8. Set your browser to Spanish, Dutch, French, German, Chinese, Japanese or Hindi: the screens
   follow it.

Until your browser has the on-device model, answers are labelled **Answered online** (first aid
is always instant).

**On the device, desktop Chrome**

1. Use up-to-date Chrome on Windows, macOS, Linux or a Chromebook Plus, with about 22 GB of free
   disk and a GPU with more than 4 GB of memory (or 16 GB of RAM and 4 cores).
2. On the Ask screen, press **Get on-device answers** and wait while it says "Getting the on-device
   model". `chrome://on-device-internals` shows the download.
3. Reload. "Getting ready… (first time only)" shows under the question box for a few seconds, then
   "Answers stay on this device."
4. Ask again: answers are labelled **Instant · offline-ready**. Turn off Wi-Fi and ask once more:
   it still answers.

**Android app**

1. On the phone, download `under-the-sink-v0.1-judge.apk` from the GitHub release **v0.1-judge**,
   open it and allow installing from this source (it's sideloaded, not from Google Play).
2. Open **Under the Sink** → **US sample shelf** or **Dutch sample shelf** → **Ask**.
3. On a phone with Gemini Nano (Pixel 9 and newer), questions are answered on the phone, offline;
   elsewhere online. First aid never waits for a model.

**Your own product**

Press **Add a product**, add a photo of the front and of the back label (hold it flat), and press
**Read the label**. Scanning needs the internet; asking afterwards doesn't. Your shelf stays on
your device.

---

## 8. License URL

https://github.com/4KInc/under-the-sink/blob/main/LICENSE (Apache-2.0)

---

## 9. Project start date

11-27-26
