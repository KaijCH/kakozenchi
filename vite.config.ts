import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// Builds the extension into dist/, which is the folder loaded into Edge.
// - HTML pages under src/ keep their folder: src/sidepanel/sidepanel.html → dist/sidepanel/…
// - The service worker gets a fixed name (service-worker.js) because manifest.json names it.
// - Everything in public/ (manifest.json, icons) is copied to dist/ as is.
export default defineConfig(({ mode }) => ({
  root: here("src"),
  publicDir: here("public"),
  build: {
    outDir: here("dist"),
    emptyOutDir: true,
    target: "esnext", // Edge is always current; no need to down-level.
    modulePreload: { polyfill: false },
    sourcemap: mode === "development",
    minify: mode !== "development",
    rolldownOptions: {
      input: {
        sidepanel: here("src/sidepanel/sidepanel.html"),
        options: here("src/options/options.html"),
        "service-worker": here("src/background/service-worker.ts"),
      },
      output: {
        entryFileNames: (chunk) =>
          chunk.name === "service-worker" ? "service-worker.js" : "assets/[name]-[hash].js",
      },
    },
  },
  test: {
    root: here("."),
    include: ["tests/**/*.test.ts"],
  },
}));
