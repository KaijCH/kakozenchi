import { describe, expect, it } from "vitest";
import { fileStem, search, SearchIndex } from "../src/core/search";
import { DEFAULT_SETTINGS } from "../src/settings/defaults";
import type { SearchSettings } from "../src/settings/schema";
import { closedTab, download, favorite, tab } from "./helpers";

const S = DEFAULT_SETTINGS.search;
const titles = (results: ReturnType<typeof search>) => results.map((r) => r.item.title);

describe("search", () => {
  it("returns nothing for an empty or blank query", () => {
    expect(search([tab("anything")], "", S)).toEqual([]);
    expect(search([tab("anything")], "   ", S)).toEqual([]);
  });

  it("matches all four sources", () => {
    const items = [
      tab("abc tab"),
      closedTab("abc closed"),
      download("abc.pdf"),
      favorite("abc fav"),
    ];
    expect(search(items, "abc", S)).toHaveLength(4);
  });

  it("matches only titles by default, not URLs", () => {
    const item = tab("Inbox", { url: "https://mail.example.com/abc" });
    expect(search([item], "abc", S)).toEqual([]);
  });

  it("matches URLs when the setting adds them, without highlighting", () => {
    const s: SearchSettings = { ...S, tabFields: ["title", "url"] };
    const item = tab("Inbox", { url: "https://mail.example.com/abc" });
    const [result] = search([item], "abc", s);
    expect(result?.item).toBe(item);
    expect(result?.ranges).toEqual([]);
  });

  it("never matches favorites by folder (folders are not items at all)", () => {
    // Favorites carry only their own title; folder names are not part of the item.
    expect(search([favorite("Spec v2")], "work", S)).toEqual([]);
  });

  it("docs/design.md §3.3 ranking: by source, then exact matches first, then newest first", () => {
    const items = [
      closedTab("ABC-123 closed long ago", { time: 50 }),
      favorite("ABC 123 design spec", { time: 1_000 }),
      download("abc_123_report_final.pdf", { time: 5_000 }),
      tab("Planning the abc.123 rollout", { time: 9_000 }),
      download("abc-123-old.msi", { time: 100 }),
      tab("ABC-123 release notes", { time: 10_000, active: true }),
      favorite("ABC-123 onboarding checklist", { time: 2_000 }),
      closedTab("abc.123 build #42", { time: 30_000 }),
      tab("abc.123 old tab", { time: 1 }),
      favorite("abc.123 newest favorite", { time: 20_000 }),
    ];
    expect(titles(search(items, "abc-123", S))).toEqual([
      // Open tabs
      "ABC-123 release notes",
      "Planning the abc.123 rollout",
      "abc.123 old tab",
      // Downloads: the exact match first, even though it is older
      "abc-123-old.msi",
      "abc_123_report_final.pdf",
      // Favorites
      "ABC-123 onboarding checklist",
      "abc.123 newest favorite",
      "ABC 123 design spec",
      // Closed tabs last, even the newest result of all
      "ABC-123 closed long ago",
      "abc.123 build #42",
    ]);
  });

  it("puts items without a time last within their group", () => {
    const items = [tab("abc none"), tab("abc old", { time: 1 }), tab("abc new", { time: 2 })];
    expect(titles(search(items, "abc", S))).toEqual(["abc new", "abc old", "abc none"]);
  });

  it("dims missing downloads by default and hides them when asked", () => {
    const gone = download("abc.zip", { exists: false });
    expect(search([gone], "abc", S)).toHaveLength(1);
    expect(search([gone], "abc", { ...S, showMissingDownloads: "hide" })).toEqual([]);
  });

  it("in exact mode, matches a file name with or without its extension", () => {
    const s: SearchSettings = { ...S, matchMode: "exact" };
    expect(search([download("Report.pdf")], "report", s)).toHaveLength(1);
    expect(search([download("Report.pdf")], "report.pdf", s)).toHaveLength(1);
    expect(search([download("Report final.pdf")], "report", s)).toEqual([]);
  });

  it("in word mode, finds and highlights whole-word matches after an overlapping non-boundary prefix", () => {
    const s: SearchSettings = { ...S, matchMode: "word" };
    const item = tab("Meeting 1/11/2026");
    const [result] = search([item], "11", s);
    expect(result?.item).toBe(item);
    expect(result?.ranges).toEqual([[10, 12]]);
  });

  it("finds and highlights Greek words ending in sigma, in capitals or not", () => {
    for (const [title, query, end] of [
      ["ΠΑΣΧΑ 2027", "ΠΑΣ", 3],
      ["ΟΔΟΣ.pdf", "ΟΔΟΣ", 4],
      ["1Σ report", "1Σ", 2],
      ["οδος αθηνων", "ΟΔΟΣ", 4],
      ["ΟΔΟΣ ΑΘΗΝΩΝ", "οδος", 4],
    ] as const) {
      expect(search([tab(title)], query, S)[0]?.ranges, `${query} in ${title}`).toEqual([[0, end]]);
    }
  });

  it("finds and highlights Korean letters typed separately", () => {
    for (const [title, query, end] of [
      ["ㄱㅏ test", "ㄱㅏ", 2],
      ["하ㄳ", "하ㄳ", 2],
      ["\uFFA1\uFFC2 x", "\uFFA1\uFFC2", 2],
    ] as const) {
      expect(search([tab(title)], query, S)[0]?.ranges, `${query} in ${title}`).toEqual([[0, end]]);
    }
  });
});

