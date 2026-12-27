// Text normalization for matching (docs/design.md §3.2).
//
// Steps, applied one grapheme cluster at a time:
//   1. Unicode NFKC, so full-width, half-width and NFC/NFD sequences match.
//   2. Lower-case, unless the match is case-sensitive. Greek "ς" becomes "σ": both are
//      the lower case of "Σ".
//   3. Remove separators (anything that is not a letter, digit or combining mark),
//      if separators are ignored.
// A map from each position in the normalized text back to the original text is kept,
// so matches can be highlighted in the original, separators included.

/** Anything that is not a letter, number or combining mark counts as a separator. */
const SEPARATOR = /[^\p{L}\p{N}\p{M}]/u;
const ASCII_SEPARATORS = /[^0-9A-Za-z]+/g;
const WORD_CHAR = /[\p{L}\p{N}\p{M}]/u;
const GRAPHEME_SEGMENTER = new Intl.Segmenter(undefined, { granularity: "grapheme" });

function isAscii(input: string): boolean {
  for (let i = 0; i < input.length; i++) {
    if (input.charCodeAt(i) > 0x7f) return false;
  }
  return true;
}

export interface NormalizeOptions {
  caseSensitive: boolean;
  ignoreSeparators: boolean;
}

export interface Normalized {
  text: string;
  /** For each UTF-16 unit of `text`: where its source cluster starts in the original. */
  starts: number[];
  /** For each UTF-16 unit of `text`: where its source cluster ends in the original. */
  ends: number[];
}

export function normalizeWithMap(input: string, options: NormalizeOptions): Normalized {
  let text = "";
  const starts: number[] = [];
  const ends: number[] = [];

  if (isAscii(input)) {
    const folded = options.caseSensitive ? input : input.toLowerCase();
    for (let i = 0; i < folded.length; i++) {
      const code = folded.charCodeAt(i);
      if (
        options.ignoreSeparators &&
        !((code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122))
      ) {
        continue;
      }
      text += folded[i];
      starts.push(i);
      ends.push(i + 1);
    }
    return { text, starts, ends };
  }

  for (const { segment, index } of GRAPHEME_SEGMENTER.segment(input)) {
    const start = index;
    const end = index + segment.length;
    let out = segment.normalize("NFKC");
    if (!options.caseSensitive) out = out.toLowerCase().replaceAll("ς", "σ");
    for (const piece of out) {
      if (options.ignoreSeparators && SEPARATOR.test(piece)) continue;
      text += piece;
      for (let unit = 0; unit < piece.length; unit++) {
        starts.push(start);
        ends.push(end);
      }
    }
  }
  return { text, starts, ends };
}

/**
 * The normalized text alone. Always equal to `normalizeWithMap().text`: a text found with
 * one and not the other would be dropped from the results. Only ASCII takes a shortcut,
 * because normalizing other texts whole can differ from doing it cluster by cluster.
 */
export function normalize(input: string, options: NormalizeOptions): string {
  if (isAscii(input)) {
    const folded = options.caseSensitive ? input : input.toLowerCase();
    return options.ignoreSeparators ? folded.replace(ASCII_SEPARATORS, "") : folded;
  }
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
