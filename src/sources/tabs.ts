import type { TabItem } from "../core/types";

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
