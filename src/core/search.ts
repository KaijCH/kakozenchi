// Search and ranking over all items (docs/design.md §3.1, §3.3).
import type { SearchSettings } from "../settings/schema";
import { compileTerms, findTerm, Haystack, isExactAsTyped, mergeRanges, type Term } from "./match";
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

function matchItem(item: SearchItem, terms: Term[], s: SearchSettings): MatchResult | null {
  const fields = fieldsOf(item, s);
  const title = fields.title !== undefined ? new Haystack(fields.title, s) : undefined;
  const stem =
    title && item.kind === "download" ? new Haystack(fileStem(item.title), s) : undefined;
  const others = fields.others.map((text) => new Haystack(text, s));

  const ranges: Range[] = [];
  for (const term of terms) {
    const inTitle = title ? findTerm(title, term, s, stem) : null;
    if (inTitle) {
      ranges.push(...inTitle);
      continue;
    }
    if (!others.some((hay) => findTerm(hay, term, s) !== null)) return null;
  }

  const exact =
    fields.title !== undefined && isExactAsTyped(fields.title, terms, s)
      ? true
      : fields.others.some((text) => isExactAsTyped(text, terms, s));
  return { item, exact, ranges: mergeRanges(ranges) };
}

/** The order the sources are listed in (§3.3). */
export const SOURCE_ORDER: readonly SourceKind[] = ["tab", "download", "favorite", "closedTab"];

/**
 * Sort order (§3.3): by source; then exact matches first; then newest first, with
 * items that have no time last.
 */
export function compareResults(a: MatchResult, b: MatchResult): number {
  const bySource = SOURCE_ORDER.indexOf(a.item.kind) - SOURCE_ORDER.indexOf(b.item.kind);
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
 * Returns every matching item, ranked. An empty or blank query matches nothing.
 * The caller shows the first `maxResults` and offers "show more".
 */
export function search(items: SearchItem[], query: string, s: SearchSettings): MatchResult[] {
  const terms = compileTerms(query, s);
  if (terms.length === 0) return [];
  const results: MatchResult[] = [];
  for (const item of items) {
    if (item.kind === "download" && !item.exists && s.showMissingDownloads === "hide") continue;
    const result = matchItem(item, terms, s);
    if (result) results.push(result);
  }
  // Array.prototype.sort is stable, so ties keep the sources' own order.
  return results.sort(compareResults);
}
