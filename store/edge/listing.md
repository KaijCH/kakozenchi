# Microsoft Edge Add-ons store listing

Everything to enter in [Partner Center](https://partner.microsoft.com/dashboard/microsoftedge/overview)
when submitting Kakozenchi, page by page, in the order Partner Center asks for it.
Text in code blocks is ready to paste as is. The Chrome Web Store has its own file,
[chrome/listing.md](../chrome/listing.md): its fields differ, and its text uses Chrome's
words (bookmarks, Incognito, `chrome://`).

Field names and limits are from Microsoft's
[Publish a Microsoft Edge extension](https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/publish-extension)
(page updated 2026-11-23, checked 2026-12-20). Check them again before each
submission: Partner Center changes from time to time.

**Keep this file in step with the extension.** The store requires the description to
cover the full functionality and the privacy answers to match what the extension
does. When a feature, a permission or the data handled changes, update this file and
[chrome/listing.md](../chrome/listing.md) in the same change, as for
[PRIVACY.md](../../PRIVACY.md).

---

## Before submitting

| # | Step | Status |
|---|---|---|
| 1 | Register a Partner Center developer account (free) | To do |
| 2 | Make the GitHub repository public, so the privacy policy and website links below work | To do |
| 3 | Use one spelling: "favorites" everywhere (decided 2026-12-20; the panel and settings page changed from "favourite") | Done |
| 4 | Run the [manual test checklist](../../docs/manual-testing.md) on the packaged build | To do |
| 5 | Take the screenshots (see [Screenshots](#screenshots)) | Done: 4 shots in `store/edge/screenshots/` (shot 4 is for 1.1.0 and later); 2 more are optional |
| 6 | `npm run package`, then upload `release/kakozenchi-<version>.zip` | To do |

---

## 1. Package

Upload `release/kakozenchi-<version>.zip`, made by `npm run package`. The Chrome Web
Store gets the same file. Partner Center reads the name, version, short description and
permissions from its `manifest.json`.

## 2. Availability

| Field | Value |
|---|---|
| Visibility | **Public** |
| Markets | **All markets** (the default) |

## 3. Properties

| Field | Value |
|---|---|
| Category | **Productivity** (the Microsoft page doesn't list the categories; pick it from the drop-down) |
| Website | `https://github.com/KaijCH/kakozenchi` |
| Support contact | `https://github.com/KaijCH/kakozenchi/issues` |
| Mature content | Not ticked |

## 4. Privacy

### Single purpose description

One purpose first, then how each feature serves it: reviewers check every permission
against this text, and a list of features joined by "also" reads as several purposes
(reworded 2026-12-24). Keep it in step with the permission justifications below.

```text
Kakozenchi helps the user find and get back to the tabs and pages they have open or had open in Microsoft Edge. Its side panel has one search box that finds open tabs, recently closed tabs, downloads and favorites by keyword, and acts on the result the user picks: switch to the tab, reopen the closed tab or open the favorite, or close the tab or remove the favorite once the user no longer needs it. Two smaller tools serve the same purpose: with an empty search, a button closes extra copies of pages open in more than one tab, so the tab the user wants is easier to find, and a keyboard shortcut switches back to the tab used last in the current window.
```

### Permission justifications

One box per permission in `manifest.json`. The extension has no host permissions and
no content scripts.

**tabs**

```text
Reads the titles, addresses and last-active times of open tabs so they can be matched against the user's search and listed in the results. Switches to a tab when the user picks it, closes a tab when the user clicks the close button on its row, finds open tabs that show the same page and closes the extra copies when the user clicks a button for it (reading whether tabs are pinned, playing sound or asleep, to keep those), and opens favorites and recently closed tabs in a new tab. When the user presses the extension's shortcut for the tab used last, reads the tabs of the current window and their last-active times, and switches to the tab used before the current one; nothing is stored. Also gives the titles and addresses of recently closed tabs returned by the sessions API.
```

**sessions**

```text
Lists the user's recently closed tabs and windows (sessions.getRecentlyClosed) so they can be searched, and reopens the one the user picks (sessions.restore). sessions.onChanged keeps the open side panel's results up to date.
```

**downloads**

```text
Reads the download history (file names, paths, source addresses, times and state) with downloads.search so downloads can be searched, and shows each file's icon with downloads.getFileIcon. Download events keep the results up to date. Download results are display-only: the extension never opens a downloaded file or its folder and does not request the downloads.open permission. It never starts, pauses or erases downloads.
```

**bookmarks**

```text
Reads the user's favorites (titles, addresses, dates added and last used) with bookmarks.getTree so they can be searched and opened. Removes one favorite (bookmarks.remove) only when the user clicks the remove button on that favorite's row and then confirms with the Remove button that appears. It never creates, edits or moves favorites. Bookmark events keep the results up to date.
```

**favicon**

```text
Shows each result's site icon from Edge's own favicon cache (the extension's _favicon URL), so no website is contacted to fetch icons.
```

**storage**

```text
Saves the user's Kakozenchi settings (which sources to search, matching options, theme, time format and key bindings) with chrome.storage.sync. No browsing data is stored.
```

**sidePanel**

```text
The extension's search interface is a side panel. The toolbar icon and a keyboard shortcut open it (sidePanel.setPanelBehavior, sidePanel.open), and a second shortcut closes it (sidePanel.close).
```

### Remote code

**No.** All code is in the package; the extension loads no scripts from the network.

### Data usage

Tick **no data types as collected**. Kakozenchi reads tabs, closed tabs, downloads
and favorites only on the user's computer, to show search results, find duplicate
tabs and find the tab used last; nothing leaves the browser, and it makes no network
requests. This matches [PRIVACY.md](../../PRIVACY.md).
Read Partner Center's wording when filling this in: if it asks about data *handled*
rather than *collected* (sent off the device), "web history" may apply.

### Privacy policy URL

```text
https://github.com/KaijCH/kakozenchi/blob/main/PRIVACY.md
```

Needed whenever an extension handles personal information, which browsing data is.
It works only once the repository is public.

## 5. Store listing (English)

### Name

`Kakozenchi`, from the manifest.

### Short description

From the manifest's `description` (`public/manifest.json`); changing it needs a new
package:

```text
Search open tabs, recently closed tabs, downloads and favorites/bookmarks by keyword.
```

### Description

Required: 250 to 10,000 characters, and it must describe the full functionality. The
text below is about 3,300 characters. It is plain text: Partner Center doesn't render
Markdown.

The **BACK TO THE LAST TAB** paragraph describes version 1.2.0, as do the matching
sentences in the single purpose, the `tabs` justification and the certification
notes. Leave them out if a 1.1.x version is submitted first.

```text
Kakozenchi finds anything you had open, closed, downloaded or saved in Microsoft Edge, from one search box in the side panel.

Press Ctrl+Shift+F, type part of a name, and every match from four places shows up in one list:
- open tabs, in every window
- recently closed tabs
- downloads
- favorites

Pick a result to act on it: switch to the open tab, reopen the closed tab, or open the favorite. The side panel stays open beside the page, with your search kept, so the next one is a keystroke away.

FORGIVING MATCHING
Case and separators are ignored, so "abc-123" also finds "abc123", "abc.123" and "ABC_123". Type several words and each must match; put words in quotes to keep them together. Matches are highlighted.

ORGANIZED RESULTS
Results are grouped by type: open tabs, then downloads, favorites and closed tabs. Within each group, exact matches come first, then the newest. Each row shows the site or file icon, the title, and when you last used it, such as "5 min ago" or "Yesterday 14:02".

KEYBOARD FIRST
- Ctrl+Shift+F opens the panel with an empty search box, from anywhere in Edge. Ctrl+Shift+X closes it.
- Arrow keys, or Ctrl+J and Ctrl+K, move through the results. Enter opens the selected one.
- Ctrl+Enter opens a favorite in the current tab. Ctrl+click opens a favorite or a closed tab right after the current tab, in the background.
- Esc clears the search, and / brings the cursor back to the search box.
Every key inside the panel can be changed in the settings. The Edge shortcuts can be changed on Edge's keyboard shortcuts page.

BACK TO THE LAST TAB
Press Ctrl+Shift+Insert anywhere in Edge, with or without the panel open, to switch back to the tab you used last in the current window. Press it again to return, like Alt+Tab for tabs. Links you opened in the background and haven't looked at yet are skipped. On a Mac, which has no Insert key, choose your own key on Edge's keyboard shortcuts page.

STAYS UP TO DATE
The list updates as you open and close tabs, finish downloads or change your favorites, keeping your search and the selected result.

TIDY UP AS YOU GO
Close an open tab with the × on its row, or remove a favorite with its trash-can button: Kakozenchi asks you to confirm first, so a misclick never deletes a favorite.
Pages open more than once? With an empty search, the panel offers to close the extra copies, in this window or in all windows. It keeps the tab you're looking at, pinned tabs and tabs playing sound. The buttons appear only when there are duplicates.

SETTINGS
Choose which of the four sources to search, whether web addresses and file paths are searched too, whether to match parts of words, whole words or the exact name, whether downloads whose file was deleted are greyed out or hidden, how many results show before "Show more", a light or dark theme or Edge's own, how times are shown, and whether the duplicate-tab buttons appear. Settings sync with your Edge account if sync is on.

PRIVATE BY DESIGN
Everything runs on your computer. Kakozenchi makes no network requests and has no account, no analytics and no ads. Site icons come from Edge's own cache. Downloads are shown only: Kakozenchi never opens a downloaded file or its folder.

Requires Microsoft Edge 159 or newer.

Kakozenchi is open source under the MIT license: https://github.com/KaijCH/kakozenchi
```

### Search terms

Not shown to users. At most 7 terms, 30 characters each, 21 words in all. The name
and the description are searched anyway, so these add the words people search for
instead (17 words):

| # | Term |
|---|---|
| 1 | tab search |
| 2 | search open tabs |
| 3 | recently closed tabs |
| 4 | download history search |
| 5 | bookmark search |
| 6 | favorites search |
| 7 | tab switcher |

### Extension logo

[`logo-300.png`](logo-300.png): 300 × 300 px (1:1 required, at least
128 × 128).

### Promotional tiles

Optional: a small tile (440 × 280 px) and a large one (1400 × 560 px, PNG).

| Tile | File |
|---|---|
| Small, 440 × 280 | [`../shared/promo-small-440x280.png`](../shared/promo-small-440x280.png) |
| Large, 1400 × 560 | Left out for the first submission |

### Screenshots

Optional, but they are most of what a visitor looks at: at most **6**, each exactly
**1280 × 800 px** (or 640 × 480). Upload the files in
[`screenshots/`](screenshots/): their captions use Edge's words. The
Chrome Web Store has its own set in [`../chrome/screenshots/`](../chrome/screenshots/)
([chrome/listing.md](../chrome/listing.md#screenshots)).

| # | File | Shows | Theme |
|---|---|---|---|
| 1 | [`01-search-everything.png`](screenshots/01-search-everything.png) | `report` typed: open tabs, downloads, favorites and closed tabs in one list, with highlights and times; caption "…side by side in Edge's side panel" | Light panel |
| 2 | [`02-forgiving-matching.png`](screenshots/02-forgiving-matching.png) | `inv-2026` finding `INV_2026_114.pdf`, "INV2026 summary" and "inv.2026 draft"; caption "…Light, dark or Edge's own theme" | Dark panel |
| 3 | [`03-settings.png`](screenshots/03-settings.png) | The settings page: sources and matching | Light |
| 4 | [`04-duplicate-tabs.png`](screenshots/04-duplicate-tabs.png) | The empty panel with **Close 3 duplicate tabs in this window** and **Close 5 duplicate tabs in all windows**, the pointer resting on the first; caption "Duplicate tabs, closed in one click" | Light panel |

Shot 4 shows a feature of version 1.1.0: upload it only with 1.1.0 or later.

How they are made: `npm run screenshots` (`scripts/screenshots.ts`) builds, then makes
both stores' sets in headless Edge with a throwaway profile (Edge's last changed
2026-12-23, Chrome's 2026-12-30). The captions differ between the sets, and so do the
extension's own words and look: for the Chrome set, Edge tells the page it is
Chrome. The panel is the real side panel page at its
default size (400 × 640), placed on a dark 1280 × 800 canvas with a caption in the
promo tile's style; headless Edge has no docked sidebar to capture.

- **Shots 1 and 2** (Chrome's have their own sources, see
  [chrome/listing.md](../chrome/listing.md#screenshots)): the panels come from shots made by
  hand on 2026-12-21 (version 0.4.2), kept in
  [`../shared/screenshot-sources/`](../shared/screenshot-sources/), with real demo data:
  two open public pages (Wikipedia, MDN), three closed ones, three downloaded demo
  files and four favorites. The script cuts the panel out and adds each store's
  caption. For version 1.2.1 (2026-12-24) the two closed-tab rows of shot 1's source
  were faded to match the new greyed-out closed tabs: blended half with the panel's
  white, which is what the panel's 50% opacity gives on an unselected row.
- **Shot 3:** the settings page, captured as it is.
- **Shot 4:** made from the current build, with pages from a local test server opened
  more than once (a page three times and two New Tab pages in the panel's window, one
  more copy and another page twice in a second window), so the counts are real.

**Possible later additions** (taken by hand in a separate Edge profile with made-up
data, never your own, from the packaged build). Two places are left of the store's six,
so pick two:

| # | Shows |
|---|---|
| 5 | The panel docked beside a page in a real Edge window |
| 6 | A hovered open tab with its ×, and a favorite under the Remove and Cancel buttons |
| – | The settings page's keys section, with the three Edge shortcuts |

## 6. Submission

### Notes for certification

Shown only to Microsoft's testers:

```text
Requires Microsoft Edge 159 or newer. No account or sign-in is needed. To try it: press Ctrl+Shift+F (or click the toolbar icon) to open the side panel, then type part of the title of an open tab, a recently closed tab, a download or a favorite. Ctrl+Shift+X closes the panel. Settings: right-click the toolbar icon > Extension options.

Closing duplicate tabs: open the same page in two or more tabs, then open the panel with an empty search box. Buttons appear ("Close 1 duplicate tab in this window", "... in all windows"); clicking one closes the extra copies, keeping the tab in view, pinned tabs and tabs playing sound. Closed tabs can be reopened from Edge's recently closed list. The buttons can be hidden in the settings.

Switching to the tab used last: in one window, go from one tab to another, then press Ctrl+Shift+Insert (on Windows; it has no default key on a Mac). Edge switches back to the first tab; press it again to return. It only switches between tabs of the current window, and does nothing in a window with one tab. The key can be checked or changed at edge://extensions/shortcuts.

Download results are display-only by design: clicking one does nothing, and the extension does not request downloads.open. The extension makes no network requests; site icons come from Edge's favicon cache.

Source code: https://github.com/KaijCH/kakozenchi
```

Review takes up to seven business days.
