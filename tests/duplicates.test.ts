import { describe, expect, it } from "vitest";
import {
  closedMessage,
  closeLabel,
  duplicateKey,
  planDuplicates,
  type DuplicateTab,
} from "../src/core/duplicates";

let nextId = 0;

/** A background tab in window 1 (the panel's window in these tests). */
function t(url: string, extra: Partial<DuplicateTab> = {}): DuplicateTab {
  return {
    id: ++nextId,
    windowId: 1,
    url,
    pendingUrl: undefined,
    active: false,
    pinned: false,
    audible: false,
    discarded: false,
    incognito: false,
    lastAccessed: undefined,
    ...extra,
  };
}

const PANEL = 1;
const closes = (tabs: DuplicateTab[], scope: "window" | "all" = "all", panel = PANEL) =>
  planDuplicates(tabs, panel, scope).close.sort((a, b) => a - b);

describe("duplicateKey (docs/design.md §3.5, step 1)", () => {
  it("drops an in-page fragment", () => {
    expect(duplicateKey("https://site.com/doc#part2")).toBe(duplicateKey("https://site.com/doc"));
    expect(duplicateKey("https://site.com/doc#")).toBe("https://site.com/doc");
    expect(duplicateKey("https://site.com/doc#:~:text=hello")).toBe("https://site.com/doc");
  });

  it("keeps a fragment that a web app uses as its address", () => {
    expect(duplicateKey("https://app.com/#/inbox")).not.toBe(
      duplicateKey("https://app.com/#/settings"),
    );
    expect(duplicateKey("https://app.com/#!/a")).toBe("https://app.com/#!/a");
  });

  it("keeps the query string: tracking parameters still make two pages", () => {
    expect(duplicateKey("https://site.com/?utm_source=x")).not.toBe(
      duplicateKey("https://site.com/"),
    );
  });

  it("treats the bare site and its root path as the same page", () => {
    expect(duplicateKey("https://site.com")).toBe(duplicateKey("https://site.com/"));
  });

  it("gives every New Tab page the same key", () => {
    expect(duplicateKey("edge://newtab/")).toBe("newtab");
    expect(duplicateKey("chrome://newtab/")).toBe("newtab");
    expect(duplicateKey("edge://newtab")).toBe("newtab");
  });

  it("leaves out other pages that aren't web pages, and missing or broken addresses", () => {
    for (const url of [
      "edge://settings/",
      "about:blank",
      "file:///C:/a.pdf",
      "chrome-extension://abc/page.html",
      "",
      undefined,
      "not a url",
    ]) {
      expect(duplicateKey(url)).toBeUndefined();
    }
  });
});

