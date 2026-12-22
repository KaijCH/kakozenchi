// Settings schema (docs/design.md §7). Saved and loaded by store.ts, edited on the
// settings page (src/options/).

export type MatchMode = "substring" | "word" | "exact";

export interface SearchSettings {
  matchMode: MatchMode;
  caseSensitive: boolean;
  ignoreSeparators: boolean;
  tabFields: Array<"title" | "url">;
  downloadFields: Array<"name" | "path" | "url">;
  favoriteFields: Array<"title" | "url">;
  showMissingDownloads: "dim" | "hide";
  maxResults: number;
}

export interface SourceSettings {
  tabs: boolean;
  closedTabs: boolean;
  downloads: boolean;
  favorites: boolean;
}

export interface UiSettings {
  theme: "browser" | "light" | "dark";
  timeFormat: "smart" | "absolute";
  /** The buttons that close duplicate tabs, in the empty side panel (docs/design.md §5.4). */
  showDuplicateButtons: boolean;
}

export interface Settings {
  sources: SourceSettings;
  search: SearchSettings;
  ui: UiSettings;
  /** The user's keybinding changes, on top of DEFAULT_KEYMAP (core/keymap.ts). */
  keymap: Record<string, string[]>;
  version: number;
}
