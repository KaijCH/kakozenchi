# Privacy policy

Last updated: 2026-12-29.

Kakozenchi is a browser extension for Microsoft Edge and Google Chrome. It searches
your open tabs, recently closed tabs, downloads and favorites (called bookmarks in
Chrome). This policy explains what it reads and what happens to it. It is the same in
both browsers.

## In short

Everything stays in your browser. Kakozenchi sends nothing to anyone: it makes no
network requests, has no server, no account, no analytics and no ads.

## What it reads, and why

Kakozenchi reads the following from your browser only while its side panel is open, or
at the moment you press its shortcut for the tab you used last. It reads them only to
show the matching results in the panel, to find duplicate open tabs, and to find the
tab you used last:

| Data | Used for |
|---|---|
| Open tabs: titles, addresses, when each was last active, and whether each is pinned, playing sound or asleep | Finding them, switching to them, closing them when you click `×`, finding and closing duplicate tabs when you click a button that closes them, and switching to the tab you used last when you press its shortcut |
| Recently closed tabs: titles, addresses, when they were closed | Finding and reopening them |
| Download history: file names, paths, source addresses, times, file icons | Finding and showing them. Kakozenchi never opens a downloaded file or its folder |
| Favorites or bookmarks: titles, addresses, when they were added or last opened | Finding and opening them, and removing one when you click its trash-can button. Kakozenchi never adds or edits them |
| Site icons, from the browser's own icon cache | Showing a site's icon next to its result, without contacting the site |

This data is read when needed and kept only in the side panel's memory. It isn't
written anywhere, and it's gone when the panel closes. For the tab you used last,
the extension's background script reads the open tabs of the window you're in when
you press the shortcut, switches to one of them, and keeps nothing afterwards.

## What it stores

Only your Kakozenchi settings (which sources to search, matching options, theme,
time format and keys). They are saved with the browser's own extension storage
(`chrome.storage.sync`). If you've turned on sync in your browser, it syncs them across
your devices, as it does for other extension settings. That is handled by the browser,
not by Kakozenchi:

- **Microsoft Edge** uses your Microsoft account, under Microsoft's privacy terms.
- **Google Chrome** uses your Google Account, under Google's privacy terms.

## Sharing

Kakozenchi doesn't sell, share or transfer any data, because it doesn't collect any.

## Changes

Changes to this policy are listed in the [changelog](CHANGELOG.md) and in this file's
history.

## Contact

Questions about this policy: open an issue at
<https://github.com/KaijCH/kakozenchi/issues>.
