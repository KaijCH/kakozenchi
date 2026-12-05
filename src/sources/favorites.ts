import type { FavoriteItem } from "../core/types";

/**
 * Every favorite (bookmark) in every folder. Only favorites themselves become items:
 * folders are never results, and folder names are never matched (docs/design.md §3.1).
 */
export async function loadFavorites(): Promise<FavoriteItem[]> {
  const roots = await chrome.bookmarks.getTree();
  const items: FavoriteItem[] = [];
  const walk = (node: chrome.bookmarks.BookmarkTreeNode) => {
    if (node.url !== undefined) {
      const used = node.dateLastUsed;
      items.push({
        key: `favorite:${node.id}`,
        kind: "favorite",
        title: node.title || node.url,
        time: used ?? node.dateAdded,
        bookmarkId: node.id,
        url: node.url,
        timeSource: used !== undefined ? "lastUsed" : "added",
      });
    }
    node.children?.forEach(walk);
  };
  roots.forEach(walk);
  return items;
}
