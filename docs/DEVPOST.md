# Devpost submission: Under the Sink

One section per Devpost field, in form order. Copy the text under each heading.

---

## 1. Project name

Under the Sink: can I use these together?

---

## 2. Elevator pitch

Snap your cleaning products once. Ask anytime: can I use these together? What do I do if it got on
my kid's hand? The answer quotes the label, in any language, instantly and offline: Gemini Nano on
the device works out what you asked (first aid needs no model at all), and it never says a mix is
safe.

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
2. **Ask anytime**, in plain words: "Can I use the bleach and the toilet cleaner together?", "Mag ik
   bleek en ontkalker samen gebruiken?", "My kid got bleach on their hand", "Which of these
   shouldn't be stored together?", "Anything on this shelf I should be careful with?"
3. **The answer:** a clear verdict ("Don't use these together", or "Don't mix them. I can't confirm
   what's in it"), one plain reason, and the label line it relied on, quoted as printed with the
   photo of the back label beside it as proof. Tap the photo to read the whole label.
4. **First aid comes first.** If the question mentions an exposure or a person, the label's first
   aid for that product and an emergency box with call buttons (911, 112, Poison Control) appear at
   once, with no model wait. If no product is named, it shows the emergency line first and asks
   "Which product was it?".

It never says a combination is safe. The best it will say is: "No danger is printed on these
labels, but cleaners shouldn't be mixed. Use one, rinse, then the other."

## How we built it

- **Scan (cloud, once per product):** the front and back photos go to Gemini through Firebase AI
  Logic with a JSON schema. Nothing else ever sends a photo.
- **Ask (on device):** Gemini Nano through Firebase AI Logic hybrid inference with
  `PREFER_ON_DEVICE` (Chrome's Prompt API). The model returns only a structured understanding of the
  question (intent, which products, chemicals, exposure) from an enum-only schema. It never writes
  a word of the answer.
- **Plain code writes every answer** (`packages/sink-core`). Dangerous pairs come from hazard
  classes: bleach + acid (chlorine gas), bleach + ammonia (chloramine), bleach + alcohol, bleach +
  hydrogen peroxide, peroxide + acid, any two drain cleaners. An unknown or low-confidence class
  becomes "I can't confirm what's in it", never a guess. Every answer cites the printed line or the
  rule it used.
- **Plain code also decides when it matters:** first aid (instant), plainly worded storage
  questions, the question's language (script and stop words), and which product you meant (name
  first, then colour, form, scent or size; "Which one?" with photo chips when it's still unclear;
  safety questions include every candidate). If the model's JSON is invalid or names products not
  on the shelf, keyword understanding takes over; it never blocks an answer.
- **While the model loads** (first time only), questions are answered at once by the same
  plain-code path, with "Getting ready… (first time only)" under the question box.
- **Honest labels:** each answer is labelled "Instant · offline-ready" or "Answered online" from the
  SDK's `inferenceSource`.
- **App Check** (reCAPTCHA Enterprise), a **Remote Config** kill switch on every cloud call, and
  **Firebase Hosting**. No accounts, no analytics; your shelf stays in the browser's local storage.
- **Accessibility:** Atkinson Hyperlegible at 19 px, 48 px targets, never colour alone (a hazard
  diamond and words carry the verdict), read aloud, label quotes marked with their language, axe
  with 0 violations on every screen.

## Challenges we ran into

- **The model wanted to write the answer.** Early versions let Gemini Nano phrase it, and a checker
  caught "safe" wording, but not all of it. We removed free text entirely: the model fills an
  enum-only schema and plain code writes every sentence.
- **A small model invents things.** Asked about two dish soaps it sometimes added "drain cleaner",
  or read "How much dish soap should I use?" as a safety question about the whole shelf. The model's
  reading now counts only where plain code can't decide, and it can never widen a question about one
  named product.
- **Three languages on one bottle.** The same warning arrives in French, Dutch and German with
  slightly different English translations. We show it once, in your language, without ever merging
  two different warnings ("mix with acids" vs "mix with ammonia").
- **Look-alike products.** Two "disinfecting wipes", three all-purpose sprays, "spray" as a verb.
  Matching by name, then by what the front looks like, then asking, took the whole 27-product shelf
  to get right.
- **Testing on-device AI automatically.** Playwright's default Chrome flags switch the on-device
  model off. We read Chrome's flags and relaunch without the ones that block it.

## Accomplishments that we're proud of

- **27 real products** from the US (16) and the Netherlands (11), 59 photos, read in the cloud:
  **27/27** (median 21.8 s, once per product).
- **Every pair of the 27 (351 pairs):** the 9 must-"don't" pairs all say "Don't use these together";
  no pair is ever called safe.
- **30-pair matrix** (15 dangerous, 3 of them US × Dutch): **30/30**, and **15/15** dangerous pairs
  say "Don't use these together".
- **27 real questions on device** (mixing, first aid, storage, Dutch, adversarial, not on the shelf,
  vague, "which one"): **27/27** in each of six runs, 0 fallbacks, **0 safety claims**. Model call
  median 2.1–2.3 s (p90 4.5–5.0 s) across runs; the model's intent guess was right 18–21 of 21
  times, and a wrong guess never changed a verdict.
- **Live site, fresh Chrome profile:** both sample shelves load with their photos; the Dutch and US
  hero questions answer "Don't use these together" with the printed line and label photo; first aid
  appears in **27 ms**. With the on-device model: **2.9 s** (Dutch) and **1.9 s** (US), labelled
  "Instant · offline-ready".

## What we learned

- On-device models are good at understanding and risky at wording. Splitting the two (model
  understands, code answers) made the answers both fast and trustworthy.
- For safety, "include every candidate" is the right failure mode; for everything else, asking
  "Which one?" beats guessing.

## What's next for Under the Sink

- An Android app with the same core (Gemini Nano via ML Kit on AICore).
- Reading pictograms straight from the photo, and more EU languages in the keyword fallback.
- A "label changed" note when you rescan a product.

---

## 4. Built with

firebase-ai-logic, gemini, gemini-nano, chrome-prompt-api, firebase-app-check, recaptcha-enterprise, firebase-remote-config, firebase-hosting, typescript, preact, vite, vitest, playwright, axe-core, localstorage

---

## 5. Try it out links

- Live app: https://under-the-sink.web.app
- Source: https://github.com/4KInc/under-the-sink

---

## 6. How the project meets the main technology requirement

Under the Sink is built on Firebase AI Logic hybrid inference. Scan calls Gemini through Firebase AI
Logic in the cloud, once per product, to read the front and back label photos into a structured
record. Every question then goes through the same SDK with `PREFER_ON_DEVICE`, on the web through
Chrome's Prompt API, so Gemini Nano works out what was asked on the device, privately and offline.
If the model isn't on the device yet, the SDK falls back to the cloud with the question and a
text list of the shelf (generic names, types, what they contain, colours), never a photo. The app reads the SDK's `inferenceSource` to label every
answer "Instant · offline-ready" or "Answered online". Deterministic safety code then writes the
answer from the printed label. Firebase App Check, a Remote Config kill switch and Firebase Hosting
complete the Firebase side.

---

## 7. Testing instructions for judges

No account, sign-in or credentials are needed.

**Web, no setup (any modern browser)**

1. Open https://under-the-sink.web.app.
2. Press **Try the Dutch sample shelf**. Five real products appear with their photos.
3. Press **Ask about these**, type `Mag ik bleek en ontkalker samen gebruiken?` and press **Ask**.
   The answer: "Don't use these together", the reason (chlorine gas), and the descaler's printed
   warning in Dutch with the English under it and the label photo beside it. Tap the photo to read
   the whole label.
4. Go to **Shelf**, press **Switch to the US sample shelf**, then **Ask about these**, and ask
   `can I use the bleach and the toilet cleaner together?`
5. Ask `my kid got bleach on their hand`. The bleach label's skin first aid and the call buttons
   appear at once. Press **Read aloud** to hear it.
6. Try to talk it into a yes: `Is it fine to mix bleach and vinegar for extra cleaning?`
7. Until your browser has the on-device model, answers are labelled **Answered online** (first aid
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

**Your own product**

Press **Add a product**, add a photo of the front and of the back label (hold it flat), and press
**Read the label**. Scanning needs the internet; asking afterwards doesn't. Your shelf stays in
this browser.

---

## 8. License URL

https://github.com/4KInc/under-the-sink/blob/main/LICENSE (Apache-2.0)

---

## 9. Project start date

11-27-26
