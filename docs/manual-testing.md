# Manual testing in Edge

The automated tests (`npm test`) check matching, ranking and the popup's behaviour in
a simulated page with Edge's APIs faked. They can't check Edge itself: shortcuts,
permissions, icons, themes, or what the real APIs return. Run this checklist in Edge
before each release, and after changes to the manifest, the background script or
anything that calls `chrome.*`.

## Setup

1. Run `npm run build`.
2. In `edge://extensions`, load `dist/` with **Load unpacked**, or click **Reload** on
   the Kakozenchi card if it's already loaded.
3. In `edge://extensions/shortcuts`, check that Kakozenchi's command is set to
   `Alt+Shift+F`.
4. Have some test data ready: a few open tabs in two windows, a recently closed tab,
   a closed window, a few favorites, a finished download, and a download whose file
   you deleted.

## Checklist

### Opening

| # | Do this | Expected |
|---|---|---|
| 1 | Click into a web page and press `Alt+Shift+F` | The popup opens with the cursor in the search box |
| 2 | Click the toolbar icon | Same |
| 3 | Open the popup before typing | Hint text: "Type to search …" |

### Searching

| # | Do this | Expected |
|---|---|---|
| 4 | Type a word that appears in a tab title, a download name and a favorite | All three types appear in one list, each with its type icon |
| 5 | Search `abc-123` with items named `abc.123` or `abc_123` | They match; titles containing `abc-123` exactly come first |
| 6 | Look at the second column | Sites' own icons, and file-type icons for downloads (not only plain globes) |
| 7 | Look at the time column | Open tab: "Active" or a time; closed tab: when it was closed; download: when downloaded; favorite: last opened, or "Added …" |
| 8 | Search for a deleted download | The row is greyed out |
| 9 | Search for something with more than 100 results | A "Show … more" button appears and works |

### Actions

| # | Do this | Expected |
|---|---|---|
| 10 | `Enter` on an open tab in the other window | Edge switches to that tab and window; the popup closes |
| 11 | `Enter` on a recently closed tab | It reopens |
| 12 | `Enter` on a tab from a closed window | That tab reopens (or opens by its address) |
| 13 | `Enter` on a favorite | It opens in a new tab |
| 14 | `Ctrl+Enter` on a favorite | It opens in the current tab |
| 15 | `Enter` or click on a download, existing and deleted | Nothing happens: no file, no folder |
| 16 | Hover an open tab and click its `×` | The tab closes; the popup stays open; the row disappears |
| 17 | Select an open tab and press `Ctrl+Shift+Backspace` | Same as #16 |

### Keys and appearance

| # | Do this | Expected |
|---|---|---|
| 18 | `↑` `↓`, `Ctrl+J` `Ctrl+K`, `Ctrl+Home` `Ctrl+End` | The selection moves |
| 19 | `Esc` with text in the box, then `Esc` again | First clears the text, then closes the popup |
| 20 | Switch Edge between Light and Dark (Settings → Appearance) | The popup follows |

### Settings

| # | Do this | Expected |
|---|---|---|
| 21 | Click the gear in the popup | The settings page opens in a tab; the popup closes |
| 22 | Turn off **Downloads**, then search in the popup | No download rows |
| 23 | Set the theme to the opposite of Edge's | The settings page and the popup both switch |
| 24 | Add `Ctrl+N` to **Next result**, then try it in the popup | It moves the selection |
| 25 | Try to add plain `J` to **Next result** | Refused, with a message saying why |
| 26 | Click **Change in Edge…** | Edge's shortcuts page opens (or the page says how to get there) |
| 27 | Change the shortcut there, then come back to the settings tab | The new shortcut shows without reloading |
| 28 | **Reset all settings**, then confirm | Everything is back to the defaults |

## Recording results

Note the Edge version (`edge://version`) and any failures in the release commit's
message. A failure that doesn't block the release goes under **Known limitations** in
the [changelog](../CHANGELOG.md). Add a check here whenever a feature is added that
only Edge can show.
