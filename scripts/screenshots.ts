// Makes the store screenshots, one set per store: store/edge/screenshots/ and
// store/chrome/screenshots/ (store/edge/listing.md and store/chrome/listing.md,
// "Screenshots"). The sets differ in their captions and in how the extension itself looks
// and speaks in each browser ("favorites" or "bookmarks"). Run it with `npm run screenshots`,
// which builds first, then look at the PNGs and commit them. Run it before a release
// when the side panel's look has changed (docs/manual-testing.md).
//
// It needs Microsoft Edge installed (set KAKOZENCHI_EDGE to its path if it isn't found);
// both sets are drawn in Edge, which says it is Chrome for the Chrome set. It loads dist/
// into a headless Edge with a new, empty profile, and for each shot:
// - a live panel: opens demo pages from a local server (never your own tabs) and
//   captures the real side panel page (shot 4);
// - a saved panel: takes it from a picture in store/shared/screenshot-sources/, one per
//   store, made with real demo data (shots 1 and 2; each store's listing.md says how);
// - a page: captures an extension page as it is (shot 3, the settings page).
// Panels are placed on a 1280 × 800 canvas with a caption on the left. That Edge and its
// profile are removed at the end. Not run by CI: text renders differently from machine
// to machine, so pixels can't be compared the way `npm run icons -- --check` compares
// icons.
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";

const root = join(import.meta.dirname, "..");
const dist = join(root, "dist");
const storeDir = join(root, "store");
const sourceDir = join(storeDir, "shared/screenshot-sources");

/** One set of screenshots per store, in store/<store>/screenshots/. */
const STORES = ["edge", "chrome"] as const;
type Store = (typeof STORES)[number];

/**
 * The canvas of shots 1, 2 and 4, measured from shot 1 (2026-12-22): the panel page at
 * its default size on the right, a caption on the left.
 */
const CANVAS = { width: 1280, height: 800 } as const;
const PANEL = { left: 770, top: 80, width: 400, height: 640 } as const;
const KICKER = "過去全知 · KAKOZENCHI";

interface Caption {
  title: string;
  text: string;
  /** Shown as keys under the text. */
  keys?: readonly string[];
}

/** The real side panel, with demo tabs opened for it. */
interface LivePanel {
  theme: "light" | "dark";
  /** Opens the demo tabs, from an extension page (so `chrome.*` is there). */
  setup(page: Cdp, site: string): Promise<void>;
  /** True once the panel shows what the shot needs. */
  ready: string;
  /** Last touches before the capture, such as where the pointer rests. */
  pose(page: Cdp): Promise<void>;
}

type Shot =
  | {
      /** The file name, the same in each store's folder. */
      file: string;
      kind: "canvas";
      caption: Record<Store, Caption>;
      /**
       * A live panel, or each store's picture in store/shared/screenshot-sources/: the
       * panel alone, or a whole canvas to cut it from.
       */
      panel: LivePanel | { savedIn: Record<Store, string> };
    }
  | {
      file: string;
      kind: "page";
      /** The extension page, captured at the canvas size as it is. */
      path: string;
      theme: "light" | "dark";
      ready: string;
    };

/** The same caption for both stores. */
const both = (caption: Caption): Record<Store, Caption> => ({ edge: caption, chrome: caption });

