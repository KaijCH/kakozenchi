// The side panel (docs/design.md §4.2, §5.3): the search view, kept up to date while
// the panel is open. For Ctrl+Shift+F it tells the service worker whether it was already
// open, so the shortcut can close it. What touches Edge is passed in (PanelDeps), so
// tests can run the panel with fakes.
import { isClosePanel, isTogglePanel, type TogglePanelReply } from "../background/messages";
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
  /** Messages from the service worker; `respond` answers the sender. */
  onMessage(listener: (message: unknown, respond: (reply: unknown) => void) => void): void;
  /** Closes the panel from inside (window.close()). */
  closeSelf(): void;
  /** When this panel's page started (performance.timeOrigin); tests pass their own. */
  startedAt?: number;
  now?: () => number;
}

export async function startPanel(root: HTMLElement, deps: PanelDeps): Promise<SearchView> {
  const startedAt = deps.startedAt ?? performance.timeOrigin;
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

  // Ctrl+Shift+F (§5.3): the service worker asks this window's panel whether it was
  // already open when the key was pressed. A panel started before the key press was
  // open, so the shortcut closes it; one started after was opened by that press. Every
  // window has its own panel; only this window's answers (a panel that couldn't look up
  // its window never does).
  const isMine = (id: number) => id === windowId;
  deps.onMessage((message, respond) => {
    if (isTogglePanel(message) && isMine(message.windowId)) {
      const reply: TogglePanelReply = { wasOpen: startedAt < message.pressedAt };
      respond(reply);
    } else if (isClosePanel(message) && isMine(message.windowId)) {
      deps.closeSelf();
    }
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
