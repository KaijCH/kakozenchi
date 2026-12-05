import type { DownloadItem, DownloadState } from "../core/types";

/** "C:\\Users\\me\\Downloads\\report.pdf" → "report.pdf" */
export function baseName(path: string): string {
  return path.split(/[\\/]/).pop() ?? path;
}

function nameFromUrl(url: string): string {
  try {
    return decodeURIComponent(baseName(new URL(url).pathname)) || url;
  } catch {
    return url;
  }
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
    const url = d.finalUrl || d.url;
    const state = d.state as DownloadState;
    return {
      key: `download:${d.id}`,
      kind: "download",
      title: (d.filename && baseName(d.filename)) || nameFromUrl(url),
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
