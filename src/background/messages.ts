// Messages between the service worker and the side panel (docs/design.md §5.3).

/**
 * Sent by Ctrl+Shift+F to the panel of window `windowId`, after asking Edge to open it.
 * The panel answers with a `TogglePanelReply`. A panel that isn't running can't answer.
 */
export interface TogglePanelMessage {
  type: "toggle-panel";
  windowId: number;
  /** When the key was pressed (Date.now() in the service worker). */
  pressedAt: number;
}

/** A panel's answer: whether it was already open when the key was pressed. */
export interface TogglePanelReply {
  wasOpen: boolean;
}

/** Asks the panel of window `windowId` to close itself, when sidePanel.close() can't. */
export interface ClosePanelMessage {
  type: "close-panel";
  windowId: number;
}

export function isTogglePanel(message: unknown): message is TogglePanelMessage {
  const m = message as Partial<TogglePanelMessage> | null;
  return (
    m?.type === "toggle-panel" && typeof m.windowId === "number" && typeof m.pressedAt === "number"
  );
}

export function isTogglePanelReply(reply: unknown): reply is TogglePanelReply {
  return typeof (reply as Partial<TogglePanelReply> | null)?.wasOpen === "boolean";
}

export function isClosePanel(message: unknown): message is ClosePanelMessage {
  const m = message as Partial<ClosePanelMessage> | null;
  return m?.type === "close-panel" && typeof m.windowId === "number";
}
