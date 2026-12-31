// @vitest-environment happy-dom
// The icons in the pages: each browser gets its own set, and every icon is cropped to its
// symbol (docs/design.md §5.1).
import { describe, expect, it } from "vitest";
import { checkBoxes } from "../scripts/icon-boxes";
import type { SourceKind } from "../src/core/types";
import { browserFor, type BrowserFlavor } from "../src/ui/browser";
import { createIcon, createSearchIcon, createTypeIcon } from "../src/ui/icons";
import { FLUENT, MATERIAL, MATERIAL_SEARCH, type IconName } from "../src/ui/iconSets";

const SETS = [
  ["edge", FLUENT],
  ["chrome", MATERIAL],
] as const;
const NAMES = Object.keys(FLUENT.icons) as IconName[];

const drawing = (svg: SVGSVGElement) => ({
  box: svg.getAttribute("viewBox"),
  path: svg.querySelector("path")?.getAttribute("d"),
});

describe("the icon sets", () => {
  it.each(SETS)("%s: every box fits its symbol", (_flavor, set) => {
    expect(checkBoxes(set).filter(({ ok }) => !ok)).toEqual([]);
  });

  it("notices a box that doesn't fit", () => {
    const { tab } = FLUENT.icons;
    const wrong = { ...FLUENT, icons: { ...FLUENT.icons, tab: { ...tab, box: FLUENT.grid } } };
    expect(checkBoxes(wrong).filter(({ ok }) => !ok)).toMatchObject([
      { name: "tab", written: "0 0 16 16", expected: "2 2 12 12" },
    ]);
  });

  it("have a different drawing for every icon", () => {
    for (const name of NAMES) {
      expect(MATERIAL.icons[name].path, name).not.toBe(FLUENT.icons[name].path);
    }
  });
});

describe.each(SETS)("icons in %s", (flavor: BrowserFlavor, set) => {
  it("come from the browser's own set", () => {
    for (const name of NAMES) {
      expect(drawing(createIcon(name, flavor)), name).toEqual(set.icons[name]);
    }
  });

  it("are decoration unless they have a label", () => {
    const plain = createIcon("globe", flavor);
    expect(plain.getAttribute("aria-hidden")).toBe("true");
    const labelled = createIcon("globe", flavor, "Website");
    expect(labelled.getAttribute("aria-hidden")).toBeNull();
    expect(labelled.getAttribute("aria-label")).toBe("Website");
  });

  it("show the source of a result, by name", () => {
    const saved = flavor === "edge" ? "Favorite" : "Bookmark";
    const labels: Record<SourceKind, string> = {
      tab: "Opened tab",
      closedTab: "Closed tab",
      download: "Download",
      favorite: saved,
    };
    for (const [kind, label] of Object.entries(labels) as Array<[SourceKind, string]>) {
      const icon = createTypeIcon(kind, browserFor(flavor));
      expect(drawing(icon), kind).toEqual(set.icons[kind]);
      expect(icon.getAttribute("aria-label")).toBe(label);
    }
  });
});

it("the search icon is Material's, not cropped, and decoration", () => {
  const icon = createSearchIcon();
  expect(drawing(icon)).toEqual(MATERIAL_SEARCH);
  expect(icon.getAttribute("viewBox")).toBe(MATERIAL.grid);
  expect(icon.getAttribute("width")).toBe("20");
  expect(icon.getAttribute("aria-hidden")).toBe("true");
});
