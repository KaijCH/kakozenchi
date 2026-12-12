// @vitest-environment happy-dom
// Runs the real side panel (sidepanel.html + startPanel + SearchView) in a simulated
// page, with everything that touches Edge replaced by fakes.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SearchItem } from "../src/core/types";
import { DEFAULT_SETTINGS } from "../src/settings/defaults";
import type { Settings, SourceSettings } from "../src/settings/schema";
import { startPanel, type PanelDeps } from "../src/sidepanel/SidePanel";
import { tab } from "./helpers";

const html = readFileSync(join(import.meta.dirname, "../src/sidepanel/sidepanel.html"), "utf8");
const body =
  /<body>([\s\S]*)<\/body>/.exec(html)?.[1]?.replace(/<script[\s\S]*?<\/script>/g, "") ?? "";

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  vi.stubGlobal("chrome", {
    runtime: { getURL: (path: string) => `chrome-extension://test${path}` },
    downloads: { getFileIcon: vi.fn(async () => undefined) },
  });
  Element.prototype.scrollIntoView ??= () => {};
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
  delete document.documentElement.dataset.theme;
});

async function mount(items: SearchItem[], settings: Partial<Settings> = {}) {
  document.body.innerHTML = body;
  let messageListener: (message: unknown) => void = () => {};
  let settingsListener: (s: Settings) => void = () => {};
  const watchers: Array<{ sources: SourceSettings; onChange: () => void; stop: () => void }> = [];
  const deps = {
    loadSettings: vi.fn(async () => ({ ...structuredClone(DEFAULT_SETTINGS), ...settings })),
    watchSettings: vi.fn((l: (s: Settings) => void) => void (settingsListener = l)),
    loadAll: vi.fn(async () => ({ items, errors: [] })),
    watchSources: vi.fn((sources: SourceSettings, onChange: () => void) => {
      const stop = vi.fn();
      watchers.push({ sources, onChange, stop });
      return stop;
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
  };
}

const rows = () => document.querySelectorAll(".kz-row");

describe("side panel", () => {
  it("puts the cursor in the search box when it opens", async () => {
    const { input } = await mount([tab("abc")]);
    expect(document.activeElement).toBe(input);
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
    expect(document.querySelectorAll("button")).toHaveLength(0);
  });
});
