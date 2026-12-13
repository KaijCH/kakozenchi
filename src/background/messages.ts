// Messages between the service worker and the side panel (docs/design.md §5.3).

/**
 * Asks the panel of window `windowId` to close itself, sent by Ctrl+Shift+X when
 * sidePanel.close() fails. A panel that isn't running can't receive it.
 */
export interface ClosePanelMessage {
  type: "close-panel";
  windowId: number;
}

export function isClosePanel(message: unknown): message is ClosePanelMessage {
  const m = message as Partial<ClosePanelMessage> | null;
  return m?.type === "close-panel" && typeof m.windowId === "number";
}
