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
    actionOpens: "popup",
    onRefocus: "clear",
    theme: "browser",
    timeFormat: "smart",
  },
  keymap: {},
  version: 1,
};
