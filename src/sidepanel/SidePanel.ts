// The side panel (docs/design.md §4.2, §5.3): the search view, kept up to date while
// the panel is open, and cleared and refocused by Ctrl+Shift+F. What touches Edge is
// passed in (PanelDeps), so tests can run the panel with fakes.
import { isFocusSearch } from "../background/messages";
import type { Settings, SourceSettings } from "../settings/schema";
import type { LoadResult } from "../sources";
import { SearchView } from "../ui/SearchView";
import { applyTheme } from "../ui/theme";

export interface PanelDeps {
  loadSettings(): Promise<Settings>;
  watchSettings(listener: (settings: Settings) => void): void;
  loadAll(sources: SourceSettings): Promise<LoadResult>;
  /** Calls `onChange` when a source's items change; returns a function to stop. */
  watchSources(sources: SourceSettings, onChange: () => void): () => void;
  /** The id of the Edge window this panel belongs to. */
  windowId(): Promise<number | undefined>;
  onMessage(listener: (message: unknown) => void): void;
  now?: () => number;
}

export async function startPanel(root: HTMLElement, deps: PanelDeps): Promise<SearchView> {
  const input = root.querySelector<HTMLInputElement>("input.kz-search");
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
    settings,
    load: () => deps.loadAll(settings.sources),
    ...(deps.now ? { now: deps.now } : {}),
    ...(windowId !== undefined ? { windowId } : {}),
  });

  // Ctrl+Shift+F with the panel already open: the service worker asks this window's
  // panel to clear the search and take the cursor. Every window has its own panel; only
  // this window's reacts. Edge often keeps the cursor in the page anyway (§5.3).
  deps.onMessage((message) => {
    if (!isFocusSearch(message)) return;
    if (windowId !== undefined && message.windowId !== windowId) return;
    window.focus();
    view.refocus();
  });

  // Live updates while the panel is open.
  const reload = () => void view.reload();
  let stopWatching = deps.watchSources(settings.sources, reload);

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
