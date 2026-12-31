// @vitest-environment happy-dom
// Runs the real SearchView in a simulated page, with Edge's chrome.* APIs stubbed.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SearchItem } from "../src/core/types";
import { DEFAULT_SETTINGS } from "../src/settings/defaults";
import type { LoadResult } from "../src/sources";
import { browserFor, type BrowserFlavor } from "../src/ui/browser";
import { FLUENT, MATERIAL } from "../src/ui/iconSets";
import { SearchView } from "../src/ui/SearchView";
import { closedTab, download, favorite, tab } from "./helpers";

const NOW = new Date(2026, 11, 4, 15, 30).getTime();

function stubChrome() {
  const api = {
    runtime: { getURL: (path: string) => `chrome-extension://test${path}` },
    downloads: { getFileIcon: vi.fn(async () => undefined) },
    tabs: {
      update: vi.fn(async () => ({})),
      create: vi.fn(async () => ({})),
      remove: vi.fn(async () => undefined),
      query: vi.fn(async (): Promise<object[]> => [{ id: 99 }]),
    },
    windows: { update: vi.fn(async () => ({})) },
    sessions: { restore: vi.fn(async () => ({})) },
    bookmarks: { remove: vi.fn(async () => undefined) },
  };
  vi.stubGlobal("chrome", api);
  return api;
}

let api: ReturnType<typeof stubChrome>;

beforeEach(() => {
  api = stubChrome();
  Element.prototype.scrollIntoView ??= () => {};
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

async function mount(
  items: SearchItem[],
  load?: () => Promise<LoadResult>,
  flavor: BrowserFlavor = "edge",
) {
  document.body.innerHTML = `
    <main id="app">
      <input class="kz-search" type="search" />
      <div class="kz-list"></div>
      <p class="kz-status"></p>
    </main>`;
  const root = document.getElementById("app") as HTMLElement;
  const input = root.querySelector("input") as HTMLInputElement;
  const afterAction = vi.fn();
  const view = new SearchView(root, {
    browser: browserFor(flavor),
    settings: DEFAULT_SETTINGS,
    load: load ?? (async () => ({ items, errors: [] })),
    afterAction,
    now: () => NOW,
  });
  await view.start();
  return { view, root, input, afterAction };
}

function type(input: HTMLInputElement, text: string) {
  input.value = text;
  input.dispatchEvent(new Event("input"));
}

function press(target: EventTarget, key: string, mods: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...mods });
  target.dispatchEvent(event);
  return event;
}

const rows = () => [...document.querySelectorAll<HTMLElement>(".kz-row")];
const text = (row: HTMLElement | undefined, part: string) =>
  row?.querySelector(`.kz-${part}`)?.textContent ?? "";
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const status = () => document.querySelector(".kz-status")?.textContent ?? "";

