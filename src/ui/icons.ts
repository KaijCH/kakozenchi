// Builds the icons in the pages as SVG elements (no innerHTML), in the style of the browser
// they are shown in: Fluent in Edge, Material in Chrome (docs/design.md §5.1).
import type { SourceKind } from "../core/types";
import { capitalized, type Browser, type BrowserFlavor } from "./browser";
import {
  FLUENT,
  MATERIAL,
  MATERIAL_SEARCH,
  type IconDrawing,
  type IconName,
  type IconSet,
} from "./iconSets";

export type { IconName } from "./iconSets";

const SETS: Record<BrowserFlavor, IconSet> = { edge: FLUENT, chrome: MATERIAL };

const SVG_NS = "http://www.w3.org/2000/svg";

function draw({ box, path: data }: IconDrawing, size: number, label?: string): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", box);
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("fill", "currentColor");
  if (label) {
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", label);
    const title = document.createElementNS(SVG_NS, "title");
    title.textContent = label;
    svg.append(title);
  } else {
    svg.setAttribute("aria-hidden", "true");
  }
  const path = document.createElementNS(SVG_NS, "path");
  path.setAttribute("d", data);
  svg.append(path);
  return svg;
}

/** An icon of the browser's own set. search.css decides its size in a row. */
export function createIcon(name: IconName, flavor: BrowserFlavor, label?: string): SVGSVGElement {
  return draw(SETS[flavor].icons[name], 16, label);
}

/** The icon at the start of Chrome's search box; decoration only. Edge has none. */
export function createSearchIcon(): SVGSVGElement {
  return draw(MATERIAL_SEARCH, 20);
}

/** The Type column's icon for a source, with its name (docs/design.md §5.1). */
export function createTypeIcon(kind: SourceKind, { flavor, saved }: Browser): SVGSVGElement {
  const labels: Record<SourceKind, string> = {
    tab: "Opened tab",
    closedTab: "Closed tab",
    download: "Download",
    favorite: capitalized(saved.one),
  };
  return createIcon(kind, flavor, labels[kind]); // each source's icon has the source's name
}
