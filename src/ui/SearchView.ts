// The search UI shown in the side panel (docs/design.md §4, §5.3). The page it is
// mounted in supplies the sources (`load`) and settings; everything else lives here.
import type { DuplicateTab } from "../core/duplicates";
import { comboFromEvent, resolveKeymap, type ActionName } from "../core/keymap";
import { SearchIndex } from "../core/search";
import type { FavoriteItem, MatchResult, SearchItem } from "../core/types";
import type { SearchSettings, Settings } from "../settings/schema";
import type { LoadResult, SourceError } from "../sources";
import {
  activate,
  activateNextToCurrent,
  activateSecondary,
  closeTab,
  closeTabs,
  removeFavorite,
} from "./actions";
import type { Browser } from "./browser";
import { DuplicateButtons } from "./DuplicateButtons";
import { renderRow, rowId, type RenderOptions } from "./ResultList";

export interface SearchViewOptions {
  /** The browser the view runs in, whose words it uses. */
  browser: Browser;
  settings: Settings;
  /** Reads the sources. Called again by reload(), e.g. after something changed. */
  load(): Promise<LoadResult>;
  /** Called after an action succeeds (switching tabs, opening a page). */
  afterAction?(): void;
  now?: () => number;
  /** The Edge window this view is in, to tell its own current tab from other windows'. */
  windowId?: number;
  /**
   * Reads the open tabs for the duplicate-tab buttons (docs/design.md §5.4). They are
   * there only when this is given and the page has a `.kz-dupes` block.
   */
  loadDuplicateTabs?(): Promise<DuplicateTab[]>;
}

function sourceName(source: SourceError["source"], { saved }: Browser): string {
  switch (source) {
    case "tab":
      return "open tabs";
    case "closedTab":
      return "recently closed tabs";
    case "download":
      return "downloads";
    case "favorite":
      return saved.many;
  }
}

export class SearchView {
  private readonly input: HTMLInputElement;
  private readonly list: HTMLElement;
  private readonly status: HTMLElement;
  private readonly duplicates: DuplicateButtons | undefined;
  private settings: Settings;
  private keymap: Map<string, ActionName[]>;

  private items: SearchItem[] = [];
  private index: SearchIndex;
  private loaded = false;
  private loadErrors: SourceError[] = [];
  private results: MatchResult[] = [];
  private shown = 0;
  private selected = -1;
  private message = "";
  /** The favorite whose row asks "Remove or Cancel?" (docs/design.md §3.4), by item key. */
  private confirming: string | undefined;
  /**
   * Counts the reads started by reload(), so only the newest one is shown (docs/design.md
   * §4.2). A single number that is overwritten, never a list. It can't run out: at the
   * fastest, one read every 250 ms, it would take millions of years to reach 2^53.
   */
  private reloads = 0;

  constructor(
    root: HTMLElement,
    private readonly options: SearchViewOptions,
  ) {
    this.input = query(root, "input.kz-search");
    this.list = query(root, ".kz-list");
    this.status = query(root, ".kz-status");
    this.settings = options.settings;
    this.index = new SearchIndex(this.items, options.settings.search);
    this.keymap = resolveKeymap(options.settings.keymap);
    const block = root.querySelector<HTMLElement>(".kz-dupes");
    const loadDuplicateTabs = options.loadDuplicateTabs;
    this.duplicates =
      block && loadDuplicateTabs
        ? new DuplicateButtons(block, {
            load: loadDuplicateTabs,
            close: closeTabs,
            windowId: options.windowId,
            focusSearch: () => this.input.focus(),
          })
        : undefined;

    this.input.addEventListener("input", () => this.update());
    root.addEventListener("keydown", (event) => this.onKeyDown(event));
    this.list.addEventListener("mousemove", (event) => this.onMouseMove(event));
    this.list.addEventListener("click", (event) => this.onClick(event));
  }

  async start(): Promise<void> {
    this.input.focus();
    this.render();
    await this.reload();
  }