describe("SearchIndex", () => {
  it("matches search() across repeated queries, modes, URLs, and removals", () => {
    const items = [
      tab("ABC-123 release notes", { key: "tab:1", time: 10, url: "https://example.com/release" }),
      tab("Inbox", { key: "tab:2", time: 20, url: "https://mail.example.com/abc-123" }),
      download("Report.pdf", { key: "download:1", time: 30, exists: true }),
      download("Gone.pdf", { key: "download:2", time: 40, exists: false }),
      favorite("Cafe\u0301 menu", { key: "fav:1", time: 50 }),
    ];

    for (const settings of [
      S,
      { ...S, tabFields: ["title", "url"] as SearchSettings["tabFields"] },
      {
        ...S,
        matchMode: "word" as const,
        tabFields: ["title", "url"] as SearchSettings["tabFields"],
      },
      { ...S, matchMode: "exact" as const },
      { ...S, showMissingDownloads: "hide" as const },
    ]) {
      const index = new SearchIndex(items, settings);
      for (const query of ["abc", "abc-123", "release notes", "report", "gone", "caf\u00e9", "-"]) {
        expect(index.search(query)).toEqual(search(items, query, settings));
      }
    }

    const index = new SearchIndex(items, S);
    expect(titles(index.search("abc"))).toEqual(["ABC-123 release notes"]);
    index.remove("tab:1");
    expect(index.search("abc")).toEqual([]);
  });
});

describe("a separator typed on its own (docs/design.md §3.2)", () => {
  const items = [
    download("Report - Q3.pdf", { time: 1 }),
    download("Report-Q3.pdf", { time: 2 }),
    download("Report_Q3.pdf", { time: 3 }),
    download("Q3 Report.pdf", { time: 4 }),
    download("Report Q4.pdf", { time: 5 }),
  ];

  it("doesn't have to be in the title, but titles that have it come first", () => {
    expect(titles(search(items, "Report - Q3", S))).toEqual([
      "Report-Q3.pdf",
      "Report - Q3.pdf",
      "Q3 Report.pdf",
      "Report_Q3.pdf",
    ]);
  });

  it("works for every separator, but not for other signs", () => {
    for (const sign of ["_", ".", "/", "|", "'", "\u2013", "\u2014"]) {
      expect(search(items, `Report ${sign} Q3`, S)).toHaveLength(4);
    }
    for (const sign of ["&", "+"]) {
      expect(search(items, `Report ${sign} Q3`, S)).toEqual([]);
    }
  });

  it("works in whole-word mode too", () => {
    expect(search(items, "Report - Q3", { ...S, matchMode: "word" })).toHaveLength(4);
  });

  it("has to be in the title when nothing else is typed, or separators aren't ignored", () => {
    expect(titles(search(items, "-", S))).toEqual(["Report-Q3.pdf", "Report - Q3.pdf"]);
    const kept = { ...S, ignoreSeparators: false };
    expect(titles(search(items, "Report - Q3", kept))).toEqual([
      "Report-Q3.pdf",
      "Report - Q3.pdf",
    ]);
  });
});

describe("fileStem", () => {
  it("drops the last extension only", () => {
    expect(fileStem("a.tar.gz")).toBe("a.tar");
    expect(fileStem("README")).toBe("README");
    expect(fileStem(".gitignore")).toBe(".gitignore");
  });
});
