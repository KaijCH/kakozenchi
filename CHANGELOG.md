# Changelog

All notable changes to Kakozenchi are listed here, newest first.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and
version numbers follow [Semantic Versioning](https://semver.org/). While the version
is `0.x`, the extension is still taking shape: the middle number goes up when
features are added, the last one for fixes. The version is kept in both
`package.json` and `public/manifest.json`.

## [Unreleased]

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
