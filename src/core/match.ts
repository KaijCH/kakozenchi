// Query parsing and matching (docs/design.md §3.2).
import type { MatchMode } from "../settings/schema";
import {
  isWordCharAt,
  isWordCharBefore,
  normalize,
  normalizeWithMap,
  type Normalized,
  type NormalizeOptions,
} from "./normalize";
import type { Range } from "./types";

export interface MatchOptions {
  matchMode: MatchMode;
  caseSensitive: boolean;
  ignoreSeparators: boolean;
}

/**
 * Splits a query into terms as typed. Spaces separate terms; a quoted part is one term
 * (an unclosed quote runs to the end). Quotes are removed; empty terms are dropped.
 */
export function parseQuery(query: string): string[] {
  const terms: string[] = [];
  for (const m of query.matchAll(/"([^"]*)(?:"|$)|([^\s"]+)/g)) {
    const term = (m[1] ?? m[2] ?? "").trim();
    if (term) terms.push(term);
  }
  return terms;
}

/** A term prepared for matching. */
export interface Term {
  /** As typed, without quotes: used for the "exact as typed" ranking check. */
  raw: string;
  /** Normalized form searched for in normalized text. */
  needle: string;
  /**
   * True when the term is made only of separators (e.g. "-"): it is then matched with
   * separators kept, as docs/design.md §3.2 step 3 says.
   */
  literal: boolean;
}

export function compileTerms(query: string, options: MatchOptions): Term[] {
  // In exact mode the whole query is compared, so it is one term.
  const raws =
    options.matchMode === "exact"
      ? [query.replace(/"/g, " ").trim()].filter(Boolean)
      : parseQuery(query);
  return raws.map((raw) => {
    const needle = normalize(raw, options);
    if (needle || !options.ignoreSeparators) return { raw, needle, literal: false };
    return { raw, needle: normalize(raw, { ...options, ignoreSeparators: false }), literal: true };
  });
}

/**
 * Normalizes one text lazily, in the two forms terms may need: with separators removed
 * (the default) and with separators kept (for literal terms and the exactness check).
 */
export class Haystack {
  private main: Normalized | undefined;
  private kept: Normalized | undefined;

  constructor(
    readonly text: string,
    private readonly options: MatchOptions,
  ) {}

  get(literal: boolean): Normalized {
    if (literal || !this.options.ignoreSeparators) {
      this.kept ??= normalizeWithMap(this.text, this.keptOptions());
      return this.kept;
    }
    this.main ??= normalizeWithMap(this.text, this.options);
    return this.main;
  }

  private keptOptions(): NormalizeOptions {
    return { caseSensitive: this.options.caseSensitive, ignoreSeparators: false };
  }
}

/**
 * Finds a term in a text. Returns the ranges in the original text where it matches, or
 * null when it doesn't. Exact mode compares the whole text (and, when `stem` is given,
 * the text without its file extension) with the term instead.
 */
export function findTerm(
  hay: Haystack,
  term: Term,
  options: MatchOptions,
  stem?: Haystack,
): Range[] | null {
  if (!term.needle) return null;

  if (options.matchMode === "exact") {
    for (const candidate of stem ? [hay, stem] : [hay]) {
      if (candidate.get(term.literal).text === term.needle) {
        return [[0, candidate.text.length]];
      }
    }
    return null;
  }

  const { text, starts, ends } = hay.get(term.literal);
  const ranges: Range[] = [];
  let from = 0;
  for (;;) {
    const at = text.indexOf(term.needle, from);
    if (at < 0) break;
    const start = starts[at];
    const end = ends[at + term.needle.length - 1];
    let matched = false;
    if (start !== undefined && end !== undefined) {
      const onWordBoundaries = !isWordCharBefore(hay.text, start) && !isWordCharAt(hay.text, end);
      if (options.matchMode !== "word" || onWordBoundaries) {
        ranges.push([start, end]);
        matched = true;
      }
    }
    from = matched ? at + term.needle.length : at + 1;
  }
  return ranges.length ? ranges : null;
}

/** Whether every term occurs in the text exactly as typed, ignoring case only (§3.3). */
export function isExactAsTyped(text: string, terms: Term[], options: MatchOptions): boolean {
  const kept = { caseSensitive: options.caseSensitive, ignoreSeparators: false };
  const hay = normalize(text, kept);
  return terms.every((t) => {
    const needle = normalize(t.raw, kept);
    return needle !== "" && hay.includes(needle);
  });
}

/** Sorts ranges and merges the ones that overlap or touch. */
export function mergeRanges(ranges: Range[]): Range[] {
  const sorted = [...ranges].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged: Range[] = [];
  for (const [start, end] of sorted) {
    const last = merged[merged.length - 1];
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return merged;
}
