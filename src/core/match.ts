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
  /** Normalized form searched for in normalized text. */
  needle: string;
  /** Normalized with separators kept, for the "exact as typed" ranking check. */
  exactNeedle: string;
  /**
   * True when the term is made only of separators (e.g. "-"): it is then matched with
   * separators kept, and only if the whole query is like that (docs/design.md §3.2 step 3).
   */
  literal: boolean;
}

export function compileTerms(query: string, options: MatchOptions): Term[] {
  // In exact mode the whole query is compared, so it is one term.
  const raws =
    options.matchMode === "exact"
      ? [query.replace(/"/g, " ").trim()].filter(Boolean)
      : parseQuery(query);
  const kept: NormalizeOptions = { caseSensitive: options.caseSensitive, ignoreSeparators: false };
  return raws.map((raw) => {
    const exactNeedle = normalize(raw, kept);
    if (!options.ignoreSeparators) {
      return { needle: exactNeedle, exactNeedle, literal: false };
    }
    const needle = normalize(raw, options);
    if (needle) return { needle, exactNeedle, literal: false };
    return { needle: exactNeedle, exactNeedle, literal: true };
  });
}

/**
 * Normalizes one text lazily, in the two forms terms may need: with separators removed
 * (the default) and with separators kept (for literal terms and the exactness check).
 * Only the plain normalized strings are cached across searches; highlight index maps are
 * built on demand via `get()` so memory stays bounded for large lists.
 */
export class Haystack {
  private plainMain: string | undefined;
  private plainKept: string | undefined;

  constructor(
    readonly text: string,
    private readonly options: NormalizeOptions,
  ) {}

  /** Plain normalized string (no index map), cached for fast repeated filtering. */
  plain(literal: boolean): string {
    if (literal || !this.options.ignoreSeparators) {
      this.plainKept ??= normalize(this.text, this.keptOptions());
      return this.plainKept;
    }
    this.plainMain ??= normalize(this.text, this.options);
    return this.plainMain;
  }

  /** Normalized text with UTF-16 highlight map; computed on demand, not retained. */
  get(literal: boolean): Normalized {
    if (literal || !this.options.ignoreSeparators) {
      return normalizeWithMap(this.text, this.keptOptions());
    }
    return normalizeWithMap(this.text, this.options);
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
      if (candidate.plain(term.literal) === term.needle) {
        return [[0, candidate.text.length]];
      }
    }
    return null;
  }

  if (!hay.plain(term.literal).includes(term.needle)) return null;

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

/** Whether every term occurs in the cached haystack exactly as typed, ignoring case only (§3.3). */
export function isExactAsTypedHaystack(hay: Haystack, terms: Term[]): boolean {
  const text = hay.plain(true);
  return terms.every((t) => t.exactNeedle !== "" && text.includes(t.exactNeedle));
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
