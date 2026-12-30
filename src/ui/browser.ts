// Everything in the UI that depends on the browser (docs/design.md §5.5). The browser is
// detected once, by public/browser-flavor.js. Pages pass a `Browser` on to what they show,
// so tests can choose one.

export type BrowserFlavor = "edge" | "chrome";

export interface Browser {
  flavor: BrowserFlavor;
  /** What the browser calls a saved page: Edge says "favorite", Chrome "bookmark". */
  saved: { one: string; many: string };
  /** The browser's own page for changing global shortcuts. */
  shortcutsPageUrl: string;
}

const BROWSERS: Record<BrowserFlavor, Browser> = {
  edge: {
    flavor: "edge",
    saved: { one: "favorite", many: "favorites" },
    shortcutsPageUrl: "edge://extensions/shortcuts",
  },
  chrome: {
    flavor: "chrome",
    saved: { one: "bookmark", many: "bookmarks" },
    shortcutsPageUrl: "chrome://extensions/shortcuts",
  },
};

export function browserFor(flavor: BrowserFlavor): Browser {
  return BROWSERS[flavor];
}

/** The browser this page runs in, as public/browser-flavor.js found it. */
export function currentBrowser(root = document.documentElement): Browser {
  return browserFor(root.dataset.browser === "edge" ? "edge" : "chrome");
}

/** "favorites" → "Favorites", for a word that starts a label. */
export function capitalized(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}
