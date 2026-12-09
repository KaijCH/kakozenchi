// The search UI shown in the side panel (docs/design.md §4, §5.3). The page it is
// mounted in supplies the sources (`load`) and settings; everything else lives here.
import { comboFromEvent, resolveKeymap, type ActionName } from "../core/keymap";
import { search } from "../core/search";
import type { MatchResult, SearchItem } from "../core/types";
import type { Settings } from "../settings/schema";
import type { LoadResult, SourceError } from "../sources";
import { activate, activateSecondary, closeTab, removeFavorite } from "./actions";
import { renderRow, rowId, type RenderOptions } from "./ResultList";

export interface SearchViewOptions {
  settings: Settings;
  /** Reads the sources. Called again by reload(), e.g. after something changed. */
  load(): Promise<LoadResult>;
  /** Called after an action succeeds (switching tabs, opening a page). */
  afterAction?(): void;
  now?: () => number;
  /** The Edge window this view is in, to tell its own current tab from other windows'. */
  windowId?: number;
}

const SOURCE_NAMES: Record<SourceError["source"], string> = {
  tab: "open tabs",
  closedTab: "recently closed tabs",
  download: "downloads",
  favorite: "favourites",
};

export class SearchView {
  private readonly input: HTMLInputElement;
  private readonly list: HTMLElement;
  private readonly status: HTMLElement;
  private settings: Settings;
  private keymap: Map<string, ActionName[]>;

  private items: SearchItem[] = [];
  private loaded = false;
  private loadErrors: SourceError[] = [];
  private results: MatchResult[] = [];
  private shown = 0;
  private selected = -1;
  private message = "";

  constructor(
    root: HTMLElement,
    private readonly options: SearchViewOptions,
  ) {
    this.input = query(root, "input.kz-search");
    this.list = query(root, ".kz-list");
    this.status = query(root, ".kz-status");
    this.settings = options.settings;
    this.keymap = resolveKeymap(options.settings.keymap);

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
   */
  async reload(): Promise<void> {
    const result = await this.options.load();
    const first = !this.loaded;
    this.items = result.items;
    this.loadErrors = result.errors;
    this.loaded = true;
    this.update(!first);
  }

  /** Uses new settings straight away (keys, matching, time format), keeping the query. */
  setSettings(settings: Settings): void {
    this.settings = settings;
    this.keymap = resolveKeymap(settings.keymap);
    if (this.loaded) this.update();
  }

  /** Empties the search box and the results. */
  clear(): void {
    this.input.value = "";
    this.update();
  }

  /**
   * What Ctrl+Shift+F does to an open panel (docs/design.md §5.3): clear the search and
   * ask for the cursor. This is the only path that clears on refocus: clicking into the
   * search box, `/` and other keys keep the text.
   */
  refocus(): void {
    if (this.input.value !== "") this.clear();
    this.input.focus();
  }

  // ---- searching ------------------------------------------------------------------

  /** Searches again. With `keepPlace`, keeps the selected row and the rows shown. */
  private update(keepPlace = false): void {
    const selectedKey = keepPlace ? this.results[this.selected]?.item.key : undefined;
    const maxResults = this.settings.search.maxResults;
    const wanted = keepPlace ? Math.max(this.shown, maxResults) : maxResults;
    if (!keepPlace) this.message = "";
    this.results = this.loaded ? search(this.items, this.input.value, this.settings.search) : [];
    this.shown = Math.min(this.results.length, wanted);
    const kept = this.results.findIndex((r) => r.item.key === selectedKey);
    this.selected = kept >= 0 && kept < this.shown ? kept : this.results.length > 0 ? 0 : -1;
    this.render();
  }

  // ---- rendering ------------------------------------------------------------------

  private renderOptions(): RenderOptions {
    return {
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
      .map((result, i) => renderRow(result, i, i === this.selected, options));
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
  }

  private statusText(): string {
    if (this.message) return this.message;
    const errors = this.loadErrors
      .map((e) => `Couldn't read ${SOURCE_NAMES[e.source]}: ${e.message}`)
      .join("\n");
    const query = this.input.value.trim();
    let text = "";
    if (!this.loaded) text = query ? "Loading…" : "";
    else if (!query) text = "Type to search open tabs, closed tabs, downloads and favourites.";
    else if (this.results.length === 0) text = "No matches.";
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
        this.removeItem(current);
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
    this.select(index, false);
    this.input.focus();
    if (event.target instanceof Element && event.target.closest(".kz-close")) {
      // The row's button closes the tab without switching to it, or removes the favorite.
      this.removeItem(item);
      return;
    }
    // Downloads are display-only: activate() does nothing for them (docs/design.md §3.4).
    void this.perform(() => activate(item));
  }

  // ---- actions --------------------------------------------------------------------

  private async perform(action: () => Promise<boolean>): Promise<void> {
    try {
      if (await action()) this.options.afterAction?.();
    } catch (error) {
      this.showMessage(`That didn't work: ${errorMessage(error)}`);
    }
  }

  /** What the row's button does: close an open tab, or remove a favorite (docs/design.md §3.4). */
  private removeItem(item: SearchItem): void {
    if (item.kind === "tab") {
      void this.removeRow(item, () => closeTab(item), "Couldn't close the tab");
    } else if (item.kind === "favorite") {
      void this.removeRow(item, () => removeFavorite(item), "Couldn't remove the favourite");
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

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
