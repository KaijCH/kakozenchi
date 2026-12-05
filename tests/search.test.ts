import { describe, expect, it } from "vitest";
import { fileStem, search } from "../src/core/search";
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

  it("docs/design.md §3.3 ranking: exact matches first, then newest first", () => {
    const items = [
      favorite("ABC 123 design spec", { time: 1_000 }),
      download("abc_123_report_final.pdf", { time: 5_000 }),
      tab("Planning the abc.123 rollout", { time: 9_000 }),
      download("abc-123-old.msi", { time: 100 }),
      tab("ABC-123 release notes", { time: 10_000, active: true }),
      favorite("ABC-123 onboarding checklist", { time: 2_000 }),
      closedTab("abc.123 build #42", { time: 3_000 }),
    ];
    expect(titles(search(items, "abc-123", S))).toEqual([
      "ABC-123 release notes",
      "ABC-123 onboarding checklist",
      "abc-123-old.msi",
      "Planning the abc.123 rollout",
      "abc_123_report_final.pdf",
      "abc.123 build #42",
      "ABC 123 design spec",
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
});

describe("fileStem", () => {
  it("drops the last extension only", () => {
    expect(fileStem("a.tar.gz")).toBe("a.tar");
    expect(fileStem("README")).toBe("README");
    expect(fileStem(".gitignore")).toBe(".gitignore");
  });
});
