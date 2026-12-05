import type { DownloadItem, FavoriteItem, ClosedTabItem, TabItem } from "../src/core/types";

let next = 0;
const key = (prefix: string) => `${prefix}:${++next}`;

export function tab(title: string, extra: Partial<TabItem> = {}): TabItem {
  return {
    key: key("tab"),
    kind: "tab",
    title,
    time: undefined,
    tabId: next,
    windowId: 1,
    url: `https://example.com/${next}`,
    active: false,
    ...extra,
  };
}

export function closedTab(title: string, extra: Partial<ClosedTabItem> = {}): ClosedTabItem {
  return {
    key: key("closed"),
    kind: "closedTab",
    title,
    time: undefined,
    sessionId: String(next),
    url: `https://example.com/closed/${next}`,
    fromClosedWindow: false,
    ...extra,
  };
}

export function download(title: string, extra: Partial<DownloadItem> = {}): DownloadItem {
  return {
    key: key("download"),
    kind: "download",
    title,
    time: undefined,
    downloadId: next,
    path: `C:\\Users\\me\\Downloads\\${title}`,
    url: `https://files.example.com/${title}`,
    exists: true,
    state: "complete",
    bytesReceived: 100,
    totalBytes: 100,
    ...extra,
  };
}

export function favorite(title: string, extra: Partial<FavoriteItem> = {}): FavoriteItem {
  return {
    key: key("favorite"),
    kind: "favorite",
    title,
    time: undefined,
    bookmarkId: String(next),
    url: `https://example.com/fav/${next}`,
    timeSource: "added",
    ...extra,
  };
}
