# Under the Sink for Android

`android/` (same repo): Kotlin, Jetpack Compose, package **`com.heartlinmachado.underthesink`**,
minSdk 26. Why a native app: on Android, Chrome gives websites no Gemini Nano, so the web app
answers online there. The native app answers questions **on the phone, offline**, with Gemini Nano
through Firebase AI Logic; only reading a new label uses the cloud. No Firebase Analytics.

## Install (judges)

1. On the phone, download `under-the-sink-v0.1-judge.apk` from the GitHub release **v0.1-judge**.
2. Open it and allow installing from this source when Android asks (sideloaded, not from Google
   Play).
3. Open **Under the Sink** → **US sample shelf** or **Dutch sample shelf** → **Ask**.

Questions are answered on the phone with Gemini Nano where the phone has it (Pixel 9 and newer with
AICore), and from plain code everywhere (the safety verdicts never depend on the model). First aid
never waits for a model. Adding your own product (two photos) needs the internet once.

## Versions (the same as Panel's Android app)

| What                               | Version                              |
| ---------------------------------- | ------------------------------------ |
| Android Gradle Plugin              | 9.5.2                                |
| Kotlin (+ Compose compiler plugin) | 2.4.0                                |
| Gradle / JDK                       | 9.9.2 / 21                           |
| compileSdk / targetSdk / minSdk    | 37.1 / 36 / 26                       |
| `firebase-ai`                      | 18.2.0                               |
| `firebase-ai-ondevice`             | 16.0.0-beta08 (pinned, not in a BoM) |
| `com.google.mlkit:genai-prompt`    | 1.0.0-beta5                          |
| `firebase-appcheck-debug`          | 20.1.0                               |
| Compose BoM                        | 2026.11.01                           |
| ML Kit translate                   | 17.0.3                               |

## How it's built

