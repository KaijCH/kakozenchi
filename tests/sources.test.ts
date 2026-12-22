// The duplicate-tab listener (docs/design.md §5.4, "Counting"), with Edge's events faked.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { watchDuplicateTabs } from "../src/sources";

type Listener = (...args: unknown[]) => void;

function fakeEvent() {
  const listeners = new Set<Listener>();
  return {
    addListener: (l: Listener) => listeners.add(l),
    removeListener: (l: Listener) => listeners.delete(l),
    fire: (...args: unknown[]) => listeners.forEach((l) => l(...args)),
    get count() {
      return listeners.size;
    },
  };
}

let tabs: Record<string, ReturnType<typeof fakeEvent>>;

beforeEach(() => {
  vi.useFakeTimers();
  tabs = Object.fromEntries(
    ["onCreated", "onRemoved", "onActivated", "onAttached", "onReplaced", "onUpdated"].map((n) => [
      n,
      fakeEvent(),
    ]),
  );
  vi.stubGlobal("chrome", { tabs });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("watchDuplicateTabs", () => {
  it("calls back once, 250 ms after the last of a burst of events", () => {
    const onChange = vi.fn();
    watchDuplicateTabs(onChange);
    tabs.onRemoved?.fire(1);
    tabs.onRemoved?.fire(2);
    vi.advanceTimersByTime(200);
    tabs.onCreated?.fire({});
    vi.advanceTimersByTime(249);
    expect(onChange).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onChange).toHaveBeenCalledOnce();
  });

  it("counts again for a new address, pinning and sound, not for loading or sleeping", () => {
    const onChange = vi.fn();
    watchDuplicateTabs(onChange);
    for (const info of [
      { status: "loading" },
      { title: "x" },
      { discarded: true },
      { favIconUrl: "x" },
    ]) {
      tabs.onUpdated?.fire(1, info);
    }
    vi.advanceTimersByTime(1000);
    expect(onChange).not.toHaveBeenCalled();
    for (const info of [{ url: "https://a.com" }, { pinned: true }, { audible: false }]) {
      tabs.onUpdated?.fire(1, info);
      vi.advanceTimersByTime(250);
    }
    expect(onChange).toHaveBeenCalledTimes(3);
  });

  it("stops listening, and drops a call still waiting", () => {
    const onChange = vi.fn();
    const stop = watchDuplicateTabs(onChange);
    tabs.onActivated?.fire({});
    stop();
    vi.advanceTimersByTime(1000);
    expect(onChange).not.toHaveBeenCalled();
    for (const event of Object.values(tabs)) expect(event.count).toBe(0);
  });
});
