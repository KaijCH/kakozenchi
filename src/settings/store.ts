// Loads and saves settings in chrome.storage.sync, so they follow the user's Edge
// account (docs/design.md §7). Stored data is never trusted as is: sanitizeSettings()
// keeps only valid values and fills the rest from the defaults, so an old, partial or
// broken stored object can't break the popup.
import { ACTIONS, normalizeCombo } from "../core/keymap";
import { DEFAULT_SETTINGS } from "./defaults";
import type { Settings } from "./schema";

export const STORAGE_KEY = "settings";
export const MAX_RESULTS_RANGE = { min: 10, max: 1000 } as const;

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function section(raw: Json, key: string): Json {
  const value = raw[key];
  return isObject(value) ? value : {};
}

function bool(raw: Json, key: string, fallback: boolean): boolean {
  const value = raw[key];
  return typeof value === "boolean" ? value : fallback;
}

function oneOf<T extends string>(raw: Json, key: string, allowed: readonly T[], fallback: T): T {
  const value = raw[key];
  return allowed.includes(value as T) ? (value as T) : fallback;
}

/**
 * A list of field names: unknown names and duplicates are dropped. The main field
 * (title or file name) is always kept, so a result always has something to match.
 */
function fields<T extends string>(raw: Json, key: string, allowed: readonly T[], main: T): T[] {
  const value = raw[key];
  const picked = Array.isArray(value) ? allowed.filter((f) => value.includes(f)) : [];
  return picked.includes(main) ? picked : [main, ...picked];
}

function maxResults(raw: Json): number {
  const value = raw.maxResults;
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return DEFAULT_SETTINGS.search.maxResults;
  }
  const { min, max } = MAX_RESULTS_RANGE;
  return Math.min(max, Math.max(min, Math.round(value)));
}

/** Keeps known actions only, with valid, normalized, unique combos. */
function keymap(raw: unknown): Record<string, string[]> {
  if (!isObject(raw)) return {};
  const result: Record<string, string[]> = {};
  for (const action of ACTIONS) {
    const combos = raw[action];
    if (!Array.isArray(combos)) continue;
    const valid = combos
      .filter((c): c is string => typeof c === "string")
      .map(normalizeCombo)
      .filter((c): c is string => c !== null);
    result[action] = [...new Set(valid)];
  }
  return result;
}

/** Turns anything read from storage into valid settings. */
export function sanitizeSettings(raw: unknown): Settings {
  const root = isObject(raw) ? raw : {};
  const sources = section(root, "sources");
  const search = section(root, "search");
  const ui = section(root, "ui");
  const d = DEFAULT_SETTINGS;
  return {
    sources: {
      tabs: bool(sources, "tabs", d.sources.tabs),
      closedTabs: bool(sources, "closedTabs", d.sources.closedTabs),
      downloads: bool(sources, "downloads", d.sources.downloads),
      favorites: bool(sources, "favorites", d.sources.favorites),
    },
    search: {
      matchMode: oneOf(search, "matchMode", ["substring", "word", "exact"], d.search.matchMode),
      caseSensitive: bool(search, "caseSensitive", d.search.caseSensitive),
      ignoreSeparators: bool(search, "ignoreSeparators", d.search.ignoreSeparators),
      tabFields: fields(search, "tabFields", ["title", "url"], "title"),
      downloadFields: fields(search, "downloadFields", ["name", "path", "url"], "name"),
      favoriteFields: fields(search, "favoriteFields", ["title", "url"], "title"),
      showMissingDownloads: oneOf(
        search,
        "showMissingDownloads",
        ["dim", "hide"],
        d.search.showMissingDownloads,
      ),
      maxResults: maxResults(search),
    },
    ui: {
      actionOpens: oneOf(ui, "actionOpens", ["popup", "sidePanel"], d.ui.actionOpens),
      onRefocus: oneOf(ui, "onRefocus", ["clear", "select", "keep"], d.ui.onRefocus),
      theme: oneOf(ui, "theme", ["browser", "light", "dark"], d.ui.theme),
      timeFormat: oneOf(ui, "timeFormat", ["smart", "absolute"], d.ui.timeFormat),
    },
    keymap: keymap(root.keymap),
    version: d.version,
  };
}

/** The user's settings, or the defaults if none are saved or storage can't be read. */
export async function loadSettings(): Promise<Settings> {
  try {
    const stored = await chrome.storage.sync.get(STORAGE_KEY);
    return sanitizeSettings(stored[STORAGE_KEY]);
  } catch (error) {
    console.warn("Kakozenchi: couldn't read settings, using the defaults", error);
    return sanitizeSettings(undefined);
  }
}

/** Saves settings (sanitized first) and returns what was saved. */
export async function saveSettings(settings: Settings): Promise<Settings> {
  const clean = sanitizeSettings(settings);
  await chrome.storage.sync.set({ [STORAGE_KEY]: clean });
  return clean;
}

/** Forgets every change: the defaults apply again. */
export async function resetSettings(): Promise<void> {
  await chrome.storage.sync.remove(STORAGE_KEY);
}

/** Calls `listener` with the new settings whenever they change, in any window. */
export function watchSettings(listener: (settings: Settings) => void): () => void {
  const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    const change = changes[STORAGE_KEY];
    if (area === "sync" && change) listener(sanitizeSettings(change.newValue));
  };
  chrome.storage.onChanged.addListener(onChanged);
  return () => chrome.storage.onChanged.removeListener(onChanged);
}
