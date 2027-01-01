import { describe, expect, it } from "vitest";
import { isWordCharAt, isWordCharBefore, normalize, normalizeWithMap } from "../src/core/normalize";

const IGNORE = { caseSensitive: false, ignoreSeparators: true };
const KEEP = { caseSensitive: false, ignoreSeparators: false };

describe("normalize", () => {
  it("lower-cases and removes separators", () => {
    expect(normalize("ABC-123", IGNORE)).toBe("abc123");
    expect(normalize("abc.123.pdf", IGNORE)).toBe("abc123pdf");
    expect(normalize("a_b c.d-e/f|g'h", IGNORE)).toBe("abcdefgh");
  });

  it("removes curly apostrophes, long dashes and other kinds of spaces and hyphens", () => {
    expect(normalize("a\u2018b\u2019c\u2013d\u2014e", IGNORE)).toBe("abcde");
    // A no-break space, a full-width space, a hyphen and a no-break hyphen.
    expect(normalize("a\u00a0b\u3000c\u2010d\u2011e", IGNORE)).toBe("abcde");
  });

  it("keeps every other sign", () => {
    for (const text of [
      "a(b)[c]{d}",
      "a&b",
      "a+b",
      "c++",
      "a,b",
      "c#",
      "a:b;c",
      "a\\b",
      'a"b',
      "a*b=c",
      "a\u00b7b",
    ]) {
      expect(normalize(text, IGNORE)).toBe(text);
    }
  });

  it("keeps a + that stands alone", () => {
    expect(normalize("a + b", IGNORE)).toBe("a+b");
    expect(normalize("caf\u00e9 \uff0b b", IGNORE)).toBe("caf\u00e9+b");
  });

  it("keeps separators when asked", () => {
    expect(normalize("ABC-123", KEEP)).toBe("abc-123");
  });

  it("keeps case when case-sensitive", () => {
    expect(normalize("AbC", { caseSensitive: true, ignoreSeparators: true })).toBe("AbC");
  });

  it("applies NFKC so full-width and half-width characters match", () => {
    expect(normalize("ＡＢＣ－１２３", IGNORE)).toBe("abc123");
  });

  it("keeps letters from any script and non-composable combining marks", () => {
    expect(normalize("日本語-テスト", IGNORE)).toBe("日本語テスト");
    expect(normalize("X\u0301", IGNORE)).toBe("x\u0301");
  });

  it("matches canonical NFC/NFD sequences and voiced half-width katakana via NFKC", () => {
    expect(normalize("Cafe\u0301", IGNORE)).toBe("caf\u00e9");
    expect(normalize("Caf\u00e9", IGNORE)).toBe("caf\u00e9");
    expect(normalize("\uFF76\uFF9E", IGNORE)).toBe("ガ");
    expect(normalize("\uFF8A\uFF9F", IGNORE)).toBe("パ");
    expect(normalize("カ\u3099", IGNORE)).toBe("ガ");
    expect(normalize("\u1100\u1161", IGNORE)).toBe("가");

    const nfd = normalizeWithMap("Cafe\u0301", IGNORE);
    expect(nfd.text).toBe("caf\u00e9");
    expect(nfd.starts).toEqual([0, 1, 2, 3]);
    expect(nfd.ends).toEqual([1, 2, 3, 5]);

    const kana = normalizeWithMap("\uFF76\uFF9E\uFF97\uFF7D", IGNORE);
    expect(kana.text).toBe("ガラス");
    expect(kana.starts).toEqual([0, 2, 3]);
    expect(kana.ends).toEqual([2, 3, 4]);
  });

  it("treats every form of the Greek sigma as one letter, unless case-sensitive", () => {
    for (const word of ["ΟΔΟΣ", "οδος", "οδοσ"]) expect(normalize(word, IGNORE)).toBe("οδοσ");
    expect(normalize("οδος", { caseSensitive: true, ignoreSeparators: true })).toBe("οδος");
  });

  it("maps every normalized position back to the original text", () => {
    const n = normalizeWithMap("a.b-c", IGNORE);
    expect(n.text).toBe("abc");
    expect(n.starts).toEqual([0, 2, 4]);
    expect(n.ends).toEqual([1, 3, 5]);
  });

  it("maps characters outside the BMP (two UTF-16 units) correctly", () => {
    const n = normalizeWithMap("😀x", KEEP);
    expect(n.text).toBe("😀x");
    expect(n.starts).toEqual([0, 0, 2]);
    expect(n.ends).toEqual([2, 2, 3]);
  });

  it("fast map-free normalize() always matches normalizeWithMap().text", () => {
    const samples = [
      "ABC-123.pdf",
      "ＡＢＣ－１２３",
      "Cafe\u0301",
      "Caf\u00e9",
      "\uFF76\uFF9E\uFF97\uFF7D",
      "X\u0301",
      "\u1100\u1161",
      "ΑΘΗΝΑΣ",
      "ΟΔΟΣ.pdf",
      "οδος Σ 1Σ",
      "ㄱㅏ test",
      "하ㄳ",
      "\uFFA1\uFFC2 x",
      "😀x-y",
      "a_b c(d)[e]/f\\g+h,i'j\"k|l",
      "C++ + C# +",
      "caf\u00e9 + C++ \u2013 what\u2019s new",
    ];
    for (const options of [
      IGNORE,
      KEEP,
      { caseSensitive: true, ignoreSeparators: true },
      { caseSensitive: true, ignoreSeparators: false },
    ]) {
      for (const sample of samples) {
        expect(normalize(sample, options)).toBe(normalizeWithMap(sample, options).text);
      }
    }
  });
});

describe("word boundaries", () => {
  it("detects letters and digits around an offset", () => {
    expect(isWordCharBefore("abc", 0)).toBe(false);
    expect(isWordCharBefore("x-abc", 2)).toBe(false);
    expect(isWordCharBefore("xabc", 1)).toBe(true);
    expect(isWordCharAt("abc", 3)).toBe(false);
    expect(isWordCharAt("abc.pdf", 3)).toBe(false);
    expect(isWordCharAt("abc4", 3)).toBe(true);
  });
});
