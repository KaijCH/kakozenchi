// Data model (docs/design.md §4.1). Pure types: no chrome.* here, so core/ stays testable in Node.

export type SourceKind = "tab" | "closedTab" | "download" | "favorite";

interface BaseItem {
  /**
   * Unique across all sources and stable across reloads (built from Edge's ids): used to
   * keep the selected row when the list updates live.
   */
  key: string;
  kind: SourceKind;
  /** What is matched and shown: tab title, file name, or favorite title. */
  title: string;
  /** Milliseconds since the Unix epoch, for sorting and the Time column. */
  time: number | undefined;
}

export interface TabItem extends BaseItem {
  kind: "tab";
  tabId: number;
  windowId: number;
  url: string;
  /** The tab currently showing in its window. */
  active: boolean;
}

export interface ClosedTabItem extends BaseItem {
  kind: "closedTab";
  /** Missing when Edge gives none; the tab is then reopened by URL instead. */
  sessionId: string | undefined;
  url: string;
  fromClosedWindow: boolean;
}

export type DownloadState = "in_progress" | "complete" | "interrupted";

export interface DownloadItem extends BaseItem {
  kind: "download";
  downloadId: number;
  path: string;
  url: string;
  exists: boolean;
  state: DownloadState;
  bytesReceived: number;
  /** 0 when unknown. */
  totalBytes: number;
}

export interface FavoriteItem extends BaseItem {
  kind: "favorite";
  bookmarkId: string;
  url: string;
  /** Whether `time` is when it was last opened, or (never opened) when it was added. */
  timeSource: "lastUsed" | "added";
}

export type SearchItem = TabItem | ClosedTabItem | DownloadItem | FavoriteItem;

/** A half-open range [start, end) of UTF-16 offsets in the item's title. */
export type Range = [start: number, end: number];

export interface MatchResult {
  item: SearchItem;
  /** Ranking group (docs/design.md §3.3): every term found exactly as typed, ignoring case only. */
  exact: boolean;
  /** Ranges in `item.title` to highlight, sorted and non-overlapping. */
  ranges: Range[];
}
