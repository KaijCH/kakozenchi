import type { SearchItem, SourceKind } from "../core/types";
import type { SourceSettings } from "../settings/schema";
import { loadClosedTabs } from "./closedTabs";
import { loadDownloads } from "./downloads";
import { loadFavorites } from "./favorites";
import { loadTabs } from "./tabs";

export interface SourceError {
  source: SourceKind;
  message: string;
}

export interface LoadResult {
  items: SearchItem[];
  /** Sources that failed. The others still load: one failure doesn't hide everything. */
  errors: SourceError[];
}

const LOADERS: Array<[SourceKind, keyof SourceSettings, () => Promise<SearchItem[]>]> = [
  ["tab", "tabs", loadTabs],
  ["closedTab", "closedTabs", loadClosedTabs],
  ["download", "downloads", loadDownloads],
  ["favorite", "favorites", loadFavorites],
];

export async function loadAll(enabled: SourceSettings): Promise<LoadResult> {
  const active = LOADERS.filter(([, setting]) => enabled[setting]);
  const settled = await Promise.allSettled(active.map(([, , load]) => load()));
  const result: LoadResult = { items: [], errors: [] };
  settled.forEach((outcome, i) => {
    const source = active[i]?.[0];
    if (!source) return;
    if (outcome.status === "fulfilled") result.items.push(...outcome.value);
    else result.errors.push({ source, message: String(outcome.reason?.message ?? outcome.reason) });
  });
  return result;
}
