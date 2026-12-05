// Global shortcuts (docs/design.md §6.1).
//
// `focus-search` (Alt+Shift+F by default) puts the cursor in the search box. In phase 1
// that means opening the popup, whose search box focuses itself. Phase 3 adds the
// side-panel branch.
//
// action.openPopup() must be called while the shortcut still counts as a user action,
// so nothing may be awaited before it.
chrome.commands.onCommand.addListener((command) => {
  if (command !== "focus-search") return;
  chrome.action.openPopup().catch((error: unknown) => {
    console.warn("focus-search: action.openPopup() failed", error);
  });
});
