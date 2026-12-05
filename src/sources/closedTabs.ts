import type { ClosedTabItem } from "../core/types";

/**
 * Recently closed tabs, including the tabs inside recently closed windows. Edge returns
 * at most 25 entries (sessions.MAX_SESSION_RESULTS); a closed window is one entry.
 */
export async function loadClosedTabs(): Promise<ClosedTabItem[]> {
  const sessions = await chrome.sessions.getRecentlyClosed();
  const items: ClosedTabItem[] = [];
  sessions.forEach((session, sessionIndex) => {
    const time = session.lastModified * 1000; // seconds → ms
    const tabs = session.tab ? [session.tab] : (session.window?.tabs ?? []);
    tabs.forEach((tab, tabIndex) => {
      const url = tab.url ?? "";
      items.push({
        key: `closed:${tab.sessionId ?? `${sessionIndex}.${tabIndex}`}`,
        kind: "closedTab",
        title: tab.title || url,
        time,
        sessionId: tab.sessionId,
        url,
        fromClosedWindow: !session.tab,
      });
    });
  });
  return items;
}
