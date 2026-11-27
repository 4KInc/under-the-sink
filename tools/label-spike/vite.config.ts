import { realpathSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { defineConfig } from "vite";

const repo = resolve(import.meta.dirname, "../..");

export default defineConfig({
  root: import.meta.dirname,
  // The App Check debug token and site key live in the web app's git-ignored .env.local.
  envDir: join(repo, "apps/web"),
  server: {
    port: 5180,
    strictPort: true,
    host: "localhost",
    fs: { allow: [repo, realpathSync(join(homedir(), "Documents/sink-photos"))] },
  },
});
