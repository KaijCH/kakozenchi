// The browser check that runs before the page is drawn (public/browser-flavor.js), and
// the words and addresses the UI takes from it.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { browserFor, currentBrowser } from "../src/ui/browser";

const project = join(import.meta.dirname, "..");
const script = readFileSync(join(project, "public/browser-flavor.js"), "utf8");

const EDGE_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/159.0.0.0 Safari/537.36 Edg/159.0";
const CHROME_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/159.0.0.0 Safari/537.36";

/** Runs the script in a page of its own and returns what it wrote on <html>. */
function detect(userAgent: string, brands?: string[]): string | undefined {
  const document = { documentElement: { dataset: {} as Record<string, string> } };
  const navigator = {
    userAgent,
    ...(brands && { userAgentData: { brands: brands.map((brand) => ({ brand })) } }),
  };
  new Function("navigator", "document", script)(navigator, document);
  return document.documentElement.dataset.browser;
}

describe("browser-flavor.js", () => {
  it.each([
    ["Edge", EDGE_UA, ["Microsoft Edge", "Not/A)Brand", "Chromium"], "edge"],
    ["Edge without brands", EDGE_UA, undefined, "edge"],
    ["Edge with a changed user agent", CHROME_UA, ["Microsoft Edge", "Chromium"], "edge"],
    ["Chrome", CHROME_UA, ["Google Chrome", "Not/A)Brand", "Chromium"], "chrome"],
    ["Chrome without brands", CHROME_UA, undefined, "chrome"],
    ["Brave", CHROME_UA, ["Brave", "Chromium"], "chrome"],
  ])("recognizes %s", (_name, userAgent, brands, expected) => {
    expect(detect(userAgent, brands)).toBe(expected);
  });

  it.each(["sidepanel/sidepanel.html", "options/options.html"])(
    "runs in the <head> of %s, before the page is drawn",
    (page) => {
      const html = readFileSync(join(project, "src", page), "utf8");
      const head = html.slice(0, html.indexOf("</head>"));
      expect(head).toContain('<script src="/browser-flavor.js"></script>');
    },
  );

  it.each(["sidepanel/sidepanel.html", "options/options.html"])(
    "leaves no browser's word in the text of %s, which could show before the right one",
    (page) => {
      const html = readFileSync(join(project, "src", page), "utf8")
        .replace(/<!--[\s\S]*?-->/g, "")
        .replace(/data-setting="[^"]*"/g, "");
      expect(html).not.toMatch(/favorite|bookmark/i);
    },
  );
});

describe("currentBrowser", () => {
  const page = (browser?: string) =>
    ({ dataset: browser === undefined ? {} : { browser } }) as unknown as HTMLElement;

  it("reads what the script found; anything but Edge counts as Chrome", () => {
    expect(currentBrowser(page("edge"))).toBe(browserFor("edge"));
    expect(currentBrowser(page("chrome"))).toBe(browserFor("chrome"));
    expect(currentBrowser(page())).toBe(browserFor("chrome"));
  });

  it("gives each browser its own word and shortcuts page", () => {
    expect(browserFor("edge")).toMatchObject({
      saved: { one: "favorite", many: "favorites" },
      shortcutsPageUrl: "edge://extensions/shortcuts",
    });
    expect(browserFor("chrome")).toMatchObject({
      saved: { one: "bookmark", many: "bookmarks" },
      shortcutsPageUrl: "chrome://extensions/shortcuts",
    });
  });
});
