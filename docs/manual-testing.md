# Manual testing in Edge

The automated tests (`npm test`) check matching, ranking, the side panel and the
settings page in a simulated page with Edge's APIs faked. They can't check Edge
itself: shortcuts, permissions, icons, themes, the side panel's behaviour, or what the
real APIs return. Run this checklist in Edge before each release, and after changes
to the manifest, the background script or anything that calls `chrome.*`.

## Setup

1. Run `npm run build`.
2. In `edge://extensions`, load `dist/` with **Load unpacked**, or click **Reload** on
   the Kakozenchi card if it's already loaded. Close and reopen the side panel after
   a reload.
3. In `edge://extensions/shortcuts`, check that Kakozenchi's command is set to
   `Ctrl+Shift+F`.
4. Have some test data ready: a few open tabs in two windows, a recently closed tab,
   a closed window, a few favorites, a finished download, and a download whose file
   you deleted.

## Checklist

### Opening the side panel

| # | Do this | Expected |
|---|---|---|
| 1 | Panel closed: click into a web page and press `Ctrl+Shift+F` | The side panel opens with an empty search box. Known limitation (design §5.3): Edge often leaves the cursor in the page. Note how many of about 10 presses put it in the search box, and the Edge version; `Ctrl+F6` then `Tab` should reach the box |
| 2 | Panel closed: click the toolbar icon | The side panel opens |
| 3 | Panel open: press `Ctrl+Shift+F`, then press it again | The first press closes the panel; the second opens it with an empty search. If a press does nothing, open the **service worker** link on the extension's card in `edge://extensions` and copy the lines starting with "Kakozenchi:" |
| 4 | Open the panel before typing | Hint text: "Type to search …" |
| 5 | Open the panel, leave Edge alone for 2 minutes (the extension's background script goes to sleep), then press `Ctrl+Shift+F` | The panel closes, as in #3 |
| 6 | Type something, click into the page, then click into the search box | The text is kept |
| 7 | Press `Esc` with text, then `Esc` again on the empty box | First clears the text; the second does nothing, and the panel stays open |
| 8 | Open the panel in two windows, press `Ctrl+Shift+F` in one | Only that window's panel closes; pressing again there opens it |
| 9 | Drag the panel's edge to a new width, close the panel, open it again | Note whether Edge kept the width |
| 10 | Make the panel as narrow as Edge allows | Titles wrap to at most two lines, longer ones end with "…", and hovering a row shows the whole title; each time is on one line under its title; nothing overlaps |
| 11 | Look at the icons left of each title | The type icon and the site icon look the same height, about 70% of a text line, and sharp |

### Searching

| # | Do this | Expected |
|---|---|---|
| 12 | Type a word that appears in a tab title, a download name and a favorite | All three types appear in one list, each with its type icon |
| 13 | Search `abc-123` with items named `abc.123` or `abc_123` | They match. Open tabs come first, then downloads, favorites and closed tabs; within each, titles containing `abc-123` exactly come first, then newest first. With only a few results, rows keep their normal height and the empty space stays below them |
| 14 | Look at the second column | Sites' own icons, and file-type icons for downloads (not only plain globes) |
| 15 | Look at the dim line under each title | Open tab: "Current tab" (the tab showing next to this panel), "Showing in other window" (the tab showing in another window) or a time; closed tab: when it was closed; download: when downloaded; favorite: last opened, or "Added …" |
| 16 | Search for a deleted download, then for a failed one (cancel a download to make one) | Both rows are greyed out; the failed one's line under the title reads like "5 min ago · Failed" |
| 17 | Search for something with more than 100 results | A "Show … more" button appears and works |

### Live updates

| # | Do this | Expected |
|---|---|---|
| 18 | With results showing, close one of the listed tabs from Edge's tab strip | Its row disappears; the search text stays |
| 19 | Open a new tab whose title matches the search | It appears in the list |
| 20 | Select a row with the arrow keys, then open a tab elsewhere | The same row stays selected |
| 21 | Start a download that matches the search | It appears, and its time updates when it finishes |

### Actions

| # | Do this | Expected |
|---|---|---|
| 22 | `Enter` on an open tab in the other window | Edge switches to that tab and window; the panel stays open |
| 23 | `Enter` on a recently closed tab | It reopens |
| 24 | `Enter` on a tab from a closed window | That tab reopens (or opens by its address) |
| 25 | `Enter` on a favorite | It opens in a new tab |
| 26 | `Ctrl+Enter` on a favorite | It opens in the current tab |
| 27 | `Enter` or click on a download, existing and deleted | Nothing happens: no file, no folder |
| 28 | Hover an open tab and click its `×` | The tab closes; the row disappears |
| 29 | Select an open tab and press `Ctrl+Shift+Backspace` | Same as #28 |
| 30 | Hover a favorite and click its trash-can button | The favorite is removed from Edge's favorites (check the Favorites menu); the row disappears and nothing opens |

### Keys and appearance

| # | Do this | Expected |
|---|---|---|
| 31 | `↑` `↓`, `Ctrl+J` `Ctrl+K`, `Ctrl+Home` `Ctrl+End` | The selection moves |
| 32 | Select a result with the arrow keys, click the panel's empty area below the list, then press `/` | The cursor goes back to the search box; the text is kept |
| 33 | Switch Edge between Light and Dark (Settings → Appearance) | The panel follows |

### Settings

| # | Do this | Expected |
|---|---|---|
| 34 | Right-click the toolbar icon, choose **Extension options** | The settings page opens in a tab; the panel stays open |
| 35 | Turn off **Downloads** | Download rows leave the open panel's results at once |
| 36 | Set the theme to the opposite of Edge's | The settings page and the panel both switch |
| 37 | Add `Ctrl+N` to **Next result**, then try it in the panel | It moves the selection |
| 38 | Try to add plain `J` to **Next result** | Refused, with a message saying why |
| 39 | Look at the **Shortcut to open and close Kakozenchi** section | It says the shortcut opens the panel or closes it if open, and notes the cursor limitation |
| 40 | Click **Change in Edge…** | Edge's shortcuts page opens (or the page says how to get there) |
| 41 | Change the shortcut there, then come back to the settings tab | The new shortcut shows without reloading |
| 42 | **Reset all settings**, then confirm | Everything is back to the defaults |

## Recording results

Note the Edge version (`edge://version`) and any failures in the release commit's
message. A failure that doesn't block the release goes under **Known limitations** in
the [changelog](../CHANGELOG.md). For checks that say "note what happens", write the
answer into [docs/design.md](design.md) where it is marked **(to verify)**. Add a
check here whenever a feature is added that only Edge can show.
