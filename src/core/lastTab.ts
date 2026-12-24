// Which tab of the current window the last-tab shortcut switches to (docs/design.md
// §3.6). No chrome.* here
// (§4): the service worker reads the tabs and passes them in.

/** What the choice needs of a tab. Edge's `chrome.tabs.Tab` has all of it. */
export interface LastTabCandidate {
  /** Missing, or -1 (`chrome.tabs.TAB_ID_NONE`), for a tab that can't be switched to. */
  id?: number | undefined;
  windowId: number;
  /** Whether it is the tab in front in its window. */
  active: boolean;
  incognito: boolean;
  /**
   * When the tab last became the active tab of its window, in ms since the Unix epoch.
   * Edge also sets it when a tab is opened in the background (checked in Edge 159).
   */
  lastAccessed?: number | undefined;
}

/**
 * The tab used last before `current` in its window: of the other tabs of the same
 * window, the one with the latest `lastAccessed`. On a tie the highest id wins, as in
 * duplicates.ts; a tab without `lastAccessed` comes last. Undefined when the window has
 * no other tab: other windows are never looked at (decided 2026-12-23).
 *
 * The service worker already reads only the current window, but tabs of other windows,
 * or on the other side of InPrivate, are dropped here too, so the rules don't rest on
 * what was read.
 *
 * Tabs never looked at are skipped: a background tab whose time is later than that of
 * the window's active tab can't have been active since it was opened, or that active
 * tab would have become active again after it, with a later time (§3.6).
 *
 * Two passes and no sorting: a window may hold thousands of tabs.
 */
export function pickLastTab<T extends LastTabCandidate>(
  tabs: readonly T[],
  current: LastTabCandidate,
): T | undefined {
  const inWindow = (tab: LastTabCandidate) =>
    tab.windowId === current.windowId && tab.incognito === current.incognito;

  // When the window's tab in front came to the front.
  let activeSince: number | undefined;
  for (const tab of tabs) {
    if (tab.active && inWindow(tab) && tab.lastAccessed !== undefined) {
      activeSince = tab.lastAccessed;
    }
  }
  let best: T | undefined;
  for (const tab of tabs) {
    if (tab.id === undefined || tab.id < 0 || tab.id === current.id) continue;
    if (!inWindow(tab)) continue;
    if (neverLookedAt(tab, activeSince)) continue;
    if (!best || isLater(tab, best)) best = tab;
  }
  return best;
}

function neverLookedAt(tab: LastTabCandidate, activeSince: number | undefined): boolean {
  return (
    !tab.active &&
    tab.lastAccessed !== undefined &&
    activeSince !== undefined &&
    tab.lastAccessed > activeSince
  );
}

function isLater(a: LastTabCandidate, b: LastTabCandidate): boolean {
  const timeA = a.lastAccessed ?? -Infinity;
  const timeB = b.lastAccessed ?? -Infinity;
  if (timeA !== timeB) return timeA > timeB;
  return (a.id ?? -1) > (b.id ?? -1);
}
