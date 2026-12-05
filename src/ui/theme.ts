import type { UiSettings } from "../settings/schema";

/** Applies the `theme` setting: "browser" follows Edge, the others force it (theme.css). */
export function applyTheme(theme: UiSettings["theme"], root = document.documentElement): void {
  if (theme === "browser") delete root.dataset.theme;
  else root.dataset.theme = theme;
}
