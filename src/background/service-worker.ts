// The background script (docs/design.md §5.3, §6.1): the toolbar icon and Ctrl+Shift+F
// open the side panel, and Ctrl+Shift+X closes it. Ctrl+Shift+F on an open panel closes
// and reopens it, because Edge moves the cursor into the panel only when it opens it.
// Ctrl+Shift+Insert switches to the tab used last in the same window (§3.6).
//
// Nothing is stored here: not about the panel (§5.3), and no history of tabs (§3.6),
// which are read when the key is pressed. Every step is logged in this service
// worker's console ("Kakozenchi:"), so a failure in Edge shows where it happened.
import { pickLastTab } from "../core/lastTab";
import type { ClosePanelMessage } from "./messages";

const OPEN_COMMAND = "focus-search"; // The id predates the name; renaming it would drop a user's key.
const CLOSE_COMMAND = "close-panel";
// Edge stores the user's key under the id, so it must never change.
const LAST_TAB_COMMAND = "last-tab";

const log = (...args: unknown[]) => console.info("Kakozenchi:", ...args);
const isNoReceiver = (error: unknown) => String(error).includes("Receiving end does not exist");
// The panel closed itself before it could answer: that is the expected outcome.
const isPortClosed = (error: unknown) => String(error).includes("message port closed");

// Clicking the toolbar icon opens the side panel; there is no popup.
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch((error: unknown) => {
  console.warn("Kakozenchi: couldn't make the toolbar icon open the side panel", error);
});

/** Closes the panel: with sidePanel.close() if Edge allows it, else the panel closes itself. */
async function closePanel(windowId: number): Promise<void> {
  try {
    await chrome.sidePanel.close({ windowId });
    log("closed the panel with sidePanel.close()", { windowId });
    return;
  } catch (error) {
    log("sidePanel.close() failed; asking the panel to close itself", error);
  }
  const message: ClosePanelMessage = { type: "close-panel", windowId };
  await chrome.runtime.sendMessage(message).then(
    () => log("asked the panel to close itself"),
    (error: unknown) => {
      if (isNoReceiver(error)) log("no panel is open in this window");
      else if (isPortClosed(error)) log("the panel closed itself");
      else console.warn("Kakozenchi: couldn't ask the panel to close", error);
    },
  );
}

/**
 * Switches to the tab used last before `tab`, the current tab Edge sent with the key,
 * in the same window (§3.6). Only that window's tabs are read, now, and nothing is
 * kept. The window never changes.
 */
async function switchToLastTab(tab: chrome.tabs.Tab | undefined): Promise<void> {
  // Edge may send no tab, for example while DevTools has the focus.
  const current =
    tab?.id !== undefined && tab.id >= 0
      ? tab
      : (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0];
  if (!current) {
    log("no current tab to switch from");
    return;
  }
  const tabs = await chrome.tabs.query({ windowId: current.windowId, windowType: "normal" });
  const target = pickLastTab(tabs, current);
  if (target?.id === undefined) {
    log("no other tab to switch to in this window", { windowId: current.windowId });
    return;
  }
  await chrome.tabs.update(target.id, { active: true });
  log("switched to the tab used last", { tabId: target.id, windowId: target.windowId });
}

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === LAST_TAB_COMMAND) {
    log("shortcut pressed", { command });
    switchToLastTab(tab).catch((error: unknown) => {
      console.warn("Kakozenchi: couldn't switch to the tab used last", error);
    });
    return;
  }
  if (command !== OPEN_COMMAND && command !== CLOSE_COMMAND) return;
  const windowId = tab?.windowId;
  if (windowId === undefined) {
    console.warn("Kakozenchi: Edge didn't say which window the shortcut was pressed in");
    return;
  }
  log("shortcut pressed", { command, windowId });

  // Edge allows sidePanel.open() only while the shortcut still counts as a user action,
  // so nothing may be awaited before it; close() is called the same way.
  if (command === OPEN_COMMAND) {
    // Close, then open: an open panel is reopened as a new, empty panel, and Edge moves
    // the cursor into it. close() fails if no panel is open, and open() then just opens
    // it. (An Edge without close(), before Chromium 141, just opens.)
    if (typeof chrome.sidePanel.close === "function") {
      chrome.sidePanel.close({ windowId }).then(
        () => log("closed the open panel, to reopen it"),
        () => log("no panel was open"),
      );
    }
    chrome.sidePanel
      .open({ windowId })
      .then(() => log("sidePanel.open() done"))
      .catch((error: unknown) => console.warn("Kakozenchi: couldn't open the side panel", error));
  } else {
    void closePanel(windowId);
  }
});
