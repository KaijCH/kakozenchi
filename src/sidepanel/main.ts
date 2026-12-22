import { loadSettings, watchSettings } from "../settings/store";
import { loadAll, loadDuplicateTabs, watchDuplicateTabs, watchSources } from "../sources";
import { startPanel } from "./SidePanel";

const root = document.getElementById("app");
if (!root) throw new Error("sidepanel.html is missing #app");

void startPanel(root, {
  loadSettings,
  watchSettings: (listener) => void watchSettings(listener),
  loadAll,
  watchSources,
  loadDuplicateTabs,
  watchDuplicateTabs,
  windowId: async () => (await chrome.windows.getCurrent()).id,
  onMessage: (listener) =>
    chrome.runtime.onMessage.addListener((message) => {
      listener(message);
    }),
  closeSelf: () => window.close(),
});
