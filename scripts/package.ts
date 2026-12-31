// Packs dist/ into release/kakozenchi-<version>.zip: the one file uploaded to both Microsoft
// Edge Add-ons and the Chrome Web Store, and attached to GitHub releases (docs/design.md §11).
// Run it with `npm run package`, which builds first.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { zipSync } from "fflate";

const root = join(import.meta.dirname, "..");
const dist = join(root, "dist");

const readJson = (path: string) => JSON.parse(readFileSync(path, "utf8")) as { version: string };
const { version } = readJson(join(dist, "manifest.json"));
const packageVersion = readJson(join(root, "package.json")).version;
if (version !== packageVersion) {
  throw new Error(
    `Version mismatch: public/manifest.json says ${version}, package.json says ${packageVersion}.`,
  );
}

const files: Record<string, Buffer> = {};
for (const entry of readdirSync(dist, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const path = relative(dist, join(entry.parentPath, entry.name)).split(sep).join("/");
  // Source maps only exist in `npm run dev` builds, which are not minified: never ship one.
  if (path.endsWith(".map")) {
    throw new Error("dist/ is a development build. Run `npm run package`, which builds it first.");
  }
  files[path] = readFileSync(join(dist, path));
}

// Every page learns which browser it runs in from this script (docs/design.md §5.5). Vite
// only copies it, so the build doesn't fail when it is missing or a page doesn't load it:
// Edge would say "bookmarks", and Chrome would lose the styles made for it.
const FLAVOR_SCRIPT = "browser-flavor.js";
if (!(FLAVOR_SCRIPT in files)) {
  throw new Error(`dist/${FLAVOR_SCRIPT} is missing. It is copied from public/.`);
}
for (const [path, content] of Object.entries(files)) {
  if (path.endsWith(".html") && !content.includes(`<script src="/${FLAVOR_SCRIPT}"></script>`)) {
    throw new Error(`dist/${path} doesn't load /${FLAVOR_SCRIPT} in a plain <script>.`);
  }
}

const out = join(root, "release", `kakozenchi-${version}.zip`);
mkdirSync(join(root, "release"), { recursive: true });
writeFileSync(out, zipSync(files, { level: 9 }));
console.log(`Packed ${Object.keys(files).length} files into ${relative(root, out)}`);
