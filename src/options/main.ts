import { loadSettings, resetSettings, saveSettings, watchSettings } from "../settings/store";
import { OptionsPage } from "./OptionsPage";

const root = document.getElementById("app");
if (!root) throw new Error("options.html is missing #app");

// Edge's own pages start with edge://; in Chrome the same page is chrome://.
const browserScheme = navigator.userAgent.includes("Edg/") ? "edge" : "chrome";

const page = new OptionsPage(root, {
  load: loadSettings,
  save: saveSettings,
  reset: resetSettings,
  watch: (listener) => void watchSettings(listener),
  globalShortcuts: async () => {
    const commands = await chrome.commands.getAll();
    return Object.fromEntries(commands.map((c) => [c.name ?? "", c.shortcut ?? ""]));
  },
  openShortcutsPage: async () => {
    await chrome.tabs.create({ url: `${browserScheme}://extensions/shortcuts` });
  },
  confirm: (message) => window.confirm(message),
  version: chrome.runtime.getManifest().version,
});

void page.start();
