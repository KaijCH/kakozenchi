// What happens when a result is activated (docs/design.md §3.4).
//
// Downloads have no actions at all: whether the file exists or not, activating a
// download row does nothing. No file and no folder is ever opened.
import type { ClosedTabItem, FavoriteItem, SearchItem, TabItem } from "../core/types";

/** Whether activating this item does anything (used for the pointer cursor, too). */
export function isActionable(item: SearchItem): boolean {
  return item.kind !== "download";
}

async function switchToTab(item: TabItem): Promise<void> {
  await chrome.tabs.update(item.tabId, { active: true });
  await chrome.windows.update(item.windowId, { focused: true });
}

async function reopenClosedTab(item: ClosedTabItem): Promise<void> {
  if (item.sessionId) {
    try {
      await chrome.sessions.restore(item.sessionId);
      return;
    } catch (error) {
      // Edge may refuse to restore a single tab from a closed window; fall back to its URL.
      if (!item.url) throw error;
    }
  }
  await chrome.tabs.create({ url: item.url });
}

async function openFavorite(item: FavoriteItem, inCurrentTab: boolean): Promise<void> {
  if (inCurrentTab) {
    const [current] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (current?.id !== undefined) {
      await chrome.tabs.update(current.id, { url: item.url });
      return;
    }
  }
  await chrome.tabs.create({ url: item.url });
}

async function currentTab(): Promise<chrome.tabs.Tab | undefined> {
  const [current] = await chrome.tabs.query({ active: true, currentWindow: true });
  return current;
}

/** Opens a URL in a background tab right after the current one (docs/design.md §3.4). */
async function openNextTo(current: chrome.tabs.Tab | undefined, url: string) {
  await chrome.tabs.create({
    url,
    active: false,
    ...(current ? { windowId: current.windowId, index: current.index + 1 } : {}),
  });
}

/**
 * Ctrl+click: like the main action, but a favorite or a closed tab opens right after
 * the current tab, in the background (docs/design.md §3.4). A closed tab is opened by
 * its URL, not restored: sessions.restore always shows the tab it restores, which made
 * the view flash to it and back.
 */
export async function activateNextToCurrent(item: SearchItem): Promise<boolean> {
  switch (item.kind) {
    case "closedTab":
      // Without a URL there is nothing to open: restore it the usual way.
      if (item.url) await openNextTo(await currentTab(), item.url);
      else await reopenClosedTab(item);
      return true;
    case "favorite":
      await openNextTo(await currentTab(), item.url);
      return true;
    default:
      return activate(item);
  }
}

/**
 * The main action (Enter or click). Resolves to true when something happened, so the
 * caller can react; false for items with no action (downloads).
 */
export async function activate(item: SearchItem): Promise<boolean> {
  switch (item.kind) {
    case "tab":
      await switchToTab(item);
      return true;
    case "closedTab":
      await reopenClosedTab(item);
      return true;
    case "favorite":
      await openFavorite(item, false);
      return true;
    case "download":
      return false;
  }
}

/** The secondary action (Ctrl+Enter): open a favorite in the current tab. */
export async function activateSecondary(item: SearchItem): Promise<boolean> {
  if (item.kind !== "favorite") return false;
  await openFavorite(item, true);
  return true;
}

export async function closeTab(item: TabItem): Promise<void> {
  await chrome.tabs.remove(item.tabId);
}

/**
 * Closes the duplicate tabs (docs/design.md §3.5, step 3) and returns how many closed.
 * All in one call, which Edge does at once. If that fails (a tab was closed in the
 * meantime), the tabs are closed separately, all at the same time, and those already
 * gone are skipped. Throws only when not one tab could be closed.
 *
 * Edge closes the tabs listed before a missing one and stops there (checked in Edge,
 * 2026-12-21), so after a failure some are closed and some aren't. The count is
 * therefore of the tabs that are gone afterwards, not of the calls that worked.
 */
export async function closeTabs(tabIds: number[]): Promise<number> {
  if (tabIds.length === 0) return 0;
  try {
    await chrome.tabs.remove(tabIds);
    return tabIds.length;
  } catch (error) {
    await Promise.allSettled(tabIds.map((id) => chrome.tabs.remove(id)));
    const open = new Set((await chrome.tabs.query({})).map((tab) => tab.id));
    const closed = tabIds.filter((id) => !open.has(id)).length;
    if (closed === 0) throw error;
    return closed;
  }
}

/** Deletes the favorite from Edge (docs/design.md §3.4). Never a folder: items are favorites only. */
export async function removeFavorite(item: FavoriteItem): Promise<void> {
  await chrome.bookmarks.remove(item.bookmarkId);
}
