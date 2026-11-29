# Sink vectors

`vectors.json` is generated from the TypeScript safety core (`packages/sink-core`) and the web
app's pure helpers, over synthetic inputs only (the test fixtures and strings, never real label
data). The Kotlin port in `android/core` must pass every case (`VectorsTest`).

Regenerate after any change to the TypeScript: `node tools/vectors/export.mjs` (then
`cd android && ./gradlew :core:test`).
