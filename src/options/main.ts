import { loadSettings, resetSettings, saveSettings, watchSettings } from "../settings/store";
import { currentBrowser } from "../ui/browser";
import { OptionsPage } from "./OptionsPage";

const root = document.getElementById("app");
if (!root) throw new Error("options.html is missing #app");

const browser = currentBrowser();

const page = new OptionsPage(root, {
  load: loadSettings,
  save: saveSettings,
  reset: resetSettings,
  watch: (listener) => void watchSettings(listener),
  globalShortcuts: async () => {
    const commands = await chrome.commands.getAll();
    return Object.fromEntries(commands.map((c) => [c.name ?? "", c.shortcut ?? ""]));
  },
  browser,
  openShortcutsPage: async () => {
    await chrome.tabs.create({ url: browser.shortcutsPageUrl });
  },
  confirm: (message) => window.confirm(message),
  version: chrome.runtime.getManifest().version,
});

void page.start();
