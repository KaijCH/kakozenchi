// @vitest-environment happy-dom
// Runs the real side panel (sidepanel.html + startPanel + SearchView) in a simulated
// page, with everything that touches Edge replaced by fakes.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DuplicateTab } from "../src/core/duplicates";
import { MESSAGE_MS, REANNOUNCE_MS } from "../src/ui/DuplicateButtons";
import type { SearchItem } from "../src/core/types";
import { DEFAULT_SETTINGS } from "../src/settings/defaults";
import type { Settings, SourceSettings } from "../src/settings/schema";
import { startPanel, type PanelDeps } from "../src/sidepanel/SidePanel";
import { browserFor, type BrowserFlavor } from "../src/ui/browser";
import { MATERIAL_SEARCH } from "../src/ui/iconSets";
import { tab } from "./helpers";

const html = readFileSync(join(import.meta.dirname, "../src/sidepanel/sidepanel.html"), "utf8");
const body =
  /<body>([\s\S]*)<\/body>/.exec(html)?.[1]?.replace(/<script[\s\S]*?<\/script>/g, "") ?? "";

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

let removeTabs: ReturnType<typeof vi.fn<(ids: number | number[]) => Promise<void>>>;
/** The tab ids Edge still has open, as chrome.tabs.query reports them after a failure. */
let stillOpen: Set<number>;

beforeEach(() => {
  removeTabs = vi.fn(async () => {});
  stillOpen = new Set();
  vi.stubGlobal("chrome", {
    runtime: { getURL: (path: string) => `chrome-extension://test${path}` },
    downloads: { getFileIcon: vi.fn(async () => undefined) },
    tabs: {
      remove: removeTabs,
      query: vi.fn(async () => [...stillOpen].map((id) => ({ id }))),
    },
  });
  Element.prototype.scrollIntoView ??= () => {};
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
  delete document.documentElement.dataset.theme;
});

async function mount(
  items: SearchItem[],
  settings: Partial<Settings> = {},
  openTabs: DuplicateTab[] = [],
  flavor: BrowserFlavor = "edge",
) {
  document.body.innerHTML = body;
  let messageListener: (message: unknown) => void = () => {};
  let settingsListener: (s: Settings) => void = () => {};
  let tabsChanged: () => void = () => {};
  const watchers: Array<{ sources: SourceSettings; onChange: () => void; stop: () => void }> = [];
  const deps = {
    browser: browserFor(flavor),
    loadSettings: vi.fn(async () => ({ ...structuredClone(DEFAULT_SETTINGS), ...settings })),
    watchSettings: vi.fn((l: (s: Settings) => void) => void (settingsListener = l)),
    loadAll: vi.fn(async () => ({ items, errors: [] })),
    watchSources: vi.fn((sources: SourceSettings, onChange: () => void) => {
      const stop = vi.fn();
      watchers.push({ sources, onChange, stop });
      return stop;
    }),
    loadDuplicateTabs: vi.fn(async () => openTabs),
    watchDuplicateTabs: vi.fn((onChange: () => void) => {
      tabsChanged = onChange;
      return vi.fn();
    }),
    windowId: vi.fn(async () => 7),
    onMessage: vi.fn((l: (message: unknown) => void) => void (messageListener = l)),
    closeSelf: vi.fn(),
  } satisfies PanelDeps;
  const view = await startPanel(document.getElementById("app") as HTMLElement, deps);
  await flush();
  const input = document.querySelector("input.kz-search") as HTMLInputElement;
  const type = (text: string) => {
    input.value = text;
    input.dispatchEvent(new Event("input"));
  };
  return {
    view,
    deps,
    input,
    type,
    watchers,
    /** Sends a message as the service worker would. */
    send: (message: unknown) => messageListener(message),
    changeSettings: (s: Settings) => settingsListener(s),
    /** Tabs changed, as the duplicate-tab listener reports after its 250 ms. */
    tabsChanged: () => tabsChanged(),
  };
}

const rows = () => document.querySelectorAll(".kz-row");

