// Messages from the service worker to the side panel (docs/design.md §5.3).

/** Sent by Ctrl+Shift+F after opening the panel of window `windowId`. */
export interface FocusSearchMessage {
  type: "focus-search";
  windowId: number;
}

export function isFocusSearch(message: unknown): message is FocusSearchMessage {
  const m = message as Partial<FocusSearchMessage> | null;
  return m?.type === "focus-search" && typeof m.windowId === "number";
}
