# Kakozenchi

A browser extension for Microsoft Edge and Google Chrome that finds things by keyword,
from one search box:
**open tabs**, **recently closed tabs**, **downloads** and **favorites**.

It lives in a **side panel** beside the page. Type part of a name and every match
shows up in one list: switch to the tab, reopen the closed tab, or open the favorite,
and the panel stays open for the next search. Everything runs on your computer;
nothing is sent anywhere.

It is developed in Edge first, and this README uses Edge's names. In Chrome it has
Chrome's own words, colors and icons (see [In Chrome](#in-chrome)).

**Status:** version 1.3.1, which ignores fewer signs when searching, so that `C++` finds
only titles with `C++`. Version 1.3.0 gave Kakozenchi Chrome's own words, colors and icons
in Chrome, 1.2.4 made searching long lists faster and found more titles with accents,
Korean, Japanese or Greek letters, 1.2.3 kept the `Shift` in keys such as `Ctrl+Shift+1`,
1.2.2 made the settings page speak of "the browser" rather than Edge, 1.2.1 greyed out
closed tabs in the results, and 1.2.0 added `Ctrl+Shift+Insert` to go back to the tab used
last. Version 1.0.0 was the first for the Microsoft Edge Add-ons store (not listed there
yet). See the [changelog](CHANGELOG.md) for what each version added.

## The name

Kakozenchi is named after the Japanese term **過去全知** (*kako zenchi*): 過去 (*kako*)
means "the past" and 全知 (*zenchi*) means "omniscience". Together it reads as "past
omniscience", or "knowing everything about the past", a power often seen in fiction
and anime. The extension aims for a small, everyday version of it: anything you had
open, closed, downloaded or saved in Edge is one search away.

## Features

- **One list for four sources.** Each row shows the type, the site or file icon, the
  title (up to two lines; hover for the whole title) with a time under it (when the tab was last active, when it was closed, when the
  file was downloaded, when the favorite was last opened).
- **Forgiving matching.** Case and separators are ignored, so `abc-123` also finds
  `abc123`, `abc.123` and `ABC_123`. Several words must all match; quotes keep words
  together.
- **Grouped by source:** open tabs, then downloads, favorites and closed tabs. Within
  each, exact matches come first, then newest first. Closed tabs and deleted
  downloads are greyed out, so what is still open stands out.
- **Stays open, stays current.** The side panel keeps your search while you work, and
  the list updates as tabs open and close, downloads finish or favorites change.
- **Keyboard first.** `Ctrl+Shift+F` opens the panel with an empty search box from
  anywhere in Edge, and `Ctrl+Shift+X` closes it; every key inside the panel can be
  changed.
- **Tidy up from the list.** Close an open tab with the `×` on its row, or remove a
  favorite with its trash-can button, after you confirm.
- **Settings** for sources, matching, what else is searched (web addresses, download
  folders), deleted downloads, the number of results, theme, time format, the
  duplicate-tab buttons and keys. They sync with your Edge account if sync is on.
- **Looks like part of the browser:** Edge's colors and icons in Edge, Chrome's in Chrome,
  and light or dark as the browser is.
- **Downloads are display-only.** Download rows never open the file or its folder.
- **Closes duplicate tabs.** With an empty search, buttons close the extra copies of
  pages open more than once, in this window or in all windows.
- **Back to the last tab.** `Ctrl+Shift+Insert` switches to the tab you used last in
  this window; press it again to go back.

## Install

Requires **Microsoft Edge 159 or newer**. Check your version at `edge://settings/help`.

The extension isn't in the Microsoft Edge Add-ons store yet. To install it from
source:

