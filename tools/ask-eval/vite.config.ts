import { join, resolve } from "node:path";
import { defineConfig } from "vite";

const repo = resolve(import.meta.dirname, "../..");

export default defineConfig({
  root: import.meta.dirname,
  envDir: join(repo, "apps/web"),
  server: { port: 5180, strictPort: true, host: "localhost", fs: { allow: [repo] } },
});
