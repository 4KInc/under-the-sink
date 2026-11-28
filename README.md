# Under the Sink

Snap your cleaning products once. Ask anytime: can I use these together? What do I do if…? In any
language, offline.

- **Scan once (cloud):** a front and back photo of each product. Gemini, through Firebase AI Logic,
  reads the label: what it is, the printed warnings, first aid and storage text.
- **Ask anytime (on your device):** Gemini Nano works out what you asked (which products, mixing or
  first aid…), so it's fast and works offline. It never writes the answer.
- **Every word of the answer comes from plain code and the printed label**, quoted with the label
  photo beside it. First aid appears instantly, with no model wait.
- **Safety rules in plain code always win.** Known dangerous pairs (like bleach and an acidic toilet
  cleaner) always get "Don't use these together". The app never says a combination is safe.

> Not a substitute for the label or Poison Control. In an emergency call 911 / 112.

**Live:** https://under-the-sink.web.app (try the US or Dutch sample shelf; no sign-in).

A #BuildHybridAI 2026 entry.

Test set: **27 real products** (16 US, 11 Dutch), photographed front and back (59 photos). The
photos and the label text read from them are never committed to this repo; the live site serves the
ten sample-shelf products (photos and label records), copied in at deploy time.

Docs: [EVAL.md](docs/EVAL.md) · [DEVPOST.md](docs/DEVPOST.md) · [SHOT-LIST.md](docs/SHOT-LIST.md)

## Develop

```sh
pnpm install
pnpm --filter web dev    # http://localhost:5180
pnpm check
```

## License

Apache-2.0. See [LICENSE](LICENSE).
