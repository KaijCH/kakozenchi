// Icons from Microsoft's Fluent UI System Icons (MIT licence, see public/THIRD_PARTY_NOTICES.md),
// https://github.com/microsoft/fluentui-system-icons, 16 px "regular" variants.
// Only the path data is kept, and the SVG elements are built in code (no innerHTML).
import type { SourceKind } from "../core/types";
import { capitalized, type Browser } from "./browser";

const PATHS = {
  // tab_desktop_16_regular
  tab: "M4 2a2 2 0 0 0-2 2v8c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2zm3 1v.5C7 4.33 7.67 5 8.5 5H13v7a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm6 1H8.5a.5.5 0 0 1-.5-.5V3h4a1 1 0 0 1 1 1",
  // history_16_regular: a clock with a circular arrow, unlike the open-tab icon's shape
  closedTab:
    "M8 3a5 5 0 1 1-4.98 5.46.5.5 0 0 0-1 .08 6 6 0 1 0 1.48-4.5V2.5a.5.5 0 1 0-1 0v3c0 .28.22.5.5.5h3a.5.5 0 1 0 0-1H4a5 5 0 0 1 4-2m0 2.5a.5.5 0 1 0-1 0v3c0 .28.22.5.5.5h2a.5.5 0 1 0 0-1H8z",
  // arrow_download_16_regular
  download:
    "M3.5 13h9a.5.5 0 0 1 .09 1H3.5a.5.5 0 0 1-.09-1zh9zM7.91 1H8a.5.5 0 0 1 .5.41v8.89l2.68-2.69a.5.5 0 0 1 .64-.06l.07.06c.17.17.2.44.06.64l-.06.07-3.54 3.53a.5.5 0 0 1-.63.06l-.07-.06L4.1 8.32a.5.5 0 0 1 .64-.77l.07.06L7.5 10.3V1.5a.5.5 0 0 1 .41-.5H8z",
  // star_16_regular
  favorite:
    "M7.2 2.1a.9.9 0 0 1 1.6 0l1.53 3.08 3.4.5a.9.9 0 0 1 .5 1.53l-2.46 2.4.58 3.39a.9.9 0 0 1-1.3.95L8 12.35l-3.04 1.6a.9.9 0 0 1-1.3-.95l.57-3.39-2.46-2.4a.9.9 0 0 1 .5-1.53l3.4-.5zm.8.63L6.55 5.67a.9.9 0 0 1-.68.5l-3.25.47 2.35 2.3c.21.2.3.5.26.79l-.56 3.24 2.91-1.53a.9.9 0 0 1 .84 0l2.9 1.53-.55-3.24a.9.9 0 0 1 .26-.8l2.36-2.3-3.26-.46a.9.9 0 0 1-.67-.5z",
  // globe_16_regular: fallback when a site has no favicon
  globe:
    "M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12M8 3c.37 0 .88.36 1.31 1.32q.14.3.26.68H6.43q.12-.37.26-.68C7.12 3.36 7.63 3 8 3m-2.22.9q-.23.5-.4 1.1H4a5 5 0 0 1 2.04-1.6q-.14.24-.26.5M5.16 6a12 12 0 0 0 0 4H3.42a5 5 0 0 1 0-4zm.22 5a8 8 0 0 0 .66 1.6A5 5 0 0 1 4 11zm1.05 0h3.14a6 6 0 0 1-.26.68C8.88 12.64 8.37 13 8 13s-.88-.36-1.31-1.32a6 6 0 0 1-.26-.68m3.4-1H6.17a11 11 0 0 1 0-4h3.64a11 11 0 0 1 0 4m.79 1H12a5 5 0 0 1-2.04 1.6q.15-.24.26-.5.23-.5.4-1.1m1.96-1h-1.74a12 12 0 0 0 0-4h1.74a5 5 0 0 1 0 4M9.96 3.4c.81.35 1.52.9 2.04 1.6h-1.38a8 8 0 0 0-.66-1.6",
  // document_16_regular: fallback when Edge has no icon for a downloaded file
  document:
    "M5 1a2 2 0 0 0-2 2v10c0 1.1.9 2 2 2h6a2 2 0 0 0 2-2V5.41c0-.4-.16-.78-.44-1.06L9.65 1.44A1.5 1.5 0 0 0 8.59 1zM4 3a1 1 0 0 1 1-1h3v2.5C8 5.33 8.67 6 9.5 6H12v7a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zm7.8 2H9.5a.5.5 0 0 1-.5-.5V2.2z",
  // dismiss_16_regular: the close button on open-tab rows
  dismiss:
    "m2.59 2.72.06-.07a.5.5 0 0 1 .63-.06l.07.06L8 7.29l4.65-4.64a.5.5 0 0 1 .7.7L8.71 8l4.64 4.65c.18.17.2.44.06.63l-.06.07a.5.5 0 0 1-.63.06l-.07-.06L8 8.71l-4.65 4.64a.5.5 0 0 1-.7-.7L7.29 8 2.65 3.35a.5.5 0 0 1-.06-.63l.06-.07z",
  // delete_16_regular: the remove button on favorite rows, a trash can unlike the tab's ×
  delete:
    "M7 3H9C9 2.44772 8.55228 2 8 2C7.44772 2 7 2.44772 7 3ZM6 3C6 1.89543 6.89543 1 8 1C9.10457 1 10 1.89543 10 3H14C14.2761 3 14.5 3.22386 14.5 3.5C14.5 3.77614 14.2761 4 14 4H13.4364L12.2313 12.8378C12.0624 14.0765 11.0044 15 9.75422 15H6.24578C4.99561 15 3.93762 14.0765 3.76871 12.8378L2.56355 4H2C1.72386 4 1.5 3.77614 1.5 3.5C1.5 3.22386 1.72386 3 2 3H6ZM7 6.5C7 6.22386 6.77614 6 6.5 6C6.22386 6 6 6.22386 6 6.5V11.5C6 11.7761 6.22386 12 6.5 12C6.77614 12 7 11.7761 7 11.5V6.5ZM9.5 6C9.77614 6 10 6.22386 10 6.5V11.5C10 11.7761 9.77614 12 9.5 12C9.22386 12 9 11.7761 9 11.5V6.5C9 6.22386 9.22386 6 9.5 6ZM4.75954 12.7027C4.86089 13.4459 5.49568 14 6.24578 14H9.75422C10.5043 14 11.1391 13.4459 11.2405 12.7027L12.4272 4H3.57281L4.75954 12.7027Z",
} as const;

