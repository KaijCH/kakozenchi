import { DEFAULT_SETTINGS } from "../settings/defaults";
import { loadAll } from "../sources";
import { SearchView } from "../ui/SearchView";

const root = document.getElementById("app");
if (!root) throw new Error("popup.html is missing #app");

const settings = DEFAULT_SETTINGS; // Phase 2 loads the user's settings here.

const view = new SearchView(root, {
  settings,
  load: () => loadAll(settings.sources),
  close: () => window.close(),
  // Switching tabs or opening a page leaves the popup behind, so close it.
  afterAction: () => window.close(),
});

// The search box gets focus first, then the sources load (docs/design.md §5).
void view.start();
