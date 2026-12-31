// Says which browser the page runs in: <html data-browser="edge" | "chrome">. Edge is
// "edge"; every other Chromium browser is "chrome" (docs/design.md §5.5).
//
// A plain script in the <head>, not part of the bundle, because it must run before the
// page is first drawn; module scripts can run after that. It is the only place that
// detects the browser: the rest of the code reads the attribute (src/ui/browser.ts).
{
  const brands = navigator.userAgentData?.brands ?? [];
  const isEdge =
    brands.some(({ brand }) => brand === "Microsoft Edge") || navigator.userAgent.includes("Edg/");
  document.documentElement.dataset.browser = isEdge ? "edge" : "chrome";
}
