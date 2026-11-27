# Under the Sink

Snap your cleaning products once. Ask anytime: can I use these together? What do I do if…? In any
language, offline.

- **Scan once (cloud):** a front and back photo of each product. Gemini, through Firebase AI Logic,
  reads the label: what it is, the printed warnings, first aid and storage text.
- **Ask anytime (on your device):** Gemini Nano answers from the saved labels, so answers are
  instant and work offline.
- **Safety rules in plain code always win.** Known dangerous pairs (like bleach and an acidic toilet
  cleaner) always get "Don't use these together". The app never says a combination is safe.

> Not a substitute for the label or Poison Control. In an emergency call 911 / 112.

Status: in development (#BuildHybridAI 2026).

Test set: **27 real products** (16 US, 11 Dutch), photographed front and back (59 photos). The
photos and everything read from them stay on the developer's machine.

## Develop

```sh
pnpm install
pnpm --filter web dev    # http://localhost:5180
pnpm check
```

## License

Apache-2.0. See [LICENSE](LICENSE).
