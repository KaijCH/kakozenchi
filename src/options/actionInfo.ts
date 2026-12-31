import type { ActionName } from "../core/keymap";
import type { Browser } from "../ui/browser";

export interface ActionInfo {
  label: string;
  /** When the action applies. */
  when?: string;
}

/** What each key action does, for the settings page, in the browser's own words. */
export function actionInfo({ saved }: Browser): Record<ActionName, ActionInfo> {
  return {
    "selection.next": { label: "Next result" },
    "selection.prev": { label: "Previous result" },
    "selection.first": { label: "First result" },
    "selection.last": { label: "Last result" },
    "result.activate": { label: "Open the selected result" },
    "result.secondary": { label: "Open in the current tab", when: `on a ${saved.one}` },
    "tab.close": { label: "Close the selected tab", when: "on an open tab" },
    "favorite.remove": { label: `Remove the selected ${saved.one}`, when: `on a ${saved.one}` },
    "query.focus": { label: "Go back to the search box", when: "when the cursor is elsewhere" },
    "query.clear": { label: "Clear the search", when: "when there is text" },
    "duplicates.closeInWindow": {
      label: "Close duplicate tabs in this window",
      when: "when the search box is empty",
    },
    "duplicates.closeInAll": {
      label: "Close duplicate tabs in all windows",
      when: "when the search box is empty",
    },
  };
}
