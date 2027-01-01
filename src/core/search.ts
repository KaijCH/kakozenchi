// Search and ranking over all items (docs/design.md §3.1, §3.3).
import type { SearchSettings } from "../settings/schema";
import {
  compileTerms,
  findTerm,
  Haystack,
  isExactAsTypedHaystack,
  mergeRanges,
  type Term,
} from "./match";
import type { NormalizeOptions } from "./normalize";
import type { MatchResult, Range, SearchItem, SourceKind } from "./types";

/** The texts of an item that a query is matched against, per the field settings. */
interface Fields {
  /** The title (or file name), when it is searched. Matches in it are highlighted. */
  title: string | undefined;
  /** Other searched fields (URL, path): they can match but are not highlighted. */
  others: string[];
}

function fieldsOf(item: SearchItem, s: SearchSettings): Fields {
  switch (item.kind) {
    case "tab":
    case "closedTab":
      return {
        title: s.tabFields.includes("title") ? item.title : undefined,
        others: s.tabFields.includes("url") ? [item.url] : [],
      };
    case "download":
      return {
        title: s.downloadFields.includes("name") ? item.title : undefined,
        others: [
          ...(s.downloadFields.includes("path") ? [item.path] : []),
          ...(s.downloadFields.includes("url") ? [item.url] : []),
        ],
      };
    case "favorite":
      return {
        title: s.favoriteFields.includes("title") ? item.title : undefined,
        others: s.favoriteFields.includes("url") ? [item.url] : [],
      };
  }
}

/** "report.final.pdf" → "report.final"; names without an extension are returned as is. */
export function fileStem(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(0, dot) : name;
}

interface IndexedItem {
  item: SearchItem;
  title: Haystack | undefined;
  stem: Haystack | undefined;
  others: Haystack[];
}

function matchEntry(entry: IndexedItem, terms: Term[], s: SearchSettings): MatchResult | null {
  const { item, title, stem, others } = entry;
  const ranges: Range[] = [];
  // A separator typed on its own ("abc - 123") has to be found only when nothing else is
  // typed (§3.2). The ranking below still counts it.
  const words = terms.filter((term) => !term.literal);
  for (const term of words.length > 0 ? words : terms) {
    const inTitle = title ? findTerm(title, term, s, stem) : null;
    if (inTitle) {
      ranges.push(...inTitle);
      continue;
    }
    if (!others.some((hay) => findTerm(hay, term, s) !== null)) return null;
  }

  const exact =
    (title !== undefined && isExactAsTypedHaystack(title, terms)) ||
    others.some((hay) => isExactAsTypedHaystack(hay, terms));
  return { item, exact, ranges: mergeRanges(ranges) };
}

/** The order the sources are listed in (§3.3). */
export const SOURCE_ORDER: readonly SourceKind[] = ["tab", "download", "favorite", "closedTab"];

const SOURCE_RANK: Record<SourceKind, number> = Object.fromEntries(
  SOURCE_ORDER.map((kind, index) => [kind, index]),
) as Record<SourceKind, number>;

/**
 * Sort order (§3.3): by source; then exact matches first; then newest first, with
 * items that have no time last.
 */
export function compareResults(a: MatchResult, b: MatchResult): number {
  const bySource = SOURCE_RANK[a.item.kind] - SOURCE_RANK[b.item.kind];
  if (bySource !== 0) return bySource;
  if (a.exact !== b.exact) return a.exact ? -1 : 1;
  const ta = a.item.time;
  const tb = b.item.time;
  if (ta === undefined || tb === undefined) {
    if (ta === tb) return 0;
    return ta === undefined ? 1 : -1;
  }
  return tb - ta;
}

/**
 * Caches plain normalized field strings across repeated queries on the same item list,
 * without retaining highlight index maps. Rebuild when items or matching settings change.
 */
export class SearchIndex {
  private entries: IndexedItem[];

  constructor(
    items: readonly SearchItem[],
    private readonly settings: SearchSettings,
  ) {
    const norm: NormalizeOptions = {
      caseSensitive: settings.caseSensitive,
      ignoreSeparators: settings.ignoreSeparators,
    };
    const needStem = settings.matchMode === "exact";
    const entries: IndexedItem[] = [];
    for (const item of items) {
      if (item.kind === "download" && !item.exists && settings.showMissingDownloads === "hide") {
        continue;
      }
      const fields = fieldsOf(item, settings);
      const title = fields.title !== undefined ? new Haystack(fields.title, norm) : undefined;
      const stem =
        needStem && title && item.kind === "download"
          ? new Haystack(fileStem(item.title), norm)
          : undefined;
      const others = fields.others.map((text) => new Haystack(text, norm));
      entries.push({ item, title, stem, others });
    }
    this.entries = entries;
  }

  /** Drops one item without re-normalizing the remaining entries. */
  remove(key: string): void {
    this.entries = this.entries.filter((entry) => entry.item.key !== key);
  }

  /** Returns every matching item, ranked. An empty or blank query matches nothing. */
  search(query: string): MatchResult[] {
    const terms = compileTerms(query, this.settings);
    if (terms.length === 0) return [];
    const results: MatchResult[] = [];
    for (const entry of this.entries) {
      const result = matchEntry(entry, terms, this.settings);
      if (result) results.push(result);
    }
    // Array.prototype.sort is stable, so ties keep the sources' own order.
    return results.sort(compareResults);
  }
}

/**
 * Returns every matching item, ranked. An empty or blank query matches nothing.
 * The caller shows the first `maxResults` and offers "show more".
 */
export function search(items: SearchItem[], query: string, s: SearchSettings): MatchResult[] {
  return new SearchIndex(items, s).search(query);
}
