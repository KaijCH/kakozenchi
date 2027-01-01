import { describe, expect, it } from "vitest";
import {
  compileTerms,
  findTerm,
  Haystack,
  isExactAsTypedHaystack,
  mergeRanges,
  parseQuery,
  type MatchOptions,
} from "../src/core/match";

const SUBSTRING: MatchOptions = {
  matchMode: "substring",
  caseSensitive: false,
  ignoreSeparators: true,
};
const WORD: MatchOptions = { ...SUBSTRING, matchMode: "word" };
const EXACT: MatchOptions = { ...SUBSTRING, matchMode: "exact" };

function matches(text: string, query: string, options = SUBSTRING): boolean {
  const hay = new Haystack(text, options);
  return compileTerms(query, options).every((t) => findTerm(hay, t, options) !== null);
}

function ranges(text: string, query: string, options = SUBSTRING) {
  const hay = new Haystack(text, options);
  return mergeRanges(compileTerms(query, options).flatMap((t) => findTerm(hay, t, options) ?? []));
}

describe("parseQuery", () => {
  it("splits on spaces and keeps quoted parts together", () => {
    expect(parseQuery("abc 123")).toEqual(["abc", "123"]);
    expect(parseQuery('  "hello report"  x ')).toEqual(["hello report", "x"]);
    expect(parseQuery('"unclosed quote')).toEqual(["unclosed quote"]);
    expect(parseQuery('"" ""')).toEqual([]);
    expect(parseQuery("")).toEqual([]);
  });
});

describe("docs/design.md §3.2 table: separators are ignored", () => {
  const texts = [
    "abc-123",
    "abc123",
    "abc.123.pdf",
    "ABC_123 notes",
    "abc-12-3",
    "abc-1234",
    "ab-c-x-123",
  ];
  const expected = [true, true, true, true, true, true, false];
  for (const query of ["abc-123", "abc123"]) {
    texts.forEach((text, i) => {
      it(`${query} vs ${text}`, () => expect(matches(text, query)).toBe(expected[i]));
    });
  }
  it("ABC 123 (two terms) also matches", () => expect(matches("abc.123", "ABC 123")).toBe(true));
});

describe("several terms", () => {
  it("requires every term, in any order", () => {
    expect(matches("123 then abc", "abc 123")).toBe(true);
    expect(matches("abc only", "abc 123")).toBe(false);
  });

  it("treats a quoted phrase as one term with spaces ignored", () => {
    expect(matches("hello report", '"hello report"')).toBe(true);
    expect(matches("hello-report", '"hello report"')).toBe(true);
    expect(matches("helloreport", '"hello report"')).toBe(true);
    expect(matches("report hello", '"hello report"')).toBe(false);
  });
});

describe("separator-only queries", () => {
  it("match literally", () => {
    expect(matches("a-b", "-")).toBe(true);
    expect(matches("ab", "-")).toBe(false);
    expect(ranges("a-b", "-")).toEqual([[1, 2]]);
  });
});

describe("which signs are separators (docs/design.md §3.2)", () => {
  it.each([
    ["report-q3", "Report/Q3.pdf"],
    ["report-q3", "Report | Q3"],
    ["report-q3", "Report \u2013 Q3"],
    ["report + q3", "Report + Q3"],
    ["whats new", "What's new"],
    ["what's new", "What\u2019s new"],
    ["tcp/ip", "TCP-IP basics"],
    ["c++", "C++ reference"],
    ["report q3", "Report+Q3.pdf"],
  ])("%s finds %s", (query, text) => expect(matches(text, query)).toBe(true));

  it.each([
    ["c++", "Cooking tips"],
    ["c#", "Cooking tips"],
    ["notepad++", "Notepad tips"],
    ["q&a", "QA"],
    ["report-q3", "Report+Q3.pdf"],
    ["report-q3", "Report + Q3"],
    ["report + q3", "Report Q3"],
  ])("%s doesn't find %s", (query, text) => expect(matches(text, query)).toBe(false));

  it("finds C++ as a whole word", () => {
    expect(matches("Learn C++ today", "c++", WORD)).toBe(true);
    expect(matches("Learn C today", "c++", WORD)).toBe(false);
  });
});

