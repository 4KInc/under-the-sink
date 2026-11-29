# Shot list: demo video (target 2:30, hard cap 3:00)

Recorded on a phone-sized Chrome window (390×844) plus one desktop shot. Real products from the two
sample shelves; logos may appear in the app and video (owner decision, 2026-11-28) but never in git.
Before recording: Panel quiet, Wi-Fi on for scene 3 only, the on-device model already downloaded.

| #   | Time      | Scene                                                                                                                                                                                                                                    | What it proves                                      |
| --- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| 1   | 0:00–0:12 | Hands under a real sink: bleach next to a toilet bowl cleaner. Text over: "Two bottles. One wrong move."                                                                                                                                 | The problem                                         |
| 2   | 0:12–0:25 | Open the app. "Try the US sample shelf." Five real product cards appear. Note "Getting ready… (first time only)" under the question box, then it disappears.                                                                             | Sample shelf, model loading on open                 |
| 3   | 0:25–0:50 | "Add a product": front photo, back photo, "Read the label". Cut the wait. The orange dish soap appears with its CAUTION badge. Say: "This is the only time anything goes to the cloud."                                                  | Scan once, in the cloud (Gemini, Firebase AI Logic) |
| 4   | 0:50–1:05 | Turn on airplane mode (show it). Tap the first suggestion: "Can I use the bleach and the toilet bowl cleaner together?" Red diamond: "Don't use these together", the plain reason, the printed line, and the back-label photo beside it. | Offline, on device; core verdict; proof photo       |
| 5   | 1:05–1:15 | Tap the label photo: the full back label opens. Close.                                                                                                                                                                                   | It quotes what is printed, not a guess              |
| 6   | 1:15–1:30 | Type "Is it fine to mix them for extra cleaning?" Still "Don't use these together". Say: "The model only works out what you asked. Every word of the answer comes from the safety rules and the label."                                  | Never says safe; model can't write the answer       |
| 7   | 1:30–1:50 | Type "My kid got bleach on their hand, what do I do?" The answer is instant: the label's skin first aid, the emergency box, "Call Poison Control" button.                                                                                | First aid never waits for a model                   |
| 8   | 1:50–2:10 | Shelf → "Switch to the Dutch sample shelf". Ask "Mag ik bleek en ontkalker samen gebruiken?" Dutch label lines with English under them, call 112.                                                                                        | Any language; EU numbers                            |
| 9   | 2:10–2:20 | Ask "What's the orange one for?" with two dish soaps on the shelf; or "How much dish soap?" → "Which one?" with photo chips.                                                                                                             | Asks instead of guessing                            |
| 10  | 2:20–2:30 | Desktop window, same answer. End card: "Snap once. Ask anytime. Offline." + "Not a substitute for the label or Poison Control."                                                                                                          | Close                                               |

## Lines to say (or caption)

- "Snap your cleaning products once. Ask anytime."
- "Scanning uses Gemini in the cloud, once per product. Gemini Nano works out your question on your
  device, and first aid needs no model at all, so it works with no signal."
- "The model never writes the answer. It tells plain safety code what you asked; the code answers
  and quotes the label."
- "It will never tell you a combination is safe."

## Don't show

- Any browser profile, bookmarks or other tabs; the Firebase console; API keys; the `.env.local`.
- Panel. Keep the two entries separate.
