import { loadAll } from "../sources";
import { loadSettings, watchSettings } from "../settings/store";
import { createIcon } from "../ui/icons";
import { SearchView } from "../ui/SearchView";
import { applyTheme } from "../ui/theme";

const root = document.getElementById("app");
if (!root) throw new Error("popup.html is missing #app");

const settingsButton = root.querySelector<HTMLButtonElement>(".popup-settings");
settingsButton?.append(createIcon("settings"));
settingsButton?.addEventListener("click", () => {
  void chrome.runtime.openOptionsPage();
  window.close();
});

// Focus first, so nothing typed while settings load (a few milliseconds) is lost.
root.querySelector<HTMLInputElement>("input.kz-search")?.focus();
let settings = await loadSettings();
applyTheme(settings.ui.theme);

const view = new SearchView(root, {
  settings,
  load: () => loadAll(settings.sources),
  close: () => window.close(),
  // Switching tabs or opening a page leaves the popup behind, so close it.
  afterAction: () => window.close(),
});

// If settings change while the popup is open (another window), use them at once.
watchSettings((next) => {
  const sourcesChanged = JSON.stringify(next.sources) !== JSON.stringify(settings.sources);
  settings = next;
  applyTheme(next.ui.theme);
  view.setSettings(next);
  if (sourcesChanged) void view.reload();
});

// The search box gets focus first, then the sources load (docs/design.md §5).
void view.start();
