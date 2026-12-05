import { describe, expect, it } from "vitest";
import {
  isWordCharAt,
  isWordCharBefore,
  normalize,
  normalizeWithMap,
} from "../src/core/normalize";

const IGNORE = { caseSensitive: false, ignoreSeparators: true };
const KEEP = { caseSensitive: false, ignoreSeparators: false };

describe("normalize", () => {
  it("lower-cases and removes separators", () => {
    expect(normalize("ABC-123", IGNORE)).toBe("abc123");
    expect(normalize("abc.123.pdf", IGNORE)).toBe("abc123pdf");
    expect(normalize("a_b c(d)[e]/f\\g+h,i'j\"k", IGNORE)).toBe("abcdefghijk");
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

  it("keeps letters from any script and combining marks", () => {
    expect(normalize("日本語-テスト", IGNORE)).toBe("日本語テスト");
    expect(normalize("Café", IGNORE)).toBe("café");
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
