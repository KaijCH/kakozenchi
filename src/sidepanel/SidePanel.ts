// The side panel (docs/design.md §4.2, §5.3): the search view, kept up to date while
// the panel is open. It closes itself when Ctrl+Shift+X can't close it from the service
// worker. What touches Edge is passed in (PanelDeps), so tests can run the panel with
// fakes.
import { isClosePanel } from "../background/messages";
import type { DuplicateTab } from "../core/duplicates";
import type { Settings, SourceSettings } from "../settings/schema";
import type { LoadResult } from "../sources";
import type { Browser } from "../ui/browser";
import { SearchView } from "../ui/SearchView";
import { createSearchIcon } from "../ui/icons";
import { applyTheme } from "../ui/theme";

export interface PanelDeps {
  /** The browser the panel runs in, whose words it uses. */
  browser: Browser;
  loadSettings(): Promise<Settings>;
  watchSettings(listener: (settings: Settings) => void): void;
  loadAll(sources: SourceSettings): Promise<LoadResult>;
  /** Calls `onChange` when a source's items change; returns a function to stop. */
  watchSources(sources: SourceSettings, onChange: () => void): () => void;
  /** The open tabs, for the duplicate-tab buttons (§3.5). */
  loadDuplicateTabs(): Promise<DuplicateTab[]>;
  /** Calls `onChange` when the duplicate-tab counts may have changed (§5.4). */
  watchDuplicateTabs(onChange: () => void): () => void;
  /** The id of the Edge window this panel belongs to. */
  windowId(): Promise<number | undefined>;
  /** Messages from the service worker. */
  onMessage(listener: (message: unknown) => void): void;
  /** Closes the panel from inside (window.close()). */
  closeSelf(): void;
  now?: () => number;
}

export async function startPanel(root: HTMLElement, deps: PanelDeps): Promise<SearchView> {
  const input = root.querySelector<HTMLInputElement>("input.kz-search");
  if (input) {
    const { many } = deps.browser.saved;
    input.placeholder = `Search tabs, downloads and ${many}`;
    input.setAttribute("aria-label", `Search open tabs, closed tabs, downloads and ${many}`);
  }
  if (deps.browser.flavor === "chrome") {
    root.querySelector(".kz-search-icon")?.replaceChildren(createSearchIcon());
  }
  // Ask for the cursor first, so nothing typed while settings load (a few
  // milliseconds) is lost. Edge doesn't always grant it (§5.3).
  window.focus();
  input?.focus();

  // The window is needed before the first results: it decides which showing tab is the
  // "Current tab" (§5.1). Both lookups take a few milliseconds.
  const [initialSettings, windowId] = await Promise.all([
    deps.loadSettings(),
    deps.windowId().catch(() => undefined),
  ]);
  let settings = initialSettings;
  applyTheme(settings.ui.theme);

  const view = new SearchView(root, {
    browser: deps.browser,
    settings,
    load: () => deps.loadAll(settings.sources),
    ...(deps.now ? { now: deps.now } : {}),
    ...(windowId !== undefined ? { windowId } : {}),
    loadDuplicateTabs: deps.loadDuplicateTabs,
  });

  // Ctrl+Shift+X (§5.3): if sidePanel.close() fails, the service worker asks the panel
  // to close itself. Every window has its own panel; only this window's acts (a panel
  // that couldn't look up its window never does).
  deps.onMessage((message) => {
    if (isClosePanel(message) && message.windowId === windowId) deps.closeSelf();
  });

  // Live updates while the panel is open.
  const reload = () => void view.reload();
  let stopWatching = deps.watchSources(settings.sources, reload);
  // The duplicate-tab counts have listeners of their own, whatever the search sources
  // are (§5.4); they end with the panel's page. The view counts only when useful.
  deps.watchDuplicateTabs(() => view.tabsChanged());

  deps.watchSettings((next) => {
    const sourcesChanged = JSON.stringify(next.sources) !== JSON.stringify(settings.sources);
    settings = next;
    applyTheme(next.ui.theme);
    view.setSettings(next);
    if (sourcesChanged) {
      stopWatching();
      stopWatching = deps.watchSources(next.sources, reload);
      reload();
    }
  });

  await view.start();
  return view;
}
