// Closing duplicate tabs (docs/design.md §3.5): which tabs show the same page, and which
// copy of each page is kept. Pure logic: the tabs are read and closed elsewhere
// (sources/tabs.ts, ui/actions.ts), so every rule here is unit tested.

/** What the plan needs to know about an open tab. */
export interface DuplicateTab {
  id: number;
  windowId: number;
  /** The address shown, or undefined when Edge doesn't give one. */
  url: string | undefined;
  /** Set while a new page is loading: the address is about to change. */
  pendingUrl: string | undefined;
  active: boolean;
  pinned: boolean;
  audible: boolean;
  discarded: boolean;
  incognito: boolean;
  /** When the tab was last viewed, in ms since the Unix epoch. */
  lastAccessed: number | undefined;
}

/** "window": the tabs of the panel's own window. "all": the tabs of every window. */
export type DuplicateScope = "window" | "all";

export interface DuplicatePlan {
  /** The ids of the tabs to close. */
  close: number[];
}

/** The key that every New Tab page shares, whichever browser names it. */
const NEW_TAB = "newtab";

/**
 * The key that tells which tabs show the same page (§3.5, step 1), or undefined for a
 * tab that is left out: no address, or a page that isn't a web page or a New Tab page.
 */
export function duplicateKey(url: string | undefined): string | undefined {
  if (!url) return undefined;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return undefined;
  }
  if ((parsed.protocol === "edge:" || parsed.protocol === "chrome:") && parsed.host === NEW_TAB) {
    return NEW_TAB;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return undefined;
  // A fragment is part of the address only when a web app uses it as one (#/inbox, #!/a).
  if (!parsed.hash.startsWith("#/") && !parsed.hash.startsWith("#!")) parsed.hash = "";
  return parsed.href;
}

/**
 * Plans which tabs to close (§3.5, steps 1 and 2): within each group of tabs showing the
 * same page, the tabs are ranked and the first is kept. Protected tabs (the visible tab
 * of the panel's window, pinned tabs, tabs playing sound) are never closed.
 *
 * `panelWindowId` is the window the side panel belongs to. If it is unknown, the visible
 * tab of every window is protected instead, so nothing the user may be looking at goes,
 * and "window" finds nothing.
 */
export function planDuplicates(
  tabs: readonly DuplicateTab[],
  panelWindowId: number | undefined,
  scope: DuplicateScope,
): DuplicatePlan {
  if (scope === "window" && panelWindowId === undefined) return { close: [] };
  const groups = new Map<string, DuplicateTab[]>();
  for (const tab of tabs) {
    if (scope === "window" && tab.windowId !== panelWindowId) continue;
    if (tab.pendingUrl !== undefined) continue;
    const key = duplicateKey(tab.url);
    if (key === undefined) continue;
    // An InPrivate tab never matches a normal one.
    const groupKey = `${tab.incognito ? "private" : "normal"} ${key}`;
    const group = groups.get(groupKey);
    if (group) group.push(tab);
    else groups.set(groupKey, [tab]);
  }

  const isProtected = (tab: DuplicateTab) =>
    (tab.active && (panelWindowId === undefined || tab.windowId === panelWindowId)) ||
    tab.pinned ||
    tab.audible;

  const close: number[] = [];
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const [, ...others] = [...group].sort((a, b) => compareForKeeping(a, b, panelWindowId));
    for (const tab of others) if (!isProtected(tab)) close.push(tab.id);
  }
  return { close };
}

/**
 * Orders two tabs of the same page, the one to keep first (§3.5, step 2). The rules are
 * looked at in order; a later rule counts only when the earlier ones tie.
 */
function compareForKeeping(
  a: DuplicateTab,
  b: DuplicateTab,
  panelWindowId: number | undefined,
): number {
  const ranks = (tab: DuplicateTab): number[] => {
    const inPanelWindow = tab.windowId === panelWindowId;
    return [
      tab.active && inPanelWindow ? 1 : 0, // 1. what the user is looking at as they click
      tab.pinned ? 1 : 0, // 2. pinned on purpose
      tab.audible ? 1 : 0, // 3. playing sound
      tab.active && !inPanelWindow ? 1 : 0, // 4. on screen in another window
      inPanelWindow ? 1 : 0, // 5. in the panel's window
      tab.discarded ? 0 : 1, // 6. loaded, not asleep
      tab.lastAccessed ?? 0, // 7. viewed last
      tab.id, // 8. newest
    ];
  };
  const ra = ranks(a);
  const rb = ranks(b);
  for (let i = 0; i < ra.length; i++) {
    const difference = (rb[i] ?? 0) - (ra[i] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

/** "Close 2 duplicate tabs in this window", for a button. */
export function closeLabel(count: number, scope: DuplicateScope): string {
  const where = scope === "window" ? "in this window" : "in all windows";
  return `Close ${count} duplicate ${count === 1 ? "tab" : "tabs"} ${where}`;
}

/** "Closed 3 duplicate tabs", for the message after a click. */
export function closedMessage(count: number): string {
  return `Closed ${count} duplicate ${count === 1 ? "tab" : "tabs"}`;
}
