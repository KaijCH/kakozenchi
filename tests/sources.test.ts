// The duplicate-tab listener (docs/design.md §5.4, "Counting"), with Edge's events faked.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { watchDuplicateTabs } from "../src/sources";
import { loadDownloads, sanitizeDownloadUrl } from "../src/sources/downloads";

type Listener = (...args: unknown[]) => void;

function fakeEvent() {
  const listeners = new Set<Listener>();
  return {
    addListener: (l: Listener) => listeners.add(l),
    removeListener: (l: Listener) => listeners.delete(l),
    fire: (...args: unknown[]) => listeners.forEach((l) => l(...args)),
    get count() {
      return listeners.size;
    },
  };
}

let tabs: Record<string, ReturnType<typeof fakeEvent>>;

beforeEach(() => {
  vi.useFakeTimers();
  tabs = Object.fromEntries(
    ["onCreated", "onRemoved", "onActivated", "onAttached", "onReplaced", "onUpdated"].map((n) => [
      n,
      fakeEvent(),
    ]),
  );
  vi.stubGlobal("chrome", { tabs });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("watchDuplicateTabs", () => {
  it("calls back once, 250 ms after the last of a burst of events", () => {
    const onChange = vi.fn();
    watchDuplicateTabs(onChange);
    tabs.onRemoved?.fire(1);
    tabs.onRemoved?.fire(2);
    vi.advanceTimersByTime(200);
    tabs.onCreated?.fire({});
    vi.advanceTimersByTime(249);
    expect(onChange).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onChange).toHaveBeenCalledOnce();
  });

  it("counts again for a new address, pinning and sound, not for loading or sleeping", () => {
    const onChange = vi.fn();
    watchDuplicateTabs(onChange);
    for (const info of [
      { status: "loading" },
      { title: "x" },
      { discarded: true },
      { favIconUrl: "x" },
    ]) {
      tabs.onUpdated?.fire(1, info);
    }
    vi.advanceTimersByTime(1000);
    expect(onChange).not.toHaveBeenCalled();
    for (const info of [{ url: "https://a.com" }, { pinned: true }, { audible: false }]) {
      tabs.onUpdated?.fire(1, info);
      vi.advanceTimersByTime(250);
    }
    expect(onChange).toHaveBeenCalledTimes(3);
  });

  it("stops listening, and drops a call still waiting", () => {
    const onChange = vi.fn();
    const stop = watchDuplicateTabs(onChange);
    tabs.onActivated?.fire({});
    stop();
    vi.advanceTimersByTime(1000);
    expect(onChange).not.toHaveBeenCalled();
    for (const event of Object.values(tabs)) expect(event.count).toBe(0);
  });
});

describe("loadDownloads & sanitizeDownloadUrl", () => {
  it("strips payloads from data: URLs and uses a short fallback title when filename is empty", async () => {
    const hugeDataUrl = `data:image/png;base64,${"A".repeat(50_000)}`;
    const bareDataUrl = `data:,${"x".repeat(50_000)}`;
    const longHttpUrl = `https://example.com/?q=${"b".repeat(500)}`;

    expect(sanitizeDownloadUrl(hugeDataUrl)).toBe("data:image/png;base64");
    expect(sanitizeDownloadUrl("https://example.com/report.pdf")).toBe(
      "https://example.com/report.pdf",
    );

    vi.stubGlobal("chrome", {
      downloads: {
        search: vi.fn().mockResolvedValue([
          {
            id: 1,
            filename: "",
            finalUrl: hugeDataUrl,
            url: hugeDataUrl,
            state: "interrupted",
            exists: false,
            bytesReceived: 0,
            totalBytes: -1,
            startTime: "2026-12-01T10:00:00.000Z",
          },
          {
            id: 2,
            filename: "C:\\Downloads\\chart.png",
            finalUrl: hugeDataUrl,
            url: hugeDataUrl,
            state: "complete",
            exists: true,
            bytesReceived: 100,
            totalBytes: 100,
            startTime: "2026-12-01T10:00:00.000Z",
            endTime: "2026-12-01T10:00:05.000Z",
          },
          {
            id: 3,
            filename: "",
            finalUrl: bareDataUrl,
            url: bareDataUrl,
            state: "in_progress",
            exists: true,
            bytesReceived: 10,
            totalBytes: 20,
            startTime: "2026-12-01T10:00:00.000Z",
          },
          {
            id: 4,
            filename: "",
            finalUrl: longHttpUrl,
            url: longHttpUrl,
            state: "complete",
            exists: true,
            bytesReceived: 10,
            totalBytes: 10,
            startTime: "2026-12-01T10:00:00.000Z",
          },
        ]),
      },
    });

    const items = await loadDownloads();
    expect(items[0]).toMatchObject({ title: "data (image/png)", url: "data:image/png;base64" });
    expect(items[1]).toMatchObject({ title: "chart.png", url: "data:image/png;base64" });
    expect(items[2]).toMatchObject({ title: "data download", url: "data:" });
    expect(items[3]?.title.length).toBeLessThanOrEqual(201);
    expect(items[3]?.title.endsWith("…")).toBe(true);
  });
});
