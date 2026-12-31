// Works out the viewBox of every icon in src/ui/iconSets.ts from its path, and checks the
// ones written there. Run it with `npm run icon-boxes` after changing a path: it prints
// every box, says which ones are wrong, and fails if any is. The tests run the same check
// (tests/icons.test.ts), so CI does too.
import { Resvg } from "@resvg/resvg-js";
import { FLUENT, MATERIAL, type IconSet } from "../src/ui/iconSets.ts";

/**
 * How far a box may be off, as a part of its size, to count as right. Edge's boxes were
 * measured by hand (2026-12-05) and are up to 0.1% off, far too little to see.
 */
const TOLERANCE = 0.002;

/** A symbol more than this much wider than tall is fitted by its width. */
const WIDE = 1.1;

type Box = [x: number, y: number, width: number, height: number];

/**
 * The square around a symbol, centered on it. It is as tall as the symbol, so all icons in a
 * row are the same height (docs/design.md §5.1), and a symbol a little wider than tall goes
 * past it sideways. A much wider one (Material's tab) would look too big, so there the
 * square is as wide as the symbol instead.
 */
export function cropBox(path: string, grid: string): Box {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${grid}" width="960" height="960"><path d="${path}"/></svg>`;
  // Loading the system's fonts takes about a second per icon, and paths need none.
  const symbol = new Resvg(svg, { font: { loadSystemFonts: false } }).getBBox();
  if (!symbol) throw new Error(`Nothing is drawn by the path ${path}`);
  const { x, y, width, height } = symbol;
  const side = width > height * WIDE ? width : height;
  return [x + (width - side) / 2, y + (height - side) / 2, side, side];
}

export interface CheckedBox {
  name: string;
  written: string;
  /** What the box should be, worked out from the path. */
  expected: string;
  ok: boolean;
}

export function checkBoxes({ grid, icons }: IconSet): CheckedBox[] {
  return Object.entries(icons).map(([name, { box, path }]) => {
    const expected = cropBox(path, grid);
    const written = box.split(" ").map(Number);
    const ok =
      written.length === 4 &&
      expected.every(
        (value, i) => Math.abs(value - (written[i] ?? NaN)) <= TOLERANCE * expected[2],
      );
    // Three decimals, without zeros at the end.
    return { name, written: box, expected: expected.map((v) => +v.toFixed(3)).join(" "), ok };
  });
}

if (process.argv[1] === import.meta.filename) {
  for (const [title, set] of Object.entries({
    "Fluent (Edge)": FLUENT,
    "Material (Chrome)": MATERIAL,
  })) {
    console.log(title);
    for (const { name, written, expected, ok } of checkBoxes(set)) {
      console.log(
        `  ${name.padEnd(10)} ${written.padEnd(26)} ${ok ? "ok" : `should be ${expected}`}`,
      );
      if (!ok) process.exitCode = 1;
    }
  }
}
