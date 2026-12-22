import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "../src/settings/defaults";
import {
  loadSettings,
  resetSettings,
  sanitizeSettings,
  saveSettings,
  STORAGE_KEY,
  watchSettings,
} from "../src/settings/store";

describe("sanitizeSettings", () => {
  it("gives the defaults for nothing, or for something that isn't settings", () => {
    for (const raw of [undefined, null, 42, "x", [], {}]) {
      expect(sanitizeSettings(raw)).toEqual(DEFAULT_SETTINGS);
    }
  });

  it("keeps valid values", () => {
    const custom = structuredClone(DEFAULT_SETTINGS);
    custom.sources.downloads = false;
    custom.search.matchMode = "word";
    custom.search.tabFields = ["title", "url"];
    custom.ui.theme = "dark";
    custom.ui.showDuplicateButtons = false;
    custom.keymap = { "selection.next": ["Ctrl+N"], "duplicates.closeInAll": ["Ctrl+Alt+A"] };
    expect(sanitizeSettings(custom)).toEqual(custom);
  });

  it("replaces invalid values with the defaults, one by one", () => {
    const s = sanitizeSettings({
      sources: { tabs: "yes", favorites: false },
      search: { matchMode: "fuzzy", caseSensitive: 1 },
      ui: { theme: "purple", timeFormat: "absolute", showDuplicateButtons: "no" },
    });
    expect(s.sources.tabs).toBe(true);
    expect(s.sources.favorites).toBe(false);
    expect(s.search.matchMode).toBe("substring");
    expect(s.search.caseSensitive).toBe(false);
    expect(s.ui.theme).toBe("browser");
    expect(s.ui.timeFormat).toBe("absolute");
    expect(s.ui.showDuplicateButtons).toBe(true);
  });

  it("always keeps the title or file name among the searched fields", () => {
    const s = sanitizeSettings({
      search: { tabFields: ["url", "url", "body"], downloadFields: [], favoriteFields: "url" },
    });
    expect(s.search.tabFields).toEqual(["title", "url"]);
    expect(s.search.downloadFields).toEqual(["name"]);
    expect(s.search.favoriteFields).toEqual(["title"]);
  });

  it("keeps maxResults a whole number between 10 and 1000", () => {
    const max = (value: unknown) =>
      sanitizeSettings({ search: { maxResults: value } }).search.maxResults;
    expect(max(250)).toBe(250);
    expect(max(3)).toBe(10);
    expect(max(99999)).toBe(1000);
    expect(max(55.6)).toBe(56);
    expect(max(Number.NaN)).toBe(100);
    expect(max("50")).toBe(100);
  });

  it("cleans the keymap: known actions, valid and normalized keys, no repeats", () => {
    const s = sanitizeSettings({
      keymap: {
        "selection.next": ["ctrl+n", "Ctrl+N", "Hyper+X", 7],
        "tab.close": [],
        "no.such.action": ["F1"],
        "query.clear": "Escape",
      },
    });
    expect(s.keymap).toEqual({ "selection.next": ["Ctrl+N"], "tab.close": [] });
  });

  it("drops keys and settings saved by older versions for things that were removed", () => {
    const s = sanitizeSettings({
      keymap: { "ui.close": ["Escape"] },
      ui: { actionOpens: "popup", onRefocus: "select", theme: "dark" },
    });
    expect(s.keymap).toEqual({});
    expect(s.ui).toEqual({ theme: "dark", timeFormat: "smart", showDuplicateButtons: true });
  });
});

describe("loading and saving", () => {
  afterEach(() => vi.unstubAllGlobals());

  function stubStorage(stored: Record<string, unknown> = {}) {
    const listeners: Array<(changes: object, area: string) => void> = [];
    const sync = {
      get: vi.fn(async () => stored),
      set: vi.fn(async (items: Record<string, unknown>) => Object.assign(stored, items)),
      remove: vi.fn(async (key: string) => void delete stored[key]),
    };
    const onChanged = {
      addListener: vi.fn((l: (changes: object, area: string) => void) => listeners.push(l)),
      removeListener: vi.fn(),
    };
    vi.stubGlobal("chrome", { storage: { sync, onChanged } });
    return { sync, listeners, stored };
  }

  it("loads the defaults when nothing is saved", async () => {
    stubStorage();
    expect(await loadSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it("loads the defaults when storage can't be read", async () => {
    const { sync } = stubStorage();
    sync.get.mockRejectedValueOnce(new Error("broken"));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await loadSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it("saves sanitized settings and reads them back", async () => {
    const { stored } = stubStorage();
    const custom = structuredClone(DEFAULT_SETTINGS);
    custom.search.maxResults = 5; // below the minimum
    const saved = await saveSettings(custom);
    expect(saved.search.maxResults).toBe(10);
    expect(stored[STORAGE_KEY]).toEqual(saved);
    expect(await loadSettings()).toEqual(saved);
  });

  it("forgets everything on reset", async () => {
    const { stored } = stubStorage({ [STORAGE_KEY]: { ui: { theme: "dark" } } });
    await resetSettings();
    expect(stored).toEqual({});
    expect(await loadSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it("reports changes to the settings in sync storage only", () => {
    const { listeners } = stubStorage();
    const seen: string[] = [];
    watchSettings((s) => seen.push(s.ui.theme));
    const fire = (changes: object, area: string) => listeners.forEach((l) => l(changes, area));
    fire({ [STORAGE_KEY]: { newValue: { ui: { theme: "dark" } } } }, "sync");
    fire({ [STORAGE_KEY]: { newValue: { ui: { theme: "light" } } } }, "local");
    fire({ other: { newValue: 1 } }, "sync");
    fire({ [STORAGE_KEY]: { newValue: undefined } }, "sync"); // removed: back to defaults
    expect(seen).toEqual(["dark", "browser"]);
  });
});
