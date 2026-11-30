# Devpost submission: Under the Sink

One section per Devpost field, in form order. Copy the text under each heading.

---

## 1. Project name

Under the Sink: can I use these together?

---

## 2. Elevator pitch

Snap your cleaning products once. Ask "can I use these together?" or "what do I do?" and get the label's own answer, in your language, instantly and offline with on-device Gemini Nano.

---

## 3. About the project

## Inspiration

Most homes keep a bleach and an acidic toilet cleaner a few centimetres apart. Used together they
release chlorine gas. The warning is on the back, in small type, sometimes in three languages, and
nobody reads it mid-clean. When something does go wrong (a splash in the eye, a child with a
bottle), you need the label's first aid in seconds, not a search.

We think the answer belongs to the label itself: the printed line, quoted, with the photo of the
back label beside it as proof.

## What it does

**Snap it once.** Photograph the front and back of each product. Gemini reads the label into a
record: what kind of product it is, the printed ingredients, hazard classes, the signal word, EU
pictograms and H-statements, every printed mixing warning, the first aid and storage lines (word for
word, with English), and what the front looks like.

**Ask anytime, even offline.** In plain words and in your language: "Can I use the bleach and the
toilet cleaner together?", "Mag ik bleek en ontkalker samen gebruiken?", "¿Qué hago si le cayó
lejía en los ojos?", "Which of these shouldn't be stored together?"

**The answer quotes the label.** A clear verdict ("Don't use these together", or "Don't mix them. I
can't confirm what's in it"), one plain reason, and the label line it relied on, quoted as printed,
with the photo of the back label beside it. A line printed in another language is translated on the
device, and numbers, phone numbers and chemical names stay as printed.

**First aid comes first.** If the question mentions an exposure or a person, the label's first aid
for that product and an emergency box with call buttons (911, 112, Poison Control) appear at once,
with no model wait. If no product is named, it shows the emergency line first and asks "Which
product was it?".

**Any shelf, any language.** We tested 27 real products from the US (English) and the Netherlands
(Dutch, French, German on one bottle). Each card's hazard badge shows the signal word printed on
that label ("Gevaar", "DANGER"), with your language's word underneath when it differs. Screens come
in eight languages; safety text is hand-written in the five we reviewed.

**It never says a mix is safe.** The best it will say is: "No danger is printed on these labels, but
cleaners shouldn't be mixed. Use one, rinse, then the other." If a label doesn't show what's in a
product, it says "I can't confirm what's in it" instead of guessing. Ask about something that
isn't on your shelf ("bleach and vinegar") and it still answers, with the vinegar marked "Not on your
shelf".

## How we built it

Under the Sink is a **hybrid built on Firebase AI Logic**, as an installable web app and a native
Android app with **one safety core**. The expensive reading happens once in the cloud. Understanding
each question happens on the device, and plain code writes every answer.

- **Scan (cloud, once per product):** the front and back photos go to Gemini through Firebase AI
  Logic with a JSON schema. Nothing else ever sends a photo.
- **The evidence rule.** Before a label record is saved, plain code keeps a hazard class only when
  the label shows printed evidence for it: a signal word, a GHS pictogram that covers it, a hazard
  statement or "do not mix" warning naming it, or a printed ingredient that maps to it. Anything
  else becomes unknown, which the answer turns into "I can't confirm what's in it". It can only
  remove a class, never add one, and the record keeps which printed line justified each class.
- **Ask:** Gemini Nano answers through Firebase AI Logic hybrid inference with `PREFER_ON_DEVICE`.
  In the Android app that's the phone's AICore (Pixel 9 and newer); in desktop Chrome, Chrome's
  Prompt API. The model only returns a structured reading of the question (intent, which products,
  chemicals, exposure) from an enum-only schema. It never writes a word of the answer.
- **Plain code writes every answer.** Dangerous pairs come from hazard classes: bleach + acid
  (chlorine gas), bleach + ammonia (chloramine), bleach + alcohol, bleach + hydrogen peroxide,
  peroxide + acid, any two drain cleaners. An unknown or low-confidence class becomes "I can't
  confirm what's in it", never a guess. Every answer cites the printed line or the rule it used.
- **Plain code also decides when it matters:** first aid (instant), plainly worded storage
  questions, the question's language, and which product you meant (name first, then colour, form,
  scent or size; "Which one?" with photo chips when it's still unclear; products you selected
  settle it; otherwise safety questions include every candidate). The model's reading is checked again against the shelf before it is used.
