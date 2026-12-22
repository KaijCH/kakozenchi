import type { DuplicateTab } from "../core/duplicates";
import type { TabItem } from "../core/types";

/**
 * The tabs of every normal window, for closing duplicates (docs/design.md §3.5). Read
 * here rather than from the search results, so it works with open tabs turned off for
 * search, and gets what the plan needs (pinned, sound, asleep, InPrivate). Tabs of
 * installed apps and popup windows are left out: closing one would close the app.
 */
export async function loadDuplicateTabs(): Promise<DuplicateTab[]> {
  const tabs = await chrome.tabs.query({ windowType: "normal" });
  return tabs.flatMap((tab): DuplicateTab[] => {
    if (tab.id === undefined || tab.id === chrome.tabs.TAB_ID_NONE) return [];
    return [
      {
        id: tab.id,
        windowId: tab.windowId,
        url: tab.url,
        pendingUrl: tab.pendingUrl,
        active: tab.active,
        pinned: tab.pinned,
        audible: tab.audible ?? false,
        discarded: tab.discarded,
        incognito: tab.incognito,
        lastAccessed: tab.lastAccessed,
      },
    ];
  });
}

/** Every open tab in every window of this profile (docs/design.md §2). */
export async function loadTabs(): Promise<TabItem[]> {
  const tabs = await chrome.tabs.query({});
  return tabs.flatMap((tab): TabItem[] => {
    if (tab.id === undefined || tab.id === chrome.tabs.TAB_ID_NONE) return [];
    const url = tab.url ?? tab.pendingUrl ?? "";
    return [
      {
        key: `tab:${tab.id}`,
        kind: "tab",
        title: tab.title || url,
        time: tab.lastAccessed,
        tabId: tab.id,
        windowId: tab.windowId,
        url,
        active: tab.active,
      },
    ];
  });
}
