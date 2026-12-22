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
3. In `edge://extensions/shortcuts`, check that Kakozenchi's two commands are set:
   open to `Ctrl+Shift+F`, close to `Ctrl+Shift+X`.
4. Have some test data ready: a few open tabs in two windows, a recently closed tab,
   a closed window, a few favorites, a finished download, and a download whose file
   you deleted. For "Duplicate tabs", some pages open more than once.

## Checklist

### Opening the side panel

| # | Do this | Expected |
|---|---|---|
| 1 | Panel closed: click into a web page and press `Ctrl+Shift+F`, then type | The side panel opens with an empty search box, and the typing goes into it (Edge 159.0.8154.59: every time). Note the Edge version and how many of about 10 presses work (design §5.3). `Ctrl+F6` then `Tab` should reach the box |
| 2 | Panel closed: click the toolbar icon | The side panel opens |
| 3 | Panel open with some text in the search: click into a web page, press `Ctrl+Shift+F` and type; then press `Ctrl+Shift+X`, then `Ctrl+Shift+F` | The first `Ctrl+Shift+F` briefly closes and reopens the panel (design §5.3): it comes back empty, with the cursor in the search box, so the typing goes there. The panel must end up open, not closed. `Ctrl+Shift+X` closes the panel; `Ctrl+Shift+F` then opens it with an empty search. `Ctrl+Shift+X` with the panel closed does nothing. Note how visible the flicker and the page's jump are. If a press doesn't work, open the **service worker** link on the extension's card in `edge://extensions` and copy the lines starting with "Kakozenchi:" |
| 4 | Open the panel before typing | Hint text: "Type to search …" |
| 5 | Open the panel, leave Edge alone for 2 minutes (the extension's background script goes to sleep), then press `Ctrl+Shift+X` | The panel closes, as in #3 |
| 6 | Type something, click into the page, then click into the search box | The text is kept |
| 7 | Press `Esc` with text, then `Esc` again on the empty box | First clears the text; the second does nothing, and the panel stays open |
| 8 | Open the panel in two windows, press `Ctrl+Shift+X` in one | Only that window's panel closes; `Ctrl+Shift+F` there opens it again |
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
| 28 | Open some tabs, make one in the middle active, then `Ctrl+click` a favorite | It opens right after the current tab, in the background; the current tab stays active |
| 29 | `Ctrl+click` three favorites A, B, C in a row | They sit after the current tab as `C B A` (§3.4) |
| 30 | Switch to a tab far from where a closed tab used to be, then `Ctrl+click` that closed tab | Its page opens right after the current tab, in the background, with no flash; the current tab stays active, and the closed tab is still listed |
| 31 | Hover an open tab and click its `×` | The tab closes; the row disappears |
| 32 | Select an open tab and press `Ctrl+Shift+Backspace` | Same as #31 |
| 33 | Hover a favorite and click its trash-can button; click **Cancel**. Click the trash can again and press `Esc`. Click it once more and click **Remove** | Each time the row greys out under a red **Remove** and a **Cancel** button, in light and dark alike, and nothing is removed yet. **Cancel** and `Esc` bring the row back, with the search kept. **Remove** removes the favorite from Edge's favorites (check the Favorites menu); the row disappears and nothing opens. The two buttons sit at the row's right end, with **Cancel** right where the trash can was, so double-clicking the trash can cancels instead of removing |

### Keys and appearance

| # | Do this | Expected |
|---|---|---|
| 34 | `↑` `↓`, `Ctrl+J` `Ctrl+K`, `Ctrl+Home` `Ctrl+End` | The selection moves |
| 35 | Select a result with the arrow keys, click the panel's empty area below the list, then press `/` | The cursor goes back to the search box; the text is kept |
| 36 | Switch Edge between Light and Dark (Settings → Appearance) | The panel follows |

### Settings

| # | Do this | Expected |
|---|---|---|
| 37 | Right-click the toolbar icon, choose **Extension options** | The settings page opens in a tab; the panel stays open |
| 38 | Turn off **Downloads** | Download rows leave the open panel's results at once |
| 39 | Set the theme to the opposite of Edge's | The settings page and the panel both switch |
| 40 | Add `Ctrl+N` to **Next result**, then try it in the panel | It moves the selection |
| 41 | Try to add plain `J` to **Next result** | Refused, with a message saying why |
| 42 | Look at the **Shortcuts to open and close Kakozenchi** section | It shows `Ctrl+Shift+F` to open (or refocus) and `Ctrl+Shift+X` to close, and says what to do if Edge leaves the cursor in the page |
| 43 | Click **Change in Edge…** | Edge's shortcuts page opens (or the page says how to get there) |
| 44 | Change either shortcut there, then come back to the settings tab | The new shortcut shows without reloading |
| 45 | **Reset all settings**, then confirm | Everything is back to the defaults |

### Duplicate tabs

Have two windows open. Close the panel's search first: the buttons show only with an
empty search (design §3.5, §5.4).

| # | Do this | Expected |
|---|---|---|
| 46 | Open each page once, no duplicates | No buttons: the panel looks as before, with only the hint |
| 47 | In this window, open the same page three times (one of them with `#something` at the end), and two `edge://newtab/` pages | **Close 3 duplicate tabs in this window** and **… in all windows** appear, one above the other and half a button apart, the first one's top edge a third of the way down the panel. Make the panel narrower: a label too long for one line wraps onto a second, and nothing is cut off |
| 48 | Open a copy of one of those pages in the other window too | Within a moment, only the "all windows" number goes up |
| 49 | Click **Close … in this window** | The copies in this window close at once (not one after another), except the tab you were on; "Closed 3 duplicate tabs" shows above the buttons for 2 seconds. The "this window" button disappears; the "all windows" button stays exactly where it was. The closed tabs are listed when you search for them |
| 50 | Pin one copy, play sound in another (a video), then click **… in all windows** | The pinned tab and the one playing sound stay open; the other window's copies close. A window that held nothing but duplicates closes; note whether its entry in Edge's recently closed list (and the panel's) brings back the whole window |
| 51 | Reach a button with `Tab` and press `Enter` | Its tabs close; when the button disappears, the cursor is back in the search box |
| 52 | Type in the search box, then press `Esc` | The buttons hide while there is text, and come back with the right numbers |
| 53 | Turn off **Show duplicate-tab buttons**, then on again | The buttons disappear from the open panel, then come back |
| 54 | Give **Close duplicate tabs in this window** a key in the settings; press it with duplicates, then with none | It closes them, then shows "No duplicate tabs"; with text in the search box it does nothing |

## Screenshots

If the side panel's look changed in this release (colours, spacing, the duplicate-tab
buttons), run `npm run screenshots`. It remakes store shot 4 from the new build; look
at `store/screenshots/04-duplicate-tabs.png` before committing it. Shots 1 to 3 were
made by hand: if they no longer match the panel, remake them as
[store/listing.md](../store/listing.md) describes.

## Recording results

Note the Edge version (`edge://version`) and any failures in the release commit's
message. A failure that doesn't block the release goes under **Known limitations** in
the [changelog](../CHANGELOG.md). For checks that say "note what happens", write the
answer into [docs/design.md](design.md) where it is marked **(to verify)**. Add a
check here whenever a feature is added that only Edge can show.
