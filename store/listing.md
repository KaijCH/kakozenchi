# Microsoft Edge Add-ons store listing

Everything to enter in [Partner Center](https://partner.microsoft.com/dashboard/microsoftedge/overview)
when submitting Kakozenchi, page by page, in the order Partner Center asks for it.
Text in code blocks is ready to paste as is.

Field names and limits are from Microsoft's
[Publish a Microsoft Edge extension](https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/publish-extension)
(page updated 2026-11-23, checked 2026-12-20). Check them again before each
submission: Partner Center changes from time to time.

**Keep this file in step with the extension.** The store requires the description to
cover the full functionality and the privacy answers to match what the extension
does. When a feature, a permission or the data handled changes, update this file in
the same change, as for [PRIVACY.md](../PRIVACY.md).

---

## Before submitting

| # | Step | Status |
|---|---|---|
| 1 | Register a Partner Center developer account (free) | To do |
| 2 | Make the GitHub repository public, so the privacy policy and website links below work | To do |
| 3 | Use one spelling: "favorites" everywhere (decided 2026-12-20; the panel and settings page changed from "favourite") | Done |
| 4 | Run the [manual test checklist](../docs/manual-testing.md) on the packaged build | To do |
| 5 | Take the screenshots (see [Screenshots](#screenshots)) | To do |
| 6 | `npm run package`, then upload `release/kakozenchi-<version>.zip` | To do |

---

## 1. Package

Upload `release/kakozenchi-<version>.zip`, made by `npm run package`. Partner Center
reads the name, version, short description and permissions from its `manifest.json`.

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

```text
Kakozenchi finds things the user had open, closed, downloaded or saved in Microsoft Edge by keyword: one search box in the side panel searches open tabs, recently closed tabs, downloads and favorites, and acts on the result the user picks (switch to the tab, reopen the closed tab, open the favorite).
```

### Permission justifications

One box per permission in `manifest.json`. The extension has no host permissions and
no content scripts.

**tabs**

```text
Reads the titles, addresses and last-active times of open tabs so they can be matched against the user's search and listed in the results. Switches to a tab when the user picks it, closes a tab when the user clicks the close button on its row, and opens favorites and recently closed tabs in a new tab. Also gives the titles and addresses of recently closed tabs returned by the sessions API.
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
The extension's whole interface is a side panel. The toolbar icon and the keyboard shortcut open it (sidePanel.setPanelBehavior, sidePanel.open), and a second shortcut closes it (sidePanel.close).
```

### Remote code

**No.** All code is in the package; the extension loads no scripts from the network.

### Data usage

Tick **no data types as collected**. Kakozenchi reads tabs, closed tabs, downloads
and favorites only on the user's computer to show search results; nothing leaves the
browser, and it makes no network requests. This matches [PRIVACY.md](../PRIVACY.md).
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
Search open tabs, recently closed tabs, downloads and favorites by keyword.
```

### Description

Required: 250 to 10,000 characters, and it must describe the full functionality. The
text below is about 2,600 characters. It is plain text: Partner Center doesn't render
Markdown.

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
Every key inside the panel can be changed in the settings. The two shortcuts above can be changed on Edge's keyboard shortcuts page.

STAYS UP TO DATE
The list updates as you open and close tabs, finish downloads or change your favorites, keeping your search and the selected result.

TIDY UP AS YOU GO
Close an open tab with the × on its row, or remove a favorite with its trash-can button: Kakozenchi asks you to confirm first, so a misclick never deletes a favorite.

SETTINGS
Choose which of the four sources to search, whether web addresses and file paths are searched too, whether to match parts of words, whole words or the exact name, a light or dark theme or Edge's own, and how times are shown. Settings sync with your Edge account if sync is on.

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

[`store-edge-300.png`](store-edge-300.png): 300 × 300 px (1:1 required, at least
128 × 128).

### Promotional tiles

Optional: a small tile (440 × 280 px) and a large one (1400 × 560 px, PNG).

| Tile | File |
|---|---|
| Small, 440 × 280 | [`store-promo-small-440x280.png`](store-promo-small-440x280.png) |
| Large, 1400 × 560 | Left out for the first submission |

### Screenshots

Optional, but they are most of what a visitor looks at: at most **6**, each exactly
**1280 × 800 px** (or 640 × 480). Save them here as `store/screenshots/NN-name.png`.

**Setup:**

- Use a **separate Edge profile** with made-up data, never your own: no real names,
  email addresses, accounts or company sites may appear. Use well-known public sites
  for the site icons.
- Load the packaged build (unzip `release/kakozenchi-<version>.zip`, then **Load
  unpacked**), so no development build shows.
- Size the Edge window so it captures at 1280 × 800 (or capture larger at a 16:10
  shape and scale down). Keep the panel at its default width.
- Use one demo keyword that hits all four sources, such as `report`:

| Source | Example titles |
|---|---|
| Open tabs | "Q4 sales report - Sheets", "Weekly report draft - Docs" |
| Downloads | `report-2026-q4.pdf`, `Expense_Report_Nov.xlsx`, one deleted file (greyed out) |
| Favorites | "Bug report form", "Annual report archive" |
| Closed tabs | "Climate report 2026 - News" |

**Shot list:**

| # | File | Shows | Theme |
|---|---|---|---|
| 1 | `01-search-everything.png` | The panel beside a page, `report` typed: all four sources in one list with highlights and times | Light |
| 2 | `02-forgiving-matching.png` | `inv-2026` finding `INV_2026_114.pdf`, `inv.2026 draft` and `INV2026 summary` | Light |
| 3 | `03-dark.png` | Shot 1 again in Dark | Dark |
| 4 | `04-row-actions.png` | A hovered open tab with its ×, and a favorite greyed out under the red Remove and Cancel buttons | Light |
| 5 | `05-settings.png` | The settings page: sources, matching and theme | Light |
| 6 | `06-keys.png` | The settings page's keys section, with the two Edge shortcuts | Light |

## 6. Submission

### Notes for certification

Shown only to Microsoft's testers:

```text
Requires Microsoft Edge 159 or newer. No account or sign-in is needed. To try it: press Ctrl+Shift+F (or click the toolbar icon) to open the side panel, then type part of the title of an open tab, a recently closed tab, a download or a favorite. Ctrl+Shift+X closes the panel. Settings: right-click the toolbar icon > Extension options.

Download results are display-only by design: clicking one does nothing, and the extension does not request downloads.open. The extension makes no network requests; site icons come from Edge's favicon cache.

Source code: https://github.com/KaijCH/kakozenchi
```

Review takes up to seven business days.