| Part             | Where                                     | What                                                                                                                                                                                                                                                                                                     |
| ---------------- | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Safety core      | `android/core` (pure Kotlin)              | The port of `packages/sink-core` (+ the web's card names, suggestions, language choice and translation guard). Checked against `shared/sink-vectors/vectors.json`, exported from the TypeScript: every vector must pass.                                                                                 |
| Label reading    | `ai/SinkAi.kt` `readLabel`                | Firebase AI Logic, **ONLY_IN_CLOUD**, the core's `LABEL_PROMPT` and `LABEL_SCHEMA`, temperature 0: the same call and record format as the web app. Kill switch (`sink_cloud_enabled`) first.                                                                                                             |
| Question         | `ask/AskPipeline.kt` (port of the web's)  | **PREFER_ON_DEVICE** (Gemini Nano), structured output only (intent, products, chemicals, exposure). 10 s stall → thrown away → the cloud (online + kill switch) → else plain code. Invalid JSON → keyword understanding. First aid skips the model.                                                      |
| Answer label     | `sourceFor(ranOn)`                        | From the response's **`inferenceSource`**, never from the requested mode: one call that ran in the cloud makes it "Answered online".                                                                                                                                                                     |
| Pre-warm         | Ask screen                                | Opening Ask checks the model and loads it (`warmUp()`); the screen stays on while Ask is open (Nano only runs in the foreground).                                                                                                                                                                        |
| Camera           | `ui/AddScreen.kt`                         | CameraX, two guided shots (front, then back label) with a frame and "Hold it flat, in good light", or a photo from the gallery. Turned upright (EXIF), sent at ≤ 2560 px (JPEG 90); kept on the phone as a 360 px card picture and a 1400 px label photo.                                                |
| Voice in         | `voice/Ears.kt`                           | `SpeechRecognizer`, on-device where the language is installed (`createOnDeviceSpeechRecognizer`, `EXTRA_PREFER_OFFLINE`), else the phone's speech service, said once. The language chip sets the listening language; after speaking, the chip switches only when the words are clearly another language. |
| Read aloud       | `voice/ReadAloud.kt`                      | `TextToSpeech` with a voice for the answer language (no-network voices first); label lines in their own language's voice, or skipped with "label text not read aloud". No voice for the answer language: no Read aloud, a note instead.                                                                  |
| Printed warnings | `ui/Quote.kt`, `voice/LabelTranslator.kt` | The original always, as printed. Another language than the answer's: **ML Kit on-device translation**, labelled "Translated on your device", with numbers, units, phone numbers, codes and chemical names kept as printed (core `translateLine`); else the label's English, "Translated from the label". |
| Shelf            | `data/ShelfStore.kt`                      | On the phone only: `shelf.json` (the raw scan JSON, re-read with today's rules on every start) and the photos. The US and Dutch sample shelves are bundled.                                                                                                                                              |

Safety and screen text come from the core's hand-written locales (reviewed: English, Spanish,
Dutch, French, German; Chinese, Japanese and Hindi have the screen in their language and English
safety text, as on the web). Two screen lines differ on Android (the phone's speech service, the
phone's built-in model) and are hand-written per language in `ui/AndroidWords.kt`.

## Measured on a Pixel (2026-11-29)

The first judge APK (SHA-256 `5a04a04d…3974a91`, commit f463ee5) on a
Pixel 11, Android 17, fresh install, through the full gate (US and Dutch shelves, airplane mode,
UI checks):

- **83/83 answers right.** 47 by Gemini Nano on the phone (model call median 859 ms, max 1473 ms),
  35 first aid by plain code (0 ms, emergency numbers first: 911 on the US shelf, 112 on the Dutch
  one), 1 by plain code after Nano's reading was rejected (right answer, nothing online), **0
  answered online**.
- **Airplane mode:** 10/10 answered on the phone; Add says "Reading a label needs the internet".
- **Reading labels in the cloud:** 8/8 reads passed App Check (median 18.5 s, 14.3–36.7 s); re-adding
  a product was caught as a duplicate 3/3.
- **A hand soap with no ingredients printed**, read 3 times: 9/9 answers say "I can't confirm what's
  in it", in English, Spanish and Dutch (the evidence rule).
- Read aloud speaks English and Dutch (starts in 2.2 s); with no Spanish voice on the phone it says
  so. Selection, earlier answers, rotation and 1.3× font: 5/5.

Not covered by the automated gate: taking photos with the camera, and spoken questions.

**The current judge APK** (`under-the-sink-v0.1-judge.apk`, SHA-256 `749f003e…5baf674e`,
commit e6b640b, same signing key) adds three fixes over the first: sending a question closes the
keyboard; a chemical the question names that isn't on the shelf is shown by the question's own word
with "Not on your shelf" ("vinegar", "vinagre"); and selected products settle a name the words
can't tell apart (two hand soaps, one selected: only that one is checked). Retested on the same
Pixel: installs over the previous APK and fresh; with two hand soaps on the Dutch shelf, the
selection gives one pair ("I can't confirm what's in hand soap") and the same question with nothing
selected still checks all three candidates; a Dutch pair, first aid and an airplane-mode answer
pass, all on the phone (0 online), and the keyboard closes after every send. The earlier build of
these fixes (e272e25) passed 9/9 answers, two in airplane mode.

## Build and test

```sh
cd android
export JAVA_HOME=/opt/homebrew/opt/openjdk@21
./gradlew :core:test                     # the core + every shared vector
./gradlew :app:testDebugUnitTest         # routing, labels, emergency order, read-aloud parts
ANDROID_SERIAL=emulator-5560 ./gradlew :app:connectedDebugAndroidTest   # Compose UI on the emulator
./gradlew :app:assembleRelease           # the judge APK (needs the git-ignored files below)
```

`ANDROID_SERIAL` keeps instrumented tests on the emulator. The emulator tests use fake services:
no Firebase, no App Check, no model (questions are answered by the core, as offline).

## The judge APK and App Check

The APK is sideloaded, so Play Integrity can't attest it. The release build uses the App Check
**debug provider** with **one** pre-registered token, injected at build time, so every judge's
install passes App Check for label reading and the online fallback. It stays registered after
judging, so the APK keeps working.
Questions on the phone and first aid never need App Check.

Git-ignored files in `android/` (never committed, never printed):

| File                       | What                                                                         |
| -------------------------- | ---------------------------------------------------------------------------- |
| `appcheck-debug-token.txt` | The judge App Check debug token (one UUID). Built into the release APK only. |
| `keystore.properties`      | Path, alias and passwords of the signing key (random).                       |
| `app/google-services.json` | Firebase config for **Under the Sink Android** (`firebase apps:sdkconfig`).  |

The signing key and copies of both files are backed up in `~/Secure/sink-signing/` (mode 700). An
update that installs over a judge's copy must be signed with the same key.

**How the token gets in:** at start-up the release build writes it into the SharedPreferences entry
the App Check debug provider reads (`com.google.firebase.appcheck.debug.store.<key>`), before
installing the provider (the same mechanism as Panel). The app never logs it.

### Register the judge token (owner, once)

**Status: registered 2026-11-29** as `sink-judge-2026b` in App Check for **Under the Sink Android**
(`com.heartlinmachado.underthesink`), through the App Check API from
`android/appcheck-debug-token.txt` (value never printed). The first registration, `sink-judge-2026`,
held a different value (the server rejected the APK's token: `403 App attestation failed`) and was
deleted.

Firebase app: **Under the Sink Android**, `1:470074965309:android:7f603791bd073976181954`, project
`second-look-3ed8c`.

**Console:** [Firebase console](https://console.firebase.google.com/) → project
**second-look-3ed8c** → **Build → App Check** → **Apps** tab → **Under the Sink Android**
(`com.heartlinmachado.underthesink`) → its **⋮** menu → **Manage debug tokens** → **Add debug
token** → name it `sink-judge-2026b` → paste the token → **Save**.

Copy the token without showing it on screen:
`tr -d '\n' < android/appcheck-debug-token.txt | pbcopy`

If the app shows as not registered in App Check, register it first: **Apps** tab → **Under the
Sink Android** → **Register** → **Play Integrity** → **Save**. The judge key's SHA-256 fingerprint
is already on the Firebase app (Project settings → Your apps), so the console accepts it. The
debug token is what the sideloaded APK uses either way.

**It stays registered after judging** (owner decision), so the judge APK keeps reading labels and
can fall back to the cloud. Keep `android/appcheck-debug-token.txt` and its backup.
