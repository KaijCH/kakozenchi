# Manual testing in Edge and Chrome

The automated tests (`npm test`) check matching, ranking, the side panel and the
settings page in a simulated page with the browser's APIs faked. They can't check the
browsers themselves: shortcuts, permissions, icons, themes, the side panel's behaviour, or
what the real APIs return. Run this checklist in Edge and in Chrome before each release,
and after changes to the manifest, the background script or anything that calls `chrome.*`.

## Setup

1. Run `npm run build`.
2. In `edge://extensions`, load `dist/` with **Load unpacked**, or click **Reload** on
   the Kakozenchi card if it's already loaded. Close and reopen the side panel after
   a reload.
3. In `edge://extensions/shortcuts`, check that Kakozenchi's three commands are set:
   open to `Ctrl+Shift+F`, close to `Ctrl+Shift+X`, and switch to the tab used last
   to `Ctrl+Shift+Insert`.
4. Have some test data ready: a few open tabs in two windows, a recently closed tab,
   a closed window, a few favorites, a finished download, and a download whose file
   you deleted. For "Duplicate tabs", some pages open more than once.

**In Chrome,** load the same `dist/` in `chrome://extensions` and run the same checks, plus
A to I below. The checklist uses Edge's names; the
[README](../README.md#in-chrome) lists Chrome's.

## Checklist

### Opening the side panel

| # | Do this | Expected |
|---|---|---|
| 1 | Panel closed: click into a web page and press `Ctrl+Shift+F`, then type | The side panel opens with an empty search box, and the typing goes into it (Edge 159.0.8154.59: every time). Note the Edge version and how many of about 10 presses work (design §5.3). `Ctrl+F6` then `Tab` should reach the box |
| 2 | Panel closed: click the toolbar icon | The side panel opens |
| 3 | Panel open with some text in the search: click into a web page, press `Ctrl+Shift+F` and type; then press `Ctrl+Shift+X`, then `Ctrl+Shift+F` | The first `Ctrl+Shift+F` briefly closes and reopens the panel (design §5.3): it comes back empty, with the cursor in the search box, so the typing goes there. The panel must end up open, not closed. `Ctrl+Shift+X` closes the panel; `Ctrl+Shift+F` then opens it with an empty search. `Ctrl+Shift+X` with the panel closed does nothing. Note how visible the flicker and the page's jump are. If a press doesn't work, open the **service worker** link on the extension's card in `edge://extensions` and copy the lines starting with "Kakozenchi:". **Known problem** (design §5.3, 2026-12-23): in Chrome the first `Ctrl+Shift+F` keeps the old search and the box loses the cursor, and in Edge the cursor sometimes doesn't arrive or the panel is slow to come back. Note what happens, but it isn't a new failure |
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
| 16 | Search for a deleted download, then for a failed one (cancel a download to make one), then for a recently closed tab | All three rows are greyed out, in light and dark alike; the failed one's line under the title reads like "5 min ago · Failed". Move the selection onto each with the arrow keys: the selection fill shows as clearly as on an open tab. The closed tab still reopens on `Enter` |
| 17 | Search for something with more than 100 results | A "Show … more" button appears and works |
| 68 | Search `abc - 123` with the items of #13, then `C++` with a tab about C++ open | `abc - 123` finds the same items as `abc 123`. `C++` finds only titles with `C++` in them, and highlights all three characters |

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

**In Chrome,** also check its own look (design §5.1, §5.2), in light and in dark. Open
Chrome's Bookmarks side panel first, to compare. These checks have letters so that the
numbers below don't move:

| # | Do this | Expected |
|---|---|---|
| A | With Chrome's default theme, search for something with a few results | The background, the white (dark: lighter grey) search box and card, and the text colors match Chrome's Bookmarks panel. The card ends just below the last row |
| B | Search for something with many results; press `Ctrl+End`, then `Ctrl+Home` | The card scrolls, and all four of its corners stay round, also beside the scrollbar. The selected row stops a little short of the card's edge |
| C | Search for something that isn't there | "No matches." and no empty card |
| D | Hover a tab's `×`, then click a bookmark's trash can | The hover shape is a circle. **Cancel** covers the trash can, and its right edge is where the trash can's was, also in a narrow panel |
| E | With duplicate tabs open, click **Close … duplicate tabs** and keep the pointer on it | The button fades but stays blue (it can be too quick to see) |
| F | Open the settings page, and zoom out until the page is shorter than the window | One card on a light grey (dark: dark grey) background, with no pale blue anywhere |
| G | Set **Theme** to the opposite of Chrome's | Both pages switch completely, including the settings card's edge |
| H | Look at the search box, then click into a web page and click the magnifying glass in the box | The magnifying glass is at the start of the box, clear of the text. Clicking it puts the cursor in the box |
| I | Search for something found in all four sources | The icons are Chrome's kind: a tab, a download arrow over a tray, a star and a clock, all about as wide as the site icons beside them. A site without an icon may show Chrome's own globe |

### Settings

| # | Do this | Expected |
|---|---|---|
| 37 | Right-click the toolbar icon, choose **Extension options** | The settings page opens in a tab; the panel stays open |
| 38 | Turn off **Downloads** | Download rows leave the open panel's results at once |
| 39 | Set the theme to the opposite of Edge's | The settings page and the panel both switch |
| 40 | Add `Ctrl+N` to **Next result**, then try it in the panel | It moves the selection |
| 41 | Try to add plain `J` to **Next result** | Refused, with a message saying why |
| 42 | Look at the **Shortcuts in browser** section | It shows `Ctrl+Shift+F` to open (or refocus), `Ctrl+Shift+X` to close and `Ctrl+Shift+Insert` to switch to the tab used last, and says what to do if Edge leaves the cursor in the page |
| 43 | Click **Change in browser…** | Edge's shortcuts page opens (or the page says to type `edge://extensions/shortcuts`; in Chrome, `chrome://extensions/shortcuts`). The settings page and the panel say "favorites" in Edge and "bookmarks" in Chrome (design §5.5), also in tooltips and in the question before removing one |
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

### Switching to the tab used last

New in version 1.2.0 (design §3.6, §6.1). The shortcut only looks in the window it
is pressed in (revised 2026-12-23). Have two windows with a few tabs each. Checks
marked **note** decide a "(to verify)" in the design: write the answer there.

| # | Do this | Expected |
|---|---|---|
| 55 | **Fresh install:** load `dist/` in a new Edge profile and open `edge://extensions/shortcuts` | **Switch to the tab you used last in this window** is set to `Ctrl+Shift+Insert` (headless Edge 159 set the key, 2026-12-22, when the description still said "in any window") |
| 56 | In a web page, then in Gmail or Outlook on the web while writing a message, press `Ctrl+Shift+Insert` with the extension turned off | Nothing happens: no paste, no menu (**note** anything that does) |
| 57 | In one window, go from tab A to tab B, then press the key 5 times quickly | It swaps A, B, A, B, A, and never reaches a third tab |
| 58 | In window 1 go from tab A to tab C. Then use tab B in window 2, click back into window 1 and press the key | It goes to A in window 1; window 2 stays where it is, though B was used more recently |
| 59 | A window with only one tab, while other windows have several: press the key there | Nothing happens and the window doesn't change; the service worker's log has one "Kakozenchi:" line saying there's no other tab |
| 60 | On tab A, go to tab C. Middle-click a link in C to open it in a background tab, don't look at it, press the key. Then: on A, middle-click a link, go to C, press the key | First: back to A (the background tab is skipped). Second: it goes to the background tab, the known weakness (design §3.6) |
| 61 | Drag a tab from window 2 into window 1, look at it, switch to another tab of window 1, press the key | **Note:** it goes to the dragged tab |
| 62 | Allow Kakozenchi in InPrivate, open an InPrivate window, and go between it and a normal window; press the key in each. Then disallow InPrivate and press it in the InPrivate window | Each press stays in its own window, so it never switches between an InPrivate tab and a normal one. **Note** whether the key does anything at all when InPrivate isn't allowed |
| 63 | The previous tab is asleep, or in a collapsed tab group | It wakes and reloads; the group opens |
| 64 | Press the key while the cursor is in the side panel, then in DevTools | It switches as from that window's current tab |
| 65 | Use Edge's split screen with two tabs side by side, and press the key; then restart Edge and press it before changing tab | **Note** what happens in split screen, and whether after the restart it switches or does nothing (all reopened tabs skipped, design §3.6) |
| 66 | **Update:** load the 1.1.x build unpacked, then put the new build in the same folder and click **Reload**; open `edge://extensions/shortcuts` | **Note** whether the key is set or "Not set" (design §6.1). This is only the closest test before release: confirm with the real store update |
| 67 | Look at the settings page's **Shortcuts in browser** section, then change the key in Edge and come back | It shows `Ctrl+Shift+Insert` ("Not set" if none), then the new key without reloading |

## Screenshots

If the side panel's look changed in this release (colours, spacing, the duplicate-tab
buttons, the settings page), run `npm run screenshots`. It remakes the store shots in
`store/edge/screenshots/` and `store/chrome/screenshots/` from the new build; look at
them before committing. Shots 3 (settings) and 4 (duplicate tabs) come from the build
itself. The panels of shots 1 and 2 come from pictures in
`store/shared/screenshot-sources/`, one per store: if the panel no longer looks like them,
take those again, as [store/edge/listing.md](../store/edge/listing.md#screenshots) and
[store/chrome/listing.md](../store/chrome/listing.md#screenshots) describe. If a store's look
didn't change, keep its committed shots: new ones can differ in ways nobody can see.

## Recording results

Note the Edge and Chrome versions (`edge://version`, `chrome://version`) and any
failures in the release commit's message. A failure that doesn't block the release goes
under **Known limitations** in the [changelog](../CHANGELOG.md). For checks that say
"note what happens", write the answer into [docs/design.md](design.md) where it is
marked **(to verify)**. Add a check here whenever a feature is added that only a real
browser can show.