describe("SearchView", () => {
  it("focuses the search box and shows a hint before anything is typed", async () => {
    const { input } = await mount([tab("abc")]);
    expect(document.activeElement).toBe(input);
    expect(rows()).toHaveLength(0);
    expect(status()).toMatch(/Type to search/);
  });

  it("renders type icon, title and time for each row, ranked (docs/design.md §3.3)", async () => {
    const { input } = await mount([
      download("abc123-backup.zip", { time: NOW - 5 * 60_000 }),
      tab("ABC-123 release notes", { time: NOW - 1, active: true }),
      favorite("ABC 123 design spec", { time: new Date(2026, 2, 3).getTime() }),
    ]);
    type(input, "abc-123");
    const all = rows();
    expect(all.map((r) => text(r, "title"))).toEqual([
      "ABC-123 release notes",
      "abc123-backup.zip",
      "ABC 123 design spec",
    ]);
    expect(all.map((r) => text(r, "time"))).toEqual(["Current tab", "5 min ago", "Added Mar 3"]);
    expect(all.map((r) => r.querySelector(".kz-type svg")?.getAttribute("aria-label"))).toEqual([
      "Opened tab",
      "Download",
      "Favorite",
    ]);
  });

  it("highlights matches in the original text, separators included", async () => {
    const { input } = await mount([download("abc.123.pdf")]);
    type(input, "abc-123");
    expect(rows()[0]?.querySelector("mark")?.textContent).toBe("abc.123");
  });

  it("keeps the whole title in the row and starts its tooltip with it (two-line limit, §5.1)", async () => {
    const long = `abc ${"a very long title that goes on and on ".repeat(10)}end`;
    const { input } = await mount([tab(long, { url: "https://example.com/long" })]);
    type(input, "abc");
    const row = rows()[0];
    expect(text(row, "title")).toBe(long);
    expect(row?.title.split("\n")).toEqual([long, "https://example.com/long"]);
  });

  it("moves the selection with the arrow keys and Ctrl+J/K", async () => {
    const { input } = await mount([
      tab("abc 1", { time: 3 }),
      tab("abc 2", { time: 2 }),
      tab("abc 3", { time: 1 }),
    ]);
    type(input, "abc");
    const selected = () => rows().findIndex((r) => r.getAttribute("aria-selected") === "true");
    expect(selected()).toBe(0);
    press(input, "ArrowDown");
    expect(selected()).toBe(1);
    press(input, "j", { ctrlKey: true, code: "KeyJ" } as KeyboardEventInit);
    expect(selected()).toBe(2);
    press(input, "ArrowDown");
    expect(selected()).toBe(2); // stays on the last row
    press(input, "ArrowUp");
    expect(selected()).toBe(1);
    press(input, "Home", { ctrlKey: true });
    expect(selected()).toBe(0);
    expect(input.getAttribute("aria-activedescendant")).toBe("kz-row-0");
  });

  it("switches to an open tab on Enter and closes the popup", async () => {
    const { input, afterAction } = await mount([tab("abc", { tabId: 7, windowId: 3 })]);
    type(input, "abc");
    press(input, "Enter");
    await flush();
    expect(api.tabs.update).toHaveBeenCalledWith(7, { active: true });
    expect(api.windows.update).toHaveBeenCalledWith(3, { focused: true });
    expect(afterAction).toHaveBeenCalledOnce();
  });

  it("reopens a closed tab, falling back to its URL if restoring fails", async () => {
    const { input } = await mount([
      closedTab("abc", { sessionId: "s1", url: "https://a.example/" }),
    ]);
    type(input, "abc");
    press(input, "Enter");
    await flush();
    expect(api.sessions.restore).toHaveBeenCalledWith("s1");
    expect(api.tabs.create).not.toHaveBeenCalled();

    api.sessions.restore.mockRejectedValueOnce(new Error("no"));
    press(input, "Enter");
    await flush();
    expect(api.tabs.create).toHaveBeenCalledWith({ url: "https://a.example/" });
  });

  it("opens a favorite in a new tab, or in the current tab with Ctrl+Enter", async () => {
    const { input } = await mount([favorite("abc", { url: "https://fav.example/" })]);
    type(input, "abc");
    press(input, "Enter");
    await flush();
    expect(api.tabs.create).toHaveBeenCalledWith({ url: "https://fav.example/" });
    press(input, "Enter", { ctrlKey: true });
    await flush();
    expect(api.tabs.update).toHaveBeenCalledWith(99, { url: "https://fav.example/" });
  });

  describe("Ctrl+click opens next to the current tab (docs/design.md §3.4)", () => {
    const ctrlClick = (row: HTMLElement | undefined, mods: MouseEventInit = { ctrlKey: true }) =>
      row?.dispatchEvent(new MouseEvent("click", { bubbles: true, ...mods }));

    beforeEach(() => {
      api.tabs.query.mockResolvedValue([{ id: 99, index: 4, windowId: 3 }]);
    });

    it("opens a favorite in a background tab right after the current one", async () => {
      const { input, afterAction } = await mount([
        favorite("abc", { url: "https://fav.example/" }),
      ]);
      type(input, "abc");
      ctrlClick(rows()[0]);
      await flush();
      expect(api.tabs.create).toHaveBeenCalledWith({
        url: "https://fav.example/",
        active: false,
        windowId: 3,
        index: 5,
      });
      expect(afterAction).toHaveBeenCalledOnce();
    });

    it("does the same with Cmd+click", async () => {
      const { input } = await mount([favorite("abc", { url: "https://fav.example/" })]);
      type(input, "abc");
      ctrlClick(rows()[0], { metaKey: true });
      await flush();
      expect(api.tabs.create).toHaveBeenCalledWith(expect.objectContaining({ index: 5 }));
    });

    it("opens a closed tab's URL in a background tab after the current one, without restoring it", async () => {
      const { input } = await mount([
        closedTab("abc", { sessionId: "s1", url: "https://a.example/" }),
      ]);
      type(input, "abc");
      ctrlClick(rows()[0]);
      await flush();
      // sessions.restore would show the tab and make the view flash (docs/design.md §3.4).
      expect(api.sessions.restore).not.toHaveBeenCalled();
      expect(api.tabs.create).toHaveBeenCalledWith({
        url: "https://a.example/",
        active: false,
        windowId: 3,
        index: 5,
      });
    });

    it("switches to an open tab, like a plain click", async () => {
      const { input } = await mount([tab("abc", { tabId: 7, windowId: 3 })]);
      type(input, "abc");
      ctrlClick(rows()[0]);
      await flush();
      expect(api.tabs.update).toHaveBeenCalledWith(7, { active: true });
      expect(api.tabs.create).not.toHaveBeenCalled();
    });
  });

  describe("downloads are display-only (docs/design.md §3.4)", () => {
    it("does nothing on Enter or click, whether the file exists or not", async () => {
      const { input, afterAction } = await mount([
        download("abc.zip", { exists: true, time: 2 }),
        download("abc-gone.zip", { exists: false, time: 1 }),
      ]);
      type(input, "abc");
      press(input, "Enter");
      press(input, "Enter", { ctrlKey: true });
      for (const row of rows()) {
        row.click();
        row.dispatchEvent(new MouseEvent("click", { bubbles: true, ctrlKey: true }));
      }
      await flush();
      expect(api.tabs.create).not.toHaveBeenCalled();
      expect(api.tabs.update).not.toHaveBeenCalled();
      expect(afterAction).not.toHaveBeenCalled();
    });

    it("doesn't look clickable; missing files and failed downloads are dimmed", async () => {
      const { input } = await mount([
        download("abc.zip"),
        download("abc-gone.zip", { exists: false }),
        download("abc-failed.zip", { state: "interrupted" }),
      ]);
      type(input, "abc");
      expect(rows().some((r) => r.classList.contains("is-actionable"))).toBe(false);
      const dimmed = rows().filter((r) => r.classList.contains("is-dimmed"));
      expect(dimmed.map((r) => r.querySelector(".kz-title")?.textContent)).toEqual([
        "abc-gone.zip",
        "abc-failed.zip",
      ]);
    });

    it("has no file-opening API in its stub, and never needs one", () => {
      // The extension doesn't request downloads.open, and the code never calls
      // downloads.open or downloads.show: they're absent from the stub, so any call
      // would throw and fail the tests above.
      expect("open" in api.downloads).toBe(false);
      expect("show" in api.downloads).toBe(false);
    });
  });

  it("greys out closed tabs too (docs/design.md §3.3), which stay clickable; open tabs and favorites don't", async () => {
    const { input } = await mount([
      tab("abc tab"),
      favorite("abc favorite"),
      closedTab("abc closed", { sessionId: "s1" }),
    ]);
    type(input, "abc");
    const closed = rows().find((r) => r.textContent?.includes("abc closed"));
    expect(closed?.classList.contains("is-dimmed")).toBe(true);
    expect(closed?.classList.contains("is-actionable")).toBe(true);
    expect(rows().filter((r) => r.classList.contains("is-dimmed"))).toHaveLength(1);
  });

  it("Escape clears the query, and does nothing when it is empty (never closes)", async () => {
    const { input } = await mount([tab("abc")]);
    type(input, "abc");
    expect(press(input, "Escape").defaultPrevented).toBe(true);
    expect(input.value).toBe("");
    expect(rows()).toHaveLength(0);
    // Empty: nothing handles Escape, and no action exists that could close the panel.
    expect(press(input, "Escape").defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(input);
  });

  it("keeps the search text: '/', clicks and keys don't clear it (§5.3)", async () => {
    const { input } = await mount([tab("abc")]);
    type(input, "abc");
    rows()[0]?.click(); // a click on a row puts the cursor back in the box
    press(document.body, "/");
    press(input, "ArrowDown");
    input.focus();
    expect(input.value).toBe("abc");
  });

  describe("live updates", () => {
    it("keep the query, the selected row and the rows shown", async () => {
      let items = [tab("abc 1", { time: 3 }), tab("abc 2", { time: 2 }), tab("abc 3", { time: 1 })];
      const { view, input } = await mount([], async () => ({ items, errors: [] }));
      type(input, "abc");
      press(input, "ArrowDown");
      const selected = () => rows().find((r) => r.getAttribute("aria-selected") === "true");
      expect(text(selected(), "title")).toBe("abc 2");

      // A new tab appears at the top: the same row stays selected.
      items = [tab("abc new", { time: 9 }), ...items];
      await view.reload();
      expect(input.value).toBe("abc");
      expect(rows()).toHaveLength(4);
      expect(text(selected(), "title")).toBe("abc 2");

      // The selected tab goes away: the selection falls back to the first row.
      items = items.filter((i) => i.title !== "abc 2");
      await view.reload();
      expect(text(selected(), "title")).toBe("abc new");
    });

    it("keep rows opened with 'Show more'", async () => {
      const many = Array.from({ length: 130 }, (_, i) => tab(`abc ${i}`, { time: 1000 - i }));
      const { view, input } = await mount([], async () => ({ items: many, errors: [] }));
      type(input, "abc");
      document.querySelector<HTMLButtonElement>(".kz-more")?.click();
      expect(rows()).toHaveLength(130);
      await view.reload();
      expect(rows()).toHaveLength(130);
    });

    it("show the newest read when two finish out of order (docs/design.md §4.2)", async () => {
      // Each reload's read waits until the test finishes it, so the order can be chosen.
      const reads: ((result: LoadResult) => void)[] = [];
      let calls = 0;
      const { view, input } = await mount([], async () =>
        calls++ === 0 // the first read, when the panel opens, finishes at once
          ? { items: [favorite("abc old"), favorite("abc gone")], errors: [] }
          : new Promise<LoadResult>((resolve) => reads.push(resolve)),
      );
      type(input, "abc");
      expect(
        rows()
          .map((r) => text(r, "title"))
          .sort(),
      ).toEqual(["abc gone", "abc old"]);

      const older = view.reload(); // read 1 starts, before "abc gone" is removed
      const newer = view.reload(); // read 2 starts after the removal
      reads[1]?.({ items: [favorite("abc old")], errors: [] });
      await newer;
      expect(rows().map((r) => text(r, "title"))).toEqual(["abc old"]);

      // The older read finishes last: it is dropped, so "abc gone" doesn't come back.
      reads[0]?.({ items: [favorite("abc old"), favorite("abc gone")], errors: [] });
      await older;
      expect(rows().map((r) => text(r, "title"))).toEqual(["abc old"]);
      expect(input.value).toBe("abc");
    });
  });

  it("lets '/' be typed when the search box has focus", async () => {
    const { input } = await mount([tab("abc")]);
    expect(press(input, "/").defaultPrevented).toBe(false);
  });

  it("closes the selected tab with Ctrl+Shift+Backspace and keeps the popup open", async () => {
    const { input, afterAction } = await mount([
      tab("abc 1", { tabId: 5, time: 2 }),
      tab("abc 2", { time: 1 }),
    ]);
    type(input, "abc");
    press(input, "Backspace", { ctrlKey: true, shiftKey: true });
    await flush();
    expect(api.tabs.remove).toHaveBeenCalledWith(5);
    expect(rows().map((r) => text(r, "title"))).toEqual(["abc 2"]);
    expect(afterAction).not.toHaveBeenCalled();
  });

  it("has a close button on open-tab rows, which closes without switching", async () => {
    const { input, afterAction } = await mount([
      tab("abc 1", { tabId: 5, time: 3 }),
      tab("abc 2", { tabId: 6, time: 2 }),
      closedTab("abc 3", { time: 1 }),
    ]);
    type(input, "abc");
    expect(rows().map((r) => r.querySelector(".kz-close") !== null)).toEqual([true, true, false]);

    rows()[1]?.querySelector<HTMLButtonElement>(".kz-close")?.click();
    await flush();
    expect(api.tabs.remove).toHaveBeenCalledWith(6);
    expect(api.tabs.update).not.toHaveBeenCalled();
    expect(afterAction).not.toHaveBeenCalled();
    expect(rows().map((r) => text(r, "title"))).toEqual(["abc 1", "abc 3"]);
    expect(document.activeElement).toBe(input);
  });

  describe("removing a favorite asks first (docs/design.md §3.4)", () => {
    const click = (selector: string, row = rows().find((r) => r.querySelector(selector))) =>
      row?.querySelector<HTMLElement>(selector)?.click();
    const confirming = () => rows().filter((r) => r.classList.contains("is-confirming"));

    it("has a trash can on favorite rows that greys the row out and covers it with Remove and Cancel", async () => {
      const { input, afterAction } = await mount([
        favorite("abc 1", { bookmarkId: "b1", time: 3 }),
        favorite("abc 2", { bookmarkId: "b2", time: 2 }),
        closedTab("abc 3", { time: 1 }),
      ]);
      type(input, "abc");
      expect(rows().map((r) => r.querySelector(".kz-close") !== null)).toEqual([true, true, false]);
      expect(rows()[0]?.querySelector(".kz-close")?.getAttribute("aria-label")).toBe(
        "Remove from favorites",
      );
      // A trash can (Fluent delete_16_regular), not the × that closes tabs.
      expect(rows()[0]?.querySelector(".kz-close path")?.getAttribute("d")).toMatch(/^M7 3H9/);

      click(".kz-close", rows()[1]);
      await flush();
      expect(api.bookmarks.remove).not.toHaveBeenCalled();
      expect(confirming().map((r) => text(r, "title"))).toEqual(["abc 2"]);
      const bar = confirming()[0]?.querySelector(".kz-confirm");
      expect([...(bar?.querySelectorAll("button") ?? [])].map((b) => b.textContent)).toEqual([
        "Remove",
        "Cancel",
      ]);
      expect(bar?.getAttribute("aria-label")).toBe('Remove "abc 2" from favorites?');

      click(".kz-confirm-remove");
      await flush();
      expect(api.bookmarks.remove).toHaveBeenCalledWith("b2");
      expect(api.tabs.create).not.toHaveBeenCalled();
      expect(afterAction).not.toHaveBeenCalled();
      expect(rows().map((r) => text(r, "title"))).toEqual(["abc 1", "abc 3"]);
      expect(confirming()).toHaveLength(0);
      expect(document.activeElement).toBe(input);
    });

    it("Cancel, or a click on the greyed-out row itself, keeps the favorite", async () => {
      const { input } = await mount([favorite("abc", { bookmarkId: "b1" })]);
      type(input, "abc");
      click(".kz-close");
      rows()[0]?.querySelector<HTMLElement>(".kz-title")?.click(); // under the cover: nothing
      await flush();
      expect(api.tabs.create).not.toHaveBeenCalled();
      expect(confirming()).toHaveLength(1);
      click(".kz-confirm-cancel");
      await flush();
      expect(confirming()).toHaveLength(0);
      expect(api.bookmarks.remove).not.toHaveBeenCalled();
      expect(rows()).toHaveLength(1);
    });

    it("Enter removes, Escape cancels and keeps the search", async () => {
      const { input } = await mount([favorite("abc", { bookmarkId: "b1" })]);
      type(input, "abc");
      click(".kz-close");
      expect(press(input, "Escape").defaultPrevented).toBe(true);
      expect(confirming()).toHaveLength(0);
      expect(input.value).toBe("abc");

      click(".kz-close");
      press(input, "Enter");
      await flush();
      expect(api.bookmarks.remove).toHaveBeenCalledWith("b1");
      expect(api.tabs.create).not.toHaveBeenCalled(); // Enter didn't also open it
    });

    it("cancels when the user types, moves the selection or clicks another row", async () => {
      const { input } = await mount([
        favorite("abc 1", { bookmarkId: "b1", url: "https://one.example/", time: 2 }),
        favorite("abc 2", { bookmarkId: "b2", time: 1 }),
      ]);
      type(input, "abc");
      click(".kz-close", rows()[0]);
      type(input, "abc ");
      expect(confirming()).toHaveLength(0);

      click(".kz-close", rows()[0]);
      press(input, "ArrowDown");
      expect(confirming()).toHaveLength(0);
      expect(rows()[1]?.getAttribute("aria-selected")).toBe("true");

      click(".kz-close", rows()[1]);
      rows()[0]?.click();
      await flush();
      expect(confirming()).toHaveLength(0);
      expect(api.tabs.create).toHaveBeenCalledWith({ url: "https://one.example/" });
      expect(api.bookmarks.remove).not.toHaveBeenCalled();
    });

    it("keeps asking across a live update while the favorite is still there", async () => {
      let items: SearchItem[] = [favorite("abc", { bookmarkId: "b1" })];
      const { view, input } = await mount([], async () => ({ items, errors: [] }));
      type(input, "abc");
      click(".kz-close");
      items = [...items, tab("abc tab")];
      await view.reload();
      expect(confirming().map((r) => text(r, "title"))).toEqual(["abc"]);

      items = [tab("abc tab")]; // removed elsewhere, e.g. from Edge's favorites menu
      await view.reload();
      expect(confirming()).toHaveLength(0);
      press(input, "Enter"); // opens the tab: nothing is pending any more
      await flush();
      expect(api.bookmarks.remove).not.toHaveBeenCalled();
    });

    it("asks first when removed by key too, which only works once the user binds one", async () => {
      const { view, input } = await mount([favorite("abc", { bookmarkId: "b1" })]);
      type(input, "abc");
      press(input, "Backspace", { ctrlKey: true, shiftKey: true }); // tab.close: not a tab
      expect(confirming()).toHaveLength(0);

      view.setSettings({ ...DEFAULT_SETTINGS, keymap: { "favorite.remove": ["Ctrl+Delete"] } });
      press(input, "Delete", { ctrlKey: true });
      await flush();
      expect(api.bookmarks.remove).not.toHaveBeenCalled();
      expect(confirming()).toHaveLength(1);
      press(input, "Enter");
      await flush();
      expect(api.bookmarks.remove).toHaveBeenCalledWith("b1");
      expect(rows()).toHaveLength(0);
    });

    it("shows a message and keeps the row when a favorite can't be removed", async () => {
      const { input } = await mount([favorite("abc", { bookmarkId: "b1" })]);
      api.bookmarks.remove.mockRejectedValueOnce(new Error("Can't modify managed bookmarks."));
      type(input, "abc");
      click(".kz-close");
      click(".kz-confirm-remove");
      await flush();
      expect(status()).toMatch(/Couldn't remove the favorite: Can't modify managed bookmarks/);
      expect(rows()).toHaveLength(1);
      expect(confirming()).toHaveLength(0);
    });
  });

  it.each([
    ["edge", FLUENT],
    ["chrome", MATERIAL],
  ] as const)("draws every icon of a row in the style of %s", async (flavor, { icons }) => {
    // No site icon can load for these addresses, so the fallbacks stay.
    const items = [
      tab("abc", { url: "about:blank" }),
      download("abc.pdf"),
      favorite("abc", { url: "about:blank" }),
      closedTab("abc", { url: "about:blank" }),
    ];
    const { input } = await mount(items, undefined, flavor);
    type(input, "abc");
    const path = (row: HTMLElement, part: string) =>
      row.querySelector(`.kz-${part} path`)?.getAttribute("d");
    expect(rows().map((r) => [path(r, "type"), path(r, "icon"), path(r, "close")])).toEqual([
      [icons.tab.path, icons.globe.path, icons.dismiss.path],
      [icons.download.path, icons.document.path, undefined],
      [icons.favorite.path, icons.globe.path, icons.delete.path],
      [icons.closedTab.path, icons.globe.path, undefined],
    ]);
  });

  it("says bookmarks in Chrome, everywhere Edge says favorites", async () => {
    const load = async (): Promise<LoadResult> => ({
      items: [favorite("abc", { bookmarkId: "b1" })],
      errors: [{ source: "favorite", message: "denied" }],
    });
    const { root, input } = await mount([], load, "chrome");
    expect(status()).toBe(
      "Type to search open tabs, closed tabs, downloads and bookmarks.\n" +
        "Couldn't read bookmarks: denied",
    );
    type(input, "abc");
    expect(rows()[0]?.querySelector(".kz-type svg")?.getAttribute("aria-label")).toBe("Bookmark");
    const remove = rows()[0]?.querySelector<HTMLElement>(".kz-close");
    expect(remove?.title).toBe("Remove from bookmarks");
    expect(remove?.getAttribute("aria-label")).toBe("Remove from bookmarks");
    remove?.click();
    expect(root.querySelector(".kz-confirm")?.getAttribute("aria-label")).toBe(
      'Remove "abc" from bookmarks?',
    );
    expect(root.innerHTML).not.toMatch(/favorite/i);
    api.bookmarks.remove.mockRejectedValueOnce(new Error("no"));
    root.querySelector<HTMLElement>(".kz-confirm-remove")?.click();
    await flush();
    expect(status()).toBe("Couldn't remove the bookmark: no");
  });

  it("does not close a tab on plain Ctrl+Backspace (that deletes a word)", async () => {
    const { input } = await mount([tab("abc")]);
    type(input, "abc");
    press(input, "Backspace", { ctrlKey: true });
    await flush();
    expect(api.tabs.remove).not.toHaveBeenCalled();
  });

  it("uses new settings straight away, keeping the query", async () => {
    const { view, input } = await mount([tab("abc 1", { time: 2 }), tab("abc 2", { time: 1 })]);
    type(input, "abc");
    const keymap = { "selection.next": ["Ctrl+N"], "query.clear": ["Ctrl+L"] };
    view.setSettings({ ...DEFAULT_SETTINGS, keymap });
    expect(rows()).toHaveLength(2);
    press(input, "ArrowDown"); // no longer bound
    expect(rows()[0]?.getAttribute("aria-selected")).toBe("true");
    press(input, "n", { ctrlKey: true, code: "KeyN" } as KeyboardEventInit);
    expect(rows()[1]?.getAttribute("aria-selected")).toBe("true");
    press(input, "l", { ctrlKey: true, code: "KeyL" } as KeyboardEventInit);
    expect(input.value).toBe("");
  });

  it("lets Enter press a focused button instead of opening the selected result", async () => {
    const many = Array.from({ length: 130 }, (_, i) => tab(`abc ${i}`, { time: 1000 - i }));
    const { input, afterAction } = await mount(many);
    type(input, "abc");
    const more = document.querySelector<HTMLButtonElement>(".kz-more");
    more?.focus();
    const event = press(more as HTMLButtonElement, "Enter");
    await flush();
    expect(event.defaultPrevented).toBe(false); // the browser then clicks the button
    expect(api.tabs.update).not.toHaveBeenCalled();
    expect(afterAction).not.toHaveBeenCalled();
  });

  it("says when nothing matches", async () => {
    const { input } = await mount([tab("abc")]);
    type(input, "zzz");
    expect(status()).toBe("No matches.");
  });

  it("shows 100 results, then more on request", async () => {
    const many = Array.from({ length: 130 }, (_, i) => tab(`abc ${i}`, { time: 1000 - i }));
    const { input } = await mount(many);
    type(input, "abc");
    expect(rows()).toHaveLength(100);
    const more = document.querySelector<HTMLButtonElement>(".kz-more");
    expect(more?.textContent).toBe("Show 30 more");
    more?.click();
    expect(rows()).toHaveLength(130);
    expect(document.querySelector(".kz-more")).toBeNull();
  });

  it("still works when one source fails, and says which", async () => {
    const { input } = await mount([], async () => ({
      items: [tab("abc")],
      errors: [{ source: "download", message: "permission denied" }],
    }));
    type(input, "abc");
    expect(rows()).toHaveLength(1);
    expect(status()).toMatch(/Couldn't read downloads: permission denied/);
  });

  it("shows an error instead of closing when an action fails", async () => {
    api.tabs.update.mockRejectedValueOnce(new Error("No tab with id: 7"));
    const { input, afterAction } = await mount([tab("abc", { tabId: 7 })]);
    type(input, "abc");
    press(input, "Enter");
    await flush();
    expect(afterAction).not.toHaveBeenCalled();
    expect(status()).toMatch(/No tab with id: 7/);
  });
});
