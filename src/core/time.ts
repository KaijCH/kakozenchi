// The time shown under each title (docs/design.md §5.1). All dates are in the
// computer's local time zone.
import type { SearchItem } from "./types";

export type TimeFormat = "smart" | "absolute";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const pad = (n: number) => String(n).padStart(2, "0");

function startOfDay(ms: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** "2025-11-28" */
export function isoDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "09:41" (24-hour). */
export function clockTime(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** "Nov 28" in the given locale. */
function monthDay(ms: number, locale: string | undefined): string {
  return new Intl.DateTimeFormat(locale, { month: "short", day: "numeric" }).format(ms);
}

/**
 * Smart format: "Just now", "5 min ago", "Today 09:41", "Yesterday 14:02",
 * "Nov 28 14:02" (this year), "2025-11-28" (earlier years).
 * Absolute format: "2025-11-28 14:02".
 */
export function formatTime(ms: number, now: number, format: TimeFormat, locale?: string): string {
  if (format === "absolute") return `${isoDate(ms)} ${clockTime(ms)}`;

  const ago = now - ms;
  if (Math.abs(ago) < MINUTE) return "Just now";
  if (ago > 0 && ago < HOUR) return `${Math.floor(ago / MINUTE)} min ago`;

  const today = startOfDay(now);
  const day = startOfDay(ms);
  if (day >= today) return `Today ${clockTime(ms)}`; // also covers small clock skew
  const yesterday = startOfDay(today - 1);
  if (day === yesterday) return `Yesterday ${clockTime(ms)}`;
  if (new Date(ms).getFullYear() === new Date(now).getFullYear()) {
    return `${monthDay(ms, locale)} ${clockTime(ms)}`;
  }
  return isoDate(ms);
}

/** A date with no time of day: "Nov 28" this year, otherwise "2025-11-28". */
function formatDate(ms: number, now: number, format: TimeFormat, locale?: string): string {
  if (format === "smart" && new Date(ms).getFullYear() === new Date(now).getFullYear()) {
    return monthDay(ms, locale);
  }
  return isoDate(ms);
}

/**
 * The text of an item's time line, including the special cases in docs/design.md §5.1.
 * `windowId` is the window the list is shown in: the tab showing there is the
 * "Current tab", and a tab showing in any other window is "Showing in other window".
 * If the window isn't known, every showing tab is called "Current tab".
 */
export function timeLabel(
  item: SearchItem,
  now: number,
  format: TimeFormat,
  locale?: string,
  windowId?: number,
): string {
  if (item.kind === "tab" && item.active) {
    return windowId === undefined || item.windowId === windowId
      ? "Current tab"
      : "Showing in other window";
  }
  if (item.kind === "download") {
    if (item.state === "in_progress") {
      return item.totalBytes > 0
        ? `Downloading ${Math.floor((item.bytesReceived / item.totalBytes) * 100)}%`
        : "Downloading";
    }
    if (item.state === "interrupted") {
      return item.time === undefined
        ? "Failed"
        : `${formatTime(item.time, now, format, locale)} · Failed`;
    }
  }
  if (item.time === undefined) return "—";
  if (item.kind === "favorite" && item.timeSource === "added") {
    return `Added ${formatDate(item.time, now, format, locale)}`;
  }
  return formatTime(item.time, now, format, locale);
}

/** The full timestamp for tooltips, e.g. "11/28/2025, 2:02:13 PM" in the given locale. */
export function fullTimestamp(ms: number, locale?: string): string {
  return new Date(ms).toLocaleString(locale);
}