const SHOTS: Shot[] = [
  {
    file: "01-search-everything.png",
    kind: "canvas",
    caption: {
      edge: {
        title: "Everything you had open, in one search",
        text: "Open tabs, recently closed tabs, downloads and favorites, side by side in Edge's side panel.",
        keys: ["Ctrl+Shift+F", "Enter to open"],
      },
      chrome: {
        title: "Everything you had open, in one search",
        text: "Open tabs, recently closed tabs, downloads and bookmarks, side by side in Chrome's side panel.",
        keys: ["Ctrl+Shift+F", "Enter to open"],
      },
    },
    panel: {
      savedIn: { edge: "01-search-everything.png", chrome: "chrome-01-search-everything.png" },
    },
  },
  {
    file: "02-forgiving-matching.png",
    kind: "canvas",
    // \u2011 is a hyphen the line can't break at, so "inv-2026" stays on one line.
    caption: {
      edge: {
        title: "Type it any way you remember it",
        text: "Case and separators don't matter: inv\u20112026 finds INV_2026, inv.2026 and INV2026. Light, dark or Edge's own theme.",
        keys: ["inv-2026"],
      },
      chrome: {
        title: "Type it any way you remember it",
        text: "Case and separators don't matter: inv\u20112026 finds INV_2026, inv.2026 and INV2026. Light, dark or Chrome's own theme.",
        keys: ["inv-2026"],
      },
    },
    panel: {
      savedIn: { edge: "02-forgiving-matching.png", chrome: "chrome-02-forgiving-matching.png" },
    },
  },
  {
    file: "03-settings.png",
    kind: "page",
    path: "options/options.html",
    theme: "light",
    ready: `document.querySelector('[data-setting="sources.tabs"]')?.checked === true`,
  },
  {
    file: "04-duplicate-tabs.png",
    kind: "canvas",
    caption: both({
      title: "Duplicate tabs, closed in one click",
      text:
        "With an empty search, close the extra copies of pages open more than once, in this " +
        "window or in all windows. The tab you're on, pinned tabs and tabs playing sound stay open.",
    }),
    panel: {
      theme: "light",
      // In the panel's window: a page three times and two New Tab pages (3 duplicates).
      // In a second window: one more copy of that page and another page twice (5 in all).
      setup: async (page, site) => {
        await page.evaluate(`(async () => {
          const here = (await chrome.windows.getCurrent()).id;
          const open = (url, windowId) => chrome.tabs.create({ url, windowId, active: false });
          for (const url of ["${site}/docs", "${site}/docs#setup", "${site}/docs",
                             "edge://newtab/", "edge://newtab/"]) await open(url, here);
          const other = await chrome.windows.create({ url: "${site}/docs", focused: false });
          for (const url of ["${site}/news", "${site}/news"]) await open(url, other.id);
        })()`);
      },
      ready: `[...document.querySelectorAll(".kz-dupes-button")].map((b) => b.textContent).join("|") ===
        "Close 3 duplicate tabs in this window|Close 5 duplicate tabs in all windows"`,
      pose: async (page) => {
        // The pointer rests on the first button, which shows its hover fill.
        const [x, y] = (await page.evaluate(`(() => {
          const r = document.querySelector(".kz-dupes-button").getBoundingClientRect();
          return [r.x + r.width * 0.62, r.y + r.height / 2];
        })()`)) as [number, number];
        await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
        // No cursor blinking in the search box.
        await page.evaluate("document.activeElement?.blur()");
      },
    },
  },
];

// ---- the canvas ---------------------------------------------------------------------

const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** A page showing one PNG at its own size in the top left corner, to cut a part out. */
function imageHtml(png: Buffer): string {
  return `<!doctype html><style>html, body { margin: 0; overflow: hidden; } img { display: block; }</style>
  <img src="data:image/png;base64,${png.toString("base64")}">`;
}

function canvasHtml(caption: Caption, panelPng: Buffer): string {
  const escape = escapeHtml;
  const keys = caption.keys?.length
    ? `<p class="keys">${caption.keys.map((key) => `<kbd>${escape(key)}</kbd>`).join("")}</p>`
    : "";
  return `<!doctype html><meta charset="utf-8"><style>
    html, body { margin: 0; width: ${CANVAS.width}px; height: ${CANVAS.height}px; overflow: hidden; }
    body {
      position: relative;
      font-family: "Segoe UI Variable Display", "Segoe UI", sans-serif;
      background: radial-gradient(ellipse 75% 85% at 38% 50%, #232327 0%, #1b1b1e 60%, #121214 100%);
    }
    .text { position: absolute; left: 110px; top: 50%; transform: translateY(-50%); width: 560px; }
    .kicker { margin: 0 0 22px; color: #a1a1aa; font-size: 21px; letter-spacing: 0.24em; }
    h1 {
      margin: 0 0 26px; color: #f4f4f5; font-size: 56px; line-height: 60px;
      font-weight: 700; letter-spacing: -0.01em;
    }
    .sub { margin: 0; color: #c4c4cc; font-size: 23px; line-height: 34px; text-wrap: balance; }
    .keys { display: flex; gap: 12px; margin: 28px 0 0; }
    kbd {
      padding: 5px 14px; border: 1px solid #5b5b62; border-radius: 8px;
      background: rgba(255, 255, 255, 0.03); color: #e4e4e7;
      font: 18px/24px "Cascadia Mono", Consolas, monospace;
    }
    img {
      position: absolute; left: ${PANEL.left}px; top: ${PANEL.top}px;
      width: ${PANEL.width}px; height: ${PANEL.height}px; border-radius: 14px;
      box-shadow: 0 24px 70px rgba(0, 0, 0, 0.55), 0 2px 8px rgba(0, 0, 0, 0.35);
    }
  </style>
  <div class="text">
    <p class="kicker">${escape(KICKER)}</p>
    <h1>${escape(caption.title)}</h1>
    <p class="sub">${escape(caption.text)}</p>
    ${keys}
  </div>
  <img src="data:image/png;base64,${panelPng.toString("base64")}">`;
}

