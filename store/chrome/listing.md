# Chrome Web Store listing

Everything to enter in the
[Chrome Web Store developer dashboard](https://chrome.google.com/webstore/devconsole)
when submitting Kakozenchi, tab by tab. Text in code blocks is ready to paste as is.
The Microsoft Edge Add-ons store has its own file, [edge/listing.md](../edge/listing.md).

The text here uses Chrome's words: **bookmarks** (Edge says favorites), **Incognito**
(Edge says InPrivate), `chrome://` pages, and syncing with a **Google Account**.

Field names and limits are from Google's
[Chrome Web Store documentation](https://developer.chrome.com/docs/webstore/)
(the pages on the store listing, privacy, distribution, images, test instructions and
registration; checked 2026-12-23, the pages show no update date). Where Google's
pages don't give a limit or a list, this file says so: check it in the dashboard
itself before each submission.

**Keep this file in step with the extension**, together with
[edge/listing.md](../edge/listing.md) and [PRIVACY.md](../../PRIVACY.md): the description
must cover what the extension does, and the privacy answers must match it.

---

## Before submitting

Steps 3 to 6 are needed for Chrome only. The extension's own text was written for
Edge, and Chrome users would see it.

| # | Step | Status |
|---|---|---|
| 1 | Register a Chrome Web Store developer account: accept the developer agreement and pay the one-time registration fee (the amount is shown when registering). The account's email **can't be changed later**, so use one you check often | To do |
| 2 | Make the GitHub repository public, so the privacy policy and homepage links below work | To do |
| 3 | **The extension's own wording** follows the browser: the panel and the settings page say "bookmarks" in Chrome. The toolbar tooltip and the `description` can't adapt, so they say "favorites/bookmarks" in both browsers ([design §5.5](../../docs/design.md)). The settings page otherwise says "the browser" (2026-12-24) | Done (2026-12-29) |
| 4 | **The privacy policy** ([PRIVACY.md](../../PRIVACY.md)) covers both browsers, and says that Chrome syncs the settings with a Google Account. Google's reviewers check the policy against the extension. The link below shows the version on the `main` branch, so merge it there before submitting | Done (2026-12-29) |
| 5 | **Chrome's version.** The manifest asks for version 159 or newer (`minimum_chrome_version`). Check that Chrome's stable release has reached it; until then Chrome users can't install Kakozenchi | To check |
| 6 | **Run it in Chrome.** Run the [manual test checklist](../../docs/manual-testing.md) in Chrome on the packaged build. It was written in Edge, so note any difference, especially: that Chrome gives the three shortcuts their keys and nothing else in Chrome uses them; what `lastAccessed` does in Chrome (the shortcut for the tab used last relies on it, design §3.6); closing duplicate tabs; the theme. Found so far (2026-12-23): `Ctrl+Shift+F` on an open panel doesn't give a new panel with the cursor in the search box; what to do about it is open (design §5.3, §12) | In progress |
| 7 | Screenshots with Chrome's words and look (see [Screenshots](#screenshots)) | Done: 4 shots in `store/chrome/screenshots/` |
| 8 | `npm run package`, then upload `release/kakozenchi-<version>.zip` | To do |

---

## 1. Package

Upload `release/kakozenchi-<version>.zip`, made by `npm run package`. Edge Add-ons gets
the same file. The dashboard reads the name, version, summary and permissions from its
`manifest.json`.

## 2. Store listing

### Summary

From the `description` in `public/manifest.json`, at most **132 characters**, plain text.
It also shows on Chrome's extensions page, and is the same in Edge, so it has both
browsers' words. Today it reads (85 characters):

```text
Search open tabs, recently closed tabs, downloads and favorites/bookmarks by keyword.
```

### Description

Plain text. Google's pages give no length limit; this one is about 3,400 characters.
Start with what the extension does, and don't repeat search words to rank higher:
Google's keyword-spam policy forbids it.

The **BACK TO THE LAST TAB** paragraph describes version 1.2.0, as do the matching
sentences in the single purpose, the `tabs` justification and the test instructions.
Leave them out if an earlier version is submitted.

```text
Kakozenchi finds anything you had open, closed, downloaded or bookmarked in Chrome, from one search box in the side panel.

Press Ctrl+Shift+F, type part of a name, and every match from four places shows up in one list:
- open tabs, in every window
- recently closed tabs
- downloads
- bookmarks

Pick a result to act on it: switch to the open tab, reopen the closed tab, or open the bookmark. The side panel stays open beside the page, with your search kept, so the next one is a keystroke away.

FORGIVING MATCHING
Case and separators are ignored, so "abc-123" also finds "abc123", "abc.123" and "ABC_123". Type several words and each must match; put words in quotes to keep them together. Matches are highlighted.

ORGANIZED RESULTS
Results are grouped by type: open tabs, then downloads, bookmarks and closed tabs. Within each group, exact matches come first, then the newest. Each row shows the site or file icon, the title, and when you last used it, such as "5 min ago" or "Yesterday 14:02".

KEYBOARD FIRST
- Ctrl+Shift+F opens the panel with an empty search box, from anywhere in Chrome. Ctrl+Shift+X closes it.
- Arrow keys, or Ctrl+J and Ctrl+K, move through the results. Enter opens the selected one.
- Ctrl+Enter opens a bookmark in the current tab. Ctrl+click opens a bookmark or a closed tab right after the current tab, in the background.
- Esc clears the search, and / brings the cursor back to the search box.
Every key inside the panel can be changed in the settings. The Chrome shortcuts can be changed at chrome://extensions/shortcuts.

BACK TO THE LAST TAB
Press Ctrl+Shift+Insert anywhere in Chrome, with or without the panel open, to switch back to the tab you used last in the current window. Press it again to return, like Alt+Tab for tabs. Links you opened in the background and haven't looked at yet are skipped. On a Mac, which has no Insert key, choose your own key at chrome://extensions/shortcuts.

STAYS UP TO DATE
The list updates as you open and close tabs, finish downloads or change your bookmarks, keeping your search and the selected result.

TIDY UP AS YOU GO
Close an open tab with the × on its row, or remove a bookmark with its trash-can button: Kakozenchi asks you to confirm first, so a misclick never deletes a bookmark.
Pages open more than once? With an empty search, the panel offers to close the extra copies, in this window or in all windows. It keeps the tab you're looking at, pinned tabs and tabs playing sound. The buttons appear only when there are duplicates.

SETTINGS
Choose which of the four sources to search, whether web addresses and file paths are searched too, whether to match parts of words, whole words or the exact name, whether downloads whose file was deleted are greyed out or hidden, how many results show before "Show more", a light or dark theme or your browser's own, how times are shown, and whether the duplicate-tab buttons appear. Settings sync with your Google Account if Chrome sync is on.

PRIVATE BY DESIGN
Everything runs on your computer. Kakozenchi makes no network requests and has no account, no analytics and no ads. Site icons come from Chrome's own cache. Downloads are shown only: Kakozenchi never opens a downloaded file or its folder.

Requires Chrome 159 or newer.

Kakozenchi is open source under the MIT license: https://github.com/KaijCH/kakozenchi
```

### Category

A **Productivity** category, picked from the dashboard's drop-down. Google's pages
don't list the categories; pick the closest to "tools" or "workflow".

### Language

**English**.

### Graphic assets

Google requires only the store icon and at least one screenshot.

| Asset | Size | File |
|---|---|---|
| Store icon | 128 × 128 px PNG. Google suggests 96 × 96 px of artwork with 16 px of transparent space on each side | [`icon-128.png`](icon-128.png) (made by `npm run icons`; its artwork is 100 px wide) |
| Screenshots | 1280 × 800 px (or 640 × 400), square corners, no padding; at least 1, at most **5** | See below |
| Small promo tile | 440 × 280 px, PNG or JPEG; optional, but items without one are shown after those with one | [`promo-small-440x280.png`](promo-small-440x280.png): Edge's tile with "bookmarks" in its text |
| Marquee promo tile | 1400 × 560 px; optional, needed only to be featured | Left out |
| Promo video | A YouTube link; optional | None |

### Screenshots

Upload the files in [`screenshots/`](screenshots/), at most 5. Their
captions use Chrome's words; the Edge set is in
[`../edge/screenshots/`](../edge/screenshots/) ([edge/listing.md](../edge/listing.md#screenshots)).

| # | File | Shows |
|---|---|---|
| 1 | [`01-search-everything.png`](screenshots/01-search-everything.png) | `report` typed: open tabs, downloads, bookmarks and closed tabs in one list; caption "…downloads and bookmarks, side by side in Chrome's side panel" |
| 2 | [`02-forgiving-matching.png`](screenshots/02-forgiving-matching.png) | `inv-2026` finding a download and two bookmarks, in the dark theme; caption "…Light, dark or Chrome's own theme" |
| 3 | [`03-settings.png`](screenshots/03-settings.png) | The settings page: sources and matching |
| 4 | [`04-duplicate-tabs.png`](screenshots/04-duplicate-tabs.png) | The two duplicate-tab buttons; caption "Duplicate tabs, closed in one click" |

`npm run screenshots` makes both sets in headless Edge (how, in
[edge/listing.md](../edge/listing.md#screenshots)). For this set Edge tells the page it is
Chrome, so all four shots have Chrome's words, colors and icons, as the extension does in
Chrome (remade 2026-12-30).

The panels of shots 1 and 2 come from `chrome-01-search-everything.png` and
`chrome-02-forgiving-matching.png` in
[`../shared/screenshot-sources/`](../shared/screenshot-sources/): the panel alone, 400 × 640,
captured on 2026-12-30 in the same way, in a new, empty profile. The demo data is that of
Edge's shots: two open pages (MDN's "Reporting API", Wikipedia's "Report"), closed ones
(Wikipedia's "Technical report" and "Annual report"), three small demo files and four
bookmarks. To retake them, set the same things up, search for `report` in light and `inv-2026`
in dark, and save the panel at that size; a capture in Chrome itself works too.

### Additional fields

| Field | Value |
|---|---|
| Official URL | Leave empty: it lists only sites verified as yours in Google Search Console |
| Homepage URL | `https://github.com/KaijCH/kakozenchi` |
| Support URL | `https://github.com/KaijCH/kakozenchi/issues` |
| Mature content | Not ticked |

### Search terms

The Chrome Web Store has no search-terms field, so the description is what search
finds.

## 3. Privacy

### Single purpose description

Google's pages give no limit. One purpose first, then how each feature serves it:
reviewers check every permission against this text, and a list of features joined by
"also" reads as several purposes (reworded 2026-12-24). Keep it in step with the
permission justifications below.

```text
Kakozenchi helps the user find and get back to the tabs and pages they have open or had open in Chrome. Its side panel has one search box that finds open tabs, recently closed tabs, downloads and bookmarks by keyword, and acts on the result the user picks: switch to the tab, reopen the closed tab or open the bookmark, or close the tab or remove the bookmark once the user no longer needs it. Two smaller tools serve the same purpose: with an empty search, a button closes extra copies of pages open in more than one tab, so the tab the user wants is easier to find, and a keyboard shortcut switches back to the tab used last in the current window.
```

### Permission justifications

One box per permission in `manifest.json`. The extension has no host permissions and
no content scripts.

**tabs**

```text
Reads the titles, addresses and last-active times of open tabs so they can be matched against the user's search and listed in the results. Switches to a tab when the user picks it, closes a tab when the user clicks the close button on its row, finds open tabs that show the same page and closes the extra copies when the user clicks a button for it (reading whether tabs are pinned, playing sound or discarded, to keep those), and opens bookmarks and recently closed tabs in a new tab. When the user presses the extension's shortcut for the tab used last, reads the tabs of the current window and their last-active times, and switches to the tab used before the current one; nothing is stored. Also gives the titles and addresses of recently closed tabs returned by the sessions API.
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
Reads the user's bookmarks (titles, addresses, dates added and last used) with bookmarks.getTree so they can be searched and opened. Removes one bookmark (bookmarks.remove) only when the user clicks the remove button on that bookmark's row and then confirms with the Remove button that appears. It never creates, edits or moves bookmarks. Bookmark events keep the results up to date.
```

**favicon**

```text
Shows each result's site icon from Chrome's own favicon cache (the extension's _favicon URL), so no website is contacted to fetch icons.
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

The dashboard has two groups of checkboxes: the types of user data the extension
collects, then statements to certify. Google's pages show them only as pictures, so
read the dashboard's own wording:

- **Data types:** Kakozenchi reads tabs, closed tabs, downloads and bookmarks only
  on the user's computer, to show search results, find duplicate tabs and find the
  tab used last. Nothing leaves the browser, and it makes no network requests. If
  the dashboard means data sent off the device, tick none. If it also counts data
  only handled on the device, "Web history" fits. Record the choice here.
- **Certifications:** tick all of them. Kakozenchi sells, transfers and shares no
  data, and uses it only for its single purpose. This matches
  [PRIVACY.md](../../PRIVACY.md).

### Privacy policy URL

```text
https://github.com/KaijCH/kakozenchi/blob/main/PRIVACY.md
```

It works only once the repository is public, and needs step 4 above first.

## 4. Distribution

| Field | Value |
|---|---|
| Payments | Free |
| Visibility | **Public**. **Unlisted** (installable from the link only) or **Private** (named testers) can be used for a first test |
| Regions | **All regions** |

## 5. Test instructions

Optional: Google says this tab is for items that need an account to test. These
notes help the reviewer anyway:

```text
Requires Chrome 159 or newer. No account or sign-in is needed. To try it: press Ctrl+Shift+F (or click the toolbar icon) to open the side panel, then type part of the title of an open tab, a recently closed tab, a download or a bookmark. Ctrl+Shift+X closes the panel. Settings: right-click the toolbar icon > Options.

Closing duplicate tabs: open the same page in two or more tabs, then open the panel with an empty search box. Buttons appear ("Close 1 duplicate tab in this window", "... in all windows"); clicking one closes the extra copies, keeping the tab in view, pinned tabs and tabs playing sound. Closed tabs can be reopened from Chrome's recently closed list. The buttons can be hidden in the settings.

Switching to the tab used last: in one window, go from one tab to another, then press Ctrl+Shift+Insert (on Windows, Linux and ChromeOS; it has no default key on a Mac). Chrome switches back to the first tab; press it again to return. It only switches between tabs of the current window, and does nothing in a window with one tab. The key can be checked or changed at chrome://extensions/shortcuts.

Download results are display-only by design: clicking one does nothing, and the extension does not request downloads.open. The extension makes no network requests; site icons come from Chrome's favicon cache.

Source code: https://github.com/KaijCH/kakozenchi
```
