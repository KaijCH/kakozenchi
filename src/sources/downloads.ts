import type { DownloadItem, DownloadState } from "../core/types";

const MAX_URL_FALLBACK_LENGTH = 200;

/** "C:\\Users\\me\\Downloads\\report.pdf" → "report.pdf" */
export function baseName(path: string): string {
  return path.split(/[\\/]/).pop() ?? path;
}

/**
 * Strips multi-megabyte payloads from data: URLs (e.g. canvas or image exports), keeping
 * only the media-type header ("data:image/png;base64") so search and tooltips stay fast.
 */
export function sanitizeDownloadUrl(url: string): string {
  if (!/^data:/i.test(url)) return url;
  const comma = url.indexOf(",");
  const header = comma >= 0 ? url.slice(0, comma) : url;
  return header.length > MAX_URL_FALLBACK_LENGTH
    ? `${header.slice(0, MAX_URL_FALLBACK_LENGTH)}…`
    : header;
}

function nameFromUrl(url: string): string {
  if (/^data:/i.test(url)) {
    const mediaType = /^data:([^;,]+)/i.exec(url)?.[1];
    return mediaType ? `data (${mediaType})` : "data download";
  }
  try {
    const name = decodeURIComponent(baseName(new URL(url).pathname));
    if (name) return name;
  } catch {
    // fall through
  }
  return url.length > MAX_URL_FALLBACK_LENGTH ? `${url.slice(0, MAX_URL_FALLBACK_LENGTH)}…` : url;
}

function parseTime(iso: string | undefined): number | undefined {
  if (!iso) return undefined;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? undefined : ms;
}

/**
 * Edge's download history. Read-only: the extension never opens a downloaded file or
 * its folder (docs/design.md §3.4), and it does not request the downloads.open permission.
 */
export async function loadDownloads(): Promise<DownloadItem[]> {
  // limit: 0 returns every entry instead of the default 1000.
  const downloads = await chrome.downloads.search({ orderBy: ["-startTime"], limit: 0 });
  return downloads.map((d) => {
    const rawUrl = d.finalUrl || d.url;
    const url = sanitizeDownloadUrl(rawUrl);
    const state = d.state as DownloadState;
    return {
      key: `download:${d.id}`,
      kind: "download",
      title: (d.filename && baseName(d.filename)) || nameFromUrl(rawUrl),
      time:
        state === "complete"
          ? (parseTime(d.endTime) ?? parseTime(d.startTime))
          : parseTime(d.startTime),
      downloadId: d.id,
      path: d.filename,
      url,
      exists: d.exists,
      state,
      bytesReceived: d.bytesReceived,
      totalBytes: d.totalBytes > 0 ? d.totalBytes : 0,
    };
  });
}