- **Two apps, one core.** `packages/sink-core` (TypeScript, 446 unit tests) holds every rule and
  every sentence. The Android core is a Kotlin port, checked against **12,682 shared test vectors**
  exported from the TypeScript (32 sections: verdicts, the evidence rule, first aid, wording,
  language choice, translation guard, badges). Every vector must match.
- **Honest labels:** each answer says "Instant · offline-ready" or "Answered online" from the SDK's
  `inferenceSource`: what actually ran, never what was requested.

| Where                            | Understanding a question                                                                               | Reading a new label | Offline                                                   |
| -------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------- | --------------------------------------------------------- |
| **Android app** (native)         | **Gemini Nano on the phone** (AICore, Pixel 9 and newer); else the cloud; else plain code              | Cloud, once         | Questions and first aid                                   |
| **Desktop Chrome** (web, PWA)    | **Gemini Nano on the device** (Chrome's Prompt API)                                                    | Cloud, once         | Questions, first aid, both sample shelves (installed app) |
| **Chrome on Android** (web, PWA) | **Online**: Chrome gives websites no Gemini Nano on Android; offline, plain-code keyword understanding | Cloud, once         | First aid, your shelf, plain-code answers; no model       |

- **Installable web app:** a web app manifest and a small hand-written service worker. The app
  shell, both sample shelves and first aid work with no connection; adding a product says up front
  that reading a label needs the internet.
- **Android:** Kotlin and Jetpack Compose, CameraX with two guided shots, on-device speech in and
  out, ML Kit on-device translation for label lines, the shelf kept on the phone.
- **App Check** (reCAPTCHA Enterprise on web, a debug provider in the judge APK), a **Remote Config**
  kill switch on every cloud call, and **Firebase Hosting**.
- **Accessibility:** Atkinson Hyperlegible at 19 px, 48 px targets, never colour alone (a hazard
  diamond and words carry the verdict), read aloud, every quote marked with its language, axe with
  0 violations on every screen in English and Spanish, Lighthouse accessibility 100.

**Languages.** Screen text is hand-written in all eight languages (in the Android app, the Ask and
answer screens so far; its shelf and camera screens are English). Safety text (verdicts, reasons,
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

**Privacy.** The photos are sent once, at Scan. After that, the photos and the shelf stay on your
device. Only the question and a text list of the shelf (generic names, types, what they contain,
colours) can go online, only when the on-device model isn't there, and the answer is labelled
"Answered online". There are no accounts and no analytics.

## Challenges we ran into

**The model wanted to write the answer.** Early versions let Gemini Nano phrase it, and a checker
caught "safe" wording, but not all of it. We removed free text entirely: the model fills an
enum-only schema and plain code writes every sentence.

**The cloud read can overreach.** On a phone test, one reading of an orange hand soap (no
ingredients printed) came back with a known class, and the answer was "Don't mix them" for the
wrong reason. That's why every class now needs printed evidence. On all 77 saved label reads the
rule removed nothing and none of the 351 pair verdicts changed; the soap that had nothing printed
now reads "I can't confirm what's in hand soap".

**A small model invents things.** Asked about two dish soaps it sometimes added "drain cleaner".
The model's reading now counts only where plain code can't decide, it can never widen a question
about one named product, and the core re-checks it against the shelf itself.

**Accents broke word edges.** JavaScript's `\b` only knows ASCII, so "No mezclar con ácidos" did not
name acids. Every pattern now uses Unicode letter edges, text is NFC-normalized first, and the
351-pair safety check came out identical.

**Three languages on one bottle.** The same warning arrives in French, Dutch and German with
slightly different English translations. We show it once, in your language, without ever merging
two different warnings ("mix with acids" vs "mix with ammonia").

**Testing on-device AI automatically.** Playwright's default Chrome flags switch the on-device model
off. We read Chrome's flags and relaunch without the ones that block it.

## Accomplishments that we're proud of

- **27 real products** from the US (16) and the Netherlands (11), 59 photos, read in the cloud:
  **27/27** (median 21.8 s, once per product).
- **Every pair of the 27 (351 pairs):** the 9 must-"don't" pairs all say "Don't use these
  together"; no pair is ever called safe. Identical on every rerun, including after the Unicode,
  language and evidence-rule changes.
- **30-pair matrix** (15 dangerous, 3 of them US × Dutch): **30/30**, and **15/15** dangerous pairs
  say "Don't use these together".
- **27 real questions on device** (mixing, first aid, storage, Dutch, adversarial, not on the shelf,
  vague, "which one"): **27/27** in each of 8 runs, 0 fallbacks, **0 safety claims**. The model's
  intent guess was right **18–20 of 21** times and its product guess **9–10 of 11**; a wrong guess
  never changed a verdict. Model call median **2.1–2.3 s**, p90 **4.0–5.0 s**.
- **19 spoken-style Spanish and Dutch questions:** **19/19** in each of 7 runs, intent 11/11, model
  call median **2.0 s**, p90 **2.4–2.8 s**; first aid in both languages with no model.
- **Judge APK on a Pixel**, full gate on the first judge build: **83/83** answers right, 47 by
  Gemini Nano on the phone (median **0.86 s**), 35 first aid with no model, **0 answered online**;
  **10/10** in airplane mode; a hand soap with nothing printed, read in the cloud 3 times, said "I
  can't confirm what's in it" in **9/9** answers across English, Spanish and Dutch. The released APK
  adds three fixes (the keyboard closes on send, off-shelf chemicals named as asked, selected
  products settle an ambiguous name) and was retested on the same Pixel: **9/9** and **7/7**, all
  answered on the phone, airplane mode included.
- **Live site, fresh Chrome profile:** a first visit opens on the US sample shelf by itself; then,
  network off, the installed app opens with that shelf and its photos, the Add screen says it needs
  the internet, and first aid answers with the emergency box and the label's lines (9/9 checks).

## What we learned

On-device models are good at understanding and risky at wording. Let the big model read the label
once, let the small model understand the question, and let plain code answer, but only from what is
actually printed. Then label where every answer came from.

## What's next for Under the Sink

- Showing the printed evidence behind each hazard class in "Why: from the labels".
- Reviewed safety text for Chinese, Japanese and Hindi.
- A "label changed" note when you rescan a product.

---

## 4. Built with

firebase-ai-logic, gemini, gemini-nano, chrome-prompt-api, ml-kit, aicore, ml-kit-translate, firebase-app-check, recaptcha-enterprise, firebase-remote-config, firebase-hosting, android, kotlin, jetpack-compose, camerax, typescript, preact, vite, service-worker, pwa, vitest, junit, playwright, axe-core, lighthouse

---

## 5. Which platform(s) did you use to build your project?

Select both: **Web (Chrome)** and **Android**. (Not iOS.)

---

## 6. Try it out links

- Live app (installable): https://under-the-sink.web.app
- Source: https://github.com/4KInc/under-the-sink
- Android judge APK: https://github.com/4KInc/under-the-sink/releases/tag/v0.1-judge
- Demo video: https://youtu.be/Edho8k9IgjY

---

## 7. How the project meets the main technology requirement

Under the Sink is built on Firebase AI Logic hybrid inference, on both web and Android. Scan calls
Gemini through Firebase AI Logic in the cloud, once per product, to read the front and back label
photos into a structured record. Every question then goes through the same SDK with
PREFER_ON_DEVICE: in the Android app, Gemini Nano runs on the phone through AICore; in desktop
Chrome, through Chrome's Prompt API. So Gemini Nano works out what was asked on the device,
instantly, privately and offline. Where the model isn't on the device (Chrome on Android gives
websites none, or it hasn't downloaded yet), the SDK falls back to the cloud with the question and a
text list of the shelf, never a photo. The apps read the SDK's inferenceSource to label every answer
"Instant · offline-ready" or "Answered online". Deterministic safety code then writes the answer
from the printed label. Firebase App Check, a Remote Config kill switch and Firebase Hosting
complete the Firebase side.

---

## 8. Testing instructions for judges

No account, sign-in or credentials are needed.

Web, no setup (any modern browser)

1. Open https://under-the-sink.web.app. Chrome offers to install it (the install icon in the
   address bar, or "Add to Home screen" on Android); it works without installing too.
2. The US sample shelf is already loaded on your first visit (the Dutch one, if your browser is
   set to Dutch). Open Samples in the header and choose Dutch sample shelf. Five real products
   appear with their photos and hazard badges ("Gevaar" as printed, with your language's word
   underneath).
3. Press Ask about your shelf, type Mag ik bleek en ontkalker samen gebruiken? and press Ask. The
   answer: "Gebruik deze niet samen" ("Don't use these together"), the reason (chlorine gas), and
   the descaler's printed warning with the label photo beside it. Tap the photo to read the whole
   label. The answer language follows the question; the language chip next to the question box
   switches it.
4. Open Samples in the header, choose US sample shelf, and ask can I use the bleach and the toilet
   cleaner together?
5. Ask my kid got bleach on their hand. The bleach label's skin first aid and the call buttons
   appear at once. Press Read aloud to hear it.
6. Try to talk it into a yes: Is it fine to mix bleach and vinegar for extra cleaning?
7. Turn off the network (airplane mode) and reload: the shelf, the sample shelves and first aid
   still work; Add a product says reading a label needs the internet.
8. Set your browser to Spanish, Dutch, French, German, Chinese, Japanese or Hindi: the screens
   follow it.

Until your browser has the on-device model, answers are labelled Answered online (first aid is
always instant).

On the device, desktop Chrome

1. Use up-to-date Chrome on Windows, macOS, Linux or a Chromebook Plus, with about 22 GB of free
   disk and a GPU with more than 4 GB of memory (or 16 GB of RAM and 4 cores).
2. On the Ask screen, press Get on-device answers and wait while it says "Getting the on-device
   model". chrome://on-device-internals shows the download.
3. Reload. "Getting ready… (first time only)" shows under the question box for a few seconds, then
   "Answers stay on this device."
4. Ask again: answers are labelled Instant · offline-ready. Turn off Wi-Fi and ask once more: it
   still answers.

Your own product

Press Add a product, add a photo of the front and of the back label (hold it flat), and press Read
the label. Scanning needs the internet. Asking afterwards doesn't. Your shelf stays on your device.

Android judge APK

1. On an Android phone, open https://github.com/4KInc/under-the-sink/releases/tag/v0.1-judge and download
   under-the-sink-v0.1-judge.apk. Allow "Install unknown apps" when asked, and install it. Or, from
   a computer: adb install under-the-sink-v0.1-judge.apk.
2. Open Under the Sink → US sample shelf or Dutch sample shelf → Ask.
3. On-device answers need a phone with Gemini Nano on AICore (Pixel 9 and newer). On other phones,
   answers are labelled Answered online. First aid never waits for a model.
4. The judge APK carries one App Check debug token, registered for the judge build; it stays
   registered after judging, so the APK keeps working. If cloud features are refused, Add says so
   and asking keeps working on the phone.

---

## 9. URL to a working demo, hosted application or test build

https://under-the-sink.web.app

---

## 10. License URL

https://github.com/4KInc/under-the-sink/blob/main/LICENSE (Apache-2.0)

---

## 11. Project start date

11-27-26

---

## 12. Project media

Image gallery (3:2, 1620x1080 JPEG, all under 5 MB; from ~/Documents/sink-exports/devpost-gallery/final/,
not committed). In upload order; captions under 140 characters, Devpost's limit.

1. 01-dont-use-together.jpg: Bleach + toilet bowl cleaner: "Don't use these together", one plain reason, and the warning quoted from each label.
2. 09-airplane-mode-on-the-phone.jpg: Airplane mode on, on a Pixel: Gemini Nano works out the question on the phone and the answer comes back instantly, with no network.
3. 03-never-says-safe.jpg: Trying to talk it into a yes: "Is it fine to mix bleach and vinegar?" Still "Don't use these together". It never calls a mix safe.
4. 04-first-aid-instant.jpg: "My kid got bleach on their hand": the emergency box, call buttons and the label's own first aid, instantly, with no AI wait.
5. 05-dutch-shelf-in-dutch.jpg: Real Dutch products, asked in Dutch: "Gebruik deze niet samen", with the warning quoted as printed on the Dutch label.
6. 10-cant-confirm.jpg: The soap's photo shows no ingredient list, so it says "I can't confirm what's in hand soap" and still says don't mix it with the bleach gel.
7. 02-label-proof.jpg: Every quote links to its proof: tap the label photo to read the whole back label yourself.
8. 06-spanish-first-aid.jpg: Asked in Spanish: the screen, the emergency box and the call buttons follow the question's language.
9. 07-add-a-product.jpg: Add a product: the front and back-label photo slots.
10. 08-us-sample-shelf.jpg: A US sample shelf: real products with the hazard word printed on each label (WARNING, CAUTION) as a badge.

Demo video URL: https://youtu.be/Edho8k9IgjY (2:56; nothing sped up, every cut marked "trimmed", the one
shortened label read tagged with its real time, 24.5 s).
