// @vitest-environment happy-dom
// Runs the real settings page (options.html + OptionsPage) in a simulated page, with
// everything that touches Edge replaced by fakes.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OptionsPage, type OptionsDeps } from "../src/options/OptionsPage";
import { DEFAULT_SETTINGS } from "../src/settings/defaults";
import type { Settings } from "../src/settings/schema";
import { sanitizeSettings } from "../src/settings/store";
import { browserFor } from "../src/ui/browser";

const html = readFileSync(join(import.meta.dirname, "../src/options/options.html"), "utf8");
const body =
  /<body>([\s\S]*)<\/body>/.exec(html)?.[1]?.replace(/<script[\s\S]*?<\/script>/g, "") ?? "";

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

async function mount(initial: Partial<Settings> = {}, extra: Partial<OptionsDeps> = {}) {
  document.body.innerHTML = body;
  let stored = sanitizeSettings({ ...structuredClone(DEFAULT_SETTINGS), ...initial });
  const deps = {
    load: vi.fn(async () => stored),
    save: vi.fn(async (s: Settings) => (stored = sanitizeSettings(s))),
    reset: vi.fn(async () => void (stored = sanitizeSettings(undefined))),
    watch: vi.fn(),
    globalShortcuts: vi.fn(async () => ({
      "focus-search": "Ctrl+Shift+F",
      "close-panel": "Ctrl+Shift+X",
      "last-tab": "Ctrl+Shift+Insert",
      _execute_action: "",
    })),
    browser: browserFor("edge"),
    openShortcutsPage: vi.fn(async () => {}),
    confirm: vi.fn(() => true),
    version: "9.9.9",
    ...extra,
  } satisfies OptionsDeps;
  const page = new OptionsPage(document.getElementById("app") as HTMLElement, deps);
  await page.start();
  await flush();
  return { deps, saved: () => stored };
}

const $ = <T extends Element = HTMLElement>(selector: string) => {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`missing ${selector}`);
  return element;
};
const setting = <T extends Element = HTMLInputElement>(path: string, value?: string) =>
  $<T>(`[data-setting="${path}"]${value ? `[value="${value}"]` : ""}`);
const keyRow = (action: string) => $(`[data-action="${action}"]`);
const chips = (action: string) =>
  [...keyRow(action).querySelectorAll(".opt-chip kbd")].map((k) => k.textContent);

function change(field: HTMLInputElement | HTMLSelectElement, value: string | boolean) {
  if (typeof value === "boolean") (field as HTMLInputElement).checked = value;
  else field.value = value;
  field.dispatchEvent(new Event("change"));
}

function press(target: EventTarget, key: string, mods: KeyboardEventInit = {}) {
  target.dispatchEvent(
    new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...mods }),
  );
}

afterEach(() => {
  document.body.replaceChildren();
  delete document.documentElement.dataset.theme;
});

