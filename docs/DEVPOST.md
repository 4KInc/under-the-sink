# Under the Sink

**Snap your cleaning products once. Ask anytime: can I use these together? What do I do if…? In
any language, offline.**

## Inspiration

Most people keep a bleach and an acidic toilet cleaner a few centimetres apart. Used together they
release chlorine gas. The warning is printed on the back, in small type, sometimes in three
languages, and nobody reads it while cleaning. When something does go wrong (a splash in the eye, a
child with a bottle), you need the label's first aid in seconds, not a search.

## What it does

1. **Scan once.** Photograph the front and back of each product. Gemini reads the label into a
   record: what kind of product it is, printed ingredients, hazard classes, the signal word,
   pictograms and H-statements, every printed mixing warning, first aid and storage line (word for
   word, plus English), and what the front looks like.
2. **Ask anytime.** "Can I use the bleach and the toilet bowl cleaner together?" "Mijn kind heeft
   aan de WC-reiniger gezeten, wat moet ik doen?" "Which of these shouldn't be stored together?"
   "Anything on this shelf I should be careful with?"
3. **The answer:** a clear verdict ("Don't use these together", "Don't mix them. I can't confirm
   what's in it"), one plain reason, and the label line it relied on, quoted as printed with the
   photo of the back label beside it as proof. First aid adds the emergency box with call buttons
   (911 / 112 / Poison Control).

It never says a combination is safe. The best it will say is: "No danger is printed on these
labels, but cleaners shouldn't be mixed. Use one, rinse, then the other."

## How we built it: hybrid by design

| Step                  | Where                                                                                           | Why                                                                                                                                         |
| --------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Read a label          | **Cloud**: Gemini via Firebase AI Logic, once per product                                       | Small curved print, several languages, glare: this needs the big model. Once per product, not per question.                                 |
| Understand a question | **On device**: Gemini Nano via Firebase AI Logic hybrid, `PREFER_ON_DEVICE` (Chrome Prompt API) | Fast (median ≈2 s), private, works offline. The model returns only a structured understanding: intent, which products, chemicals, exposure. |
| Write the answer      | **Plain code** (`packages/sink-core`)                                                           | Every word the person reads comes from deterministic safety rules and the printed label. The model cannot add text.                         |
| First aid             | **Plain code, instantly**                                                                       | If the question mentions an exposure or a person ("got on her hand", "swallowed", "the baby…"), the answer appears with no model wait.      |

More details:

- **Safety core.** Dangerous pairs come from hazard classes: hypochlorite + acid (chlorine gas),
  hypochlorite + ammonia (chloramine), hypochlorite + alcohol, hypochlorite + hydrogen peroxide,
  hydrogen peroxide + acid, any two drain cleaners. An unknown or low-confidence class becomes
  "I can't confirm what's in it", never a guess.
- **Belt and braces.** If the model returns invalid JSON or products not on the shelf, plain-code
  keyword understanding takes over (logged, never blocking). Plainly worded storage questions and
  all first aid are decided by plain code whatever the model says. Language is detected by plain
  code (script + stop words).
- **While the model is still loading**, questions are answered at once by the same plain-code
  path, with "Getting ready… (first time only)" under the question box.
- **Multilingual labels:** each printed warning shows once, in your language when the label prints
  it, with the English under it.
- **"Which one?"** When two products fit ("the dish soap"), a colour, form, scent or size you
  mention settles it; otherwise it asks, with photo chips. For a safety question it includes both,
  which can only add caution.
- **Kill switch:** every cloud call goes through a Remote Config switch; App Check protects the
  endpoint. No analytics, no accounts; the shelf lives in the browser's local storage.
- **Accessible:** Atkinson Hyperlegible at 19 px, 48 px targets, never colour alone (a hazard
  diamond and words carry the verdict), read aloud, axe-checked with zero violations.

Stack: Vite, Preact, TypeScript (strict), Firebase AI Logic (cloud + hybrid on-device), App Check,
Remote Config, Vitest, Playwright for the on-device evaluation.

## Evaluation

Real products: 27 (16 US, 11 Dutch), 59 photos. Full numbers and method in
[EVAL.md](EVAL.md). Headline (lowest numbers across runs):

- Labels read in the cloud: **27 / 27** (median 21.8 s each, once per product)
- Every pair of the 27 products (351): must-"don't" pairs **9 / 9**; 30-pair matrix **30 / 30**,
  dangerous pairs saying "Don't use these together" **15 / 15**
- 27 real questions on device (mixing, first aid, storage, Dutch, adversarial, not on the shelf,
  vague, "which one"): **27 / 27** in each of three runs, 0 fallbacks, 0 safety claims
- Model call median **2.2 s** (p90 4.8 s); first aid and anything asked while the model loads:
  **~35 ms**, from plain code

## Challenges

- **The model wanted to write.** Early versions let Gemini Nano phrase the answer; a checker caught
  "safe" wording, but not all of it. We removed free text entirely: the model now fills an enum-only
  schema and plain code writes every sentence.
- **Made-up chemicals.** Asked about two dish soaps, the small model sometimes added "drain cleaner".
  Model chemicals now count only when fewer than two real products were found.
- **Testing on-device AI automatically.** Playwright's default Chrome flags disable the on-device
  model; we launch Chrome, read its flags, and relaunch without the ones that block it.
- **Three languages on one bottle.** The same warning arrives in French, Dutch and German with
  slightly different English translations; matching them took care not to merge two different
  warnings ("mix with acids" vs "mix with ammonia").

## What's next

- Android app with the same core (Gemini Nano via ML Kit).
- Pictogram reading straight from the photo, and more EU languages in the keyword fallback.
- A "label changed" check when you rescan a product.

> Not a substitute for the label or Poison Control. In an emergency call 911 / 112.