1. Build it (see [Development](#development)). The result is the `dist` folder.
2. Open `edge://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the `dist` folder.

Edge will say the extension can read your browsing history, manage your downloads,
and read and change your favorites. It only reads them, except that it closes a tab or
removes a favorite when you click that row's button; see
[Permissions](#permissions-and-privacy).

### In Chrome

Requires **Google Chrome 159 or newer** (`chrome://settings/help`). Install it the same
way at `chrome://extensions`: turn on **Developer mode**, click **Load unpacked** and
choose the `dist` folder. Kakozenchi is developed and tested in Edge. It uses only
extension features Chrome has too, but it hasn't been through the
[manual checks](docs/manual-testing.md) in Chrome yet. One difference is known:
`Ctrl+Shift+F` on an open panel doesn't give a new, empty panel (see [Use](#use)).
Where this README uses Edge's names, Chrome's are:

| In Edge, and in this README | In Chrome |
|---|---|
| Favorites | Bookmarks |
| InPrivate window | Incognito window |
| `edge://extensions/shortcuts` | `chrome://extensions/shortcuts` |
| **Extension options** (in the toolbar icon's menu) | **Options** |
| Sleeping tabs | Inactive tabs (Memory Saver) |
| Sync with your Edge account | Sync with your Google Account |

The panel and the settings page adapt to the browser they run in. In Chrome they say
"bookmarks" instead of "favorites", and have Chrome's colors, shapes and icons, with a
magnifying glass in the search box. Nothing needs to be set. The **Change in browser…**
button on the settings page opens that browser's shortcuts page. The toolbar icon's
tooltip and the description on the extensions page can't adapt, so they say
"favorites/bookmarks" in both.

## Use

Press `Ctrl+Shift+F`, or click the Kakozenchi icon in the toolbar: the side panel
opens with an empty search box, and the cursor in it. Start typing.

If the panel is already open, `Ctrl+Shift+F` gives you a new, empty panel with the
cursor in the search box. To do that, Kakozenchi briefly closes and reopens the panel,
because Edge only moves the cursor into a panel when it opens it: the panel flickers,
and the page beside it may jump.

**Known problem:** this doesn't work in Chrome, where the old search stays and the
search box loses the cursor, and it doesn't always work in Edge either (see the
[design](docs/design.md), §5.3). Until it's fixed, press `Ctrl+Shift+X` and then
`Ctrl+Shift+F` for a new panel, or move the cursor into the open panel as described
below.

Press `Ctrl+Shift+X` to close the panel; Edge's close button
on the panel works too. `Esc` never closes it: it clears the search. While the panel
is open, your search stays as it is when you switch tabs or open a result.

**If the cursor stays in the web page:** Kakozenchi asks Edge to put it in the search
box, and Edge does when opening the panel. If it ever stays in the page, click into
the box, or press `Ctrl+F6` (Edge's key to move between the page and the side panel)
and then `Tab`. In Chrome, press `F6` until the cursor reaches the search box. Inside
the panel, `/` always brings the cursor back to the search box.

| Result | `Enter` or click |
|---|---|
| Open tab | Switch to it. The `×` on the row closes it instead |
| Closed tab | Reopen it (`Ctrl+click`: right after the current tab, in the background) |
| Favorite | Open it in a new tab (`Ctrl+click`: right after the current tab, in the background; `Ctrl+Enter`: in the current tab). The trash-can button on the row removes it from your favorites, after you confirm with **Remove** (or `Enter`; **Cancel** or `Esc` keeps it) |
| Download | Nothing: downloads are shown, never opened |

| Key | Action |
|---|---|
| `↑` `↓`, `Ctrl+J` `Ctrl+K` | Move through the results |
| `Ctrl+Home` / `Ctrl+End` | First / last result |
| `Ctrl+Shift+Backspace` | Close the selected open tab |
| `/` | Back to the search box (when the cursor is elsewhere in the panel) |
| `Esc` | Clear the search (it never closes the panel) |

**Duplicate tabs:** with an empty search box, the panel shows **Close 2 duplicate tabs
in this window** and **Close 5 duplicate tabs in all windows** when you have pages open
more than once. A button appears only when it has something to close, and the number
on it is how many tabs it would close.

- Tabs are duplicates when their addresses match. The `#…` part at the end doesn't
  count, except app addresses like `#/inbox`. Empty New Tab pages count too.
- Of each page, it never closes the tab you're looking at, a pinned tab or a tab
  playing sound. Otherwise it keeps the copy showing in another window, then the one in
  this window, then the one you viewed last.
- **All windows** can close another window's visible tab, and a window that held
  nothing but duplicates closes with it.
- A short message above the buttons says how many tabs closed. They can be reopened
  from Edge's recently closed list, or by searching for them in the panel.
- The buttons can be hidden in the settings (**Show duplicate-tab buttons**), and both
  actions can be given keys there; they have none by default.

**The tab you used last:** press `Ctrl+Shift+Insert` anywhere in Edge, with or without
the panel open, to switch to the tab you had in front before this one in the same
window. Press it again to go back, like a single `Alt+Tab` for tabs. It goes back one
step only.

- It only looks in the window you're in and never changes window; to go back to
  another window, use Windows' own `Alt+Tab`. In a window with only one tab it does
  nothing.
- Links you opened in the background from the current tab and haven't looked at yet
  are skipped.
- Edge only records when a tab came to the front, so one case can go wrong: you
  opened a link in the background, moved to another tab, then pressed the key. Then
  it goes to that background tab instead.
- On a Mac there is no default key (Macs have no Insert key): choose one on Edge's
  shortcuts page.

**Settings:** right-click the Kakozenchi icon in the toolbar (or its entry in the
Extensions menu) and choose **Extension options**. Everything above can be changed
there, including every key inside the panel, and changes are saved at once. Edge's
own shortcuts are the exception: see below.

**Changing `Ctrl+Shift+F`, `Ctrl+Shift+X` or `Ctrl+Shift+Insert`:** only Edge can
change them. The settings page shows all three and has a button to Edge's shortcuts page
(`edge://extensions/shortcuts`). If one shows *Not set*, another extension already had
the key when Kakozenchi was installed or updated (clear it there and assign it to
Kakozenchi), or, on a Mac, there is no default key for it.

## Permissions and privacy

| Permission | Used for |
|---|---|
| `tabs` | Read tab titles; switch to and close tabs; find and close duplicate tabs; find the tab you used last when you press its shortcut |
| `sessions` | List and reopen recently closed tabs |
| `downloads` | Read the download list and file icons. The extension can't open files: it doesn't request the permission for that |
| `bookmarks` | Read favorites, and remove one when you click its trash-can button and confirm. It never adds or edits them |
| `favicon` | Show site icons from Edge's own cache, without contacting any website |
| `storage` | Save your settings. They sync with your Edge account if you've turned on sync |
| `sidePanel` | Show the search in Edge's side panel |

No network requests, no analytics. The only data stored is your settings, in Edge.
The full [privacy policy](PRIVACY.md) says what is read and why.

## Development

Requires [Node.js](https://nodejs.org) 22.18 or newer.

```bash
npm install
npm run build      # typecheck, then build to dist/
npm run dev        # build to dist/ and rebuild on every save (with source maps)
npm test           # run the tests once (npm run test:watch to re-run on save)
npm run typecheck
npm run lint
npm run format     # format every file (npm run format:check only reports)
npm run package    # build, then zip dist/ into release/kakozenchi-<version>.zip, for both stores
npm run icons      # remake every icon PNG from the SVGs in store/shared/icons/ (after editing one)
                   # (npm run icons -- --check only reports; CI runs it)
npm run icon-boxes # check how the icons in src/ui/iconSets.ts are cropped (after changing one)
npm run screenshots # build, then remake the store screenshots in store/edge/screenshots/
                    # and store/chrome/screenshots/ (needs Microsoft Edge; run it when the
                    # side panel's look changes)
```

The same checks run on GitHub for every pull request and every push to `main`
(`.github/workflows/ci.yml`); each run keeps the zip as a downloadable artifact.

After a rebuild, click **Reload** on the extension's card in `edge://extensions`,
then reopen the side panel.

**Debugging:** right-click inside the side panel and choose **Inspect**. For the
background script, click the **service worker** link on the extension's card.

**On Windows:**

- If `npm` says "running scripts is disabled on this system", use `npm.cmd`, or allow
  local scripts once with `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.
- If `npm` isn't found right after installing Node.js, close every VS Code window
  (or terminal) and open it again, so it picks up the new PATH.
- In Git Bash, run the tests from a path like `d:/repos/kakozenchi`, not
  `/d/repos/kakozenchi`; Vitest fails to start with the second form.

Before releasing a version, run the [manual test checklist](docs/manual-testing.md) in
Edge and in Chrome: the automated tests can't cover the browsers themselves.

### Project layout

```text
src/
  core/        matching, ranking, times, key handling, duplicate tabs, the last tab: plain logic, fully unit tested
  sources/     reads tabs, closed tabs, downloads and favorites from Edge
  ui/          the search view: results, actions, duplicate-tab buttons, and each browser's words, colors and icons
  sidepanel/   the side panel page
  options/     the settings page
  background/  the service worker: global shortcuts, including switching to the last tab
  settings/    settings types, defaults, saving and loading
public/        copied into dist/ as is (manifest.json, the browser check, notices)
scripts/       release helpers: package.ts (the store zip), icons.ts (the extension's icon),
               icon-boxes.ts (checks the icons inside the panel), screenshots.ts (the store shots)
store/         not shipped: edge/ and chrome/ (each store's listing, logo and screenshots),
               shared/ (icon drawings, promo tile, screenshot sources)
tests/         Vitest tests
docs/          design and testing documents
```

## Documentation

- [Design](docs/design.md): how it works and why: matching rules, ranking, keys,
  architecture, roadmap.
- [Manual testing](docs/manual-testing.md): what to check in Edge and Chrome before a release.
- Store listings: what to enter when submitting, for the
  [Microsoft Edge Add-ons store](store/edge/listing.md) (Partner Center) and the
  [Chrome Web Store](store/chrome/listing.md).
- [Changelog](CHANGELOG.md): what changed in each version.
- [Contributing](CONTRIBUTING.md): how to report a bug or send a change.
- [Security](SECURITY.md): how to report a vulnerability privately.
- [Privacy policy](PRIVACY.md).

## Credits

Icons are from Microsoft's
[Fluent UI System Icons](https://github.com/microsoft/fluentui-system-icons) (MIT
licence) in Edge, and from Google's
[Material Symbols](https://github.com/google/material-design-icons) (Apache License 2.0) in
Chrome; see [THIRD_PARTY_NOTICES.md](public/THIRD_PARTY_NOTICES.md).

## License

[MIT](LICENSE).