describe("settings page", () => {
  it.each([
    ["edge", "Favorites", "favorite", "edge://extensions/shortcuts"],
    ["chrome", "Bookmarks", "bookmark", "chrome://extensions/shortcuts"],
  ] as const)("uses the words of %s", async (flavor, title, one, url) => {
    await mount({}, { browser: browserFor(flavor) });
    const label = (path: string) =>
      setting(path).closest("label")?.textContent?.replace(/\s+/g, " ").trim();
    expect(label("sources.favorites")).toBe(title);
    expect(label("search.favoriteFields")).toBe(`Web addresses of ${one}s`);
    const key = (action: string) => keyRow(action).querySelector(".opt-key-label")?.textContent;
    expect(key("favorite.remove")).toBe(`Remove the selected ${one} (on a ${one})`);
    expect(key("result.secondary")).toBe(`Open in the current tab (on a ${one})`);
    expect($(".opt-shortcuts-url").textContent).toBe(url);
    const other = flavor === "edge" ? /bookmark/i : /favorite/i;
    expect($("#app").textContent).not.toMatch(other);
  });

  it("shows the saved settings in the form", async () => {
    await mount({
      sources: { ...DEFAULT_SETTINGS.sources, downloads: false },
      search: {
        ...DEFAULT_SETTINGS.search,
        matchMode: "word",
        tabFields: ["title", "url"],
        maxResults: 250,
      },
      ui: { ...DEFAULT_SETTINGS.ui, theme: "dark", showDuplicateButtons: false },
    });
    expect(setting("sources.tabs").checked).toBe(true);
    expect(setting("ui.showDuplicateButtons").checked).toBe(false);
    expect(setting("sources.downloads").checked).toBe(false);
    expect(setting("search.matchMode", "word").checked).toBe(true);
    expect(setting("search.matchMode", "substring").checked).toBe(false);
    expect(setting("search.tabFields", "url").checked).toBe(true);
    expect(setting("search.favoriteFields", "url").checked).toBe(false);
    expect(setting("search.maxResults").value).toBe("250");
    expect(setting<HTMLSelectElement>("ui.theme").value).toBe("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect($(".opt-version").textContent).toBe("9.9.9");
  });

  it("saves each change straight away", async () => {
    const { saved } = await mount();
    change(setting("sources.closedTabs"), false);
    await flush();
    expect(saved().sources.closedTabs).toBe(false);

    change(setting("search.matchMode", "exact"), true);
    await flush();
    expect(saved().search.matchMode).toBe("exact");

    change(setting("search.downloadFields", "path"), true);
    await flush();
    expect(saved().search.downloadFields).toEqual(["name", "path"]);

    change(setting<HTMLSelectElement>("ui.timeFormat"), "absolute");
    await flush();
    expect(saved().ui.timeFormat).toBe("absolute");

    change(setting("ui.showDuplicateButtons"), false);
    await flush();
    expect(saved().ui.showDuplicateButtons).toBe(false);
    expect($(".opt-saved").textContent).toBe("Saved");
  });

  it("puts a number outside its range back inside it", async () => {
    const { saved } = await mount();
    change(setting("search.maxResults"), "5");
    await flush();
    expect(saved().search.maxResults).toBe(10);
    expect(setting("search.maxResults").value).toBe("10");
  });

  it("applies a theme change to the page itself", async () => {
    await mount();
    change(setting<HTMLSelectElement>("ui.theme"), "light");
    await flush();
    expect(document.documentElement.dataset.theme).toBe("light");
    change(setting<HTMLSelectElement>("ui.theme"), "browser");
    await flush();
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });

  it("asks before resetting everything", async () => {
    const confirm = vi.fn(() => false);
    const { deps } = await mount({ ui: { ...DEFAULT_SETTINGS.ui, theme: "dark" } }, { confirm });
    $(".opt-reset-all").click();
    await flush();
    expect(deps.reset).not.toHaveBeenCalled();
    confirm.mockReturnValue(true);
    $(".opt-reset-all").click();
    await flush();
    expect(deps.reset).toHaveBeenCalledOnce();
    expect(setting<HTMLSelectElement>("ui.theme").value).toBe("browser");
  });
});

describe("key editor", () => {
  it("lists every action with its keys, with no way to close the panel", async () => {
    await mount();
    expect(chips("selection.next")).toEqual(["ArrowDown", "Ctrl+J"]);
    expect(chips("tab.close")).toEqual(["Ctrl+Shift+Backspace"]);
    expect(chips("favorite.remove")).toEqual([]);
    expect(chips("query.clear")).toEqual(["Escape"]);
    expect(document.querySelector('[data-action="ui.close"]')).toBeNull();
    expect(keyRow("selection.next").querySelector<HTMLElement>(".opt-key-reset")?.hidden).toBe(
      true,
    );
  });

  it("notes a key shared by two actions, and which runs first", async () => {
    await mount({ keymap: { "selection.last": ["Ctrl+J"] } });
    expect(keyRow("selection.last").textContent).toMatch(
      /Ctrl\+J is also used by “Next result”. “Next result” runs first/,
    );
    expect(keyRow("selection.next").textContent).toMatch(/This one runs first/);
  });

  it("records a new key", async () => {
    const { saved } = await mount();
    const add = keyRow("selection.next").querySelector("button.opt-key-add") as HTMLButtonElement;
    add.click();
    expect(add.textContent).toBe("Press a key…");
    press(add, "Control", { ctrlKey: true }); // a modifier alone: keep waiting
    press(add, "n", { ctrlKey: true, code: "KeyN" } as KeyboardEventInit);
    await flush();
    expect(saved().keymap["selection.next"]).toEqual(["ArrowDown", "Ctrl+J", "Ctrl+N"]);
    expect(chips("selection.next")).toEqual(["ArrowDown", "Ctrl+J", "Ctrl+N"]);
    expect(keyRow("selection.next").querySelector<HTMLElement>(".opt-key-reset")?.hidden).toBe(
      false,
    );
  });

  it("refuses a key that would type text, and explains why", async () => {
    const { deps } = await mount();
    const add = keyRow("selection.next").querySelector("button.opt-key-add") as HTMLButtonElement;
    add.click();
    press(add, "j");
    await flush();
    expect(deps.save).not.toHaveBeenCalled();
    expect(keyRow("selection.next").querySelector(".opt-error")?.textContent).toMatch(
      /J: .*types text/,
    );
  });

  it("can record Escape, and Tab leaves without recording", async () => {
    const { saved, deps } = await mount();
    const add = () =>
      keyRow("selection.first").querySelector("button.opt-key-add") as HTMLButtonElement;
    add().click();
    press(add(), "Tab");
    expect(add().textContent).toBe("Add key");
    expect(deps.save).not.toHaveBeenCalled();

    add().click();
    press(add(), "Escape");
    await flush();
    expect(saved().keymap["selection.first"]).toEqual(["Ctrl+Home", "Escape"]);
  });

  it("removes a key, and stores nothing once the keys equal the defaults again", async () => {
    const { saved } = await mount({
      keymap: { "selection.next": ["ArrowDown", "Ctrl+J", "Ctrl+N"] },
    });
    const remove = keyRow("selection.next").querySelector(
      '[aria-label^="Remove Ctrl+N"]',
    ) as HTMLButtonElement;
    remove.click();
    await flush();
    expect(saved().keymap).toEqual({});
  });

  it("allows an action with no key", async () => {
    const { saved } = await mount();
    (keyRow("tab.close").querySelector(".opt-chip-remove") as HTMLButtonElement).click();
    await flush();
    expect(saved().keymap["tab.close"]).toEqual([]);
    expect(keyRow("tab.close").textContent).toMatch(/No key/);
  });

  it("resets one action, or all keys", async () => {
    const { saved } = await mount({
      keymap: { "selection.next": ["Ctrl+N"], "query.clear": ["Ctrl+L"] },
    });
    (keyRow("selection.next").querySelector(".opt-key-reset") as HTMLButtonElement).click();
    await flush();
    expect(saved().keymap).toEqual({ "query.clear": ["Ctrl+L"] });
    $(".opt-reset-keys").click();
    await flush();
    expect(saved().keymap).toEqual({});
  });
});

describe("global shortcuts", () => {
  const shown = (command: string) => $(`.opt-global[data-command="${command}"]`).textContent;

  it("shows the current shortcuts: open and close the panel, switch to the last tab", async () => {
    await mount();
    expect(shown("focus-search")).toBe("Ctrl+Shift+F");
    expect(shown("close-panel")).toBe("Ctrl+Shift+X");
    expect(shown("last-tab")).toBe("Ctrl+Shift+Insert");
    expect($(".opt-global-unset").hidden).toBe(true);
  });

  it("explains when a shortcut is not set", async () => {
    await mount({}, { globalShortcuts: async () => ({ "focus-search": "Ctrl+Shift+F" }) });
    expect(shown("focus-search")).toBe("Ctrl+Shift+F");
    expect(shown("close-panel")).toBe("Not set");
    expect($(`.opt-global[data-command="close-panel"]`).classList).toContain("is-unset");
    expect($(".opt-global-unset").hidden).toBe(false);
  });

  it("opens the browser's shortcuts page, or says how to get there", async () => {
    const openShortcutsPage = vi.fn(async () => {});
    await mount({}, { openShortcutsPage });
    $(".opt-change-shortcut").click();
    await flush();
    expect(openShortcutsPage).toHaveBeenCalledOnce();
    expect($(".opt-shortcut-fallback").hidden).toBe(true);

    openShortcutsPage.mockRejectedValueOnce(new Error("Not allowed"));
    $(".opt-change-shortcut").click();
    await flush();
    expect($(".opt-shortcut-fallback").hidden).toBe(false);
    // The address of this browser's page, not always Edge's.
    expect($(".opt-shortcuts-url").textContent).toBe("edge://extensions/shortcuts");
  });
});
