import { describe, expect, it } from "vitest";
import { formatTime, isoDate, timeLabel } from "../src/core/time";
import { download, favorite, tab } from "./helpers";

// Dates are built in local time, so the tests pass in any time zone.
const at = (y: number, mo: number, d: number, h = 0, mi = 0) =>
  new Date(y, mo - 1, d, h, mi).getTime();
const NOW = at(2026, 12, 4, 15, 30);
const fmt = (ms: number) => formatTime(ms, NOW, "smart", "en-US");

describe("formatTime (smart)", () => {
  it("shows recent times relative to now", () => {
    expect(fmt(NOW - 20_000)).toBe("Just now");
    expect(fmt(NOW - 5 * 60_000)).toBe("5 min ago");
    expect(fmt(NOW - 59 * 60_000)).toBe("59 min ago");
  });

  it("shows today, yesterday, this year and earlier years", () => {
    expect(fmt(at(2026, 12, 4, 9, 41))).toBe("Today 09:41");
    expect(fmt(at(2026, 12, 3, 14, 2))).toBe("Yesterday 14:02");
    expect(fmt(at(2026, 11, 28, 14, 2))).toBe("Nov 28 14:02");
    expect(fmt(at(2025, 11, 28, 14, 2))).toBe("2025-11-28");
  });

  it("handles yesterday across a month boundary", () => {
    const now = at(2026, 3, 1, 10);
    expect(formatTime(at(2026, 2, 28, 23, 59), now, "smart", "en-US")).toBe("Yesterday 23:59");
  });

  it("treats small clock skew into the future as now or today", () => {
    expect(fmt(NOW + 30_000)).toBe("Just now");
    expect(fmt(NOW + 10 * 60_000)).toBe("Today 15:40");
  });
});

describe("formatTime (absolute)", () => {
  it("always shows date and time", () => {
    expect(formatTime(at(2026, 12, 4, 9, 41), NOW, "absolute")).toBe("2026-12-04 09:41");
  });
});

describe("timeLabel", () => {
  it("says Current tab for the tab showing in this window, and names other windows' tabs", () => {
    const here = tab("x", { active: true, windowId: 1, time: NOW - 1 });
    const there = tab("y", { active: true, windowId: 2, time: NOW - 1 });
    const hidden = tab("z", { active: false, windowId: 2, time: NOW - 5 * 60_000 });
    expect(timeLabel(here, NOW, "smart", "en-US", 1)).toBe("Current tab");
    expect(timeLabel(there, NOW, "smart", "en-US", 1)).toBe("Showing in other window");
    expect(timeLabel(hidden, NOW, "smart", "en-US", 1)).toBe("5 min ago");
  });

  it("calls every showing tab Current tab when the window isn't known", () => {
    const there = tab("y", { active: true, windowId: 2, time: NOW - 1 });
    expect(timeLabel(there, NOW, "smart")).toBe("Current tab");
  });

  it("shows download progress and failures", () => {
    const going = download("a.zip", { state: "in_progress", bytesReceived: 45, totalBytes: 100 });
    expect(timeLabel(going, NOW, "smart")).toBe("Downloading 45%");
    const unknownSize = download("a.zip", { state: "in_progress", totalBytes: 0 });
    expect(timeLabel(unknownSize, NOW, "smart")).toBe("Downloading");
    // A failed download shows when it started, then "Failed"; with no time, just "Failed".
    const failed = download("a.zip", { state: "interrupted", time: NOW - 5 * 60_000 });
    expect(timeLabel(failed, NOW, "smart")).toBe("5 min ago · Failed");
    expect(timeLabel(download("a.zip", { state: "interrupted" }), NOW, "smart")).toBe("Failed");
  });

  it("shows when a favorite was added if it was never opened", () => {
    const added = favorite("x", { timeSource: "added", time: at(2026, 3, 3, 8) });
    expect(timeLabel(added, NOW, "smart", "en-US")).toBe("Added Mar 3");
    const old = favorite("x", { timeSource: "added", time: at(2024, 3, 3, 8) });
    expect(timeLabel(old, NOW, "smart", "en-US")).toBe("Added 2024-03-03");
    const used = favorite("x", { timeSource: "lastUsed", time: at(2026, 12, 4, 9, 0) });
    expect(timeLabel(used, NOW, "smart", "en-US")).toBe("Today 09:00");
  });

  it("shows a dash when there is no time", () => {
    expect(timeLabel(tab("x"), NOW, "smart")).toBe("—");
  });
});

describe("isoDate", () => {
  it("zero-pads month and day", () => expect(isoDate(at(2026, 3, 3))).toBe("2026-03-03"));
});