describe("match modes", () => {
  it("word mode needs word boundaries in the original text", () => {
    expect(matches("abc.123.pdf", "abc-123", WORD)).toBe(true);
    expect(matches("abc-1234", "abc-123", WORD)).toBe(false);
    expect(matches("xabc123", "abc-123", WORD)).toBe(false);
    expect(matches("the abc_123 file", "abc123", WORD)).toBe(true);
  });

  it("word mode still finds valid matches after a rejected overlapping candidate", () => {
    expect(ranges("a aa", "aa", WORD)).toEqual([[2, 4]]);
    expect(ranges("xab aba", "aba", WORD)).toEqual([[4, 7]]);
    expect(ranges("xa-a-a", "a-a", { ...WORD, ignoreSeparators: false })).toEqual([[3, 6]]);
    // Accepted matches still advance past the matched span so highlights stay non-overlapping.
    expect(ranges("a a a", "aa", WORD)).toEqual([[0, 3]]);
    expect(ranges("aa aa", "aa", WORD)).toEqual([
      [0, 2],
      [3, 5],
    ]);
    expect(matches("xaa a", "aa", WORD)).toBe(false);
  });

  it("exact mode compares the whole text, ignoring case and separators", () => {
    expect(matches("Hello", "hello", EXACT)).toBe(true);
    expect(matches("Hello World", "hello", EXACT)).toBe(false);
    expect(matches("hello-world", "hello world", EXACT)).toBe(true);
  });

  it("exact mode accepts a file name without its extension when a stem is given", () => {
    const hay = new Haystack("report.pdf", EXACT);
    const stem = new Haystack("report", EXACT);
    const [term] = compileTerms("report", EXACT);
    expect(term && findTerm(hay, term, EXACT, stem)).toEqual([[0, 6]]);
  });

  it("is case-sensitive when asked", () => {
    const cs = { ...SUBSTRING, caseSensitive: true };
    expect(matches("Hello", "hello", cs)).toBe(false);
    expect(matches("Hello", "Hello", cs)).toBe(true);
  });

  it("plain substring when separators are not ignored", () => {
    const plain = { ...SUBSTRING, ignoreSeparators: false };
    expect(matches("abc.123", "abc-123", plain)).toBe(false);
    expect(matches("abc-123", "abc-123", plain)).toBe(true);
  });
});

describe("highlight ranges", () => {
  it("cover the original text, separators included", () => {
    expect(ranges("abc.123.pdf", "abc-123")).toEqual([[0, 7]]);
  });

  it("include every occurrence and merge overlaps", () => {
    expect(ranges("ab ab", "ab")).toEqual([
      [0, 2],
      [3, 5],
    ]);
    expect(ranges("abcdef", "abc bcd")).toEqual([[0, 4]]);
  });

  it("map full-width text back correctly", () => {
    expect(ranges("xx ＡＢＣ", "abc")).toEqual([[3, 6]]);
  });

  it("matches and highlights across NFC/NFD and half-width voiced katakana", () => {
    expect(ranges("Cafe\u0301.pdf", "caf\u00e9")).toEqual([[0, 5]]);
    expect(ranges("Caf\u00e9.pdf", "cafe\u0301")).toEqual([[0, 4]]);
    expect(ranges("\uFF76\uFF9E\uFF97\uFF7D", "ガ")).toEqual([[0, 2]]);
    expect(ranges("ガラス", "\uFF76\uFF9E")).toEqual([[0, 1]]);
    expect(matches("Cafe\u0301.pdf", "caf\u00e9", WORD)).toBe(true);
  });
});

describe("isExactAsTypedHaystack", () => {
  const exact = (text: string, query: string) =>
    isExactAsTypedHaystack(new Haystack(text, SUBSTRING), compileTerms(query, SUBSTRING));
  it("is true only when every term appears as typed, ignoring case", () => {
    expect(exact("ABC-123 release notes", "abc-123")).toBe(true);
    expect(exact("abc123-backup.zip", "abc-123")).toBe(false);
    expect(exact("Notes for ABC", "abc notes")).toBe(true);
    expect(exact("Notes for ABC", "abc memo")).toBe(false);
  });
});

describe("mergeRanges", () => {
  it("sorts and merges touching ranges", () => {
    expect(
      mergeRanges([
        [5, 7],
        [0, 2],
        [2, 3],
        [6, 9],
      ]),
    ).toEqual([
      [0, 3],
      [5, 9],
    ]);
  });
});
