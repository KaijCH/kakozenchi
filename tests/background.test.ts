// The service worker and live updates, with Edge's events replaced by fakes.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isClosePanel } from "../src/background/messages";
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

describe("service worker: Ctrl+Shift+F opens the panel, Ctrl+Shift+X closes it (§5.3)", () => {
  const NO_RECEIVER = new Error("Could not establish connection. Receiving end does not exist.");

  beforeEach(() => {
    vi.spyOn(console, "info").mockImplementation(() => {}); // the diagnostic log
  });

  async function load() {
    const onCommand = fakeEvent();
    const api = {
      commands: { onCommand },
      sidePanel: {
        setPanelBehavior: vi.fn(async () => {}),
        open: vi.fn<(options: { windowId: number }) => Promise<void>>(async () => {}),
        close: vi.fn<(options: { windowId: number }) => Promise<void>>(async () => {}),
        onOpened: fakeEvent(),
        onClosed: fakeEvent(),
      },
      runtime: {
        sendMessage: vi.fn<(message: unknown) => Promise<unknown>>(async () => undefined),
      },
    };
    vi.stubGlobal("chrome", api);
    await import("../src/background/service-worker");
    const press = (command: string, tab?: object) => onCommand.fire(command, tab);
    return { api, press };
  }

  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

  it("makes the toolbar icon open the side panel", async () => {
    const { api } = await load();
    expect(api.sidePanel.setPanelBehavior).toHaveBeenCalledWith({ openPanelOnActionClick: true });
  });

  it("Ctrl+Shift+F closes, then opens that window's panel, both at once", async () => {
    const { api, press } = await load();
    press("focus-search", { windowId: 4 });
    // Called synchronously, while the shortcut still counts as a user action.
    expect(api.sidePanel.close).toHaveBeenCalledWith({ windowId: 4 });
    expect(api.sidePanel.open).toHaveBeenCalledWith({ windowId: 4 });
    const closedFirst =
      (api.sidePanel.close.mock.invocationCallOrder[0] ?? 0) <
      (api.sidePanel.open.mock.invocationCallOrder[0] ?? 0);
    expect(closedFirst).toBe(true);
    await flush();
    expect(api.runtime.sendMessage).not.toHaveBeenCalled();
  });

  it("still opens the panel in an Edge without sidePanel.close()", async () => {
    const { api, press } = await load();
    (api.sidePanel as { close?: unknown }).close = undefined;
    press("focus-search", { windowId: 4 });
    expect(api.sidePanel.open).toHaveBeenCalledWith({ windowId: 4 });
  });

  it("doesn't warn when Ctrl+Shift+F finds no panel to close", async () => {
    const { api, press } = await load();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    api.sidePanel.close.mockRejectedValueOnce(new Error("No side panel is open"));
    press("focus-search", { windowId: 4 });
    await flush();
    expect(api.sidePanel.open).toHaveBeenCalledWith({ windowId: 4 });
    expect(warn).not.toHaveBeenCalled();
  });

  it("Ctrl+Shift+X closes that window's panel at once with sidePanel.close()", async () => {
    const { api, press } = await load();
    press("close-panel", { windowId: 4 });
    expect(api.sidePanel.close).toHaveBeenCalledWith({ windowId: 4 });
    await flush();
    expect(api.sidePanel.open).not.toHaveBeenCalled();
    expect(api.runtime.sendMessage).not.toHaveBeenCalled();
  });

  it("asks the panel to close itself if sidePanel.close() fails", async () => {
    const { api, press } = await load();
    api.sidePanel.close.mockRejectedValueOnce(new Error("not supported"));
    press("close-panel", { windowId: 4 });
    await flush();
    const message = api.runtime.sendMessage.mock.calls[0]?.[0];
    expect(isClosePanel(message)).toBe(true);
    expect(message).toEqual({ type: "close-panel", windowId: 4 });
  });

  it("doesn't warn when no panel is open, or the panel closes before answering", async () => {
    const { api, press } = await load();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    api.sidePanel.close.mockRejectedValue(new Error("No side panel is open"));
    api.runtime.sendMessage.mockRejectedValueOnce(NO_RECEIVER);
    press("close-panel", { windowId: 4 });
    api.runtime.sendMessage.mockRejectedValueOnce(
      new Error("The message port closed before a response was received."),
    );
    press("close-panel", { windowId: 5 });
    await flush();
    expect(api.runtime.sendMessage).toHaveBeenCalledTimes(2);
    expect(warn).not.toHaveBeenCalled();
  });

  it("does nothing for other commands, or without a window", async () => {
    const { api, press } = await load();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    press("something-else", { windowId: 4 });
    press("focus-search", undefined);
    press("close-panel", undefined);
    expect(api.sidePanel.open).not.toHaveBeenCalled();
    expect(api.sidePanel.close).not.toHaveBeenCalled();
    expect(api.runtime.sendMessage).not.toHaveBeenCalled();
  });

  it("logs Edge's panel opened and closed events, for diagnosis", async () => {
    const { api } = await load();
    const info = vi.mocked(console.info);
    api.sidePanel.onOpened.fire({ windowId: 4, path: "sidepanel/sidepanel.html" });
    api.sidePanel.onClosed.fire({ windowId: 4, path: "sidepanel/sidepanel.html" });
    const logged = info.mock.calls.map((call) => String(call[1]));
    expect(logged).toContain("Edge reports the panel opened");
    expect(logged).toContain("Edge reports the panel closed");
  });
});
