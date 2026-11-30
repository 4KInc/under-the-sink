# CLAUDE.md — Under the Sink

## Product

**"Snap your cleaning products once. Ask anytime: can I use these together? What do I do if…? In
any language, offline."** A second #BuildHybridAI 2026 entry, built alongside Panel.
**Panel always has priority.**

- **Scan (cloud, once per product):** front + back photo → Gemini via Firebase AI Logic reads the
  label into a `LabelRecord` (`packages/sink-core/src/record.ts`): product type, printed actives,
  hazard classes, signal word, EU pictograms/H-statements, mixing warnings (verbatim + English),
  first aid, storage text, language, confidence per field.
- **Ask (on device, every time):** Gemini Nano via Firebase AI Logic hybrid, `PREFER_ON_DEVICE`
  (Chrome Prompt API on web), over the saved records as text.
- **The deterministic safety layer (`packages/sink-core`) always overrides the model.**

## Safety rules (hard; enforced in code and tests)

- Dangerous pairs from hazard classes: hypochlorite + acid (chlorine gas), hypochlorite + ammonia
  (chloramine), hypochlorite + alcohol, hypochlorite + hydrogen peroxide, hydrogen peroxide +
  vinegar/acid (peracetic acid), any two drain cleaners → "Don't use these together", one plain
  reason line, and the printed warning quoted from the label.
- Either product's hazard class unknown or low confidence → "Don't mix them. I can't confirm
  what's in <product>."
- **Never say a combination is safe.** Best answer: "No danger is printed on these labels, but
  cleaners shouldn't be mixed. Use one, rinse, then the other."
- Exposure / "what do I do" → quote printed first aid (original + English), then always: "If someone
  swallowed it, is having trouble breathing, or got it in their eyes: call emergency services now
  (911 / 112)." US also: "Poison Control: 1-800-222-1222". No medical advice beyond the label.
- Every answer cites the label line it relied on and is labelled "Instant · offline-ready" or
  "Answered online" from `inferenceSource`.
- Accessibility baseline: text ≥ 18 px, targets ≥ 48 px, axe 0 violations, read-aloud, never colour
  alone, plain words, honest "can't tell" states.

## Hard rules (project)

- **Separate repo.** Never edit, commit to, or run anything in `~/Projects/Panel` or
  `~/Projects/Panel-generality`. Panel patterns are copied (not imported) into this repo.
- **Machine sharing.** Before any run that uses Chrome's on-device model, the cloud model, or the
  Pixel, check whether a Panel run is active (Panel dev server on 5173/5174, robustness run, Pixel
  tests). If so, wait or do work that doesn't need them. Use a separate Chrome profile and dev port
  **5180**.
- **Shared Firebase project `second-look-3ed8c`.** This repo deploys **Hosting site
  `under-the-sink` only**. `firebase/firebase.json` deliberately has no Firestore or Remote Config
  sections, so a deploy from here can never overwrite Panel's rules or Remote Config template.
  Remote Config parameters for this app are prefixed `sink_` and are added in the console.
- **Every cloud AI call goes through the `sink_cloud_enabled` kill switch.** No other path.
- **No analytics or telemetry, anywhere** (ESLint rule + `apps/web/test/noAnalytics.test.ts`).
- **No secrets in git.** Secrets only in `apps/web/.env.local` (git-ignored); never print them.
- **Photos, answer keys and anything transcribed from them are git-ignored** (`photos/`).
- **No third-party logos or trademarks in committed files.** Code, tests, fixtures and docs use
  generic names ("bleach gel", "toilet descaler"). Owner decision (2026-11-27): the app and the
  demo video may show the real product photos (fronts on the shelf cards, back labels as proof
  next to quoted lines), logos included; those photos stay git-ignored (`photos/`,
  `apps/web/public/samples/`).
- **No deploys, no repo visibility changes** without the owner's explicit OK. Repo stays private.
- No force-push. Don't rewrite history.
- Pause after each checkpoint (S0–S6) with a short report.
- Time box: Friday + Saturday. Go/no-go Saturday 18:00 CT with an honest demo-readiness report.

## Git

- Author: `Heartlin Machado <50643749+karanheart96@users.noreply.github.com>` (repo-local config).
- No `Co-Authored-By` lines. Never "Claude" or "Nexus Agent" in commit messages.

## Layout

| Path                 | What                                                                  |
| -------------------- | --------------------------------------------------------------------- |
| `packages/sink-core` | Record schema, pair rules, never-safe wording, first aid, citations   |
| `apps/web`           | Vite + Preact + TS web app, Firebase bootstrap, App Check, AI wrapper |
| `firebase/`          | `firebase.json` (Hosting site `under-the-sink` only)                  |
| `photos/`            | Git-ignored product photos (`us/`, `nl/`)                             |
| `docs/`              | EVAL.md, ANDROID.md (DEVPOST.md and SHOT-LIST.md are local only)      |

## Commands

```sh
pnpm install
pnpm --filter web dev            # http://localhost:5180
pnpm --filter @sink/core test    # safety rules
pnpm check                       # format, lint, typecheck, coverage
```

Hosting deploy (only with the owner's OK; site `under-the-sink` only, never Remote Config or
rules; `GOOGLE_APPLICATION_CREDENTIALS` must be unset, it belongs to an unrelated project).
Firebase deploys only folders inside `firebase/`, so the build is copied to the git-ignored
`firebase/public`. The two sample shelves ("US sample shelf", "Dutch sample shelf": real photos
and the label records read from them) are git-ignored and must be written to
`apps/web/public/samples/` before the build, from the newest scans in `tools/label-spike/out/`
and `photos/`; never commit them.

```sh
node tools/pairs/samples.mjs     # -> apps/web/public/samples/ (shelves.json + photos)
pnpm --filter web build && rm -rf firebase/public && cp -R apps/web/dist firebase/public
test -f firebase/public/samples/shelves.json   # samples made it into the build
cd firebase && env -u GOOGLE_APPLICATION_CREDENTIALS npx firebase-tools deploy --only hosting:under-the-sink --project second-look-3ed8c
```