describe("planDuplicates (docs/design.md §3.5, step 2)", () => {
  it("closes nothing when every page is open once", () => {
    expect(closes([t("https://a.com"), t("https://b.com")])).toEqual([]);
  });

  it("keeps the copy viewed last", () => {
    const old = t("https://a.com", { lastAccessed: 100 });
    const recent = t("https://a.com", { lastAccessed: 200 });
    expect(closes([recent, old])).toEqual([old.id]);
  });

  it("counts a tab without lastAccessed as oldest, then keeps the highest id", () => {
    const none = t("https://a.com");
    const some = t("https://a.com", { lastAccessed: 1 });
    expect(closes([none, some])).toEqual([none.id]);
    const first = t("https://b.com", { lastAccessed: 5 });
    const second = t("https://b.com", { lastAccessed: 5 });
    expect(closes([second, first])).toEqual([first.id]);
  });

  it("prefers a loaded copy to a sleeping one, even one viewed later", () => {
    const loaded = t("https://a.com", { lastAccessed: 100 });
    const asleep = t("https://a.com", { lastAccessed: 200, discarded: true });
    expect(closes([loaded, asleep])).toEqual([asleep.id]);
  });

  it("never closes the visible tab of the panel's window, a pinned tab or one playing sound", () => {
    const visible = t("https://a.com", { active: true });
    const pinned = t("https://a.com", { pinned: true, lastAccessed: 999 });
    const playing = t("https://a.com", { audible: true, lastAccessed: 999 });
    const plain = t("https://a.com", { lastAccessed: 999 });
    // All three protected tabs stay; only the plain copy goes.
    expect(closes([plain, playing, pinned, visible])).toEqual([plain.id]);
  });

  it("keeps two pinned copies of a page", () => {
    expect(
      closes([t("https://a.com", { pinned: true }), t("https://a.com", { pinned: true })]),
    ).toEqual([]);
  });

  it("matches New Tab pages, but keeps the one being looked at", () => {
    const here = t("edge://newtab/", { active: true });
    const other = t("edge://newtab/");
    expect(closes([here, other])).toEqual([other.id]);
  });

  it("never matches an InPrivate tab with a normal one", () => {
    expect(closes([t("https://a.com"), t("https://a.com", { incognito: true })])).toEqual([]);
    const a = t("https://a.com", { incognito: true, lastAccessed: 1 });
    const b = t("https://a.com", { incognito: true, lastAccessed: 2 });
    expect(closes([a, b])).toEqual([a.id]);
  });

  it("leaves out tabs whose address is about to change", () => {
    expect(
      closes([t("https://a.com"), t("https://a.com", { pendingUrl: "https://b.com" })]),
    ).toEqual([]);
  });

  describe("scopes", () => {
    it("'window' looks only at the panel's window", () => {
      const here = t("https://a.com");
      const there = t("https://a.com", { windowId: 2 });
      expect(closes([here, there], "window")).toEqual([]);
      expect(closes([here, there], "all")).toHaveLength(1);
    });

    it("'window' finds nothing when the panel's window is unknown", () => {
      expect(
        planDuplicates([t("https://a.com"), t("https://a.com")], undefined, "window").close,
      ).toEqual([]);
    });

    it("with an unknown panel window, 'all' protects the visible tab of every window", () => {
      const visibleA = t("https://a.com", { active: true });
      const visibleB = t("https://a.com", { active: true, windowId: 2 });
      const background = t("https://a.com", { lastAccessed: 999 });
      expect(planDuplicates([visibleA, visibleB, background], undefined, "all").close).toEqual([
        background.id,
      ]);
    });
  });

  describe("across windows", () => {
    it("closes a visible tab of another window when the panel's visible tab has the page", () => {
      // Window 2's only tab: closing it closes window 2 (decided 2026-12-21).
      const panelVisible = t("https://a.com", { active: true });
      const otherWindowOnly = t("https://a.com", { active: true, windowId: 2, lastAccessed: 999 });
      expect(closes([otherWindowOnly, panelVisible])).toEqual([otherWindowOnly.id]);
    });

    it("prefers a copy on screen in another window to a background one in the panel's window", () => {
      const background = t("https://a.com", { lastAccessed: 999 });
      const onScreen = t("https://a.com", { active: true, windowId: 2, lastAccessed: 1 });
      expect(closes([background, onScreen])).toEqual([background.id]);
    });

    it("among background copies, keeps the one in the panel's window", () => {
      const here = t("https://a.com", { lastAccessed: 1 });
      const there = t("https://a.com", { windowId: 2, lastAccessed: 999 });
      expect(closes([there, here])).toEqual([there.id]);
    });

    it("works through the example of the design (§3.5)", () => {
      // Window 1 (A) has the panel.
      const aWiki = t("https://wiki.com/page", { active: true });
      const aNews = t("https://news.com", { lastAccessed: 10 });
      const aDocs = t("https://docs.com", { lastAccessed: 9 });
      const bWiki = t("https://wiki.com/page#history", { windowId: 2, lastAccessed: 11 });
      const bNews = t("https://news.com", { windowId: 2, lastAccessed: 11.5 });
      const bMail = t("https://mail.com", { windowId: 2, active: true });
      const cWiki = t("https://wiki.com/page", { windowId: 3, active: true });
      const dDocs = t("https://docs.com", { windowId: 4, active: true });
      const all = [aWiki, aNews, aDocs, bWiki, bNews, bMail, cWiki, dDocs];
      expect(closes(all, "window")).toEqual([]);
      expect(closes(all, "all")).toEqual(
        [aDocs.id, bWiki.id, bNews.id, cWiki.id].sort((x, y) => x - y),
      );
    });
  });
});

describe("texts (docs/design.md §5.4)", () => {
  it("counts in the button labels, with the singular for one", () => {
    expect(closeLabel(2, "window")).toBe("Close 2 duplicate tabs in this window");
    expect(closeLabel(1, "all")).toBe("Close 1 duplicate tab in all windows");
  });

  it("says how many closed", () => {
    expect(closedMessage(3)).toBe("Closed 3 duplicate tabs");
    expect(closedMessage(1)).toBe("Closed 1 duplicate tab");
  });
});
