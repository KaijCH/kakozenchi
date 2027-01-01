# Changelog

All notable changes to Kakozenchi are listed here, newest first.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and
version numbers follow [Semantic Versioning](https://semver.org/). From 1.0.0 the
first number goes up when something people rely on changes or goes away (a key,
a setting that doesn't carry over), the middle one when features are added, the last
one for fixes. Before 1.0.0 the extension was still taking shape. The version is kept
in both `package.json` and `public/manifest.json`.

## [Unreleased]

## [1.3.1] - 2027-01-01

### Changed

- "Ignore separators" now ignores only spaces, `-`, `_`, `.`, `/`, `|` and `'`, with long
  dashes and curly apostrophes. Any other sign you type has to be in the title. So `C++`
  no longer finds every title with a "c", but `Q&A` no longer finds `QA`. The settings page
  lists the separators.

### Fixed

- A separator typed on its own no longer hides results: `Report - Q3` now also finds
  `Report_Q3.pdf`. Titles that contain the separator still come first.

## [1.3.0] - 2026-12-30

### Changed

- In Chrome, the side panel and the settings page say **bookmarks** instead of Edge's
  word, "favorites". Edge still says favorites. Settings carry over unchanged.
- In Chrome, the side panel and the settings page have Chrome's own look, in light and dark:
  its colors and icons, a rounded search box with a magnifying glass, rounded buttons, and
  the results on a card. Edge looks the same as before. Chrome's icons are Google's Material
  Symbols; their licence is in the [notices](public/THIRD_PARTY_NOTICES.md).
- The store description and the toolbar icon's tooltip say "favorites/bookmarks", so that
  one package fits both browsers.
- The [privacy policy](PRIVACY.md) covers Google Chrome as well as Microsoft Edge. What
  Kakozenchi reads and stores hasn't changed.
- The Chrome Web Store's screenshots show the panel and the settings page as they look in
  Chrome, and its small promo tile says "bookmarks".
- `npm run package` stops if a page doesn't load the script that tells it which browser it
  runs in. `npm run icon-boxes`, new, checks how the icons in the panel are cropped.

## [1.2.4] - 2026-12-27

### Changed

- Searching is faster with thousands of tabs, downloads and favorites. Titles are
  prepared for matching once after the list loads or changes, not again on every key.

### Fixed

- With **Whole words** on, searching `11` finds titles such as `Meeting 1/11/2026` and
  `Release v1.11`. A word was missed when a partial match overlapped the start of it
  (here the `1/1` in `1/11`).
- Accented letters, Korean and half-width Japanese match however they are stored, so
  `café` finds a file named on a Mac, which can store the `é` as an `e` and a separate
  accent. Searching `cafe` no longer finds such a file, as was already the case for any
  other `café`.
- Greek words ending in `ς` are found when searched in capitals: `ΟΔΟΣ` finds `οδος`.
- A download whose address holds the file itself (a `data:` address, as for some saved
  images) no longer slows searching down. If it has no file name, it's listed by its
  type, such as `data (image/png)`, instead of by the whole address.

## [1.2.3] - 2026-12-25

### Changed

- The stores' single-purpose description (Edge and Chrome listings) states one
  purpose, finding and getting back to the tabs and pages you have or had open, and
  shows how searching, closing duplicate tabs and the last-tab shortcut each serve it.

### Fixed

- Keys with `Shift` and a digit, such as `Ctrl+Shift+1`, keep their `Shift`. They were
  saved as `Ctrl+1`, so the two couldn't be told apart. A key recorded this way before
  still shows as `Ctrl+1`: remove it and add it again in the settings.

## [1.2.2] - 2026-12-24

### Changed

- The first store screenshot (both stores) shows the closed tabs greyed out, as they
  are since 1.2.1.
- The settings page speaks of "the browser" instead of Edge, so it reads right in
  Chrome too: the theme option is **Same as browser** (was **Same as Edge**), the
  shortcut section is **Shortcuts in browser** (was **Shortcuts in Edge**) and its
  button is **Change in browser…** (was **Change in Edge…**).
- If the browser won't open its shortcuts page, the settings page gives the address
  to type for the browser it runs in: `chrome://extensions/shortcuts` in Chrome, not
  always Edge's `edge://extensions/shortcuts`.

## [1.2.1] - 2026-12-24

### Changed

- **Closed tabs are greyed out**, like downloads whose file was deleted, so the open
  tabs and favorites in a list stand out from what is gone. They still reopen on a
  click or `Enter`, as before.
- Greyed-out rows (closed tabs, deleted and failed downloads) fade their content but
  not the hover and selection fill, so the selected row stays easy to see.
- The `store/` folder has one folder per store, `edge/` and `chrome/`, each with its
  listing (`listing.md`), logo and screenshots, and `shared/` for what both use: the
  icon drawings, the promo tile and the hand-made screenshot sources.
- The README and the design document describe a known problem: `Ctrl+Shift+F` on an
  open side panel doesn't give a new panel with the cursor in the search box in
  Chrome, and not always in Edge. They say what to press instead until it's fixed.

## [1.2.0] - 2026-12-23

### Added

- **Switch to the tab you used last.** `Ctrl+Shift+Insert`, anywhere in Edge and with
  or without the side panel open, switches to the tab you had in front before the
  current one in the same window. Press it again to go back. It never changes
  window, so it never switches between InPrivate and normal tabs, and in a window
  with only one tab it does nothing. Links opened in the background and not looked
  at yet are skipped.
  - Nothing is kept between presses: the window's tabs are read when you press the
    key.
  - Macs get no default key (they have no Insert key); choose one on Edge's
    shortcuts page, where any of the three shortcuts can be changed.
  - If you update from 1.1.x, Edge may not assign the new key: check
    `edge://extensions/shortcuts`.
- **A store listing for the Chrome Web Store** (`store/listing-chrome.md`), written
  with Chrome's words (bookmarks, Incognito, `chrome://`), next to the Edge one, now
  `store/listing-edge.md`.
- **Store screenshots for each store**, in `store/screenshots/edge/` and
  `store/screenshots/chrome/`, with captions in each browser's words.
  `npm run screenshots` now makes all four shots for both stores.
- The README says how to install Kakozenchi in Chrome, and which names differ there.

### Changed

- The settings page's shortcut section is now **Shortcuts in Edge**, and shows the new
  shortcut too.
- The privacy policy says that tabs are also read at the moment you press the new
  shortcut.
- The store listings describe every feature and setting, the new shortcut included.
- `npm run screenshots` closes its headless Edge properly, leaving no Edge processes
  running behind.

## [1.1.0] - 2026-12-22

### Added

- **Close duplicate tabs.** With an empty search, the side panel shows up to two
  buttons, one above the other: **Close 2 duplicate tabs in this window** and
  **Close 5 duplicate tabs in all windows**. A button appears only when it has
  something to close, and says how many tabs it would close.
  - Tabs count as duplicates when their addresses match, ignoring the `#…` part at
    the end (but not `#/…` app addresses). Empty New Tab pages count too.
  - Of each page, the copy kept is the one you're looking at, then a pinned copy or
    one playing sound (those are never closed), then a copy showing in another
    window, then one in this window, then the one viewed last.
  - **All windows** can close another window's visible tab, and a window that held
    nothing but duplicates closes with it. The panel's own window never closes.
  - A short message above the buttons says how many tabs closed, for 2 seconds.
    Closed tabs can be reopened from Edge's recently closed list, or by searching
    for them in the panel.
- A setting to hide the buttons: **Show duplicate-tab buttons**, under Appearance.
- Two key actions, **Close duplicate tabs in this window** and **in all windows**,
  with no key by default. They work while the search box is empty, also with the
  buttons hidden.
- Store screenshot 4, showing the duplicate-tab buttons, and `npm run screenshots`,
  which remakes it from the current build in headless Edge.

## [1.0.0] - 2026-12-21

The first version for the Microsoft Edge Add-ons store. The extension works as in
0.4.3; the new number says it is ready for everyday use.

## [0.4.3] - 2026-12-21

Getting the store listing ready; the extension itself works as in 0.4.2.

### Added

- **Store screenshots** in `store/screenshots/`: searching all four sources, forgiving
  matching in the dark theme, and the settings page.
- `npm run icons` makes every icon from the two drawings in `store/icons/`, and CI
  checks that the icons match them.

### Changed

- The extension's icons are now made by that script. They look the same, and the
  files are smaller.
- The `store/` folder is sorted into `icons/`, `promo/` and `screenshots/`.

### Fixed

- Garbled characters in the README and this changelog, introduced in 0.4.1: every
  `×`, arrow and the Japanese name showed as strings of odd characters.

## [0.4.2] - 2026-12-21

### Fixed

- **The live list no longer shows an older picture of the browser.** When two changes
  came close together, the panel could read your tabs, downloads and favorites twice
  at once, and if the older read finished last it replaced the newer one: a favorite
  you had just removed could reappear, or results from before a settings change could
  come back, until the next change. Now only the newest read is shown.

## [0.4.1] - 2026-12-21

### Changed

- **Removing a favorite asks first.** The trash-can button (or your key for "Remove
  the selected favorite") fades and blurs the row, and shows a red **Remove** and a
  grey **Cancel** button at its right end. Nothing is removed until you click
  **Remove** or press `Enter`; **Cancel**, `Esc`, typing or picking another result
  keeps the favorite. **Cancel** sits right where the trash can was, so a quick
  double-click cancels instead of removing. Closing an open tab with its `×` still
  happens at once.
- The `×` on open tabs and the trash can on favorites are 10% larger and now the same
  size as each other; the `×` used to look smaller.
- **Kakozenchi now needs Microsoft Edge 159 or newer**, the first version checked to
  put the cursor in the search box when `Ctrl+Shift+F` opens the panel; older
  versions can't install it.
- The panel and settings page now spell "favorites" as Edge does in US English,
  instead of "favourites".

### Removed

- Extra lines in the background script's log about the side panel opening and
  closing, which were only there to diagnose the shortcuts.

## [0.4.0] - 2026-12-17

The first version with its own icon, getting ready for the Microsoft Edge Add-ons
store.

### Added

- **Kakozenchi has its own icon** in the Edge toolbar and on the extensions page,
  instead of Edge's generic placeholder. It comes in 16, 32, 48 and 128 px.
- **Store listing images** in the new `store/` folder: a 300 × 300 logo for the
  Microsoft Edge Add-ons store and a 128 × 128 one for the Chrome Web Store, with the
  SVG source they're made from. They aren't part of the installed extension.

## [0.3.8] - 2026-12-14

### Added

- **`Ctrl+click` on a favorite or a recently closed tab opens it right after the
  current tab**, in the background, like `Ctrl+click` on a link. A plain click, `Enter`
  and `Ctrl+Enter` work as before.

### Known limitations

- `Ctrl+click` on several results in a row puts each new tab closest to the current
  one: A, B, C end up as C B A.
- `Ctrl+click` on a closed tab opens its address in a new tab rather than restoring
  it, so its back/forward history isn't brought back and it stays in the recently
  closed list. A plain click restores it as before.

## [0.3.7] - 2026-12-12

### Changed

- New shortcut **`Ctrl+Shift+X` closes the side panel** of the window you're in, even
  when the cursor is in a web page. `Ctrl+Shift+F` still opens it. Both keys can be
  changed on Edge's shortcuts page, and the settings page now shows both. If you're
  updating and `Ctrl+Shift+X` shows *Not set*, assign it there. Tested in Edge
  159.0.8154.59.
- `Ctrl+Shift+F` on an open panel **reopens it new and empty, with the cursor in the
  search box**, wherever the cursor was before. (Versions 0.3.4 to 0.3.6 cleared the
  search but couldn't move the cursor in.) Tested in Edge 159.0.8154.59.
  - **Why it closes and reopens the panel:** Edge moves the cursor into the side
    panel only when it shows the panel. It ignores a panel that asks for the cursor
    while already on screen. Two gentler ways were tried in Edge 159.0.8154.59, and
    neither moved the cursor: asking the open panel to focus its search box, and
    reloading the panel in place, which would have avoided the flicker. Closing and
    reopening is the only way found that works.
- Opening the panel puts the cursor in the search box: tested in Edge 159.0.8154.59,
  where it worked every time, also from a web page. Edge 158 often left the cursor in
  the page; that was an Edge limitation, not a change in Kakozenchi.

### Known limitations

- Reopening with `Ctrl+Shift+F` makes the panel flicker, and the web page beside it
  resizes twice, which heavy pages may show as a jump. It happens on every press,
  also when the cursor is already in the panel.

## [0.3.6] - 2026-12-09

### Added

- Favorite rows have a trash-can button, in the place where open tabs have their `×`,
  that removes the favorite from Edge. The matching key action, "Remove the selected
  favourite", has no key until you assign one in settings.

## [0.3.5] - 2026-12-07

### Changed

- Failed downloads are greyed out like downloads whose file was deleted, and show
  when they started before "Failed" (for example "5 min ago · Failed") instead of
  only "Failed".

## [0.3.4] - 2026-12-06

### Changed

- The shortcut's default key is now `Ctrl+Shift+F` instead of `Alt+Shift+F`. A key
  you set yourself in Edge stays as it is.
- Results are grouped by source, always in this order: open tabs, downloads,
  favorites, closed tabs. Within each source the order is as before: exact matches
  first, then newest first.
- Closed tabs have a new type icon, a clock with a circular arrow, so they no longer
  look like open tabs.

### Removed

- The setting "When the side panel is already open, the shortcut clears / selects /
  keeps the old search": the shortcut now always clears the current search and puts
  the cursor back in the search box.

### Known limitations

- The shortcut asks for the cursor in the search box, both when it opens the panel
  and when the panel is already open, but Edge often leaves the cursor in the web
  page: Edge doesn't hand keyboard focus to the panel when it asks (a Chromium
  limitation). A future version will resolve this. Until then, click into the search
  box, or press `Ctrl+F6` and then `Tab`. The README and the design (§5.3) say more.

## [0.3.3] - 2026-12-05

### Changed

- Open tabs that are showing no longer all say **Active** in place of their time:
  the one in the panel's window says **Current tab**, and one showing in another
  window says **Showing in other window**.

### Fixed

- With only a few results, each row was stretched to fill the side panel (two
  results were each about a quarter of the panel tall). Rows now keep their normal
  height, and the empty space stays below the list.

## [0.3.2] - 2026-12-05

### Added

- The project is open source under the [MIT License](LICENSE).
- A [privacy policy](PRIVACY.md), and guides for [contributing](CONTRIBUTING.md) and
  [reporting security problems](SECURITY.md).
- `npm run package` builds the zip for the Microsoft Edge Add-ons store, and every
  push and pull request is checked on GitHub.

### Changed

- Each result's time is now on its own line under the title, in slightly smaller
  text, instead of in a column on the right, so titles get the panel's full width.
- Building now needs Node.js 22.18 or newer.

## [0.3.1] - 2026-12-05

### Changed

- Result titles take at most two lines; longer ones end with "…". Rows now keep a
  steady height at any panel width. Hover a row to see the whole title, which is
  now the first line of its tooltip.

## [0.3.0] - 2026-12-05

Side panel only.

### Changed

- Kakozenchi now lives in a **side panel** instead of a toolbar popup. Clicking the
  toolbar icon or pressing `Alt+Shift+F` opens it, and it stays open after you
  switch to a tab or open a favorite, so you can keep searching.
- `Alt+Shift+F` with the panel already open clears the old search and puts the
  cursor back in the box. A new setting can make it select or keep the old search
  instead.
- `Esc` only clears the search. With an empty search it does nothing: no key closes
  the side panel.

### Added

- Live updates: the list refreshes while the panel is open, as tabs, closed tabs,
  downloads and favorites change, keeping your search and the selected row.
- Icons in the result list are sized from the text: the type icon and the site or
  file icon are the same height, 70% of a text line, and sharp on high-DPI screens.

### Removed

- The toolbar popup, and the "Close the popup" key (`Esc` on an empty search).
  Keys saved for it are ignored.
- The settings (gear) button. Open the settings with Edge's own **Extension
  options**: right-click the toolbar icon.

### Fixed

- The empty result list no longer takes up space below the search box.

## [0.2.0] - 2026-12-05

A settings page.

### Added

- A settings page, opened from a new gear button in the popup: which sources to
  search, match mode, separators and case, also searching web addresses and download
  folders, hiding deleted downloads, how many results to show, theme (same as Edge,
  light or dark) and time format. Changes are saved at once and sync with your Edge
  account.
- A key editor for every key inside the popup: add, remove and reset keys. Keys that
  would type text are refused, and keys shared by two actions are explained.
- The settings page shows the `Alt+Shift+F` shortcut, says when none is set, and
  opens Edge's shortcuts page to change it.

### Fixed

- Pressing `Enter` on the focused "Show more" button opened the selected result
  instead of showing more.

## [0.1.0] - 2026-12-04

The first version: a toolbar popup.

### Added

- Search by keyword across open tabs, recently closed tabs, downloads and favorites,
  in one list. Favorites match on their own title only, never on folder names.
- Matching that ignores case and separators (`abc-123` finds `abc123`, `abc.123`,
  `ABC_123`). Spaces split the query into words that must all match; quotes keep
  words together.
- Ranking: titles that contain the query exactly as typed come first, then newest
  first.
- Result rows with a type icon, the site's or file's icon, the full title (wrapped,
  never cut off) and a time: when the tab was last active, when it was closed, when
  the file was downloaded (or its progress), when the favorite was last opened or
  added. Matched text is highlighted.
- Actions: switch to an open tab, reopen a closed tab, open a favorite in a new tab
  (`Ctrl+Enter`: in the current tab). Download rows are display-only: they never open
  the file or its folder.
- A `×` button on open-tab rows, and `Ctrl+Shift+Backspace`, to close a tab without
  leaving the popup.
- Keyboard navigation: arrow keys, `Ctrl+J`/`Ctrl+K`, `Ctrl+Home`/`Ctrl+End`, `Esc`
  to clear the search and then close.
- Global shortcut `Alt+Shift+F` to open the popup with the cursor in the search box.
- Light and dark themes that follow Edge's appearance setting.
- Site icons come from Edge's own icon cache; no website is contacted.

### Known limitations

- Recently closed tabs: Edge keeps only the last 25 closed tabs or windows.
- The keys inside the popup can't be changed yet (a settings page is planned).
- The toolbar icon is Edge's default letter icon.

[Unreleased]: https://github.com/KaijCH/kakozenchi/compare/v1.3.1...HEAD
[1.3.1]: https://github.com/KaijCH/kakozenchi/compare/v1.3.0...v1.3.1
[1.3.0]: https://github.com/KaijCH/kakozenchi/compare/v1.2.4...v1.3.0
[1.2.4]: https://github.com/KaijCH/kakozenchi/compare/v1.2.3...v1.2.4
[1.2.3]: https://github.com/KaijCH/kakozenchi/compare/v1.2.2...v1.2.3
[1.2.2]: https://github.com/KaijCH/kakozenchi/compare/v1.2.1...v1.2.2
[1.2.1]: https://github.com/KaijCH/kakozenchi/compare/v1.2.0...v1.2.1
[1.2.0]: https://github.com/KaijCH/kakozenchi/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/KaijCH/kakozenchi/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/KaijCH/kakozenchi/compare/v0.4.3...v1.0.0
[0.4.3]: https://github.com/KaijCH/kakozenchi/compare/v0.4.2...v0.4.3
[0.4.2]: https://github.com/KaijCH/kakozenchi/compare/v0.4.1...v0.4.2
[0.4.1]: https://github.com/KaijCH/kakozenchi/compare/v0.4.0...v0.4.1
[0.4.0]: https://github.com/KaijCH/kakozenchi/compare/v0.3.8...v0.4.0
[0.3.8]: https://github.com/KaijCH/kakozenchi/compare/v0.3.7...v0.3.8
[0.3.7]: https://github.com/KaijCH/kakozenchi/compare/v0.3.6...v0.3.7
[0.3.6]: https://github.com/KaijCH/kakozenchi/compare/v0.3.5...v0.3.6
[0.3.5]: https://github.com/KaijCH/kakozenchi/compare/v0.3.4...v0.3.5
[0.3.4]: https://github.com/KaijCH/kakozenchi/compare/v0.3.3...v0.3.4
[0.3.3]: https://github.com/KaijCH/kakozenchi/compare/v0.3.2...v0.3.3
[0.3.2]: https://github.com/KaijCH/kakozenchi/compare/v0.3.1...v0.3.2
[0.3.1]: https://github.com/KaijCH/kakozenchi/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/KaijCH/kakozenchi/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/KaijCH/kakozenchi/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/KaijCH/kakozenchi/releases/tag/v0.1.0