// ---- Edge over the DevTools protocol ------------------------------------------------

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Waits until `check` gives a value, or fails after `ms` with `what` in the message. */
async function waitFor<T>(
  what: string,
  check: () => Promise<T | undefined>,
  ms = 15000,
): Promise<T> {
  const until = Date.now() + ms;
  for (;;) {
    const value = await check().catch(() => undefined);
    if (value !== undefined) return value;
    if (Date.now() > until) throw new Error(`Timed out waiting for ${what}.`);
    await sleep(100);
  }
}

interface CdpReply {
  id?: number;
  result?: { result?: { value?: unknown }; exceptionDetails?: { text?: string }; data?: string };
  error?: { message: string };
}

/** One page (tab) of Edge, driven over its DevTools WebSocket. */
class Cdp {
  private readonly ws: WebSocket;
  private readonly pending = new Map<number, (reply: CdpReply) => void>();
  private lastId = 0;

  private constructor(ws: WebSocket) {
    this.ws = ws;
    ws.addEventListener("message", (event) => {
      const reply = JSON.parse(String(event.data)) as CdpReply;
      if (reply.id === undefined) return;
      this.pending.get(reply.id)?.(reply);
      this.pending.delete(reply.id);
    });
  }

  static async open(url: string): Promise<Cdp> {
    const ws = new WebSocket(url);
    await new Promise((resolve, reject) => {
      ws.addEventListener("open", resolve, { once: true });
      ws.addEventListener("error", reject, { once: true });
    });
    return new Cdp(ws);
  }

  send(method: string, params: object = {}): Promise<CdpReply> {
    const id = ++this.lastId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, (reply) =>
        reply.error ? reject(new Error(`${method}: ${reply.error.message}`)) : resolve(reply),
      );
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  /** Runs JavaScript in the page and returns its (awaited) value. */
  async evaluate(expression: string): Promise<unknown> {
    const reply = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    const failure = reply.result?.exceptionDetails;
    if (failure) throw new Error(`In the page: ${failure.text ?? "an exception"}`);
    return reply.result?.result?.value;
  }

  /** The page as a PNG, or only the part `clip` gives (in CSS pixels). */
  async capture(clip?: { x: number; y: number; width: number; height: number }): Promise<Buffer> {
    const reply = await this.send("Page.captureScreenshot", {
      format: "png",
      ...(clip && { clip: { ...clip, scale: 1 } }),
    });
    return Buffer.from(reply.result?.data ?? "", "base64");
  }

  async resize(width: number, height: number, theme?: "light" | "dark"): Promise<void> {
    await this.send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false,
    });
    if (theme) {
      await this.send("Emulation.setEmulatedMedia", {
        features: [{ name: "prefers-color-scheme", value: theme }],
      });
    }
  }

  close(): void {
    this.ws.close();
  }
}

function findEdge(): string {
  const candidates = [
    process.env.KAKOZENCHI_EDGE,
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/usr/bin/microsoft-edge",
    "/usr/bin/microsoft-edge-stable",
  ];
  const found = candidates.find((path): path is string => !!path && existsSync(path));
  if (!found) {
    throw new Error("Microsoft Edge wasn't found. Set KAKOZENCHI_EDGE to the path of its program.");
  }
  return found;
}

/** A page or worker, as Edge's /json endpoints list it. */
interface Target {
  url: string;
  webSocketDebuggerUrl: string;
}

interface Browser {
  /** Opens a new tab and connects to it. */
  open(url: string): Promise<Cdp>;
  /** The same, with the page seeing the store's own browser (public/browser-flavor.js). */
  openAs(store: Store, url: string): Promise<Cdp>;
  extensionId: string;
  stop(): Promise<void>;
}