  /**
   * Reads the sources again and repeats the current search, keeping the query, the
   * selected row (if it is still there) and how many rows are shown. Used for live
   * updates, so a change in the browser doesn't lose your place.
   *
   * Reads can overlap and finish out of order. A read that finishes after a newer one
   * started is dropped, so an older picture of the browser (a favorite just removed,
   * or the sources before a settings change) never replaces a newer one.
   */
  async reload(): Promise<void> {
    const read = ++this.reloads;
    const result = await this.options.load();
    if (read !== this.reloads) return; // a newer read has started; its result will be shown
    const first = !this.loaded;
    this.items = result.items;
    this.index = new SearchIndex(this.items, this.settings.search);
    this.loadErrors = result.errors;
    this.loaded = true;
    this.update(!first);
  }

  /** Uses new settings straight away (keys, matching, time format), keeping the query. */
  setSettings(settings: Settings): void {
    const prevSearch = this.settings.search;
    this.settings = settings;
    this.keymap = resolveKeymap(settings.keymap);
    if (indexSettingsChanged(prevSearch, settings.search)) {
      this.index = new SearchIndex(this.items, settings.search);
    }
    if (this.loaded) this.update();
  }

  /** The open tabs changed: the duplicate-tab buttons count again (docs/design.md §5.4). */
  tabsChanged(): void {
    this.duplicates?.tabsChanged();
  }

  /** Empties the search box and the results. */
  clear(): void {
    this.input.value = "";
    this.update();
  }

  // ---- searching ------------------------------------------------------------------

  /** Searches again. With `keepPlace`, keeps the selected row and the rows shown. */
  private update(keepPlace = false): void {
    const selectedKey = keepPlace ? this.results[this.selected]?.item.key : undefined;
    const maxResults = this.settings.search.maxResults;
    const wanted = keepPlace ? Math.max(this.shown, maxResults) : maxResults;
    if (!keepPlace) this.message = "";
    this.results = this.loaded ? this.index.search(this.input.value) : [];
    this.shown = Math.min(this.results.length, wanted);
    const kept = this.results.findIndex((r) => r.item.key === selectedKey);
    this.selected = kept >= 0 && kept < this.shown ? kept : this.results.length > 0 ? 0 : -1;
    // A new search drops a pending removal; a live update keeps it while the row is shown.
    const stillShown = this.results
      .slice(0, this.shown)
      .some((r) => r.item.key === this.confirming);
    if (!keepPlace || !stillShown) this.confirming = undefined;
    this.render();
  }

  // ---- rendering ------------------------------------------------------------------

  private renderOptions(): RenderOptions {
    return {
      browser: this.options.browser,
      now: this.options.now?.() ?? Date.now(),
      timeFormat: this.settings.ui.timeFormat,
      locale: undefined, // the browser's language
      windowId: this.options.windowId,
    };
  }

  private render(): void {
    const options = this.renderOptions();
    const rows = this.results
      .slice(0, this.shown)
      .map((result, i) =>
        renderRow(result, i, i === this.selected, options, result.item.key === this.confirming),
      );
    const rest = this.results.length - this.shown;
    if (rest > 0) {
      const more = document.createElement("button");
      more.type = "button";
      more.className = "kz-more";
      more.textContent = `Show ${Math.min(rest, this.settings.search.maxResults)} more`;
      more.addEventListener("click", () => this.showMore());
      rows.push(more);
    }
    this.list.replaceChildren(...rows);
    this.list.hidden = rows.length === 0;

    const hasResults = this.results.length > 0;
    this.input.setAttribute("aria-expanded", String(hasResults));
    if (this.selected >= 0) this.input.setAttribute("aria-activedescendant", rowId(this.selected));
    else this.input.removeAttribute("aria-activedescendant");

    this.status.textContent = this.statusText();
    this.status.hidden = this.status.textContent === "";

    // The duplicate-tab buttons have their own block, outside the list (§5.4).
    this.duplicates?.setState(this.searchIsEmpty, this.settings.ui.showDuplicateButtons);
  }

  /** No search typed (spaces alone count as none, as for the hint). */
  private get searchIsEmpty(): boolean {
    return this.input.value.trim() === "";
  }

