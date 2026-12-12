// The background script (docs/design.md §5.3, §6.1): the toolbar icon opens the side
// panel, and Ctrl+Shift+F opens it, or closes it if it is already open.
//
// Whether the panel is open is never stored here: the panel itself answers (§5.3). Every
// step is logged in this service worker's console ("Kakozenchi:"), so a failure in Edge
// shows where it happened.
import type { ClosePanelMessage, TogglePanelMessage } from "./messages";
import { isTogglePanelReply } from "./messages";

const TOGGLE_COMMAND = "focus-search"; // The id predates the toggle; renaming it would drop a user's key.

const log = (...args: unknown[]) => console.info("Kakozenchi:", ...args);
const isNoReceiver = (error: unknown) => String(error).includes("Receiving end does not exist");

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
    (error: unknown) => console.warn("Kakozenchi: couldn't ask the panel to close", error),
  );
}

chrome.commands.onCommand.addListener((command, tab) => {
  if (command !== TOGGLE_COMMAND) return;
  const windowId = tab?.windowId;
  if (windowId === undefined) {
    console.warn("Kakozenchi: Edge didn't say which window the shortcut was pressed in");
    return;
  }
  const pressedAt = Date.now();
  log("shortcut pressed", { windowId });

  // Edge allows sidePanel.open() only while the shortcut still counts as a user action,
  // so nothing may be awaited before it. It does nothing to a panel that is open.
  chrome.sidePanel
    .open({ windowId })
    .then(() => log("sidePanel.open() done"))
    .catch((error: unknown) => console.warn("Kakozenchi: couldn't open the side panel", error));

  // Ask this window's panel whether it was already open. A panel that this press is
  // opening is still loading and doesn't answer, or answers "no".
  const ask: TogglePanelMessage = { type: "toggle-panel", windowId, pressedAt };
  chrome.runtime
    .sendMessage(ask)
    .then((reply: unknown) => {
      log("the panel answered", reply);
      if (isTogglePanelReply(reply) && reply.wasOpen) return closePanel(windowId);
    })
    .catch((error: unknown) => {
      if (isNoReceiver(error)) log("no panel was open to answer: it is opening");
      else console.warn("Kakozenchi: the shortcut failed", error);
    });
});