/** Makes the page see Google Chrome instead of Edge, in both places a page can look. */
async function poseAsChrome(page: Cdp): Promise<void> {
  const userAgent = (await page.evaluate("navigator.userAgent")) as string;
  const version = /Chrome\/(\d+)/.exec(userAgent)?.[1] ?? "";
  await page.send("Emulation.setUserAgentOverride", {
    userAgent: userAgent.replace(/ Edg\/\S+/, ""),
    userAgentMetadata: {
      brands: [
        { brand: "Google Chrome", version },
        { brand: "Chromium", version },
      ],
      platform: "Windows",
      platformVersion: "10.0.0",
      architecture: "x86",
      model: "",
      mobile: false,
    },
  });
}

async function startEdge(edge: string): Promise<Browser> {
  const profile = mkdtempSync(join(tmpdir(), "kakozenchi-shots-"));
  // Port 0: Edge picks a free port and writes it to DevToolsActivePort in the profile.
  const edgeProcess: ChildProcess = spawn(
    edge,
    [
      "--headless=new",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      `--load-extension=${dist}`,
      `--disable-extensions-except=${dist}`,
      "--no-first-run",
      "--hide-scrollbars",
      "about:blank",
    ],
    { stdio: "ignore" },
  );
  const exited = new Promise((resolve) => edgeProcess.once("exit", resolve));
  let base: string | undefined;
  const stop = async () => {
    // Killing the main process leaves Edge's helper processes running and the profile
    // locked; asking Edge to close ends them all.
    try {
      if (!base) throw new Error("Edge never answered");
      const { webSocketDebuggerUrl } = (await (await fetch(`${base}/json/version`)).json()) as {
        webSocketDebuggerUrl: string;
      };
      const browser = await Cdp.open(webSocketDebuggerUrl);
      void browser.send("Browser.close").catch(() => {});
    } catch {
      edgeProcess.kill();
    }
    await Promise.race([exited, sleep(5000)]);
    rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  };
  try {
    const port = await waitFor("Edge to start", async () => {
      const file = join(profile, "DevToolsActivePort");
      return existsSync(file)
        ? readFileSync(file, "utf8").split("\n")[0]?.trim() || undefined
        : undefined;
    });
    base = `http://127.0.0.1:${port}`;
    const targets = async (): Promise<Target[]> =>
      (await fetch(`${base}/json/list`)).json() as Promise<Target[]>;
    const newTab = async (url: string): Promise<Target> =>
      (
        await fetch(`${base}/json/new?${encodeURIComponent(url)}`, { method: "PUT" })
      ).json() as Promise<Target>;
    // The extension's service worker shows that dist/ was loaded, and gives its id.
    const worker = await waitFor("the extension to load", async () =>
      (await targets()).find((target) => target.url.endsWith("/service-worker.js")),
    );
    return {
      extensionId: new URL(worker.url).host,
      open: async (url) => Cdp.open((await newTab(url)).webSocketDebuggerUrl),
      openAs: async (store, url) => {
        // The page checks its browser as it loads, so pose as Chrome before going there.
        const page = await Cdp.open((await newTab("about:blank")).webSocketDebuggerUrl);
        if (store === "chrome") await poseAsChrome(page);
        await page.send("Page.navigate", { url });
        await waitFor(`${url} to load as ${store}`, async () =>
          (await page.evaluate("document.documentElement.dataset.browser")) === store
            ? true
            : undefined,
        );
        return page;
      },
      stop,
    };
  } catch (error) {
    await stop();
    throw error;
  }
}

// ---- making the shots ---------------------------------------------------------------

/** Writes one store's copy of a shot. */
function save(store: Store, file: string, png: Buffer): void {
  const dir = join(storeDir, store, "screenshots");
  mkdirSync(dir, { recursive: true });
  const out = join(dir, file);
  writeFileSync(out, png);
  console.log(`Wrote ${relative(root, out)}`);
}

/** Shows `html` in a new tab at `size` and returns the tab once fonts and images are in. */
async function openHtml(
  browser: Browser,
  html: string,
  size: { width: number; height: number },
): Promise<{ page: Cdp; done(): void }> {
  const file = join(tmpdir(), `kakozenchi-shot-${process.pid}-${Date.now()}.html`);
  writeFileSync(file, html);
  const page = await browser.open(pathToFileURL(file).href);
  await page.resize(size.width, size.height);
  await waitFor("the page to draw", async () =>
    (await page.evaluate(
      "document.fonts.ready.then(() => [...document.images].every((i) => i.complete))",
    )) === true
      ? true
      : undefined,
  );
  return {
    page,
    done: () => {
      page.close();
      rmSync(file, { force: true });
    },
  };
}

