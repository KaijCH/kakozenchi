import type { SearchItem, SourceKind } from "../core/types";
import type { SourceSettings } from "../settings/schema";
import { loadClosedTabs } from "./closedTabs";
import { loadDownloads } from "./downloads";
import { loadFavorites } from "./favorites";
import { loadTabs } from "./tabs";

export { loadDuplicateTabs } from "./tabs";

export interface SourceError {
  source: SourceKind;
  message: string;
}

export interface LoadResult {
  items: SearchItem[];
  /** Sources that failed. The others still load: one failure doesn't hide everything. */
  errors: SourceError[];
}

const LOADERS: Array<[SourceKind, keyof SourceSettings, () => Promise<SearchItem[]>]> = [
  ["tab", "tabs", loadTabs],
  ["closedTab", "closedTabs", loadClosedTabs],
  ["download", "downloads", loadDownloads],
  ["favorite", "favorites", loadFavorites],
];

export async function loadAll(enabled: SourceSettings): Promise<LoadResult> {
  const active = LOADERS.filter(([, setting]) => enabled[setting]);
  const settled = await Promise.allSettled(active.map(([, , load]) => load()));
  const result: LoadResult = { items: [], errors: [] };
  settled.forEach((outcome, i) => {
    const source = active[i]?.[0];
    if (!source) return;
    if (outcome.status === "fulfilled") result.items.push(...outcome.value);
    else result.errors.push({ source, message: String(outcome.reason?.message ?? outcome.reason) });
  });
  return result;
}

/** An Edge event that can be listened to (tabs.onCreated and the like). */
interface ChromeEvent {
  addListener(listener: (...args: never[]) => void): void;
  removeListener(listener: (...args: never[]) => void): void;
}

/** The events that mean a source's items changed (docs/design.md §4.2). */
function eventsFor(source: keyof SourceSettings): ChromeEvent[] {
  switch (source) {
    case "tabs":
      // tabs.onUpdated is handled separately: it fires for every loading step.
      return [
        chrome.tabs.onCreated,
        chrome.tabs.onRemoved,
        chrome.tabs.onActivated,
        chrome.tabs.onAttached,
        chrome.tabs.onReplaced,
      ];
    case "closedTabs":
      return [chrome.sessions.onChanged];
    case "downloads":
      return [chrome.downloads.onCreated, chrome.downloads.onChanged, chrome.downloads.onErased];
    case "favorites":
      return [
        chrome.bookmarks.onCreated,
        chrome.bookmarks.onRemoved,
        chrome.bookmarks.onChanged,
        chrome.bookmarks.onMoved,
      ];
  }
}

/**
 * Calls `onChange` when the items of an enabled source change. A burst of events (a
 * window with 20 tabs closing) gives one call, `delay` ms after the last event.
 * Returns a function that stops listening.
 */
export function watchSources(
  enabled: SourceSettings,
  onChange: () => void,
  delay = 250,
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const changed = () => {
    clearTimeout(timer);
    timer = setTimeout(onChange, delay);
  };
  // A tab's title or address changing matters; its loading progress doesn't.
  const tabUpdated = (_id: number, info: chrome.tabs.OnUpdatedInfo) => {
    if (info.title !== undefined || info.url !== undefined) changed();
  };

  const events = LOADERS.filter(([, setting]) => enabled[setting]).flatMap(([, setting]) =>
    eventsFor(setting),
  );
  for (const event of events) event.addListener(changed);
  if (enabled.tabs) chrome.tabs.onUpdated.addListener(tabUpdated);

  return () => {
    clearTimeout(timer);
    for (const event of events) event.removeListener(changed);
    if (enabled.tabs) chrome.tabs.onUpdated.removeListener(tabUpdated);
  };
}

/**
 * Calls `onChange` when the duplicate-tab counts may have changed (docs/design.md §5.4,
 * "Counting"), whatever the search sources are: a tab opened, closed, moved to another
 * window or replaced, a switch of tab, a new address, and a change of pinned or sound,
 * which decide which tabs are protected. A burst of events gives one call, `delay` ms
 * after the last. Returns a function that stops listening.
 */
export function watchDuplicateTabs(onChange: () => void, delay = 250): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const changed = () => {
    clearTimeout(timer);
    timer = setTimeout(onChange, delay);
  };
  // Going to sleep (discarded) changes which copy is kept, never how many close.
  const tabUpdated = (_id: number, info: chrome.tabs.OnUpdatedInfo) => {
    if (info.url !== undefined || info.pinned !== undefined || info.audible !== undefined) {
      changed();
    }
  };
  const events: ChromeEvent[] = [
    chrome.tabs.onCreated,
    chrome.tabs.onRemoved,
    chrome.tabs.onActivated,
    chrome.tabs.onAttached,
    chrome.tabs.onReplaced,
  ];
  for (const event of events) event.addListener(changed);
  chrome.tabs.onUpdated.addListener(tabUpdated);
  return () => {
    clearTimeout(timer);
    for (const event of events) event.removeListener(changed);
    chrome.tabs.onUpdated.removeListener(tabUpdated);
  };
}