  private statusText(): string {
    if (this.message) return this.message;
    const { browser } = this.options;
    const errors = this.loadErrors
      .map((e) => `Couldn't read ${sourceName(e.source, browser)}: ${e.message}`)
      .join("\n");
    const query = this.input.value.trim();
    let text = "";
    if (!this.loaded) text = query ? "Loading…" : "";
    else if (!query) {
      text = `Type to search open tabs, closed tabs, downloads and ${browser.saved.many}.`;
    } else if (this.results.length === 0) text = "No matches.";
    return [text, errors].filter(Boolean).join("\n");
  }

  private showMore(): void {
    this.shown = Math.min(this.results.length, this.shown + this.settings.search.maxResults);
    this.render();
    this.input.focus();
  }

  private select(index: number, scroll = true): void {
    if (index === this.selected || index < 0 || index >= this.shown) return;
    const previous = this.list.querySelector<HTMLElement>(`#${rowId(this.selected)}`);
    previous?.classList.remove("is-selected");
    previous?.setAttribute("aria-selected", "false");
    this.selected = index;
    const row = this.list.querySelector<HTMLElement>(`#${rowId(index)}`);
    row?.classList.add("is-selected");
    row?.setAttribute("aria-selected", "true");
    this.input.setAttribute("aria-activedescendant", rowId(index));
    if (scroll) row?.scrollIntoView({ block: "nearest" });
  }

  // ---- input ----------------------------------------------------------------------

  private onKeyDown(event: KeyboardEvent): void {
    if (event.isComposing) return; // typing with an IME
    const combo = comboFromEvent(event);
    // Enter or Space on a focused button (Settings, Show more) presses that button.
    if (event.target instanceof HTMLButtonElement && (combo === "Enter" || combo === "Space")) {
      return;
    }
    const actions = combo ? this.keymap.get(combo) : undefined;
    if (!actions) return;
    if (this.confirming !== undefined) {
      // While a favorite asks for confirmation: the "open" key removes it, the "clear"
      // key cancels, and any other key action cancels and then runs as usual.
      if (actions.includes("result.activate")) {
        event.preventDefault();
        this.confirmRemoval();
        return;
      }
      this.cancelRemoval();
      if (actions.includes("query.clear")) {
        event.preventDefault();
        return;
      }
    }
    for (const action of actions) {
      if (this.run(action)) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
    }
  }

  /** Runs an action; returns false when it doesn't apply, so the key works normally. */
  private run(action: ActionName): boolean {
    const current = this.results[this.selected]?.item;
    switch (action) {
      case "selection.next":
        if (this.shown === 0) return false;
        this.select(Math.min(this.selected + 1, this.shown - 1));
        return true;
      case "selection.prev":
        if (this.shown === 0) return false;
        this.select(Math.max(this.selected - 1, 0));
        return true;
      case "selection.first":
        if (this.shown === 0) return false;
        this.select(0);
        return true;
      case "selection.last":
        if (this.shown === 0) return false;
        this.select(this.shown - 1);
        return true;
      case "result.activate":
        if (!current) return false;
        void this.perform(() => activate(current));
        return true;
      case "result.secondary":
        if (current?.kind !== "favorite") return false;
        void this.perform(() => activateSecondary(current));
        return true;
      case "tab.close":
        if (current?.kind !== "tab") return false;
        this.removeItem(current);
        return true;
      case "favorite.remove":
        if (current?.kind !== "favorite") return false;
        this.askToRemove(current);
        return true;
      case "query.focus":
        if (document.activeElement === this.input) return false;
        this.input.focus();
        return true;
      case "query.clear":
        // With an empty query, Escape does nothing: it never closes the side panel.
        if (this.input.value === "") return false;
        this.clear();
        return true;
      case "duplicates.closeInWindow":
      case "duplicates.closeInAll":
        // Only with an empty search, when the buttons and their message are shown (§5.4).
        // They work with the buttons turned off too: the user gave them a key.
        if (!this.duplicates || !this.searchIsEmpty) return false;
        void this.duplicates.run(action === "duplicates.closeInWindow" ? "window" : "all");
        return true;
    }
  }

  private onMouseMove(event: MouseEvent): void {
    const index = rowIndex(event.target);
    if (index !== undefined) this.select(index, false);
  }