describe("side panel", () => {
  it("puts the cursor in the search box when it opens", async () => {
    const { input } = await mount([tab("abc")]);
    expect(document.activeElement).toBe(input);
  });

  it.each([
    ["edge", "favorites"],
    ["chrome", "bookmarks"],
  ] as const)("labels the search box in the words of %s", async (flavor, word) => {
    const { input } = await mount([], {}, [], flavor);
    expect(input.placeholder).toBe(`Search tabs, downloads and ${word}`);
    expect(input.getAttribute("aria-label")).toBe(
      `Search open tabs, closed tabs, downloads and ${word}`,
    );
  });

  it("starts the search box with a search icon in Chrome, not in Edge", async () => {
    await mount([], {}, [], "chrome");
    const place = document.querySelector(".kz-search-box > .kz-search-icon");
    expect(place?.getAttribute("aria-hidden")).toBe("true");
    expect(place?.querySelector("path")?.getAttribute("d")).toBe(MATERIAL_SEARCH.path);
    await mount([], {}, [], "edge");
    expect(document.querySelector(".kz-search-icon")?.childElementCount).toBe(0);
  });

  describe("Ctrl+Shift+X (docs/design.md §5.3)", () => {
    it("closes itself when asked, only for its own window", async () => {
      const { deps, send } = await mount([tab("abc")]);
      send({ type: "close-panel", windowId: 8 });
      expect(deps.closeSelf).not.toHaveBeenCalled();
      send({ type: "close-panel", windowId: 7 });
      expect(deps.closeSelf).toHaveBeenCalledOnce();
    });

    it("ignores other messages, and keeps the search", async () => {
      const { deps, input, type, send } = await mount([tab("abc")]);
      type("abc");
      send({ type: "something-else", windowId: 7 });
      send({ type: "toggle-panel", windowId: 7, pressedAt: 1 }); // the dropped one-key toggle
      send({ type: "focus-search", windowId: 7 }); // the dropped refocus message
      send("close-panel");
      expect(deps.closeSelf).not.toHaveBeenCalled();
      expect(input.value).toBe("abc");
    });
  });

  it("searches again when a source changes, keeping the query", async () => {
    const { deps, type, watchers } = await mount([tab("abc 1")]);
    type("abc");
    expect(rows()).toHaveLength(1);
    deps.loadAll.mockResolvedValue({ items: [tab("abc 1"), tab("abc 2")], errors: [] });
    watchers[0]?.onChange();
    await flush();
    expect(rows()).toHaveLength(2);
  });

  it("watches the sources again when the sources setting changes", async () => {
    const { changeSettings, watchers } = await mount([tab("abc")]);
    const next = structuredClone(DEFAULT_SETTINGS);
    next.sources.downloads = false;
    changeSettings(next);
    expect(watchers[0]?.stop).toHaveBeenCalledOnce();
    expect(watchers[1]?.sources.downloads).toBe(false);
  });

  it("tells this window's current tab from a tab showing in another window", async () => {
    const { type } = await mount([
      tab("abc here", { active: true, windowId: 7 }),
      tab("abc there", { active: true, windowId: 8 }),
    ]);
    type("abc");
    const labels = Object.fromEntries(
      [...rows()].map((r) => [
        r.querySelector(".kz-title")?.textContent,
        r.querySelector(".kz-time")?.textContent,
      ]),
    );
    expect(labels).toEqual({
      "abc here": "Current tab",
      "abc there": "Showing in other window",
    });
  });

  it("applies a theme change at once", async () => {
    const { changeSettings } = await mount([tab("abc")]);
    changeSettings({ ...DEFAULT_SETTINGS, ui: { ...DEFAULT_SETTINGS.ui, theme: "dark" } });
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("has no settings button: Edge's Extension options opens the settings page", async () => {
    await mount([tab("abc")]);
    // The only buttons are the duplicate-tab ones (§5.4), hidden with no duplicates.
    expect(document.querySelectorAll("button:not(.kz-dupes-button)")).toHaveLength(0);
  });
});

describe("duplicate-tab buttons (docs/design.md §3.5, §5.4)", () => {
  let nextId = 100;
  /** An open tab; window 7 is the panel's window in these tests. */
  const open = (url: string, extra: Partial<DuplicateTab> = {}): DuplicateTab => ({
    id: ++nextId,
    windowId: 7,
    url,
    pendingUrl: undefined,
    active: false,
    pinned: false,
    audible: false,
    discarded: false,
    incognito: false,
    lastAccessed: undefined,
    ...extra,
  });

  const block = () => document.querySelector(".kz-dupes") as HTMLElement;
  const button = (scope: "window" | "all") =>
    document.querySelector(`.kz-dupes-button[data-scope="${scope}"]`) as HTMLButtonElement;
  const visible = (scope: "window" | "all") => !button(scope).classList.contains("is-hidden");
  const message = () => document.querySelector(".kz-dupes-message")?.textContent ?? "";
  const withKeys = (keymap: Record<string, string[]>): Partial<Settings> => ({ keymap });
  const keys = withKeys({
    "duplicates.closeInWindow": ["Ctrl+Alt+D"],
    "duplicates.closeInAll": ["Ctrl+Alt+A"],
  });
  const press = (target: EventTarget, key: string, mods: KeyboardEventInit = {}) =>
    target.dispatchEvent(
      new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...mods }),
    );
  const pressCloseInWindow = (target: EventTarget) =>
    press(target, "d", { ctrlKey: true, altKey: true, code: "KeyD" } as KeyboardEventInit);

  it("shows no button, and the panel as before, when there are no duplicates", async () => {
    await mount([], {}, [open("https://a.com"), open("https://b.com")]);
    expect(block().hidden).toBe(false);
    expect(visible("window")).toBe(false);
    expect(visible("all")).toBe(false);
    expect(message()).toBe("");
  });

  it("shows each button with the number of tabs it would close", async () => {
    await mount([], {}, [
      open("https://a.com"),
      open("https://a.com#part2"),
      open("https://b.com"),
      open("https://b.com", { windowId: 8 }),
    ]);
    expect(button("window").textContent).toBe("Close 1 duplicate tab in this window");
    expect(button("all").textContent).toBe("Close 2 duplicate tabs in all windows");
    expect(visible("window")).toBe(true);
    expect(visible("all")).toBe(true);
  });

  it("keeps a hidden button's place, so the other doesn't move (fixed positions)", async () => {
    // Duplicates only across windows: "this window" has nothing to close.
    await mount([], {}, [open("https://a.com"), open("https://a.com", { windowId: 8 })]);
    expect(visible("window")).toBe(false);
    expect(visible("all")).toBe(true);
    // Still in the page, hidden with visibility (CSS), never removed or display: none.
    expect(button("window").isConnected).toBe(true);
    expect(button("window").hidden).toBe(false);
  });

  it("hides while a search is typed, and counts again at once when it is cleared", async () => {
    const { deps, type } = await mount([tab("abc")], {}, [
      open("https://a.com"),
      open("https://a.com"),
    ]);
    type("abc");
    expect(block().hidden).toBe(true);
    const reads = deps.loadDuplicateTabs.mock.calls.length;
    type("");
    expect(block().hidden).toBe(false);
    expect(deps.loadDuplicateTabs.mock.calls.length).toBe(reads + 1);
  });

  it("doesn't count while a search is typed", async () => {
    const { deps, type, tabsChanged } = await mount([tab("abc")], {}, []);
    type("abc");
    const reads = deps.loadDuplicateTabs.mock.calls.length;
    tabsChanged();
    expect(deps.loadDuplicateTabs.mock.calls.length).toBe(reads);
  });

  it("counts again when the tabs change", async () => {
    const tabs = [open("https://a.com")];
    const { tabsChanged } = await mount([], {}, tabs);
    expect(visible("all")).toBe(false);
    tabs.push(open("https://a.com"));
    tabsChanged();
    await flush();
    expect(button("all").textContent).toBe("Close 1 duplicate tab in all windows");
  });

  it("keeps counting with open tabs turned off for search", async () => {
    await mount([], { sources: { ...DEFAULT_SETTINGS.sources, tabs: false } }, [
      open("https://a.com"),
      open("https://a.com"),
    ]);
    expect(visible("window")).toBe(true);
  });

  it("closes on a click, in one call, then says how many and updates the buttons", async () => {
    const keep = open("https://a.com", { lastAccessed: 2 });
    const dupe = open("https://a.com", { lastAccessed: 1 });
    const tabs = [keep, dupe];
    removeTabs.mockImplementation(async () => void tabs.splice(tabs.indexOf(dupe), 1));
    await mount([], {}, tabs);
    button("window").click();
    await flush();
    expect(removeTabs).toHaveBeenCalledOnce();
    expect(removeTabs).toHaveBeenCalledWith([dupe.id]);
    expect(message()).toBe("Closed 1 duplicate tab");
    expect(visible("window")).toBe(false);
    expect(visible("all")).toBe(false);
  });

  it("makes the plan again on the click, from a fresh read", async () => {
    const tabs = [open("https://a.com"), open("https://a.com")];
    await mount([], {}, tabs);
    tabs.pop(); // closed elsewhere, before the count caught up
    button("all").click();
    await flush();
    expect(removeTabs).not.toHaveBeenCalled();
    expect(message()).toBe("No duplicate tabs");
  });

  it("greys out both buttons while closing, and ignores a second click", async () => {
    let finish: () => void = () => {};
    removeTabs.mockImplementation(() => new Promise<void>((resolve) => (finish = resolve)));
    await mount([], {}, [open("https://a.com"), open("https://a.com")]);
    button("window").click();
    await flush();
    expect(button("window").classList.contains("is-busy")).toBe(true);
    expect(button("all").getAttribute("aria-disabled")).toBe("true");
    button("window").click();
    button("all").click();
    await flush();
    expect(removeTabs).toHaveBeenCalledOnce();
    finish();
    await flush();
    expect(button("all").classList.contains("is-busy")).toBe(false);
  });

  it("closes the rest one by one when the single call fails, counting the tabs gone", async () => {
    // The kept tab, then three copies. The plan closes the newest first: d3, d2, d1.
    const keep = open("https://a.com", { lastAccessed: 9 });
    const [d1, d2, d3] = [open("https://a.com"), open("https://a.com"), open("https://a.com")];
    stillOpen = new Set([keep.id, d1.id, d3.id]); // d2 was closed after the plan's read
    // Like Edge (checked 2026-12-21): closes the tabs listed before a missing one, then stops.
    removeTabs.mockImplementation(async (ids) => {
      for (const id of Array.isArray(ids) ? ids : [ids]) {
        if (!stillOpen.delete(id)) throw new Error(`No tab with id: ${id}.`);
      }
    });
    await mount([], {}, [keep, d1, d2, d3]);
    button("window").click();
    await flush();
    expect(removeTabs.mock.calls[0]?.[0]).toEqual([d3.id, d2.id, d1.id]);
    expect([...stillOpen]).toEqual([keep.id]); // d1, after the missing d2, is closed too
    expect(message()).toBe("Closed 3 duplicate tabs"); // all three copies are gone
  });

  it("says so when no tab could be closed", async () => {
    removeTabs.mockRejectedValue(new Error("Tabs cannot be edited right now"));
    const tabs = [open("https://a.com"), open("https://a.com")];
    stillOpen = new Set(tabs.map((t) => t.id));
    await mount([], {}, tabs);
    button("window").click();
    await flush();
    expect(message()).toBe("Couldn't close the tabs. Try again.");
  });

  it("takes the message away after 2 seconds", async () => {
    const tabs = [open("https://a.com"), open("https://a.com")];
    await mount([], {}, tabs);
    vi.useFakeTimers();
    button("all").click();
    await vi.advanceTimersByTimeAsync(0);
    expect(message()).toBe("Closed 1 duplicate tab");
    await vi.advanceTimersByTimeAsync(MESSAGE_MS - 1);
    expect(message()).toBe("Closed 1 duplicate tab");
    await vi.advanceTimersByTimeAsync(1);
    expect(message()).toBe("");
  });

  it("empties the line before a message replaces another, so screen readers hear it again", async () => {
    // Pressed twice with nothing to close: the same text, twice.
    const { input } = await mount([], keys, [open("https://a.com")]);
    vi.useFakeTimers();
    pressCloseInWindow(input);
    await vi.advanceTimersByTimeAsync(0);
    expect(message()).toBe("No duplicate tabs"); // the first one shows at once
    await vi.advanceTimersByTimeAsync(1500);
    pressCloseInWindow(input);
    await vi.advanceTimersByTimeAsync(0);
    expect(message()).toBe(""); // emptied first...
    await vi.advanceTimersByTimeAsync(REANNOUNCE_MS);
    expect(message()).toBe("No duplicate tabs"); // ...then the text again: a change to announce
    await vi.advanceTimersByTimeAsync(MESSAGE_MS - 1); // and it gets its own 2 seconds
    expect(message()).toBe("No duplicate tabs");
    await vi.advanceTimersByTimeAsync(1);
    expect(message()).toBe("");
  });

  it("drops a message still waiting to appear when a search is typed", async () => {
    const { input, type } = await mount([tab("abc")], keys, [open("https://a.com")]);
    vi.useFakeTimers();
    pressCloseInWindow(input);
    await vi.advanceTimersByTimeAsync(0);
    pressCloseInWindow(input); // replaces it: the line is empty for a moment
    await vi.advanceTimersByTimeAsync(0);
    type("abc");
    type("");
    await vi.advanceTimersByTimeAsync(REANNOUNCE_MS);
    expect(message()).toBe("");
  });

  it("keeps the message when the panel reloads after the tabs close", async () => {
    const tabs = [open("https://a.com"), open("https://a.com")];
    const { watchers } = await mount([tab("abc")], {}, tabs);
    const block1 = block();
    button("window").click();
    await flush();
    watchers[0]?.onChange(); // the panel's own reload, 250 ms after the tab events
    await flush();
    expect(block()).toBe(block1); // the same element: changed in place, never rebuilt
    expect(message()).toBe("Closed 1 duplicate tab");
  });

  it("sends the cursor back to the search box when the focused button disappears", async () => {
    const tabs = [open("https://a.com"), open("https://a.com")];
    removeTabs.mockImplementation(async () => void tabs.pop());
    const { input } = await mount([], {}, tabs);
    button("window").focus();
    press(button("window"), "Enter"); // Enter on a button presses it, not the search's Enter
    button("window").click();
    await flush();
    expect(visible("window")).toBe(false);
    expect(document.activeElement).toBe(input);
  });

  it("never closes anything on Enter in the empty search box", async () => {
    const { input } = await mount([], {}, [open("https://a.com"), open("https://a.com")]);
    press(input, "Enter");
    await flush();
    expect(removeTabs).not.toHaveBeenCalled();
  });

  describe("key actions (no default key, §6.2)", () => {
    it("close duplicates, only with an empty search", async () => {
      const tabs = [open("https://a.com"), open("https://a.com", { windowId: 8 })];
      const { input, type } = await mount([tab("abc")], keys, tabs);
      type("abc");
      press(input, "D", { ctrlKey: true, altKey: true, code: "KeyD" } as KeyboardEventInit);
      await flush();
      expect(removeTabs).not.toHaveBeenCalled();
      type("");
      press(input, "a", { ctrlKey: true, altKey: true, code: "KeyA" } as KeyboardEventInit);
      await flush();
      expect(removeTabs).toHaveBeenCalledOnce();
    });

    it("answer 'No duplicate tabs' when there is nothing to close", async () => {
      const { input } = await mount([], keys, [open("https://a.com")]);
      press(input, "d", { ctrlKey: true, altKey: true, code: "KeyD" } as KeyboardEventInit);
      await flush();
      expect(message()).toBe("No duplicate tabs");
    });

    it("still work with the buttons turned off, which then show nothing and don't count", async () => {
      const tabs = [open("https://a.com"), open("https://a.com")];
      const { deps, input } = await mount(
        [],
        { ...keys, ui: { ...DEFAULT_SETTINGS.ui, showDuplicateButtons: false } },
        tabs,
      );
      expect(visible("window")).toBe(false);
      expect(deps.loadDuplicateTabs).not.toHaveBeenCalled();
      press(input, "d", { ctrlKey: true, altKey: true, code: "KeyD" } as KeyboardEventInit);
      await flush();
      expect(removeTabs).toHaveBeenCalledOnce();
      expect(message()).toBe("Closed 1 duplicate tab");
    });
  });

  it("shows the buttons again when the setting is turned back on", async () => {
    const tabs = [open("https://a.com"), open("https://a.com")];
    const { changeSettings } = await mount(
      [],
      { ui: { ...DEFAULT_SETTINGS.ui, showDuplicateButtons: false } },
      tabs,
    );
    changeSettings(structuredClone(DEFAULT_SETTINGS));
    await flush();
    expect(visible("window")).toBe(true);
  });
});
