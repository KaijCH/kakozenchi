// The service worker and live updates, with Edge's events replaced by fakes.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isFocusSearch } from "../src/background/messages";
import { DEFAULT_SETTINGS } from "../src/settings/defaults";
import { watchSources } from "../src/sources";

/** A fake Edge event: listeners can be added, removed and fired. */
function fakeEvent() {
  const listeners = new Set<(...args: unknown[]) => void>();
  return {
    addListener: vi.fn((l: (...args: unknown[]) => void) => void listeners.add(l)),
    removeListener: vi.fn((l: (...args: unknown[]) => void) => void listeners.delete(l)),
    fire: (...args: unknown[]) => listeners.forEach((l) => l(...args)),
    get count() {
      return listeners.size;
    },
  };
}

function stubEvents() {
  const api = {
    tabs: {
      onCreated: fakeEvent(),
      onRemoved: fakeEvent(),
      onActivated: fakeEvent(),
      onAttached: fakeEvent(),
      onReplaced: fakeEvent(),
      onUpdated: fakeEvent(),
    },
    sessions: { onChanged: fakeEvent() },
    downloads: { onCreated: fakeEvent(), onChanged: fakeEvent(), onErased: fakeEvent() },
    bookmarks: {
      onCreated: fakeEvent(),
      onRemoved: fakeEvent(),
      onChanged: fakeEvent(),
      onMoved: fakeEvent(),
    },
  };
  vi.stubGlobal("chrome", api);
  return api;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.resetModules();
});

describe("watchSources (live updates)", () => {
  beforeEach(() => vi.useFakeTimers());

  it("calls back once after a burst of changes", () => {
    const api = stubEvents();
    const onChange = vi.fn();
    watchSources(DEFAULT_SETTINGS.sources, onChange, 250);
    for (let i = 0; i < 20; i++) api.tabs.onRemoved.fire(i);
    api.downloads.onChanged.fire({});
    expect(onChange).not.toHaveBeenCalled();
    vi.advanceTimersByTime(250);
    expect(onChange).toHaveBeenCalledOnce();
  });

  it("reacts to a tab's title or address, not to its loading progress", () => {
    const api = stubEvents();
    const onChange = vi.fn();
    watchSources(DEFAULT_SETTINGS.sources, onChange, 10);
    api.tabs.onUpdated.fire(1, { status: "loading" });
    api.tabs.onUpdated.fire(1, { favIconUrl: "x" });
    vi.advanceTimersByTime(10);
    expect(onChange).not.toHaveBeenCalled();
    api.tabs.onUpdated.fire(1, { title: "New title" });
    vi.advanceTimersByTime(10);
    expect(onChange).toHaveBeenCalledOnce();
  });

  it("listens only to the sources that are turned on, and stops cleanly", () => {
    const api = stubEvents();
    const onChange = vi.fn();
    const stop = watchSources(
      { tabs: false, closedTabs: true, downloads: false, favorites: false },
      onChange,
      10,
    );
    expect(api.tabs.onCreated.count).toBe(0);
    expect(api.tabs.onUpdated.count).toBe(0);
    expect(api.downloads.onCreated.count).toBe(0);
    expect(api.sessions.onChanged.count).toBe(1);
    stop();
    expect(api.sessions.onChanged.count).toBe(0);
    api.sessions.onChanged.fire();
    vi.advanceTimersByTime(10);
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("service worker", () => {
  async function load() {
    const onCommand = fakeEvent();
    const api = {
      commands: { onCommand },
      sidePanel: {
        setPanelBehavior: vi.fn(async () => {}),
        open: vi.fn(async () => {}),
      },
      runtime: { sendMessage: vi.fn(async () => {}) },
    };
    vi.stubGlobal("chrome", api);
    await import("../src/background/service-worker");
    return { api, press: (command: string, tab?: object) => onCommand.fire(command, tab) };
  }

  it("makes the toolbar icon open the side panel", async () => {
    const { api } = await load();
    expect(api.sidePanel.setPanelBehavior).toHaveBeenCalledWith({ openPanelOnActionClick: true });
  });

  it("opens the panel at once on Ctrl+Shift+F, then sends focus-search to that window", async () => {
    const { api, press } = await load();
    press("focus-search", { windowId: 4 });
    // Called synchronously, while the shortcut still counts as a user action.
    expect(api.sidePanel.open).toHaveBeenCalledWith({ windowId: 4 });
    await vi.waitFor(() =>
      expect(api.runtime.sendMessage).toHaveBeenCalledWith({ type: "focus-search", windowId: 4 }),
    );
    expect(isFocusSearch(api.runtime.sendMessage.mock.calls[0]?.at(0))).toBe(true);
  });

  it("does nothing for other commands, or without a window", async () => {
    const { api, press } = await load();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    press("something-else", { windowId: 4 });
    press("focus-search", undefined);
    expect(api.sidePanel.open).not.toHaveBeenCalled();
  });

  it("stays quiet when a just-opened panel isn't listening yet", async () => {
    const { api, press } = await load();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    api.runtime.sendMessage.mockRejectedValueOnce(
      new Error("Could not establish connection. Receiving end does not exist."),
    );
    press("focus-search", { windowId: 4 });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(warn).not.toHaveBeenCalled();
  });
});