/** Captures the real side panel, once per store, after opening the shot's demo tabs. */
async function capturePanel(
  browser: Browser,
  shot: LivePanel,
  file: string,
): Promise<Record<Store, Buffer>> {
  // Demo pages: each just shows its own address.
  const server = createServer((request, response) => {
    response.setHeader("content-type", "text/html");
    response.end(`<title>${request.url}</title><p>${request.url}</p>`);
  }).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  try {
    const site = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const panelUrl = `chrome-extension://${browser.extensionId}/sidepanel/sidepanel.html`;
    const helper = await browser.open(panelUrl);
    await waitFor("an extension page", async () =>
      (await helper.evaluate("typeof chrome.tabs?.create")) === "function" ? true : undefined,
    );
    await shot.setup(helper, site);

    const captureAs = async (store: Store): Promise<Buffer> => {
      // The panel opens last in that window, so it is the window's visible tab.
      const panel = await browser.openAs(store, panelUrl);
      await panel.resize(PANEL.width, PANEL.height, shot.theme);
      await waitFor(`the panel to show what ${file} needs`, async () =>
        (await panel.evaluate(shot.ready)) === true ? true : undefined,
      );
      await shot.pose(panel);
      await sleep(300); // the hover fill's transition, if any
      const png = await panel.capture();
      await panel.send("Page.close"); // the next store's panel needs the same tabs open
      panel.close();
      return png;
    };
    const pngs = { edge: await captureAs("edge"), chrome: await captureAs("chrome") };
    helper.close();
    return pngs;
  } finally {
    server.close();
  }
}

/** A PNG's width and height, from its header. */
const pngSize = (png: Buffer) => ({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) });

/** The panel from a saved picture: the picture itself, or cut out where PANEL says. */
async function savedPanel(browser: Browser, savedIn: string): Promise<Buffer> {
  const png = readFileSync(join(sourceDir, savedIn));
  const { width, height } = pngSize(png);
  if (width === PANEL.width && height === PANEL.height) return png;
  if (width !== CANVAS.width || height !== CANVAS.height) {
    throw new Error(`${savedIn} is ${width} × ${height}: neither a panel nor a canvas.`);
  }
  const { page, done } = await openHtml(browser, imageHtml(png), CANVAS);
  try {
    return await page.capture({
      x: PANEL.left,
      y: PANEL.top,
      width: PANEL.width,
      height: PANEL.height,
    });
  } finally {
    done();
  }
}

async function makeShot(edge: string, shot: Shot): Promise<void> {
  const browser = await startEdge(edge);
  try {
    if (shot.kind === "page") {
      const url = `chrome-extension://${browser.extensionId}/${shot.path}`;
      for (const store of STORES) {
        const page = await browser.openAs(store, url);
        await page.resize(CANVAS.width, CANVAS.height, shot.theme);
        await waitFor(`${shot.path} to load`, async () =>
          (await page.evaluate(shot.ready)) === true ? true : undefined,
        );
        await page.evaluate("document.activeElement?.blur()");
        save(store, shot.file, await page.capture());
        page.close();
      }
      return;
    }
    let panels: Record<Store, Buffer>;
    if ("savedIn" in shot.panel) {
      const { savedIn } = shot.panel;
      panels = {
        edge: await savedPanel(browser, savedIn.edge),
        chrome: await savedPanel(browser, savedIn.chrome),
      };
    } else {
      panels = await capturePanel(browser, shot.panel, shot.file);
    }
    for (const store of STORES) {
      const { page, done } = await openHtml(
        browser,
        canvasHtml(shot.caption[store], panels[store]),
        CANVAS,
      );
      try {
        save(store, shot.file, await page.capture());
      } finally {
        done();
      }
    }
  } finally {
    await browser.stop();
  }
}

if (!existsSync(join(dist, "manifest.json"))) {
  throw new Error("dist/ isn't built. Run `npm run screenshots`, which builds first.");
}
const edge = findEdge();
for (const shot of SHOTS) await makeShot(edge, shot);
