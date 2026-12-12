// The background script (docs/design.md §5.3, §6.1): the toolbar icon and Ctrl+Shift+F
// open the side panel, and Ctrl+Shift+X closes it. Ctrl+Shift+F on an open panel closes
// and reopens it, because Edge moves the cursor into the panel only when it opens it.
//
// Nothing about the panel is stored here (§5.3). Every step is logged in this service
// worker's console ("Kakozenchi:"), so a failure in Edge shows where it happened.
import type { ClosePanelMessage } from "./messages";

const OPEN_COMMAND = "focus-search"; // The id predates the name; renaming it would drop a user's key.
const CLOSE_COMMAND = "close-panel";

const log = (...args: unknown[]) => console.info("Kakozenchi:", ...args);
const isNoReceiver = (error: unknown) => String(error).includes("Receiving end does not exist");
// The panel closed itself before it could answer: that is the expected outcome.
const isPortClosed = (error: unknown) => String(error).includes("message port closed");

// Clicking the toolbar icon opens the side panel; there is no popup.
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch((error: unknown) => {
  console.warn("Kakozenchi: couldn't make the toolbar icon open the side panel", error);
});

// For diagnosis only: does this Edge report the panel opening and closing? (Chromium
// 141+ and 142+.) Nothing depends on these events.
if (chrome.sidePanel.onOpened) {
  chrome.sidePanel.onOpened.addListener((info) => log("Edge reports the panel opened", info));
} else {
  log("this Edge has no sidePanel.onOpened event");
}
if (chrome.sidePanel.onClosed) {
  chrome.sidePanel.onClosed.addListener((info) => log("Edge reports the panel closed", info));
} else {
  log("this Edge has no sidePanel.onClosed event");
}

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

chrome.commands.onCommand.addListener((command, tab) => {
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
