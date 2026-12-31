// Renders results as rows of aligned columns with no lines (docs/design.md §5.1):
// Type icon | site or file icon | title (highlighted, at most two lines), with the time
// on a line below it | × (open tabs) or trash can (favorites). search.css places the cells.
import { fullTimestamp, timeLabel, type TimeFormat } from "../core/time";
import type { MatchResult, Range, SearchItem } from "../core/types";
import { isActionable } from "./actions";
import type { Browser, BrowserFlavor } from "./browser";
import { createIcon, createTypeIcon, type IconName } from "./icons";

export interface RenderOptions {
  browser: Browser;
  now: number;
  timeFormat: TimeFormat;
  locale: string | undefined;
  /** The window the list is shown in; see timeLabel. */
  windowId: number | undefined;
}

/** Favicons come from Edge's own favicon cache, so no website is contacted (docs/design.md §1). */
function faviconUrl(pageUrl: string): string {
  const url = new URL(chrome.runtime.getURL("/_favicon/"));
  url.searchParams.set("pageUrl", pageUrl);
  url.searchParams.set("size", "32"); // sharp when scaled to the row, and on high-DPI screens
  return url.toString();
}

/** Edge's icons for downloaded files, fetched once per download. */
const fileIconCache = new Map<number, Promise<string | undefined>>();

function fileIcon(downloadId: number): Promise<string | undefined> {
  let icon = fileIconCache.get(downloadId);
  if (!icon) {
    icon = chrome.downloads.getFileIcon(downloadId, { size: 32 }).catch(() => undefined);
    fileIconCache.set(downloadId, icon);
  }
  return icon;
}

function itemIcon(item: SearchItem, flavor: BrowserFlavor): HTMLElement {
  const box = document.createElement("span");
  box.className = "kz-icon";
  const fallback = createIcon(item.kind === "download" ? "document" : "globe", flavor);
  box.append(fallback);

  const img = document.createElement("img");
  img.alt = "";
  img.addEventListener("load", () => box.replaceChildren(img), { once: true });

  if (item.kind === "download") {
    void fileIcon(item.downloadId).then((src) => {
      if (src) img.src = src;
    });
  } else if (/^(https?|file|ftp):/i.test(item.url)) {
    img.src = faviconUrl(item.url);
  }
  return box;
}

function highlighted(text: string, ranges: Range[]): DocumentFragment {
  const fragment = document.createDocumentFragment();
  let at = 0;
  for (const [start, end] of ranges) {
    if (start > at) fragment.append(text.slice(at, start));
    const mark = document.createElement("mark");
    mark.textContent = text.slice(start, end);
    fragment.append(mark);
    at = end;
  }
  if (at < text.length) fragment.append(text.slice(at));
  return fragment;
}

/** The whole title comes first: rows show at most two lines of it (search.css). */
function tooltip(item: SearchItem, options: RenderOptions): string {
  const lines: string[] = [item.title];
  if (item.time !== undefined) lines.push(fullTimestamp(item.time, options.locale));
  if (item.kind === "download") {
    if (item.path) lines.push(item.path);
    if (item.url) lines.push(`From: ${item.url}`);
    if (item.state === "interrupted") lines.push("The download failed.");
    else if (!item.exists) lines.push("The file has been deleted or moved.");
  } else if (item.url) {
    lines.push(item.url);
  }
  return lines.join("\n");
}

/** Things that are no longer there: a closed tab, a deleted or failed download. */
function isDimmed(item: SearchItem): boolean {
  if (item.kind === "closedTab") return true;
  return item.kind === "download" && (!item.exists || item.state === "interrupted");
}

export function rowId(index: number): string {
  return `kz-row-${index}`;
}

export function renderRow(
  result: MatchResult,
  index: number,
  selected: boolean,
  options: RenderOptions,
  /** A favorite waiting for Remove or Cancel (docs/design.md §3.4, §5.1). */
  confirming = false,
): HTMLElement {
  const { item } = result;
  const { flavor, saved } = options.browser;
  const row = document.createElement("div");
  row.id = rowId(index);
  row.className = "kz-row";
  row.dataset.index = String(index);
  row.setAttribute("role", "option");
  row.setAttribute("aria-selected", String(selected));
  if (selected) row.classList.add("is-selected");
  if (isActionable(item)) row.classList.add("is-actionable");
  // Closed tabs, missing files and failed downloads are greyed out alike (docs/design.md §3.3).
  if (isDimmed(item)) row.classList.add("is-dimmed");
  row.title = tooltip(item, options);

  const type = document.createElement("span");
  type.className = "kz-type";
  type.append(createTypeIcon(item.kind, options.browser));

  const title = document.createElement("span");
  title.className = "kz-title";
  title.append(highlighted(item.title, result.ranges));

  const time = document.createElement("span");
  time.className = "kz-time";
  time.textContent = timeLabel(
    item,
    options.now,
    options.timeFormat,
    options.locale,
    options.windowId,
  );

  row.append(type, itemIcon(item, flavor), title, time);
  if (item.kind === "tab") row.append(removeButton("Close tab", "dismiss", flavor));
  else if (item.kind === "favorite") {
    row.append(removeButton(`Remove from ${saved.many}`, "delete", flavor));
  }
  if (confirming) {
    row.classList.add("is-confirming");
    row.append(confirmBar(item.title, options.browser));
  }
  return row;
}

/**
 * Covers a greyed-out favorite row with Remove and Cancel (docs/design.md §5.1). Like the
 * row's own button, they are left out of Tab-key focus: the keys are the "open" key
 * (Remove) and the "clear" key (Cancel).
 */
function confirmBar(title: string, { saved }: Browser): HTMLElement {
  const bar = document.createElement("div");
  bar.className = "kz-confirm";
  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", `Remove "${title}" from ${saved.many}?`);
  const button = (label: string, className: string) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = className;
    b.tabIndex = -1;
    b.textContent = label;
    return b;
  };
  bar.append(button("Remove", "kz-confirm-remove"), button("Cancel", "kz-confirm-cancel"));
  return bar;
}

/**
 * The button at the end of a row, docs/design.md §5.1: a × on open-tab rows (closes the
 * tab), a trash can on favorite rows (asks, then removes the favorite), so the two can't be
 * confused. It shows on the hovered or selected row and is left out of
 * Tab-key focus, so the cursor stays in the search box; the keyboard ways are
 * `tab.close` and `favorite.remove`.
 */
function removeButton(label: string, icon: IconName, flavor: BrowserFlavor): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "kz-close";
  button.tabIndex = -1;
  button.title = label;
  button.setAttribute("aria-label", label);
  button.append(createIcon(icon, flavor));
  return button;
}
