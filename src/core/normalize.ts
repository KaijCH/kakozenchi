// Text normalization for matching (docs/design.md §3.2).
//
// Steps, applied one code point at a time:
//   1. Unicode NFKC, so full-width and half-width characters match.
//   2. Lower-case, unless the match is case-sensitive.
//   3. Remove separators (anything that is not a letter, digit or combining mark),
//      if separators are ignored.
// A map from each position in the normalized text back to the original text is kept,
// so matches can be highlighted in the original, separators included.

/** Anything that is not a letter, number or combining mark counts as a separator. */
const SEPARATOR = /[^\p{L}\p{N}\p{M}]/u;
const WORD_CHAR = /[\p{L}\p{N}\p{M}]/u;

export interface NormalizeOptions {
  caseSensitive: boolean;
  ignoreSeparators: boolean;
}

export interface Normalized {
  text: string;
  /** For each UTF-16 unit of `text`: where its source code point starts in the original. */
  starts: number[];
  /** For each UTF-16 unit of `text`: where its source code point ends in the original. */
  ends: number[];
}

export function normalizeWithMap(input: string, options: NormalizeOptions): Normalized {
  let text = "";
  const starts: number[] = [];
  const ends: number[] = [];
  let offset = 0;
  for (const codePoint of input) {
    const start = offset;
    offset += codePoint.length;
    let out = codePoint.normalize("NFKC");
    if (!options.caseSensitive) out = out.toLowerCase();
    for (const piece of out) {
      if (options.ignoreSeparators && SEPARATOR.test(piece)) continue;
      text += piece;
      for (let unit = 0; unit < piece.length; unit++) {
        starts.push(start);
        ends.push(offset);
      }
    }
  }
  return { text, starts, ends };
}

export function normalize(input: string, options: NormalizeOptions): string {
  return normalizeWithMap(input, options).text;
}

/** Whether the code point just before `offset` in `text` is a letter, digit or mark. */
export function isWordCharBefore(text: string, offset: number): boolean {
  if (offset <= 0) return false;
  const last = Array.from(text.slice(Math.max(0, offset - 2), offset)).pop();
  return last !== undefined && WORD_CHAR.test(last);
}

/** Whether the code point starting at `offset` in `text` is a letter, digit or mark. */
export function isWordCharAt(text: string, offset: number): boolean {
  if (offset >= text.length) return false;
  const codePoint = text.codePointAt(offset);
  return codePoint !== undefined && WORD_CHAR.test(String.fromCodePoint(codePoint));
}
