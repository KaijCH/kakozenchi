import type { Settings } from "./schema";

export const DEFAULT_SETTINGS: Settings = {
  sources: { tabs: true, closedTabs: true, downloads: true, favorites: true },
  search: {
    matchMode: "substring",
    caseSensitive: false,
    ignoreSeparators: true,
    tabFields: ["title"],
    downloadFields: ["name"],
    favoriteFields: ["title"],
    showMissingDownloads: "dim",
    maxResults: 100,
  },
  ui: {
    theme: "browser",
    timeFormat: "smart",
    showDuplicateButtons: true,
  },
  keymap: {},
  version: 1,
};