export type IconName = keyof typeof PATHS;

/**
 * Each row icon's viewBox, cropped to a square exactly as tall as its symbol, so every
 * symbol fills the height of its box and all icons in a row look the same size
 * (docs/design.md §5.1). Fluent symbols use 12 to 14 of their 16 px, so the standard
 * "0 0 16 16" box would make them look different sizes. Measured from the path data
 * above by tracing each path's outline (lines, curves and arcs); recompute them if a
 * path changes. A symbol wider than it is tall (the star) slightly overflows its box
 * sideways, which is allowed. Icons not listed keep the standard box.
 */
const VIEW_BOXES: Partial<Record<IconName, string>> = {
  tab: "2 2 12 12",
  closedTab: "2.001 2 12.012 12.012",
  download: "1.499 1 13.002 13.002",
  favorite: "1.781 1.612 12.438 12.438",
  globe: "2 2 12 12",
  document: "1 1 14 14",
  // The row's two buttons, cropped too so the × and the trash can are the same height.
  dismiss: "2.5 2.5 11 11",
  delete: "1 1 14 14",
};

const SVG_NS = "http://www.w3.org/2000/svg";

export function createIcon(name: IconName, label?: string): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", VIEW_BOXES[name] ?? "0 0 16 16");
  svg.setAttribute("width", "16");
  svg.setAttribute("height", "16");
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
  path.setAttribute("d", PATHS[name]);
  svg.append(path);
  return svg;
}

/** The Type column's icon for a source, with its name (docs/design.md §5.1). */
export function createTypeIcon(kind: SourceKind, { saved }: Browser): SVGSVGElement {
  const labels: Record<SourceKind, string> = {
    tab: "Opened tab",
    closedTab: "Closed tab",
    download: "Download",
    favorite: capitalized(saved.one),
  };
  return createIcon(kind, labels[kind]); // each source's icon has the source's name
}
