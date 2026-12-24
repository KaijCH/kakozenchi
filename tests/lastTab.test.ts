// Which tab of the current window the last-tab shortcut switches to (docs/design.md §3.6).
import { describe, expect, it } from "vitest";
import { pickLastTab, type LastTabCandidate } from "../src/core/lastTab";

interface Tab extends LastTabCandidate {
  id: number;
}

/** A background tab of window 1, unless `more` says otherwise. */
const tab = (id: number, lastAccessed: number | undefined, more: Partial<Tab> = {}): Tab => ({
  id,
  windowId: 1,
  active: false,
  incognito: false,
  lastAccessed,
  ...more,
});

/** The tab in front in its window. */
const front = (id: number, lastAccessed: number, more: Partial<Tab> = {}): Tab =>
  tab(id, lastAccessed, { active: true, ...more });

const pick = (tabs: Tab[], current: Tab) => pickLastTab(tabs, current)?.id;

describe("pickLastTab", () => {
  it("picks the most recently used tab other than the current one", () => {
    const current = front(3, 300);
    expect(pick([tab(1, 100), tab(2, 200), current], current)).toBe(2);
  });

  it("never picks a tab from another window, even one used more recently", () => {
    const current = front(3, 300);
    const other = [front(1, 500, { windowId: 2 }), tab(4, 250, { windowId: 2 })];
    expect(pick([...other, tab(2, 200), current], current)).toBe(2);
  });

  it("swaps back and forth between two tabs", () => {
    const a = tab(1, 100);
    const b = front(2, 200);
    expect(pick([a, b], b)).toBe(1);
    // Switching to a: Edge makes it active and updates its time.
    Object.assign(a, { active: true, lastAccessed: 300 });
    b.active = false;
    expect(pick([a, b], a)).toBe(2);
  });

  describe("skips tabs opened in the background and never looked at", () => {
    it("in the current window", () => {
      // On C, middle-click a link: B opens behind, with a later time than C.
      const current = front(3, 300);
      expect(pick([tab(1, 100), tab(2, 400), current], current)).toBe(1);
    });

    it("but not a background tab opened before its window's tab came to the front", () => {
      // The known weakness (§3.6): B opened behind A, then the user went to C.
      const current = front(3, 300);
      expect(pick([tab(1, 100), tab(2, 200), current], current)).toBe(2);
    });

    it("judged by this window's tab in front, not another window's", () => {
      // Window 2's tab in front is older than tab 2, and comes last in the list.
      const current = front(5, 500);
      expect(
        pick([tab(1, 100), tab(2, 400), current, front(6, 50, { windowId: 2 })], current),
      ).toBe(2);
    });
  });

  it("never crosses between InPrivate and normal tabs", () => {
    // A window is either InPrivate or not; the picker checks it anyway.
    const current = front(3, 300);
    const inPrivate = tab(2, 200, { incognito: true });
    expect(pick([tab(1, 100), inPrivate, current], current)).toBe(1);
    const currentInPrivate = front(4, 600, { incognito: true, windowId: 3 });
    const other = tab(5, 500, { incognito: true, windowId: 3 });
    expect(pick([tab(1, 100), current, currentInPrivate, other], currentInPrivate)).toBe(5);
  });

  it("finds nothing when the window has no other tab", () => {
    const current = front(1, 100);
    expect(pick([current], current)).toBeUndefined();
    expect(pick([], current)).toBeUndefined();
    // Other windows have tabs, but the shortcut doesn't fall back to them.
    expect(
      pick([current, front(2, 50, { windowId: 2 }), tab(3, 40, { windowId: 2 })], current),
    ).toBeUndefined();
    expect(pick([current, tab(3, 200)], current)).toBeUndefined(); // only a tab never seen
  });

  it("breaks a tie with the highest tab id", () => {
    const current = front(9, 300);
    expect(pick([tab(4, 200), tab(7, 200), tab(5, 200), current], current)).toBe(7);
  });

  it("puts tabs without a time last, and never skips them", () => {
    const current = front(9, 300);
    expect(pick([tab(8, undefined), tab(1, 10), current], current)).toBe(1);
    expect(pick([tab(8, undefined), current], current)).toBe(8);
  });

  it("skips no tab when the tab in front has no time", () => {
    const current = tab(9, undefined, { active: true });
    expect(pick([tab(1, 100), tab(2, 400), current], current)).toBe(2);
  });

  it("skips tabs that can't be switched to", () => {
    const current = front(9, 300);
    const noId: LastTabCandidate = {
      windowId: 1,
      active: false,
      incognito: false,
      lastAccessed: 200,
    };
    const none: LastTabCandidate = {
      id: -1,
      windowId: 1,
      active: false,
      incognito: false,
      lastAccessed: 250,
    };
    expect(pickLastTab<LastTabCandidate>([noId, none, tab(1, 100), current], current)?.id).toBe(1);
  });

  it("handles thousands of tabs in one window quickly", () => {
    const tabs = Array.from({ length: 8000 }, (_, i) => tab(i, i * 10, { active: i === 7999 }));
    const current = tabs[7999]!;
    const start = performance.now();
    expect(pick(tabs, current)).toBe(7998);
    expect(performance.now() - start).toBeLessThan(50);
  });
});
