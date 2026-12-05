// Settings schema (docs/design.md §7). Phase 1 uses the defaults only; phase 2 adds the store
// and the options page.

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
  actionOpens: "popup" | "sidePanel";
  onRefocus: "clear" | "select" | "keep";
  theme: "browser" | "light" | "dark";
  timeFormat: "smart" | "absolute";
}

export interface Settings {
  sources: SourceSettings;
  search: SearchSettings;
  ui: UiSettings;
  /** The user's keybinding changes, on top of DEFAULT_KEYMAP (core/keymap.ts). */
  keymap: Record<string, string[]>;
  version: number;
}
