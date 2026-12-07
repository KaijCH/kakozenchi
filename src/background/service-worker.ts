// The background script (docs/design.md §5.3, §6.1): opens the side panel from the
// toolbar icon and from Ctrl+Shift+F, and tells an open panel to clear its search and
// take the cursor.
import type { FocusSearchMessage } from "./messages";

// Clicking the toolbar icon opens the side panel; there is no popup.
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch((error: unknown) => {
  console.warn("Kakozenchi: couldn't make the toolbar icon open the side panel", error);
});

chrome.commands.onCommand.addListener((command, tab) => {
  if (command !== "focus-search") return;
  const windowId = tab?.windowId;
  if (windowId === undefined) {
    console.warn("focus-search: Edge didn't say which window the shortcut was pressed in");
    return;
  }
  // Edge allows sidePanel.open() only while the shortcut still counts as a user action,
  // so nothing may be awaited before it.
  chrome.sidePanel
    .open({ windowId })
    .then(() => {
      const message: FocusSearchMessage = { type: "focus-search", windowId };
      return chrome.runtime.sendMessage(message);
    })
    .catch((error: unknown) => {
      // A panel that was closed is still loading, so nobody receives the message yet.
      // That's fine: the panel puts the cursor in its search box when it loads.
      if (!String(error).includes("Receiving end does not exist")) {
        console.warn("focus-search failed", error);
      }
    });
});