  private onClick(event: MouseEvent): void {
    const index = rowIndex(event.target);
    const item = index !== undefined ? this.results[index]?.item : undefined;
    if (index === undefined || !item) return;
    this.input.focus();
    const target = event.target instanceof Element ? event.target : null;
    if (this.confirming !== undefined) {
      if (item.key === this.confirming) {
        // On the asking row only its two buttons do something.
        if (target?.closest(".kz-confirm-remove")) this.confirmRemoval();
        else if (target?.closest(".kz-confirm-cancel")) this.cancelRemoval();
        return;
      }
      this.cancelRemoval(); // a click on another row cancels, then works as usual
    }
    this.select(index, false);
    if (target?.closest(".kz-close")) {
      // The row's button closes the tab without switching to it; on a favorite it asks first.
      if (item.kind === "favorite") this.askToRemove(item);
      else this.removeItem(item);
      return;
    }
    // Downloads are display-only: activate() does nothing for them (docs/design.md §3.4).
    // Ctrl+click (Cmd+click on macOS) opens next to the current tab instead.
    const nextToCurrent = event.ctrlKey || event.metaKey;
    void this.perform(() => (nextToCurrent ? activateNextToCurrent(item) : activate(item)));
  }

  // ---- actions --------------------------------------------------------------------

  private async perform(action: () => Promise<boolean>): Promise<void> {
    try {
      if (await action()) this.options.afterAction?.();
    } catch (error) {
      this.showMessage(`That didn't work: ${errorMessage(error)}`);
    }
  }

  /**
   * Greys out the favorite's row and covers it with Remove and Cancel (docs/design.md §3.4):
   * a removed favorite can't be brought back from the panel, so it is never removed at once.
   */
  private askToRemove(item: FavoriteItem): void {
    this.confirming = item.key;
    this.render();
  }

  private confirmRemoval(): void {
    const item = this.items.find((i) => i.key === this.confirming);
    this.confirming = undefined;
    this.render(); // the row is back to normal at once, also if removing it fails
    if (item) this.removeItem(item);
  }

  private cancelRemoval(): void {
    this.confirming = undefined;
    this.render();
  }

  /** Closes an open tab, or removes a favorite once confirmed (docs/design.md §3.4). */
  private removeItem(item: SearchItem): void {
    if (item.kind === "tab") {
      void this.removeRow(item, () => closeTab(item), "Couldn't close the tab");
    } else if (item.kind === "favorite") {
      const failure = `Couldn't remove the ${this.options.browser.saved.one}`;
      void this.removeRow(item, () => removeFavorite(item), failure);
    }
  }

  /** Runs the removal, then drops the row at once, keeping the selection in place. */
  private async removeRow(
    item: SearchItem,
    remove: () => Promise<void>,
    failure: string,
  ): Promise<void> {
    try {
      await remove();
    } catch (error) {
      this.showMessage(`${failure}: ${errorMessage(error)}`);
      return;
    }
    const keep = this.selected;
    this.items = this.items.filter((i) => i !== item);
    this.index.remove(item.key);
    this.update();
    if (this.shown > 0) this.select(Math.min(keep, this.shown - 1));
  }

  private showMessage(message: string): void {
    this.message = message;
    this.status.textContent = message;
    this.status.hidden = false;
  }

  /** Whether the search box has text (for tests and the panel). */
  get query(): string {
    return this.input.value;
  }
}

function query<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`SearchView: missing ${selector}`);
  return element;
}

function rowIndex(target: EventTarget | null): number | undefined {
  const row = target instanceof Element ? target.closest<HTMLElement>(".kz-row") : null;
  const index = row?.dataset.index;
  return index !== undefined ? Number(index) : undefined;
}

function indexSettingsChanged(a: SearchSettings, b: SearchSettings): boolean {
  return (
    a.matchMode !== b.matchMode ||
    a.caseSensitive !== b.caseSensitive ||
    a.ignoreSeparators !== b.ignoreSeparators ||
    a.showMissingDownloads !== b.showMissingDownloads ||
    a.tabFields.join(",") !== b.tabFields.join(",") ||
    a.downloadFields.join(",") !== b.downloadFields.join(",") ||
    a.favoriteFields.join(",") !== b.favoriteFields.join(",")
  );
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
