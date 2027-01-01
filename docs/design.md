# Kakozenchi design

How Kakozenchi works and why. This is the source of truth for behaviour: change the
design here first, then the code. For what the extension is and how to build it, see
the [README](../README.md); for what changed in each version, see the
[changelog](../CHANGELOG.md).

> Items marked **(to verify)** depend on how Edge behaves and haven't been checked in
> Edge yet. Code comments refer to this file by section number (for example
> `docs/design.md §3.2`), so keep the numbers stable when editing.

---

## 1. Goals and non-goals

### Goals

- Type a keyword and see matching **open tabs**, **recently closed tabs**,
  **downloaded files** and **favorites**, in one list. Each row says which of the four
  it is.
- Act on a result: switch to an open tab, reopen a closed tab, open a favorite in a
  new tab. Open tabs can be closed and favorites removed from the list (§3.4). **Download results are display-only**: whether the file still exists or
  was deleted, clicking one does nothing. No file or folder is ever opened (§3.4).
- Close duplicate tabs, in the current window or in all windows, with two buttons in
  the empty panel (§3.5, §5.4). Since version 1.1.0 (2026-12-22).
- Switch back to the tab used last in the current window, with a shortcut that works
  anywhere in Edge (§3.6). Since version 1.2.0 (2026-12-23).
- Work entirely on the local machine: no network calls, no telemetry.
- **Every keybinding can be changed at runtime** by the user: none are fixed in code
  (§6).
- The UI is a **side panel** that stays open beside the page, with one shortcut that
  opens it and another that closes it (§5.3). There is no popup: earlier versions had
  a toolbar popup, which phase 3 replaces with the side panel (decided
  2026-12-04, §12).

### Non-goals (for now)

- Searching browsing history or file contents.
- Matching favorites by folder name. Only a favorite's own title is matched (§3.1).
- Searching across Edge profiles. Each profile has its own data, so the extension
  only sees the profile it is installed in.
- Supporting browsers other than Edge and Chrome. Edge comes first; Chrome was not a
  target until 2026-12-29, and gets its own words and look from the same code (§5.5).
  Other Chromium browsers are treated as Chrome, but aren't checked.

---

## 2. Platform background

Edge extensions use Chromium's **Manifest V3** format and the `chrome.*` JavaScript
APIs. Everything this extension needs is a public, documented API. Edge calls them
"favorites"; the API calls them "bookmarks".

| Capability | API | Manifest permission |
|---|---|---|
| List open tabs with titles, URLs and last-active time | `chrome.tabs.query({})` | `tabs` |
| Switch to or close a tab | `chrome.tabs.update / remove`, `chrome.windows.update` | `tabs` |
| Close duplicate tabs, several in one call (§3.5) | `chrome.tabs.query({ windowType: "normal" })`, `chrome.tabs.remove([…])` | `tabs` (no new permission) |
| Switch to the tab used last in the current window, from a shortcut (§3.6; version 1.2.0) | `chrome.tabs.query({ windowId, windowType: "normal" })` in the service worker, `chrome.tabs.update` | `tabs` (no new permission) |
| List recently closed tabs and windows | `chrome.sessions.getRecentlyClosed()` | `sessions` (plus `tabs` for titles and URLs) |
| Reopen a closed tab | `chrome.sessions.restore(sessionId)` | `sessions` |
| Open a tab next to the current one (`Ctrl+click`, §3.4) | `chrome.tabs.create({ index, active: false })` | none |
| Read download history | `chrome.downloads.search({})` | `downloads` |
| Read favorites | `chrome.bookmarks.getTree()` | `bookmarks` |
| Remove a favorite | `chrome.bookmarks.remove(id)` | `bookmarks` |
| Site icons from Edge's own favicon cache (no website is contacted) | `chrome-extension://<id>/_favicon/?pageUrl=…` | `favicon` |
| Icons for downloaded files | `chrome.downloads.getFileIcon(id)` | `downloads` |
| Live updates (side panel) | `tabs.on*`, `sessions.onChanged`, `downloads.on*`, `bookmarks.on*` | (same as above) |
| Persist settings | `chrome.storage.sync` | `storage` |
| Global shortcuts | `commands` manifest key + `chrome.commands` | none |
| Side panel | `side_panel` manifest key + `chrome.sidePanel` | `sidePanel` |

At install time, Edge warns that the extension can *"Read your browsing history"*
(because of `tabs` and `sessions`), *"Manage your downloads"*, and *"Read and change
your favorites"*. Chromium has no read-only permission for favorites. The extension
reads them, and changes them only when the user removes one with its trash-can button (§3.4). It
never adds, edits or moves a favorite.

### Known platform limits

- **Recently closed tabs:** the API returns at most **25** entries
  (`sessions.MAX_SESSION_RESULTS`). A closed **window** counts as one entry, and all
  its tabs are listed inside it. So "recently closed" means the last 25 tabs or
  windows closed, not a full history. A closed tab that has been reopened leaves the
  list.
- **Download history:** only entries Edge still keeps are searchable. If the user
  cleared download history, those entries are gone. A file deleted from disk still has
  an entry, with `exists: false`.
- **InPrivate:** InPrivate tabs are visible only if the user turns on
  "Allow in InPrivate" for the extension.
- **Global shortcuts:** only the user can change these (§6.1).

### Minimum Edge version

The manifest sets `minimum_chrome_version` to **159** (decided 2026-12-21), so older
Edge versions can't install the extension. Edge's version numbers follow Chromium's.

- **Why 159:** it is the first version checked to put the cursor in the search box
  when `Ctrl+Shift+F` opens or reopens the panel (§5.3; Edge 158 often left it in the
  web page). The extension is only tested there, so it doesn't claim more.
- **What older versions would lack:** the colors use CSS `light-dark()` (§5.2),
  Chromium 123; `sidePanel.close()` arrived in 141; opening the panel from a shortcut
  (`sidePanel.open()`) needs 116, subgrid (§5.1) 117, and the JavaScript (ES2023)
  about 110.
- **The cost:** Edge's Extended Stable channel, used by some businesses, gets only
  even-numbered versions, so those users can install the extension from Edge 160.
- History: the minimum was first set to 123 on 2026-12-20, with 159 recommended, and
  raised to 159 the next day to play safe.

---

## 3. Search behaviour

### 3.1 What is searched

| Source | Field matched by default | Can be added in settings |
|---|---|---|
| Open tab | `title` | `url` |
| Recently closed tab | `title` | `url` |
| Download | file name (the last part of the `filename` path) | full path, source URL |
| Favorite | the favorite's own `title` | `url` |

**Favorites:** only the favorite's own title is matched. Folder names are never
matched, and a favorite does not match because of the folder it is in. Folders are
never returned as results.

**Downloads without a file name** are listed by the last part of their address, or by
the address itself, cut to 200 characters. A `data:` address holds the whole file and
can be megabytes long, so only its start (`data:image/png;base64`) is kept for
searching and the tooltip, and without a file name the title is its type, such as
`data (image/png)` (since 1.2.4; `sources/downloads.ts`).

Each source can be turned off in settings (`sources`, §7).

### 3.2 Matching rules

**Default: case-insensitive substring match that ignores separators.**

#### Separators are ignored

Separators (decided 2027-01-01) are:

- spaces, `_`, `.`, `/` and `|`;
- `-`, with the other hyphens (`‐`) and the long dashes (`–` and `—`);
- `'`, with its curly forms (`‘` and `’`).

Every other sign, such as `+`, `&`, `#`, `,` or a bracket, has to be in the title if it is
in the query, also when it stands alone. So `C++` doesn't find every title with a "c", and
`Report + Q3` finds only titles with a `+`. The long dashes and curly forms are included
because web pages use them where people type `-` and `'`. Up to version 1.3.0, everything
that isn't a letter, digit or combining mark was a separator.

Separators are removed from **both** the query and the text before comparing. So `abc-123`,
`abc123`, `abc.123`, `abc_123` and `ABC 123` all match one another:

| Query | `abc-123` | `abc123` | `abc.123.pdf` | `ABC_123 notes` | `abc-12-3` | `abc-1234` | `ab-c-x-123` |
|---|---|---|---|---|---|---|---|
| `abc-123` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| `abc123` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |

(`abc-1234` matches because the match is a substring. Whole-word mode, described
below, excludes it.)

Steps:

1. Normalize both strings: Unicode NFKC (so full-width and half-width characters
   match), lower-case unless `caseSensitive` is on, then remove separators. NFKC is
   applied to one whole visible character (grapheme cluster) at a time, so a letter
   and an accent stored separately, as in file names from a Mac, are joined first:
   `é` matches `é` however it is stored, but `e` doesn't match `é`. When lower-casing,
   the Greek `ς` (used at the end of a word) becomes `σ`, so `ΟΔΟΣ` matches `οδος`.
2. While removing separators from the text, keep a map from each position in the
   cleaned text back to its position in the original. Highlighting uses this map, so
   in `abc.123.pdf` the highlight covers the original `abc.123`, separators included.
3. If the query is made **only** of separators (for example `-` or `..`), separators
   are not ignored for that query and it is matched literally. Next to other words, a
   separator on its own doesn't have to be in the title: `abc - 123` finds what
   `abc 123` finds. It still counts for the ranking (§3.3), so titles that do contain
   it come first.

#### Spaces and several keywords

- Spaces split the query into **terms**, and **every** term must match the same title
  (AND), in any order. Each term is matched with separators ignored. `abc 123`
  therefore matches `abc123`, and also `123 … abc`.
- A quoted `"hello report"` is a single term. Because spaces inside it are separators
  too, it matches `hello report`, `hello-report` and `helloreport`, but not
  `report hello`.

#### Match modes (setting `matchMode`)

- `substring` (default): described above.
- `word`: a term must line up with word boundaries in the original text, so
  `abc-123` matches `abc.123.pdf` but not `abc-1234` or `xabc123`.
- `exact`: the whole title, or the file name without its extension, must equal the
  query once both are normalized.

#### Other settings

- `caseSensitive`: off by default.
- `ignoreSeparators`: on by default. Turning it off gives a plain substring match.

### 3.3 Results

- **One list** with results from all four sources, grouped by source. The **Type**
  column (§5.1) says which source each row comes from.
- **Sorting** (decided 2026-12-06): first by source, always in this order:
  1. open tabs;
  2. downloads;
  3. favorites;
  4. closed tabs.

  Within each source, exact matches come first, then other matches:
  1. **Exact matches:** the title contains every term **exactly as typed**, ignoring
     only case. Searching `abc-123` puts `ABC-123 release notes` in this group.
  2. **Other matches:** titles that match only once separators are ignored (§3.2),
     such as `abc123-backup.zip` or `abc.123 build`.

  Within each of those, results are sorted by the time shown in each row (§5.1),
  newest first. Rows with no time go last. There is no visual divider between
  sources or groups: the Type column shows where one source ends. The ranking is in
  `core/search.ts`, and it is unit tested.
- History: until 2026-12-06 the four sources were mixed in one list, ranked only by
  exact match and then time, so an old favorite could sit between two open tabs.
- **Greyed out: things that are no longer there.** Recently closed tabs (decided
  2026-12-24), downloads whose file is missing (`exists: false`) and downloads that
  failed (`state: "interrupted"`, decided 2026-12-07) are all shown greyed out, the
  same way, so open tabs and favorites stand out from what is gone. Greyed out means
  "no longer there", not "can't be used": a closed tab still reopens on a click or
  `Enter` (§3.4), and its row looks clickable as before. The row's cells are faded
  (half opacity), not the row itself, so the hover and selection fills keep their
  strength and the selected row stays easy to see. The setting
  `showMissingDownloads: "hide"` removes missing files from the results; failed
  downloads and closed tabs stay. Until version 1.2.1 closed tabs were drawn like
  open tabs, and the whole row was faded, fills included.
- The matched text is highlighted.
- At most `maxResults` results are shown (default 100), with a "show more" option.

### 3.4 Actions on a result

| Type | Main action (`Enter`, click) | `Ctrl+click` | Other actions |
|---|---|---|---|
| Tab | Switch to the tab and focus its window | Same as a click | Close the tab |
| Closed | Reopen it with `sessions.restore`, which brings back its history and its place among the tabs | Open its URL next to the current tab, in the background (not restored) | |
| Download | **Nothing** (display only) | Nothing | None |
| Favorite | Open it in a new tab | Open it next to the current tab, in the background | Open it in the current tab; remove it from favorites |

**`Ctrl+click` opens next to the current tab** (decided 2026-12-14), like `Ctrl+click`
on a link in a web page. A plain click, `Enter` and `Ctrl+Enter` are unchanged, so the
browser's usual placement (a new tab at the end, a reopened tab in its old place) is
kept unless the user asks for this with `Ctrl+click`. On macOS `Cmd+click` does the same.

- The new tab goes **right after the current tab** (its index + 1), and the current tab
  stays active. Clicking A, then B, then C therefore gives `current C B A`: each new tab
  goes closest to the current tab. (Ctrl+clicked links in a web page give `A B C`
  instead; matching that would need the panel to remember what it opened. Kept simple
  for now; to revisit after use.)
- Only the position is set. Whether the tab ends up in a tab group is left to Edge,
  which decides from the tabs on either side.
- **Favorite:** `tabs.create` with `index` and `active: false`.
- **Closed tab:** its URL is opened the same way, like a favorite. It is **not
  restored**: the new tab has no back/forward history, and the closed tab stays in
  Edge's recently closed list (and in the panel's results). A plain click still
  restores it properly. (A closed tab without a URL is restored the usual way.)
  - *Why not restore it?* First built (2026-12-14) as `sessions.restore`, then
    `tabs.move` after the current tab, then switching back to the current tab. It
    worked, but `restore` always shows the tab it restores, so the view flashed to
    it and back on every `Ctrl+click`. The user found that too disruptive and chose
    opening by URL the same day.
- It is mouse only: there is no key for it (`Ctrl+Enter` keeps opening a favorite in
  the current tab).

**Download results are display-only**, whether the file still exists or was deleted:

- A click, `Enter` or any other keybinding does nothing on a download row. It never
  opens the file and never opens its folder.
- The row can still be selected with the arrow keys or the mouse, so the selection
  highlight can pass over it. It uses the normal arrow cursor, not the pointing hand,
  so it doesn't look clickable.
- The full path and the source URL are shown in the row's tooltip (§5.1).
- The extension does not request the `downloads.open` permission, so Edge itself
  would refuse to open a file even if the code tried. `downloads.show` (open the
  folder) is never called. The `downloads` permission is used only to read the
  download list.

The side panel stays open after every action, so you can keep searching. Every
action except `Ctrl+click` has a keybinding that can be changed (§6.2).

**Removing a favorite** (decided 2026-12-09) deletes it from Edge's favorites with
`bookmarks.remove`, using the row's trash-can button (§5.1) or the `favorite.remove` key (§6.2).
It removes only that favorite, never a folder.

**It asks first** (decided 2026-12-20; until then it removed at once). Unlike a closed
tab, a removed favorite can't be brought back from the panel, so a misclick would
lose it. The trash-can button or the key greys the row out and covers it with two
buttons, **Remove** (red, `--kz-danger`) and **Cancel** (§5.1); the favorite is
removed only with Remove.

- Keys: the `result.activate` key (`Enter`) means Remove and the `query.clear` key
  (`Escape`) means Cancel, so they follow the user's own bindings. Any other key
  action cancels and then does what it normally does, and typing cancels.
- Mouse: a click on another row cancels and then works as usual; a click on the
  greyed-out row outside the two buttons does nothing.
- A live update keeps the question while the favorite is still listed; if it was
  removed elsewhere, the question goes away.
- Closing an open tab still doesn't ask: a closed tab can be reopened from the
  recently closed list.
- `favorite.remove` still has no default key (kept so on 2026-12-20).

**Reopening a tab from a closed window (to verify):** Edge may not be able to restore
a single tab from inside a closed window with its `sessionId`. If it can't, that
result opens the tab's URL in a new tab instead.

### 3.5 Closing duplicate tabs

> Designed and built 2026-12-21, released in version 1.1.0 (2026-12-22). Where the
> buttons go is in §5.4.

Two actions close every tab that shows the same page as another open tab, keeping one
of each:

| Action | Tabs it looks at |
|---|---|
| **Close N duplicate tabs in this window** | The tabs of the panel's own window |
| **Close N duplicate tabs in all windows** | The tabs of every normal Edge window |

Both run the same three steps below; only the list of tabs they start from differs.
Both exist because each fits a different habit: search covers every window (§3.1), so
"all windows" matches what the results show, while "this window" is the smaller, safer
choice for someone who keeps windows for separate jobs.

#### Step 1: which tabs show the same page

Each tab gets a **key** made from its URL, and tabs with the same key are duplicates:

- The `#…` part at the end (the fragment) is removed, so `https://site.com/doc#part2`
  and `https://site.com/doc` are the same page.
- **Except** a fragment that starts with `#/` or `#!`, which is kept. Some web apps use
  it as the page's address, so `app.com/#/inbox` and `app.com/#/settings` are
  different pages.
- Everything else must match exactly, including the query string: tracking parameters
  such as `?utm_source=…` still make two URLs different. Kept strict so that it never
  closes a tab the user meant to keep.
- An InPrivate tab never matches a normal one: the key includes `incognito`. (InPrivate
  tabs are visible only if the user allows it, §2.)

Some tabs are left out entirely, never kept or closed by this action:

- Tabs with no URL, and tabs whose address is about to change (`pendingUrl` is set
  while a new page loads).
- Pages that are not `http:` or `https:`, such as `about:blank`, `edge://settings`,
  local files (`file://`) or other extensions' pages, **except New Tab pages**.
- **New Tab pages are included** (decided 2026-12-21): `edge://newtab/` and
  `chrome://newtab/` all count as the same page. Empty New Tab pages pile up easily
  (`Ctrl+T`, then something else), and closing one loses nothing. The one the user
  is looking at in the panel's window is still kept (rank 1). Edge reports a New Tab
  page's address as `edge://newtab/` (checked in Edge, 2026-12-21).
- Tabs in installed-app and popup windows: only `windowType: "normal"` windows are read.
  Closing such a tab would close the app.

#### Step 2: which tab of each group to keep

Tabs with the same key form a group; only groups of two or more matter. In each group
the tabs are ranked by the rules below, in order: a later rule is looked at only when
the earlier ones tie. The first tab is kept.

| Rank | Prefer keeping the tab that… | Never closed? |
|---|---|---|
| 1 | is the visible (active) tab of the panel's window | ✔ |
| 2 | is pinned | ✔ |
| 3 | is playing sound (`audible`) | ✔ |
| 4 | is the visible (active) tab of another window | |
| 5 | is in the panel's own window | |
| 6 | is loaded, not asleep (`discarded` is false) | |
| 7 | was viewed last (`lastAccessed`; a tab without one counts as oldest) | |
| 8 | has the highest tab id (newest, as a final tie-break) | |

- **Protected tabs:** a tab matching rank 1, 2 or 3 is never closed, even when it is
  not the first in its group. So a group can keep more than one tab: two pinned copies
  of a page both stay.
- **Ranked rules, not points:** adding up points from every rule gives results that are
  hard to predict (a sleeping tab could win on points from elsewhere). Ranked rules
  can be explained one line at a time, and tested the same way.
- **Rank 1 protects only the panel's window** (decided 2026-12-21). That is the tab
  the user is looking at as they click. In other windows a visible tab can be closed
  (though rank 4 keeps it whenever its copies are background tabs); the window then
  shows its neighbouring tab instead.
- **A window whose tabs are all closed closes too** (decided 2026-12-21): closing a
  window's last tab closes the window, so a window holding nothing but duplicates of
  tabs kept elsewhere goes away. This happens only in "all windows". In "this window"
  the kept copy is always in the same window, and the panel's window never closes,
  since rank 1 keeps its visible tab. (Until the same day, rank 1 protected the
  visible tab of every window, so no window ever closed, but a window whose only tab
  was a duplicate kept it.)
- **Rank 4: avoid closing what is on screen** (added 2026-12-21). Another window's
  visible tab may be on a second monitor, in plain sight, while the panel's window has
  the same page in a background tab. Closing the background copy goes unnoticed;
  closing the visible one doesn't. So a visible tab is preferred over any background
  copy, even one in the panel's window. It is a preference, not a protection: a
  visible tab in another window is still closed when a copy outranks it on ranks 1 to
  3, or when two windows show the same page and the other wins on a later rank.
- **Rank 5** has no effect in "this window", where every tab is in the panel's window.
  In "all windows", among background copies, it means a duplicate disappears from
  another window rather than from the one being looked at, even if the copy there was
  viewed more recently.
- **Rank 6:** a loaded tab may hold things a sleeping one doesn't, such as its scroll
  position or text typed into a form.

Example, with the panel open in window A:

| Window | Tab | State |
|---|---|---|
| A | `wiki.com/page` | active |
| A | `news.com` | viewed 10:00 |
| A | `docs.com` | viewed 09:00 |
| B | `wiki.com/page#history` | viewed 11:00 |
| B | `news.com` | viewed 11:30 |
| B | `mail.com` | active |
| C | `wiki.com/page` | active, the window's only tab |
| D | `docs.com` | active, on a second monitor |

- **This window:** window A has no duplicates, so nothing is closed.
- **All windows:** closes four tabs. One of them is window C's only tab, so window C
  closes too:
  - `wiki.com/page#history` (B) and `wiki.com/page` (C) are the same page as A's
    visible tab (rank 1). C's tab is visible too, but rank 1 comes first.
  - `news.com` (B): B's copy was viewed later, but A's copy wins on rank 5.
  - `docs.com` (A): D's copy is on screen and wins on rank 4, so the copy that goes
    is A's background tab.

#### Step 3: closing

- **The plan is made again on the click.** The numbers on the buttons come from the
  last count, made up to 250 ms after the last tab change (§5.4, "Counting"). On a
  click, the tabs are read again and the plan is made from that fresh list, so a tab
  opened or closed a moment ago is taken into account.
- **All in one call:** the tabs are closed with one `chrome.tabs.remove([…ids])`,
  which Edge does at once, not one tab after another. If the call fails (a tab was
  closed in the meantime), the tabs are closed separately, all at the same time
  (`Promise.allSettled`), and tabs that are already gone are ignored.
- **What Edge does with a missing tab** (checked in Edge, 2026-12-21): given a list in
  which one tab no longer exists, Edge closes the tabs listed before it, then stops
  with an error ("No tab with id"), leaving the ones after it open. So after a failed
  call some tabs are closed and some aren't, and the separate calls fail for those
  already closed. The message's number is therefore the number of planned tabs that
  are gone afterwards (read with `tabs.query`), not of the calls that worked. A tab
  that was closed some other way in that moment counts as closed too: from the user's
  side, that duplicate is gone. If not one planned tab is gone, closing failed.
- **Greyed out while closing:** both buttons are greyed out from the click until the
  tabs are closed, so a double click can't start a second run.
- **A short message** above the buttons then says what happened, and goes away after
  2 seconds (§5.4): how many tabs were closed, that there were no duplicates after
  all, or that closing failed. Edge refuses to close tabs while the user is dragging
  one, for example; nothing is retried, and the user can click again.
- **Afterwards** the buttons count again at once, so a button with nothing left to
  close disappears; the panel's own list reloads once, since events arriving together
  are combined (§4.2).
- **Cost:** reading the tabs gives only their details (address, title, state), never
  page content, and doesn't wake sleeping tabs. It is the same kind of read the panel
  already does for search (`sources/tabs.ts`). Grouping is one pass over the list.
  Listening to tab events costs a few bytes for the listeners; Edge queues nothing,
  and each event is a small object, dropped once handled. When and where the counting
  happens is in §5.4 ("Counting").
- **Getting tabs back:** closed tabs go into Edge's recently closed list, so they can
  be reopened from Edge or from the panel's search. That list keeps 25 entries (§2),
  so after closing more than 25 tabs only the last 25 can come back this way. (To
  verify: whether a window closed this way is listed as a closed window, which comes
  back whole, or as a single closed tab.)
- **No Undo button in 1.1.0** (decided 2026-12-21): the recently closed list above is
  the way back. An Undo is planned for the next patch (below).

**Code:** `planDuplicates` in `core/duplicates.ts` (no `chrome.*`, §4) takes a list
of tabs, the panel's window id and the scope, and returns the tabs to close, so every
rule above is unit tested with made-up tabs (`tests/duplicates.test.ts`). If the
panel's window is unknown (Edge didn't say), "this window" finds nothing and "all
windows" protects the visible tab of every window, so nothing the user may be looking
at is closed. Closing is `closeTabs` in `ui/actions.ts`; reading the tabs is
`loadDuplicateTabs` in `sources/tabs.ts`.

**The feature reads the tabs itself** (decided 2026-12-21), with a reader of its own
that passes on `pinned`, `audible`, `discarded` and `incognito`, so an open-tab
`SearchItem` (§4.1) stays as it is. That also keeps it working when open
tabs are turned off for search (`sources.tabs`, §7): that setting is about search
results, not duplicates.

**Left for the next patch** (§11, phase 5.1; decided 2026-12-21, left out of the
first version on purpose):

- **Web apps whose address is a fragment without `#/`.** Gmail uses `#inbox`,
  `#inbox/<message id>` and `#inbox?compose=new`, so step 1 treats every Gmail tab as
  the same page, and could close a tab with an email or a reply open. A possible rule:
  keep a fragment that contains `/`, `?` or `=` as part of the address, but still
  remove text-highlight fragments (`#:~:text=…`).
- **Unsaved work.** It isn't known yet whether `chrome.tabs.remove` lets a page ask
  "Leave site? Changes may not be saved", or closes it silently. To check in Edge,
  then decide.
- **Silent calls.** A video-call tab is protected (rank 3) only while it plays sound;
  during a silence it can be closed. Extensions can't see camera or microphone use.
  Rank 4 lowers the risk, since a call is usually the visible tab of its window.
- **Undo.** A way to reopen, in one step, the tabs that the last click closed. It
  can't sit in the message, which goes away after 2 seconds (§5.4), so it needs a
  place of its own, for example a third button shown for a few seconds. It would
  find the closed tabs in Edge's recently closed list and restore them
  (`sessions.restore`), within that list's 25 entries.

### 3.6 Switching to the tab used last

> Designed and built 2026-12-22, released in version 1.2.0 (2026-12-23; §11, phase
> 6). **Revised 2026-12-23:** narrowed from all windows to the current window
> (see "Why only the current window" below), and the code changed to match the same
> day.

A global shortcut, `last-tab` (`Ctrl+Shift+Insert` by default, §6.1), switches to the
tab the user had in front before the current one, **in the same window**. Pressed again, it
goes back, so two presses swap between the same two tabs, like one `Alt+Tab` in
Windows. It goes back **one step only**: pressing it a third time doesn't reach the
tab before those two.

Edge has nothing like it: `Ctrl+Tab` moves to the next tab in the tab strip, not to
the one used last, and extensions can't take `Ctrl+Tab` over.

#### How the tab is chosen

When the shortcut is pressed, the service worker:

1. **Takes the current tab** from Edge, which sends it with the shortcut. If Edge
   doesn't (for example while DevTools has the focus), it asks for the active tab of
   the last focused window (`tabs.query({ active: true, lastFocusedWindow: true })`).
   With none, it does nothing.
2. **Reads the tabs of the current tab's window once**:
   `tabs.query({ windowId: current.windowId, windowType: "normal" })`. Other windows
   aren't read. Popup windows, installed apps and DevTools give no tabs, so the
   shortcut does nothing there.
3. **Keeps the candidates:** every tab of that window except the current one. The
   picker also drops any tab from another window and any tab on the other side of
   InPrivate, so these rules don't rest only on what was read (see the rules below).
   It **skips tabs never looked at** (decided 2026-12-22): a background tab whose time
   is later than that of the tab in front of the window. Such a tab can't have been
   active since it was opened, because the tab in front would then have come to the
   front after it, with a later time. This catches the common case of links opened
   in the background from the current tab (see "Known weaknesses").
4. **Picks the latest:** the candidate with the highest `lastAccessed`, in two passes
   (one to find when the window's front tab came to the front) with no sorting. On a
   tie (tabs restored together can share a time) the highest tab id wins, as in §3.5.
   A tab without a `lastAccessed` comes last, and is never skipped.
5. **Switches:** `tabs.update(id, { active: true })`. The window stays the same, so no
   window is focused, restored or moved. With no candidate (the window has only one
   tab), it does nothing and writes one line to the service worker's log; it doesn't
   look in other windows instead.

| Rule | Decision |
|---|---|
| Scope | **The current window only** (2026-12-23; all normal windows before that). Search still covers every window (§3.1) |
| One tab in the window | **Nothing happens** (2026-12-23). No fall back to other windows: a key that sometimes changes window is harder to predict |
| Choosing the scope in the settings | **Not offered** (2026-12-23). It can be added later if people ask for it |
| InPrivate | **Never crossed** (2026-12-22). A window is either InPrivate or not, so with one window this can't come up; the picker still checks it, so a mistake elsewhere can't bring an InPrivate tab on screen unexpectedly (for example while sharing the screen) |
| Non-web pages | Count like any tab: New Tab, `edge://` pages and Kakozenchi's own settings page are tabs the user used |
| Sleeping tabs | Switched to like any tab; Edge wakes and reloads it |
| Side panel | No change: no button and no in-panel action. The shortcut works with the panel closed |

#### Why only the current window

Decided 2026-12-23, replacing the all-windows scope decided the day before:

- **Fewer wrong guesses.** Edge records only when a tab became active **in its
  window**, not when a window got the focus (see below). Across windows that left a
  known wrong case (clicking between windows without changing tabs). Within one
  window there is no such gap.
- **Less to go wrong.** No window has to be brought to the front, so minimized
  windows, other Windows virtual desktops and other screens no longer matter.
- **Less to read.** One window's tabs instead of every tab.
- **Simple to explain:** like `Alt+Tab`, but for the tabs of this window. Going back
  to another window is what Windows' own `Alt+Tab` does.
- **Given up:** jumping back to a tab in another window. If the tab used last is in
  another window, the shortcut goes to the latest tab of this window instead.

Nothing had been released with the all-windows scope, so no user loses anything: the
command id `last-tab` and its key stay the same, and only the description Edge shows
on its shortcuts page changes.

#### Nothing is kept between presses

Decided 2026-12-22: the extension keeps **no history of its own**. It doesn't listen
to tab or window events and stores nothing; everything it needs is read when the key
is pressed, and dropped once the tab is switched. The cost is one read of the current
window's tabs per press, and finding the latest tab is two passes over them: the
picker takes well under a millisecond even with thousands of tabs. (How long Edge
takes to hand over a very large window hasn't been measured.) The first press after a while may
take a little longer, because Edge has to wake the service worker.

`lastAccessed` is the only clue Edge gives: a tab's `index` is its place in the tab
strip, and its `id` follows the order tabs were opened in. Going back more than one
step would need a history of our own, so it isn't planned.

#### What `lastAccessed` does in Edge

`lastAccessed` is documented as "the last time the tab became active in its window".
Checked in headless Edge 159 on 2026-12-22 (tabs made with `chrome.tabs`):

- A tab opened **in the background** gets the time it was opened, later than the tab
  in front.
- A background tab's time **doesn't change** when it loads another page or reloads.
- It changes **every time a tab becomes active**, also when the user comes back to it.
- **Focusing a window** (`windows.update(…, { focused: true })`) didn't change the
  time of the tab in front of it. Headless Edge has no real window focus, so this
  wasn't settled. It mattered while the shortcut looked in every window, and is one
  reason it no longer does.

#### Known weaknesses

Left as it is rather than fixed with a history of our own:

- **Tabs opened in the background before moving on.** Links opened in the background
  from the current tab are skipped (step 3). Not caught: on tab A the user opens a
  link in the background (B), then goes to a third tab C and presses the key. B is
  older than C, so it isn't skipped, and it is newer than A, so the shortcut goes to
  B, a tab never looked at, instead of A. Edge's `lastAccessed` can't tell B from a
  tab that was looked at.

Also to verify: that a tab dragged in from another window and looked at counts as
used in this window; what happens in Edge's split screen, where two tabs show side
by side in one window; that Edge doesn't send the shortcut from an InPrivate window
when the extension isn't allowed there; what the skip rule does right after Edge
restarts and reopens its tabs (if they all get a time later than the tab in front,
they are all skipped until the user changes tab once). The checks are listed in
[manual-testing.md](manual-testing.md) under "Switching to the tab used last".

#### Code

- `pickLastTab(tabs, current)` in `core/lastTab.ts` (no `chrome.*`, §4) returns the
  tab to switch to, or none, so every rule above is unit tested with made-up tabs
  (`tests/lastTab.test.ts`). It takes Edge's tab objects as they come.
- `background/service-worker.ts` has a third branch for `last-tab`
  (`switchToLastTab`), tested in `tests/background.test.ts`. It calls `tabs.query`
  itself rather than using the panel's reader in `sources/tabs.ts`, so the service
  worker shares no code with the panel and stays one small file (about 2 KB). The
  rule that nothing is awaited before `sidePanel.open()` (§5.3) concerns only
  `focus-search` and stays as it is. Switching to a tab in the same window is one
  call (`tabs.update`), so the service worker makes it itself rather than importing
  the panel's `ui/actions.ts`; it never calls `windows.update`. A
  failure (for example the tab closed in that moment) is logged as a warning and not
  retried.
- **The manifest** gives the key per platform (`windows`, `linux`, `chromeos`) with no
  `default`, which is how Mac gets no key. Edge 159 accepts this and sets
  `Ctrl+Shift+Insert` on a new install (checked in headless Edge on Windows,
  2026-12-22). The command's description, shown on Edge's shortcuts page, is "Switch
  to the tab you used last in this window".
- **The settings page** describes it as switching to the tab used last in this
  window ("Options page" in §5).
- **Privacy:** this is the first time anything reads tabs outside the open panel.
  The privacy policy said tabs were read "only while its side panel is open"; it now
  also names the moment the key is pressed, when the tabs of the current window are
  read. The store's `tabs` justification
  gains this use (`store/edge/listing.md`, `store/chrome/listing.md`). No new permission, so no new warning at
  install or update.

---

## 4. Architecture

```text
sidepanel.html ──mounts──▶ ui/        search view: SearchView, ResultList, actions,
                           │          icons, theme
                           │ uses
                           ▼
              sources/     reads tabs, closed tabs, downloads, favorites (chrome.* APIs)
              core/        pure logic: matching, ranking, times, keys, duplicates (no chrome.*)
              settings/    schema, defaults, store (chrome.storage.sync)

options.html  ──mounts──▶ options/   settings page: OptionsPage, KeyEditor ──▶ settings/

background/service-worker.ts
              Ctrl+Shift+F ──▶ sidePanel.close() + sidePanel.open(): an open panel is
                               reopened as a new, empty panel
              Ctrl+Shift+X ──▶ sidePanel.close() (or "close-panel" message ──▶ panel closes itself)
              toolbar icon ──▶ opens the panel too (setPanelBehavior)
              Ctrl+Shift+Insert ──▶ tabs.query (this window) + tabs.update: switch to
                               the tab used last in this window (§3.6, version 1.2.0)
```

- **`core/`**: plain TypeScript with no `chrome.*` calls: matching, sorting,
  formatting times, parsing and normalizing key combinations, and planning which
  duplicate tabs to close (§3.5). All the logic lives
  here, and it is unit tested.
- **`sources/`**: one thin wrapper per source. Each returns a list of `SearchItem`s
  through `load()` and offers `subscribe(onChange)` for live updates. Adding a source
  means adding one file.
- **`settings/`**: a typed settings schema with defaults. It loads and saves settings
  and notifies the UI when they change (`chrome.storage.onChanged`).
- **`ui/`**: the search UI, mounted in the side panel. It knows nothing about where
  it is mounted, so the surface only supplies the layout.
- **`background/`**: the service worker. It handles the global shortcuts: one opens
  the side panel, the other closes it (§5.3). From version 1.2.0 a third
  switches to the tab used last in the current window (§3.6); it reads that window's
  tabs when pressed and keeps nothing.

### 4.1 Data model

```ts
type SourceKind = "tab" | "closedTab" | "download" | "favorite";

interface BaseItem {
  key: string;               // unique across all sources; used as the row id
  kind: SourceKind;
  title: string;             // what is matched and shown: tab title, file name or favorite title
  time: number | undefined;  // ms since the Unix epoch, used for sorting and the time line
}

type SearchItem =
  | BaseItem & { kind: "tab"; tabId: number; windowId: number; url: string;
                 active: boolean }                          // time = lastAccessed
  | BaseItem & { kind: "closedTab"; sessionId: string | undefined; url: string;
                 fromClosedWindow: boolean }                // time = lastModified × 1000
  | BaseItem & { kind: "download"; downloadId: number; path: string; url: string;
                 exists: boolean; state: "in_progress" | "complete" | "interrupted";
                 bytesReceived: number; totalBytes: number } // time = endTime ?? startTime
  | BaseItem & { kind: "favorite"; bookmarkId: string; url: string;
                 timeSource: "lastUsed" | "added" };        // time = dateLastUsed ?? dateAdded

interface MatchResult {
  item: SearchItem;
  exact: boolean;                              // ranking group (§3.3): matched as typed
  ranges: Array<[start: number, end: number]>; // used for highlighting
}
```

The real definitions are in `src/core/types.ts`. Site and file icons are not part of
the item: the result list looks them up when it draws a row (§5.1).

### 4.2 Side panel lifecycle

- The panel stays open across tabs: one panel per Edge window, shared by the tabs in
  it. It is closed only by the user, with Edge's own close button on the panel. Never by
  `Escape` (§5.3).
- Because it stays open, it subscribes to every source's change events and searches
  again as tabs, closed tabs, downloads and favorites change, keeping the query and,
  where possible, the selected row and the rows opened with "Show more". Events
  arriving together (a window of tabs closing) cause one reload, 250 ms after the
  last. A tab's loading progress is ignored; only its title or address counts
  (`sources/index.ts`, `watchSources`). A download's progress percentage updates
  when the download changes state, not continuously.
- **Only the newest read is shown** (fixed 2026-12-21). Reading the sources takes a
  moment, so a second reload can start before the first one finishes, and the two can
  finish in either order. Each reload takes the next number from a counter
  (`SearchView.reloads`); when a read finishes and a newer one has started since, its
  result is dropped. Before this, an older read finishing last could bring back a
  favorite just removed, or results from before a settings change, until the next
  change. The counter is one number, overwritten each time, and restarts with every
  opening of the panel; at one read per 250 ms it would take millions of years to
  reach JavaScript's exact-integer limit (2^53). A counter rather than a timestamp,
  because two reads can start in the same millisecond and the clock can be moved
  back.
- **Titles are normalized once, not on every key** (since 1.2.4). `SearchIndex`
  (`core/search.ts`) keeps the normalized text (§3.2) of every searched field, made the
  first time a search needs it. `SearchView` makes a new index when the sources are
  read again or a search setting other than `maxResults` changes, and takes a single
  item out when its row is closed or removed. The maps used for highlighting are larger
  and needed only for matches, so they are made for each search and not kept. The first
  search after a new index does the normalizing, so it takes longer than the ones after
  it, mostly for titles that are not plain English letters.
- When it is opened, it loads every source and asks for the cursor to go to the
  search box (Edge doesn't always allow it, §5.3). Every opening starts with an empty
  search: closing the panel ends its page, and the search with it. That includes the
  reopen done by `Ctrl+Shift+F` on an open panel (§5.3).
- It closes itself on a `close-panel` message for its own window, which the service
  worker sends when `sidePanel.close()` fails (§5.3).
- It looks up its own window, to tell this window's current tab from tabs showing in
  other windows (§5.1).
- While the search is empty, it also counts duplicate tabs with tab listeners of its
  own, separate from this reload (§5.4, "Counting").

---

## 5. UI surfaces

### Side panel layout

- The search box at the top, and the result list below it, filling the panel's
  height and scrolling. There is no settings button: Edge's own **Extension options**
  opens the settings page (see "Options page" below).
- The panel's width is set by the user in Edge; extensions can neither read nor set
  it. The layout works from about 320 px: the title column shrinks and wraps (at
  most two lines, §5.1), the icons keep their size, and the time has its own line
  under the title. (To verify: whether Edge remembers the width after the panel is
  closed and opened again.)
- Opened by clicking the toolbar icon or by `Ctrl+Shift+F`; closed by `Ctrl+Shift+X`
  or Edge's close button (§6.1).
- With an empty search, the result area shows up to two buttons that close duplicate
  tabs, when there are any (§5.4).
- History: earlier versions showed the same search view in a 600 px toolbar
  popup instead.

### 5.1 Result layout: columns with no lines

Results are aligned in columns like a table, but with **no grid lines, borders, row
stripes or dividers**. Spacing and alignment alone keep the columns readable. The
columns are the type icon, the site or file icon, and the title with its time on a
line below it; open-tab rows end with a close button, favorite rows with a remove
button.

```text
  ┌────────────────────────────────────────────────────────────────────────┐
  │  abc-123                                                               │
  │                                                                        │
  │  ⧉  ◉  ABC-123 release notes – Contoso Wiki                         ×  │  ← selected: soft fill, × closes the tab
  │        Current tab                                                     │
  │  ☆  ◉  ABC-123 onboarding checklist                                    │
  │        Added Mar 3                                                     │
  │  ⤓  ▤  abc-123-old.msi                                                 │  ← greyed out: file deleted
  │        2025-11-28                                                      │
  │  ⧉  ◉  Planning the abc.123 rollout: owners, dates, the open risks     │
  │        for Q1 and the notes from the review meeting with the te…       │  ← two lines at most, then …
  │        5 min ago                                                       │
  │  ⤓  ▤  abc123-backup.zip                                               │
  │        Downloading 45%                                                 │
  │  ↺  ◉  abc.123 build #42 – CI pipeline                                 │  ← greyed out: tab closed
  │        Yesterday 18:20                                                 │
  └────────────────────────────────────────────────────────────────────────┘
```

(The frame in this sketch is the edge of the panel, not a drawn border. Type icons in
the sketch: `⧉` open tab, `↺` closed tab, `⤓` download, `☆` favorite. The real icons
are described below. `◉` stands for a site's favicon and `▤` for a file-type icon.
The query is `abc-123`, so the three rows that contain `abc-123` as typed come first,
§3.3.)

History: until version 0.3.1 the time had its own right-aligned column, level with
the title's first line (the time-under-title decision is below).

| Column | Content | Behaviour |
|---|---|---|
| Type | A small icon for **Open tab**, **Closed tab**, **Download** or **Favorite** | About 70% of a text line high (see below), one color, dim. Hovering shows the name, and screen readers read it as `aria-label` |
| Icon | Tab, closed tab and favorite: the site's favicon. Download: a file-type icon | About 70% of a text line high, the same as the type icon, fixed width |
| Title | The tab title, file name (with extension) or favorite title | At most **two lines**: a long title wraps onto a second line, and anything longer ends with "…". The whole title is in the row's tooltip. Matched text is highlighted |
| Time | See below | On its own line under the title, lined up with the title's start. Dim, slightly smaller than the title (85% of its size, about 11 px), never wraps |

**What the time line shows:**

| Type | Time | Special cases |
|---|---|---|
| Tab | When it was last active (`tabs.Tab.lastAccessed`) | Instead of a time: **Current tab** for the tab showing in the panel's own window, and **Showing in other window** for the tab showing in any other window (every window shows one; `tabs.Tab.active`, compared by `windowId` with the panel's window). A minimized window's tab counts as showing too. Until version 0.3.2 both said **Active** |
| Closed | When it was closed (`Session.lastModified`) | |
| Download | When it finished (`endTime`), otherwise when it started (`startTime`); a failed download keeps when it started | **Downloading 45%** while in progress. A failed download shows its time, then **Failed**: **Nov 28 · Failed** (just **Failed** if Edge gives no time). Until 2026-12-07 it showed only **Failed** |
| Favorite | When it was last opened (`dateLastUsed`), otherwise when it was added, shown as **Added Nov 28** | (to verify: whether Edge provides `dateLastUsed`) |

If Edge reports no time for a row, the line shows `—`, so every row has the same
shape.

- **Type icons:** inline SVGs. In Edge they are from Microsoft's
  [Fluent UI System Icons](https://github.com/microsoft/fluentui-system-icons)
  (MIT licence), the same icon set Edge's own interface uses, so they look native.
  `TabDesktop` (open tab), `History` (closed tab: a clock with a circular arrow),
  `ArrowDownload` (download) and `Star` (favorite). The closed-tab icon was
  `TabDesktopArrowClockwise` until 2026-12-06: a tab with a small arrow, too close to
  the open-tab icon to tell apart at a glance. They are drawn in
  `currentColor`, so they follow the light or dark theme automatically. Fallback if
  icons turn out to be a problem: the text labels `Opened tab`, `Closed tab`,
  `Download` and `Favorite`.
- **In Chrome, every icon is Google's** (added 2026-12-30): `tab`, `history`, `download`,
  `star`, and `language`, `description`, `close` and `delete` for the site and file
  fallbacks and the row buttons, from
  [Material Symbols](https://github.com/google/material-design-icons) (Apache License 2.0;
  outlined, weight 400, optical size 20). Both sets are in `ui/iconSets.ts`.
- **Search icon, in Chrome only** (added 2026-12-30): Material's `search`, 20 px, at the
  start of the search box, as in Chrome's own side panels. It is decoration: screen readers
  skip it, and clicks go through it to the box.
- **Time format** (setting `timeFormat`, default `"smart"`):
  - Under a minute ago: `Just now`.
  - Under an hour ago: `5 min ago`.
  - Earlier today: `Today 09:41`.
  - Yesterday: `Yesterday 14:02`.
  - Earlier this year: `Nov 28 14:02`.
  - Before this year: `2025-11-28`.

  Dates use the browser's language and locale. `"absolute"` always shows the full
  date and time.
- **Two-line titles** (decided 2026-12-05, version 0.3.1): a title takes at most two
  lines at any panel width, so rows have a steady height and the list is easy to
  scan. Earlier versions showed every title in full, wrapping onto as many lines as
  needed, so one long title could make its row several times taller than the others.
  The cut is drawn by CSS (`-webkit-line-clamp`); the full text stays in the row, so
  screen readers read all of it. A match that falls past the second line is hidden,
  but the row still counts as a match; the tooltip shows where.
- **Time under the title** (decided 2026-12-05): the time sits on its own line below
  the title instead of in a column on the right. A right-hand column took the width
  of its longest entry (`Downloading 45%`, `Yesterday 18:20`) from every title, so
  less of each title fit in its two lines, most of all in a narrow panel. Now the
  title gets the whole width up to the close button, and a row is two or three lines
  high: one or two of title, one of time. The time is set a step smaller than the
  title (85%), so the title stays the first thing the eye reads.
- **Row height** depends only on the row's own title: two lines (a one-line title and
  the time) or three (a two-line title and the time), whatever the number of results.
  With a few results, the empty space stays below the list; rows are never stretched
  to fill the panel (`align-content: start` on the list's grid; fixed in 0.3.3).
- **Tooltips:** hovering a row shows the whole title, the full timestamp, plus the URL
  for tabs and favorites or the full path for downloads.
- **Selected row:** the row selected with the keyboard or the mouse gets a soft,
  rounded background fill. This is the only visual marker, and it is a fill, not a
  line. In Chrome the fill has square corners and goes the full width of the card (below).
- **Close button:** open-tab rows end with a small `×` (Fluent `Dismiss`). It
  appears on the hovered or selected row; clicking it closes that tab without
  switching to it, and the side panel stays open, like `tab.close`
  (§6.2). It is skipped by the Tab key, so the cursor stays in the search box. Its
  column is kept on every row, so all titles wrap at the same width.
- **Remove button** (added 2026-12-09): favorite rows end with a small trash can
  (Fluent `Delete`), in the close button's column and with the same behaviour: shown
  on the hovered or selected row, skipped by the Tab key. Clicking it asks, then
  removes the favorite from Edge (§3.4) without opening it, like `favorite.remove`
  (§6.2). Its tooltip says "Remove from favorites". It is a trash can rather than a
  `×` so that removing a favorite, which can't be undone from the panel, doesn't look
  like closing a tab (decided 2026-12-09, after the first version used the same `×`).
- **Row button size** (2026-12-21): the close and remove buttons are the same size.
  Their hover box is 22 px wide and 110% of one line tall, grown into the row's
  padding with negative margins so the row's layout doesn't move. Both symbols are
  cropped to their own height (like the icons below) and drawn 11.5 px
  tall. That is 10% larger than the trash can was; the `×` grows more (it was about
  8 px), because its 16 px box had more empty space around it. In Chrome the hover shape
  is a circle, 22 px each way.
- **Asking before removing** (added 2026-12-20, §3.4): the row's own content fades to
  20% and blurs (1px), so its text doesn't compete with the buttons, and two buttons
  (one line plus padding, 20% taller than that, about 30px) cover the row, side by
  side at its right end: **Remove**, filled with the theme's danger red
  (`--kz-danger`, text `--kz-on-danger`), then **Cancel**, on a soft grey fill
  (the row button's hover grey, 25% toward the background) that darkens on hover
  (lightens in dark mode), so it never matches the selected row's grey: Cancel
  appears already hovered. Cancel comes last, right where the trash can was, so a
  second click on the same spot cancels instead of removing the favorite; the order
  also follows Windows, with the main action first and Cancel last. (The first
  version centred them in the row; moved right on 2026-12-21, at the user's request,
  to sit where the eye already is.) Like the row's button, they are skipped by the
  Tab key; the cover is an ARIA group labelled `Remove "<title>" from favorites?`.
- **Icon size:** the type icon and the site or file icon are the **same height: 70%
  of one text line** (13 px text on a 1.45 line is 18.9 px, so about 13 px). The size
  is a CSS variable computed from the font size, so it follows it if it changes.
  - Site and file icons fill their square. Edge is asked for 32 px icons, which stay
    sharp when scaled down and on high-DPI screens. Some sites' icons have empty space
    of their own, which the extension can't see or remove.
  - Fluent icons draw their symbol in only part of their 16 px box, and the part
    differs per icon (12 px for the tab and globe, 14 px for the document). The same goes
    for Material Symbols. So each icon's `viewBox` is cropped to a square exactly as tall
    as its symbol (`box` in `ui/iconSets.ts`). Every symbol then fills the full 70%, the
    same height as a site icon.
  - One exception: Material's `tab` is a third wider than tall, and at full height it
    would stick out of its column. Its square is as wide as the symbol instead, so it is
    as wide as the other icons but shorter.
  - The price of equal heights: each icon is scaled by its own amount, so their lines
    aren't equally thick. In Chrome they are 1.2 to 1.5 px, and 1.7 px for the `×`.
  - `npm run icon-boxes` works every box out from its path and says which are wrong; the
    tests check the same. Edge's boxes were first measured by hand.
  - History: first 80%, then 60%, then 70% with matching heights, all on 2026-12-05
    after trying them in Edge.
- **In Chrome, the results are a card** (added 2026-12-30): white, or a lighter grey in
  dark mode, with rounded corners, on the panel's pale blue or dark grey background, like
  Chrome's own side panels (§5.2). The card is as tall as its rows, up to the height of the
  panel, and then scrolls. Without results there is no card. The type icon, the row's
  button and **Cancel** are all 12 px in from the card's edges, or 8 px in a panel 360 px
  wide or less. Two details in `ui/search.css` are easy to undo by mistake:
  - A row's padding doesn't move its button, because the grid's outer columns have fixed
    widths. `--kz-col-pad` makes those columns wider instead.
  - Rounded corners don't cut off a scrollbar, so `clip-path` does, and the scrollbar's
    track is see-through so that the card doesn't seem to end before it.
- **Implementation:** a single CSS grid
  (`grid-template-columns: <icon> <icon> 1fr 22px`, with wider outer columns in Chrome), so
  the columns stay aligned across all rows. The rows are ARIA `listbox` and `option`
  elements, so screen readers can use them.

### 5.2 Theme: follow the browser

- The side panel and the settings page follow Edge's **Settings → Appearance →
  Overall appearance** (Light,
  Dark or System). It does so with CSS `color-scheme: light dark` and
  `@media (prefers-color-scheme: dark)`. Chromium reports the browser's own
  appearance setting to these, so there is no extra code (to verify in Edge).
- Colors are CSS custom properties with a light set and a dark set. In Edge they are
  neutral colors close to its own Fluent design (the colors of Edge's menus and settings
  pages), so the panel looks like part of the browser.
- **Chrome has its own look** (built 2026-12-30, version 1.3.0): white parts on a pale
  blue background, a pill-shaped search box and buttons, and Chrome's blue as the accent.
  The values are those of Chrome 159's own side panels, from its source code. A second
  block of the same properties, `:root[data-browser="chrome"]` in `ui/theme.css`, replaces
  Edge's; the attribute is set before the page is first drawn (§5.5). What a property can't
  express is in a short Chrome section at the end of `search.css`, `sidepanel.css` and
  `options.css`. Its icons are Google's (§5.1).
- **The settings page in Chrome** is one card on a neutral light grey, not the panel's pale
  blue: across a whole tab, blue would clash with a Chrome theme of another color.
- The font is Edge's interface font, `"Segoe UI Variable", "Segoe UI", system-ui`, at
  about 13–14 px. In Chrome it is `system-ui` first.
- **Limitation:** extensions in Edge can read light or dark, but **not** Edge's
  colored themes or accent color. Chromium has no API for it; `theme.getCurrent` is
  Firefox-only. With a colored Edge theme, the panel still uses neutral light or dark
  colors; with a colored Chrome theme, Chrome's default blue or grey. (A setting to pick an accent color was considered and dropped, 2026-12-20.)
- Setting `ui.theme`: `"browser"` (default, follow Edge) | `"light"` | `"dark"`. The
  settings page calls the default **Same as browser** (until 2026-12-24 **Same as
  Edge**): it follows the browser's own appearance setting, not the operating system
  directly, so "Same as system" would be wrong when the browser is set to Light or
  Dark.
  Each color is written once as `light-dark(<light>, <dark>)`; the browser picks one
  from the page's `color-scheme`. `"light"` and `"dark"` set `data-theme` on `<html>`,
  which forces `color-scheme` (`ui/theme.ts`, `ui/theme.css`).

### 5.3 The side panel, and the shortcuts that open and close it

- The search UI (`ui/`) is mounted in `sidepanel.html`, declared with the manifest's
  `side_panel.default_path`. In Edge it appears in Edge's sidebar area.
- **Toolbar icon:** clicking it opens the panel. The service worker calls
  `chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })`; there is no
  `default_popup` in the manifest.
- **Two shortcuts: one opens the panel, the other closes it** (decided 2026-12-12).
  Each acts on the panel of the window where it is pressed (§6.1):
  - **Open:** `focus-search` (`Ctrl+Shift+F` by default) opens the panel with an
    empty search, with the cursor in the search box.
  - **Already open:** the same key closes and reopens the panel, which comes back new
    and empty, with the cursor in the search box (decided 2026-12-12; verified in
    Edge 159.0.8154.59 the same day). Like versions 0.3.0 to 0.3.6 it clears the search and puts the cursor in
    the box. See "Refocusing by reopening" below for why, and what it costs. **Not
    solved:** this doesn't work in Chrome, and not always in Edge (found
    2026-12-23; see "Refocusing an open panel: not solved" below).
  - **Close:** `close-panel` (`Ctrl+Shift+X` by default) closes the panel. With no
    panel open in that window it does nothing. (Verified in Edge 159.0.8154.59 on
    2026-12-12.)

  Opening and closing are kept on separate keys so that pressing the open key never
  closes the panel by accident. Only Edge can change either key; the settings page
  shows both and links to Edge's shortcuts page (§6.1). (`focus-search` keeps its old
  id, so a key the user assigned to it in Edge keeps working.)
- **Refocusing by reopening** (decided 2026-12-12).
  - **Why:** Edge 159 moves the cursor into the panel when it *shows* the panel,
    every time, but ignores a panel that asks for the cursor while it is already on
    screen. Two ways that keep the panel on screen were tested on 2026-12-12 in Edge
    159.0.8154.59, and both left the cursor in the web page (see "Tried and
    dropped"):
    - asking the open panel to focus its search box (a `focus-search` message);
    - reloading the panel's page in place (`location.reload()`), which would have
      avoided the flicker and the page's jump. The reloaded page asks for the cursor
      as it starts, and Edge refuses it, because Edge didn't show the panel again.

    Closing and reopening the panel is the one way found that makes Edge show it, and
    so move the cursor in. The other choice was to do nothing on an open panel and
    rely on `Ctrl+F6`, then `Tab`, or a click.
  - **How:** on `focus-search` the service worker calls
    `chrome.sidePanel.close({ windowId })` and then `chrome.sidePanel.open({ windowId })`
    at once, with nothing awaited before them. If the panel was closed, `close()`
    fails and `open()` simply opens it. Nothing is stored and nothing is carried over:
    the reopened panel is a new page, like any opening.
  - **New and clean, by choice** (decided 2026-12-12): the reopened panel doesn't
    keep the old search. Keeping it was built and dropped the same day as not worth
    the extra code (saving the text in `chrome.storage.session`, and a message asking
    the service worker whether the panel had been reopened).
  - **Limitations:**
    - The panel briefly disappears and comes back, and the web page beside it
      resizes twice (wider, then narrower). Heavy pages may visibly jump.
    - Everything in the panel starts again: the search, the scroll position, the
      selected result and "Show more".
    - It happens on every press, also when the cursor is already in the panel: the
      service worker can't check where the cursor is first, because `open()` has to
      be called straight after the key press.
    - The cost is one page load of the panel (about 50 KB of code from disk, and
      reading the sources), only when the key is pressed. Nothing runs in between.
  - **Verified in Edge 159.0.8154.59** (2026-12-12): Edge carries out the `close()`
    and `open()` in that order, the panel ends up open, and the cursor is in the
    search box after every press, also when it was in a web page.
- **Refocusing an open panel: not solved** (found 2026-12-23, in Chrome
  159.0.8154.108 while checking Kakozenchi in Chrome; what to do is open, §12).
  - **In Chrome**, opening a closed panel works as in Edge: after `Ctrl+Shift+F` or a
    click on the toolbar icon, typing goes into the search box. On an open panel,
    `Ctrl+Shift+F` doesn't give a new panel: the old search stays, and the search box
    loses the cursor, also when it had it. The cause: the `open()` sent right after
    `close()` cancels the close while its animation is still running, so the same
    page stays (its DevTools window stayed connected). A close left to finish does
    end the page.
  - **In Edge**, on the same day, the reopened panel sometimes didn't get the cursor,
    or came back only after a noticeable delay (the Edge version wasn't noted).
  - **Tried in Chrome** (2026-12-23, a temporary diagnostic build, never committed).
    None worked:
    - **Waiting for the close to finish, then opening** (after 400 ms, and after
      0 ms): Chrome refused the `open()` ("may only be called in response to a user
      gesture"), so the panel stayed closed. Chrome's `close()` also reports success
      when no panel is open (Edge's fails), so with this way the key couldn't open a
      closed panel either.
    - **Closing and opening at once, then asking the panel** to clear its search and
      take the cursor (a message from the service worker): the cursor didn't move.
    - **Only opening** (which leaves an open panel as it is), then the same message:
      the same.
    - **Opening the panel from a new address** (`sidePanel.setOptions` with another
      `path`, then `open()`), to force a new page: the cursor didn't move.
  - **What works meanwhile:** `Ctrl+Shift+X`, then `Ctrl+Shift+F` once the panel has
    finished closing, gives a new panel with the cursor in the search box. In Chrome,
    pressing `F6` a few times moves the cursor into the open panel's search box; in
    Edge, `Ctrl+F6` then `Tab`.
  - **The code is unchanged:** `Ctrl+Shift+F` still closes and reopens the panel, as
    decided on 2026-12-12.
- **How closing works.** Nothing about the panel is stored in the service worker; on
  `close-panel`:
  1. It calls `chrome.sidePanel.close({ windowId })` (Chromium 141+) at once.
  2. If that fails, it sends a `close-panel` message. Only that window's panel acts
     on it, and closes itself with `window.close()`. If no panel answers ("Receiving
     end does not exist"), none was open.

  Code: `background/service-worker.ts`, `background/messages.ts`,
  `sidepanel/SidePanel.ts`.
- **Diagnostic log:** the service worker logs each step to its console, starting
  with "Kakozenchi:" (open the **service worker** link on the extension's card in
  `edge://extensions`). (Until 2026-12-20 it also logged Edge's
  `sidePanel.onOpened` and `onClosed` events, for diagnosis only; removed once the
  shortcuts were settled.)
- **Call `sidePanel.open()` and `sidePanel.close()` straight away.** In the
  `onCommand` handler, nothing may be awaited before them. Edge allows `open()` only
  while the shortcut still counts as a user action, and an `await` first loses that;
  `close()` is called the same way to be safe.
- **Moving the cursor into the panel.** A page can only *ask* for focus
  (`window.focus()`, `input.focus()`); the browser decides.
  - **Opening: works in Edge 159** (checked 2026-12-12 in Edge 159.0.8154.59: every
    press put the cursor in the search box, also when it was in a web page).
  - **An open panel: refused in Edge 159** (checked 2026-12-12): the panel asking
    for the cursor after the key press doesn't get it, so `Ctrl+Shift+F` reopens the
    panel instead (see "Refocusing by reopening").
  - **History:** in Edge 158 (2026-12-05 and after Edge's update on 2026-12-06), Edge
    usually left the cursor in the web page, both on opening and on refocusing: in
    one test, typing went into the search box after 4 of 32 presses. This is a known
    Chromium issue (486495151, reported fixed in Chromium 148, but Edge 158 still
    showed it). The phase 0 spike had reported it working; it may have been tested
    only in conditions where it happens to work.
  - **If Edge leaves the cursor in the page:** click into the search box, or press
    `Ctrl+F6` (Edge's own key to move focus between the page and the side panel),
    then `Tab` once: focus lands on the panel's close button first, which belongs to
    Edge and can't be removed by an extension.
- **Tried and dropped:**
  - **Asking an open panel to focus its search box** (2026-12-12, Edge 159.0.8154.59):
    `Ctrl+Shift+F` sent the panel a `focus-search` message, and the panel called
    `window.focus()` and focused its search box. The message arrived (the service
    worker's log showed it delivered on every press), but Edge left the cursor in the
    web page. Replaced the same day by reopening the panel.
  - **Reloading the open panel in place** (2026-12-12, Edge 159.0.8154.59, tested by
    hand with `location.reload()` in the panel's DevTools console): the panel
    reloaded, but Edge left the cursor in the web page. It would have cost the same
    page load as reopening, without the flicker or the page's jump, so it was the
    preferred way had it worked.
  - Asking for focus again every 50 ms for 0.6 s until the panel had it (2026-12-05).
    It made no noticeable difference.
  - **A toggle that tracked the panel with Edge's events** (2026-12-05 to
    2026-12-06): the service worker kept the set of windows with the panel open,
    from `sidePanel.onOpened`/`onClosed`, saved in `chrome.storage.session`. In
    Edge 158 the shortcut never closed the panel; the cause (missing events or
    `close()` not working in Edge) wasn't found, because nothing was logged. From
    2026-12-06 to 2026-12-12 the shortcut instead cleared an open panel's search and
    asked for the cursor, which Edge 158 refused. The next toggle replaced both,
    with a diagnostic log.
  - **A toggle that asked the panel** (2026-12-12, version 0.3.7 on a branch, never
    released): `Ctrl+Shift+F` opened the panel, or closed it if it was already open.
    Edge has no "is the panel open?" call, so the service worker sent `toggle-panel`
    with the time of the key press, and that window's panel answered whether its page
    had started before it (`performance.timeOrigin`). Nothing was stored, so it
    couldn't go stale. It worked in Edge 159.0.8154.59, but was replaced the same day
    by the two keys above, so that the open key never closes the panel; on an open
    panel the open key now refocuses the search box instead.
  - A setting for what the shortcut does to an open panel (`ui.onRefocus`: clear,
    select or keep the old search), removed on 2026-12-05.
- **The search text** is kept while the panel is open: clicking into the box, `/`,
  switching tabs and acting on a result all keep it. It is cleared only by `Escape`
  (`query.clear`), by closing the panel, or by `Ctrl+Shift+F`, which reopens it.
- **Inside the side panel:** once it has focus, the in-UI action `query.focus`
  (default `/`, can be changed, §6.2) moves the cursor back to the search box from
  anywhere in the panel.
- **`Escape` never closes the panel.** It clears the search when there is text
  (`query.clear`, §6.2); with an empty search it does nothing. No in-panel action
  closes the panel, so no in-panel key can be bound to do it; the global
  `close-panel` shortcut (§6.1) and Edge's close button do. (To verify: that Edge
  itself doesn't close the panel on `Escape`.)
- **After an action** (switching tabs, reopening a closed tab, opening a favorite)
  the panel stays open and keeps the query, so the next search can start right away.

### 5.4 Empty search: the duplicate-tab buttons

> Designed and built 2026-12-21, released in version 1.1.0 (2026-12-22). What the
> buttons do is in §3.5. Code: `ui/DuplicateButtons.ts`, the `.kz-dupes` block in
> `sidepanel.html`, and `watchDuplicateTabs` in `sources/index.ts`.

When the search box is empty, the result list has nothing to show. That space holds
the two actions of §3.5, as two buttons **centred across the panel, one above the
other, the first one's top edge a third of the way down the panel**:

```text
  ┌────────────────────────────────────────────┐
  │  [ search box                           ]  │
  │  Type to search open tabs, closed tabs, …  │
  │                                            │
  │                                            │
  │                                            │  ← message line: empty until a click
  │ ┌────────────────────────────────────────┐ │
  │ │ Close 2 duplicate tabs in this window  │ │
  │ └────────────────────────────────────────┘ │
  │ ┌────────────────────────────────────────┐ │
  │ │ Close 5 duplicate tabs in all windows  │ │
  │ └────────────────────────────────────────┘ │
  │                                            │
  │                                            │
  └────────────────────────────────────────────┘
```

**Labels** (decided 2026-12-21): each button says how many tabs it would close:
`Close 2 duplicate tabs in this window`, `Close 5 duplicate tabs in all windows`
(`1 duplicate tab` when there is one). The number is a preview from the panel's tab
list; the click makes the plan again (§3.5, step 3), and the message reports how many
actually closed. "All windows" always counts at least as many as "this window", since
it includes it.

**Placement** (changed 2026-12-22, at the user's request; first built centred in the
free space):

- **A third of the way down:** the first button's top edge is at 1/3 of the panel's
  height, wherever the hint ends. In a panel shorter than 450 px it stays 150 px from
  the top instead, so it never covers the search box or the hint under it.
- **Half a button between them:** the gap between the two buttons is half the height
  of a one-line button (13 px text on a 1.45 line plus 7 px above and below: 33 px, so
  a 16.4 px gap). The message sits 8 px above the first button.
- **The same width for both:** 300 px, or the panel's width less 20 px when that is
  narrower.
- Measured in Edge (2026-12-22): first button at 0.333 of the height from 560 to 900 px
  tall; at 380 px tall it stays at 150 px, below the hint (which ends at 91 px).

**In a narrow panel:** a label that doesn't fit on one line wraps onto a second line,
centred, and its button grows downwards; nothing is cut off and nothing scrolls
sideways. The gap stays 16.4 px (half of a one-line button), and the second button
moves down with the first one's extra line. The longest label, `Close 12 duplicate
tabs in all windows`, fits on one line down to a panel about 300 px wide; at 260 px
and narrower both labels take two lines (measured in Edge, 2026-12-22). The message
line wraps the same way, and grows upwards, so the buttons don't move.

- **Order:** "this window" on top, the smaller and safer action; "all windows" below.
- **When they show:** only while the search box is empty. Typing replaces them with
  results; clearing the search (`Escape`, §6.2) brings them back. The hint line
  ("Type to search…") under the search box is unchanged.
- **Why here:** the empty panel is space every user already sees, so the actions are
  easy to find without a new toolbar popup or a change to what the toolbar icon does.
  (A toolbar popup holding the buttons was considered on 2026-12-21 and set aside
  for this: it would change the icon's behaviour for existing users, and leave anyone
  whose `Ctrl+Shift+F` is unassigned with no way to open the search.)
- **Keys:** `Enter` in the empty search box never presses them. The `Tab` key reaches
  them, unlike the row buttons of §5.1 (those are skipped to keep the cursor in the
  search box while results are listed; here the buttons are the only thing below the
  hint). Each button also has a key action with no default key,
  `duplicates.closeInWindow` and `duplicates.closeInAll` (decided 2026-12-21, §6.2),
  which works only while the search box is empty.
- **Counting** (decided 2026-12-21): the numbers in the labels are kept current by
  the panel itself, with its own tab listeners, whatever `sources.tabs` says (§3.5):
  - **Only in the panel.** The listeners belong to the panel's page, so they end when
    the panel closes. Nothing listens in the background service worker, which would
    otherwise be woken by every tab change all day.
  - **Only when useful:** while the search box is empty and the buttons are turned on
    (`ui.showDuplicateButtons`). While the user types, nothing is counted; clearing
    the search counts again at once.
  - **What triggers a recount:** a tab opened, closed, moved to another window or
    replaced, a switch of tab, a changed address, and a change of `pinned` or
    `audible`. Those two decide which tabs are protected (§3.5, ranks 2 and 3), and so
    the count. Example: a pinned tab and a background copy of the same music video.
    While the copy plays, it is protected and nothing can close; when the song ends,
    it can be closed again. Without listening to `audible`, the button would stay
    hidden until some unrelated change. (`discarded` doesn't need to trigger: it
    changes which copy is kept, never how many close, and the click plans again.)
  - **Bursts are combined:** like the panel's reload (§4.2), events arriving together
    give one recount, 250 ms after the last.
  - With open tabs also searched, the panel and the counting each read the tabs after
    an event. Sharing one read isn't worth the extra code at a few milliseconds each.
- **The block is built once** (decided 2026-12-21): the message line and the two
  buttons are one element of their own, outside the result list, created when the
  panel opens and then only changed in place (label text, shown or hidden, greyed
  out). Every reload of the panel replaces everything inside the result list (§4.2),
  for any change of tabs, downloads or favorites. Inside it, the block would be
  rebuilt about 250 ms after a click, which would:
  - wipe the message after a quarter of a second instead of 2 seconds;
  - lose the keyboard focus, since the focused button would be replaced by a new one;
  - drop a click when a reload lands between pressing and releasing the mouse button,
    for example as a download finishes.

  The message's 2-second timer is its own and doesn't depend on reloads.
- **A button shows only when it has something to close** (decided 2026-12-21).
  "This window" having duplicates means "all windows" has some too, so there are
  three states:

  | This window | All windows | Shown |
  |---|---|---|
  | has duplicates | has duplicates | both buttons |
  | none | has duplicates | only "all windows" |
  | none | none | no button: the panel looks as it did before this feature |

- **Fixed positions** (decided 2026-12-21): the two buttons and the message form one
  block, placed as above. Each button has its own place in it, which stays empty while
  the button is hidden (`visibility: hidden`, not `display: none`); nothing moves up
  to fill it. The message sits outside the buttons' flow, so it never moves them.
  This matters right after a click: "this window" disappears once its duplicates are
  closed, and if "all windows" moved up to re-centre, it would slide under the mouse
  pointer, so a quick second click would close tabs in every window.
- **Focus** (decided 2026-12-21): when a button disappears while it has the keyboard
  focus (it was reached with `Tab` and pressed), the cursor goes back to the search
  box, as everywhere else in the panel, rather than being lost. Edge itself moves the
  focus off a hidden button to the page body one frame later (checked in Edge,
  2026-12-22), so the check is made at the moment the button is hidden, before Edge
  moves it.
- **A key with nothing to close** (decided 2026-12-21): the key actions work even when
  their button is hidden. With no duplicates, they show `No duplicate tabs` in the
  message line, so a key press always gets an answer.
- **The message outlives the buttons:** when a click closes the last duplicates, both
  buttons disappear as the message appears; the message keeps its line for its 2
  seconds, then the area is empty.
- **They can be turned off** (decided 2026-12-21): the setting
  `ui.showDuplicateButtons` (§7), **Show duplicate-tab buttons** on the options page,
  on by default. Off, the empty panel shows no buttons and doesn't count duplicates.
  The two key actions (§6.2) still work, since a user who gave them a key wants them;
  their message then shows alone in the message line.
- **Telling users:** someone with no duplicate tabs never sees the buttons, so the
  README, the store listing and the changelog say that they appear when there are
  duplicate tabs (written 2026-12-21).
- **While closing** (§3.5, step 3): both buttons are greyed out and can't be pressed,
  from the click until the tabs are closed. That is usually too short to see; it is
  there so that a double click doesn't start a second run. They are marked
  `aria-disabled` and clicks are ignored, rather than using `disabled`: Edge moves the
  keyboard focus off a button that becomes disabled, to the page body (checked in
  Edge, 2026-12-22; with `aria-disabled` the focus stays).
- **The message** (decided 2026-12-21) appears **8 px above the first button**,
  centred, and **goes away after 2 seconds**. It is one line, except in a narrow panel,
  where it wraps upwards. It says one of:
  - `Closed 3 duplicate tabs` (or `Closed 1 duplicate tab`);
  - `No duplicate tabs` (they were closed some other way since the panel last looked,
    or a key action was pressed with nothing to close);
  - `Couldn't close the tabs. Try again.` (Edge refused, for example while a tab is
    being dragged).

  The buttons never move when the message appears or goes (see "Fixed positions"
  above). A new message replaces the old one and starts its 2 seconds again. Typing
  hides it with the buttons. Screen readers read it out: it is a `role="status"`
  element, which they announce politely, without interrupting.
- **The same message twice** (added 2026-12-22): screen readers announce the line when
  its text changes, so a message replacing an identical one ("No duplicate tabs" from
  a key pressed twice) would be heard only once. So a message that replaces one still
  showing appears after the line has been empty for 50 ms; its 2 seconds start then.
  A message on an empty line appears at once.

### Options page (settings)

Opened from Edge itself: right-click the Kakozenchi toolbar icon (or its entry in
the Extensions menu) and choose **Extension options**, or use **Details → Extension
options** in `edge://extensions`. The panel has no settings button of its own (removed
2026-12-05, to keep the panel to the search alone). The page opens in a normal tab
(`options_ui.open_in_tab`).

- Sections: **Search in** (sources), **Matching** (match mode, separators, case),
  **Also search in** (URLs and paths, §3.1), **Results** (missing downloads, how many
  results before "Show more"), **Appearance** (theme, time format, **Show
  duplicate-tab buttons**, §5.4), **Keys in the
  side panel** (the key editor, §6.2), **Shortcuts to open and close Kakozenchi** (§6.1) and
  **Reset all settings** (asks first). From version 1.2.0 the shortcuts
  section also shows the `last-tab` shortcut (§3.6), and its title becomes
  **Shortcuts in Edge**, since it no longer only opens and closes the panel. Renamed
  **Shortcuts in browser** on 2026-12-24, so the one package reads right in Chrome too.
  The same day the rest of the settings page's text stopped naming Edge: it says "the
  browser" (the button is **Change in browser…**), and the note shown when the
  shortcuts page can't be opened gives `edge://extensions/shortcuts` or
  `chrome://extensions/shortcuts`, whichever browser the page runs in (§5.5). Sentence
  case, like the page's other labels.
- Every change is saved at once; a short "Saved" message confirms it. There is no
  Save button.
- Phase 3 added `ui.onRefocus` (what the shortcut did to the old query in an open
  panel) to the **Shortcut** section. It was removed on 2026-12-05 (§5.3).
- Code: `src/options/OptionsPage.ts` ties each form field to a setting through a
  `data-setting="section.key"` attribute; `src/options/KeyEditor.ts` is the key
  editor. Both take what touches Edge as parameters, so tests run them in a simulated
  page with the real `options.html`.

### 5.5 One build, in each browser's own words and look

Decided 2026-12-29; the words were built that day and the look on 2026-12-30 (version
1.3.0). Edge says "favorites" and Chrome "bookmarks", the shortcuts page has a
different address in each, and each has its own colors, shapes and icons. One build serves
both and adapts when it runs. A build per store wouldn't be enough: Edge can install
extensions from the Chrome Web Store, so the store doesn't say which browser the
extension will run in.

- **Detection:** `public/browser-flavor.js` writes `<html data-browser="edge">` in Edge
  and `"chrome"` in every other browser. It is a plain script in each page's `<head>`,
  because it has to run before the page is first drawn: the bundled code is a module
  script, which can run after that (measured 2026-12-29 in headless Edge 159: 3 of 24
  loads with the CPU slowed 6×, against 0 of 12 for the plain script).
- **Words:** `ui/browser.ts` reads that attribute and gives the browser's word for a
  saved page and its shortcuts address. Pages pass it on as a parameter, so tests can
  choose a browser. The HTML files leave these words out and the page fills them in
  before it loads anything, so the wrong word never shows.
- **Look:** the stylesheets read the same attribute (§5.2). The icons are chosen in
  `ui/icons.ts`, by the browser that `ui/browser.ts` reports (§5.1).
- **When adding something people can see,** give it to both browsers: a word that differs
  in `ui/browser.ts`, a color or shape in both blocks of `ui/theme.css`, an icon in both sets
  of `ui/iconSets.ts`. A missing icon stops the build. A missing color doesn't: Chrome then
  shows Edge's.
- **What guards this:** the tests check the words and icons of both browsers.
  `npm run package` stops if a page doesn't load the detection script.
  `npm run screenshots` draws each store's set the way that browser shows it (both in Edge,
  which says it is Chrome for Chrome's set). Only the
  [manual checks](manual-testing.md) cover real Chrome.
- **What stays the same:** names in code and in saved settings (`sources.favorites`,
  `favorite.remove`), so settings carry over. This document says "favorites" for both.
- **The manifest** is read by the browser and the stores, not by our code, so it can't
  adapt. Its `description` and `action.default_title` say "favorites/bookmarks" instead,
  so one zip serves both stores. A zip per store, each with its own word, was built and
  dropped the same day: two files to tell apart at every release, for two short texts.

---

## 6. Keybindings (changeable at runtime)

Keybindings come in two layers, because the browser handles them differently.

### 6.1 Global shortcuts (work anywhere in the browser)

These are declared under `commands` in `manifest.json`:

| Command | Default | Purpose |
|---|---|---|
| `focus-search` | `Ctrl+Shift+F` | **Open the side panel with an empty search, wherever the cursor is**, with the cursor in the search box. If the panel is already open, close and reopen it: it comes back new and empty, with the cursor in the search box (§5.3) |
| `close-panel` | `Ctrl+Shift+X` | **Close the side panel**, wherever the cursor is. Does nothing if it isn't open (§5.3) |
| `last-tab` (version 1.2.0) | `Ctrl+Shift+Insert`; none on Mac | **Switch to the tab used last in this window** (§3.6) |
| `_execute_action` | none (user can assign) | The same as clicking the toolbar icon: opens the panel |

`focus-search` and `close-panel` are the only shortcuts with a default key until
`last-tab` arrives. Each of the two acts on the side panel of the window where it is
pressed (§5.3), and `last-tab` acts on that window's tabs. (In versions 0.1 and 0.2
`focus-search` opened the popup with `chrome.action.openPopup()`.) The id
`focus-search` stays as it is: Edge stores the user's key under the id, so renaming
it would silently drop a key the user chose. `Ctrl+Shift+X` did nothing in Edge or
Chrome when checked on 2026-12-12.

Edge gives a command its default key only if no other extension already has that
key. (To verify: whether someone updating from version 0.3.6 or earlier gets
`Ctrl+Shift+X` for the new `close-panel` command, or has to set it in Edge's
shortcuts page.)

**The `last-tab` key** (decided 2026-12-22). An extension's shortcut reaches Edge
before the web page, so a key the shortcut takes stops working in every page. So the
default must be one that neither Edge nor common web apps use. Considered and
dropped:

| Key | Why not |
|---|---|
| `Ctrl+I` | Italic in almost every web editor (Gmail, Outlook and Word on the web, Google Docs) |
| `Ctrl+Shift+Y` | Edge's Collections; "Define word" in Google Docs |
| `Ctrl+Shift+B` | Shows or hides Edge's favorites bar |
| `Ctrl+Shift+Q` | Quits Chrome; if the key ever weren't ours, a press could close every window |
| `Ctrl+Shift+L` | Edge's "paste and go"; filters in Excel, align left in Google Docs |
| `Ctrl+Shift+/`, `Ctrl+Shift+'` | Not allowed: an extension shortcut can only use letters, digits, Comma, Period, Home, End, Page Up, Page Down, Space, Insert, Delete, the arrows and media keys |
| `Alt+Q` | Free as far as known, and easy to press; not chosen |

The uses above come from Edge's and those apps' published shortcut lists, not from
checking each one in Edge.

`Ctrl+Shift+Insert` was chosen: no clash is known in Edge or common web apps. Its
costs, accepted: many laptops have Insert only behind `Fn`, it's a two-hand reach,
and `Shift+Insert` without `Ctrl` pastes in Windows. Macs have no Insert key, so the
manifest gives Mac no default. Anyone can choose another key on Edge's shortcuts page
(below). It is the third of the 4 commands that may have a default key, so one is
left.

Edge gives `Ctrl+Shift+Insert` to the extension on a new install (checked in headless
Edge 159 on Windows, 2026-12-22). (To verify: that Edge and common web apps do
nothing else with the key; and, as for `close-panel` above, whether someone updating
from 1.1.x gets it, or has to set it on Edge's shortcuts page.)

`_execute_action` is the browser's built-in "click the toolbar icon" command.
Chromium handles it itself and doesn't notify the extension. Kakozenchi keeps its own
command so it controls exactly what the shortcut does.

**Browser limitation:** Chromium/Edge lets **only the user** change global shortcuts,
at `edge://extensions/shortcuts`. An extension cannot change them through code
(`chrome.commands.update` exists only in Firefox). They still change at runtime with
no reinstall, and the extension makes that easy:

- The options page lists each command's current shortcut, read with
  `chrome.commands.getAll()`.
- A **Change in browser…** button opens `edge://extensions/shortcuts`, or in Chrome
  `chrome://extensions/shortcuts`
  (to verify: whether an extension may open that page with `chrome.tabs.create`; if
  Edge refuses, the page tells the user to type the address instead).
- Defaults are suggestions only. Commands can also be declared with no default key,
  for the user to assign.
- The browser requires every global shortcut to include `Ctrl` or `Alt`, and allows
  at most 4 commands with suggested defaults.

### 6.2 In-UI shortcuts (inside the side panel)

The extension handles these itself, so they are **fully customizable**:

- Every action is registered under a name in an **action registry**. Code never checks
  for a specific key; it only dispatches action names.
- A **keymap** in `chrome.storage.sync` maps key combinations to actions. It starts
  from the defaults below, and the user's changes are stored on top of the defaults.
- The options page has a **key editor**. Each action's keys are shown as chips with
  a `×` to remove them. **Add key** records the next key combination and saves it.
  Each action has a **Reset** link (shown once it differs from the defaults), and
  **Reset all keys** resets them all. Rules:
  - A key that would type text in the search box (a letter, digit, symbol or space
    without `Ctrl`, `Alt` or `Meta`) is refused with an explanation, except for
    `query.focus`, which only runs when the cursor is not in the search box.
  - `Tab` is never recorded: it leaves the button, so keyboard users can't get stuck.
    `Escape` can be recorded.
  - Two actions may share a key. They are tried in a fixed order, and the first one
    that applies handles the key. The editor notes the shared key under both actions
    and says which one runs first.
  - An action may have no key at all.
  - Only actions that differ from the defaults are stored; a list equal to the
    defaults is removed again.
- Changes take effect immediately in the open side panel, through
  `storage.onChanged`.
- An action can have several bindings (for example both `ArrowDown` and `Ctrl+J`).

| Action | Default bindings |
|---|---|
| `selection.next` | `ArrowDown`, `Ctrl+J` |
| `selection.prev` | `ArrowUp`, `Ctrl+K` |
| `selection.first` / `selection.last` | `Ctrl+Home` / `Ctrl+End` (plain `Home`/`End` move the text cursor) |
| `result.activate` | `Enter` |
| `result.secondary` | `Ctrl+Enter`: open a favorite in the current tab (does nothing for other types) |
| `tab.close` | `Ctrl+Shift+Backspace` (not `Ctrl+Backspace`, which deletes a word while typing). The mouse way is the row's `×` button (§5.1) |
| `duplicates.closeInWindow` / `duplicates.closeInAll` (§3.5) | None: the user can assign them in settings. Like the two buttons of §5.4, they close duplicate tabs in this window or in all windows, and work only while the search box is empty, when the buttons and their message are shown. They come last in the fixed order, so a key shared with another action goes to that action first |
| `favorite.remove` | None: the user can assign one in settings. A removed favorite can't be brought back from the panel, so no key does it by default. It asks first, like the mouse way, the row's trash-can button (§3.4, §5.1) |
| `query.focus` | `/` (when the search box does not have focus) |
| `query.clear` | `Escape` (when the query is not empty). With an empty query, `Escape` does nothing: it never closes the side panel (§5.3) |

There is no "close" action: the panel is closed only with Edge's own close button.
(Earlier versions had `ui.close`, `Escape` on an empty query, to close the popup.
Stored bindings for it are ignored.)

Key combinations are stored as normalized strings: modifiers in the fixed order
`Ctrl+Alt+Shift+Meta`, followed by the key. They come from `KeyboardEvent.key`, with
`KeyboardEvent.code` as a fallback for layout-independent keys. The parser and
normalizer live in `core/keymap.ts` and are unit tested.

---

## 7. Settings schema

```ts
interface Settings {
  sources: {
    tabs: boolean;                                 // default true
    closedTabs: boolean;                           // default true
    downloads: boolean;                            // default true
    favorites: boolean;                            // default true
  };
  search: {
    matchMode: "substring" | "word" | "exact";    // default "substring"
    caseSensitive: boolean;                        // default false
    ignoreSeparators: boolean;                     // default true (§3.2)
    // Spaces split the query into terms that must all match; quotes make one term.
    tabFields: Array<"title" | "url">;             // default ["title"]; also used for closed tabs
    downloadFields: Array<"name" | "path" | "url">;// default ["name"]
    favoriteFields: Array<"title" | "url">;        // default ["title"]; folder names are never matched
    showMissingDownloads: "dim" | "hide";          // default "dim"
    maxResults: number;                            // default 100
  };
  ui: {
    theme: "browser" | "light" | "dark";           // default "browser" (§5.2)
    timeFormat: "smart" | "absolute";              // default "smart" (§5.1)
    showDuplicateButtons: boolean;                 // default true (§5.4)
  };
  keymap: Record<ActionName, string[]>;            // user's changes on top of defaults
  version: number;                                 // for migrating stored settings
}
```

Settings are stored under one key, `settings`, in `chrome.storage.sync`, so they
follow the user's Edge account (permission `storage`, which shows no warning).
`settings/store.ts` reads them through `sanitizeSettings()`, which never trusts
stored data: each value is checked, and anything missing, unknown or invalid falls
back to its default. So an old, partial or damaged stored object can't break the
side panel. It also keeps the title (or file name) among the searched fields, keeps
`maxResults` a whole number from 10 to 1000, and normalizes stored key combinations.
The open side panel and settings page pick up changes at once through `chrome.storage.onChanged`.

---

## 8. Tech stack

| Concern | Choice | Why |
|---|---|---|
| Language | TypeScript | Type checking; `@types/chrome` describes all the extension APIs |
| Build | **Vite** | See below |
| UI | Plain TypeScript with DOM code (no framework) to start | The UI is small. Preact or Lit can be added if it grows |
| Tests | Vitest | Uses the same configuration as Vite; tests `core/` without a browser |
| Lint/format | ESLint + Prettier | |

**Why Vite?** A browser can't run `.ts` files, so the TypeScript has to be compiled
and the files laid out in a folder Edge can load (`dist/`). Vite does this:

- It compiles TypeScript and bundles each entry point (side panel, options,
  background) together with the modules it imports.
- It copies `manifest.json`, icons and HTML into `dist/`.
- `vite build --watch` rebuilds on every save, so you only click "Reload" in
  `edge://extensions`.
- Vitest runs tests with the same configuration.

The alternative is `tsc` plus a copy script. That works, but it means handling
multiple entry points and asset copying by hand. Vite is a dev-only dependency;
the extension itself ships as plain JavaScript files.

---

## 9. Project layout

Items marked ✓ exist; the rest is planned.

```text
kakozenchi/
├── README.md               ✓  what it is, install, use, build
├── CHANGELOG.md            ✓  what changed in each version
├── docs/                   ✓
│   ├── design.md           ✓  this file
│   └── manual-testing.md   ✓  checks to run in Edge before a release
├── package.json            ✓  scripts and dev dependencies
├── tsconfig.base.json      ✓  shared compiler options (strict)
├── tsconfig.json           ✓  src/: browser + chrome.* types, no Node
├── tsconfig.node.json      ✓  vite.config.ts + tests/: Node, DOM and chrome.* types
├── vite.config.ts          ✓  build (entry points, dist/ layout) + Vitest config
├── eslint.config.js        ✓
├── .prettierrc.json        ✓
├── public/                 ✓  copied to dist/ as is
│   ├── manifest.json       ✓
│   ├── browser-flavor.js   ✓  says which browser a page runs in, before it is drawn (§5.5)
│   ├── THIRD_PARTY_NOTICES.md ✓  licences of the Fluent (MIT) and Material (Apache 2.0) icons
│   └── icons/              ✓  toolbar and extension icons (16, 32, 48, 128 px), made by `npm run icons`
├── store/                  ✓  for the store listings, not shipped; one folder per store, and what both use
│   ├── edge/               ✓  Microsoft Edge Add-ons: listing.md (what to enter in Partner Center), logo-300.png, screenshots/ (captions in Edge's words)
│   ├── chrome/             ✓  Chrome Web Store: listing.md (what to enter in the developer dashboard), icon-128.png, promo-small-440x280.png (the small promotional tile, saying "bookmarks"), screenshots/ (in Chrome's words)
│   └── shared/             ✓  used by both: icons/ (icon sources, the only icon files to edit: icon-toolbar.svg, almost edge to edge, for every icon in public/icons and the Chrome store icon; icon-master.svg, with a margin, for the Edge store logo. Every PNG is made by `npm run icons`), promo-small-440x280.png (Edge's small promotional tile; Chrome has its own copy), screenshot-sources/ (the panels of screenshots 1 and 2, one picture per store). Screenshots are made by `npm run screenshots`
├── scripts/                ✓  package.ts (`npm run package`: the zip for both stores), icon-boxes.ts (`npm run icon-boxes`: checks how the icons in src/ui/iconSets.ts are cropped, §5.1), icons.ts (`npm run icons`: every icon PNG from the SVGs in store/shared/icons/; recipes in its ICONS list. CI runs `npm run icons -- --check`, which fails if a PNG doesn't match its SVG, comparing pixels so that compression differences between Node versions don't count), screenshots.ts (`npm run screenshots`: builds, then remakes the four store screenshots for each store, in store/edge/screenshots/ and store/chrome/screenshots/, in headless Edge with demo tabs; not run by CI, since text renders differently from machine to machine)
├── src/
│   ├── core/               ✓  pure logic: types, normalize, match, search, time, keymap, duplicates (§3.5), lastTab (§3.6)
│   ├── sources/            ✓  tabs, closedTabs, downloads, favorites, index (loadAll)
│   ├── settings/           ✓  schema, defaults, store (load, save, sanitize, watch)
│   ├── ui/                 ✓  SearchView, ResultList, DuplicateButtons, actions, browser (§5.5), icons, iconSets (their drawings, one set per browser), theme.ts, theme.css, search.css
│   ├── sidepanel/          ✓  sidepanel.html, sidepanel.css, SidePanel.ts, main.ts (replaced popup/)
│   ├── options/            ✓  options.html, options.css, main.ts, OptionsPage.ts, KeyEditor.ts, actionInfo.ts
│   └── background/         ✓  service-worker.ts, messages.ts
└── tests/                  ✓  core logic tests + SearchView tests in a simulated DOM (happy-dom)
```

Build output in `dist/`, which is the folder loaded into Edge:

```text
dist/
├── manifest.json
├── service-worker.js       fixed name, because manifest.json refers to it
├── browser-flavor.js       fixed name, copied from public/
├── sidepanel/sidepanel.html
├── options/options.html
└── assets/                 bundled JS and CSS with hashed names
```

---

## 10. Development workflow

Moved to the [README](../README.md#development): commands, loading the extension in
Edge, and debugging. Before a release, run the [manual test checklist](manual-testing.md)
in Edge and in Chrome.

---

## 11. Roadmap

| Phase | Scope |
|---|---|
| **0: Spike + scaffold** (done) | A small throwaway extension that tests each **(to verify)** item in Edge: (1) the side panel takes focus from the `focus-search` shortcut, and `action.openPopup()` works from a shortcut; (2) `prefers-color-scheme` follows Edge's appearance setting; (3) `lastAccessed` and `dateLastUsed` are present; (4) a single tab from a closed window can be restored; (5) the extension can open `edge://extensions/shortcuts`. Then the Vite + TypeScript project and an empty popup that loads in Edge |
| **1: Popup MVP** (done: version 0.1.0) | All four sources, matching, the mixed result list with the Type column, click and keyboard actions, built-in default keymap, theme. What shipped is listed in the [changelog](../CHANGELOG.md) |
| **2: Settings** (done: version 0.2.0) | Options page, settings store, keybinding editor and recorder, global shortcut info and link, match-mode and source settings |
| **3: Side panel only** (done: version 0.3.0) | `sidepanel.html` using the shared `ui/`, replacing the popup (removed). The toolbar icon and `Alt+Shift+F` open the panel; `Alt+Shift+F` also clears the old query and puts the cursor in the search box (`ui.onRefocus`). `Escape` never closes the panel. Live updates as tabs, closed tabs, downloads and favorites change. The `ui.close` action and the popup-or-panel choice are removed |
| **4a: Open source** (done; the repository goes public when the owner is ready) | MIT licence (decided 2026-12-05), privacy policy, contributing and security guides, CI on GitHub Actions, `npm run package` for the store zip |
| **4b: Store launch** (in progress) | Extension icon (16, 32, 48, 128 px, and a 300 × 300 store logo; done: version 0.4.0), store description, category and search terms, screenshots, permission justifications (written in [store/edge/listing.md](../store/edge/listing.md); the Chrome Web Store's in [store/chrome/listing.md](../store/chrome/listing.md), split on 2026-12-23), then submission to Microsoft Edge Add-ons through Partner Center (free; review takes up to 7 business days) |
| **5: Duplicate tabs** (done: version 1.1.0) | Close duplicate tabs in the current window or in all windows (§3.5), with two buttons in the empty panel (§5.4). A new feature, so it is released as version 1.1.0 |
| **5.1: Duplicate tabs, next patch** (planned) | What §3.5 leaves for the next patch: web apps whose address is a fragment such as Gmail's `#inbox/…`, tabs with unsaved work, video calls during a silence, and an Undo. Released as the next patch after 1.2.0 |
| **6: Switch to the tab used last** (done: version 1.2.0) | A global shortcut, `last-tab` (`Ctrl+Shift+Insert`), that switches to the tab used before the current one in the same window, keeping nothing between presses (§3.6; narrowed from all windows on 2026-12-23). The settings page shows it; the privacy policy and store listing say the service worker now reads tabs. A new feature, so it was released as version 1.2.0 (2026-12-23), before the duplicate-tab patch of phase 5.1 |
| **7: Refocusing an open panel** (to decide) | What `Ctrl+Shift+F` does when the panel is already open: closing and reopening it fails in Chrome and isn't reliable in Edge (§5.3, found 2026-12-23). Choose one of the ways in §12 "Open", then build it, and update the README, the manual tests and the store listings. Should be settled before the Chrome Web Store submission |
| **8: Chrome's own words and look** (built: version 1.3.0) | In Chrome, the panel and the settings page say "bookmarks" and have Chrome's colors, shapes and icons; Edge doesn't change. One build and one zip for both stores (§5.1, §5.2, §5.5). Still to do: the manual checks in Chrome |

A phase 4c with an address-bar keyword and an accent color setting was planned and
dropped on 2026-12-20.

The spike comes first because the side panel and its focus shortcut are the end goal,
and they are the one part of the design that Edge may not allow. Finding out early
avoids building around something that won't work.

### Phase 0 spike results (2026-12-04)

The spike was a throwaway extension, deleted once phase 1 worked; these results are
what it was for.

| # | Item | Result |
|---|---|---|
| 1 | The shortcut (then `Alt+Shift+F`) puts the cursor in the side panel's search box, typing goes there with no click | ✅ Confirmed then; ⚠️ unreliable on 2026-12-05 (Edge 158, 4 of 32); ✅ on opening in Edge 159.0.8154.59 (2026-12-12), see §5.3 |
| – | The popup and the side panel both open from their shortcuts; the spike can be pinned to the toolbar | ✅ Confirmed |
| 1c | `action.openPopup()` from a shortcut puts the cursor in the popup's box | ✅ Confirmed with phase 1 |
| 2 | Theme follows Edge's Light/Dark setting without reloading | Not reported yet |
| 3 | Tabs have `lastAccessed`; favorites have `dateLastUsed` | Not reported yet |
| 4 | One tab from a closed window can be restored on its own | Reopening a closed tab works; a tab from a closed window not tested yet |
| 5 | The extension can open `edge://extensions/shortcuts` | Not reported yet |

The open items don't block any phase. Each one already has a fallback in this design, and
they will also show up while building and testing phase 1.

---

## 12. Decisions and open questions

### Decided

- **Sources:** open tabs, recently closed tabs, downloads and favorites (§3.1).
- **Favorites:** only the favorite's own title is matched, never folder names (§3.1).
- **Match mode:** case-insensitive substring by default; `word` and `exact` are
  settings (§3.2).
- **Separators:** ignored by default, so `abc-123` matches `abc123` and `abc.123`
  (§3.2). Since 2027-01-01 they are a short list instead of every sign, so that searches
  such as `C++` and `Q&A` are exact.
- **Several keywords:** spaces split the query into terms that must all match; quotes
  make one term (§3.2).
- **Fields:** titles and download file names by default; URLs and full paths can be
  added in settings (§3.1).
- **Closed tabs, missing files and failed downloads:** shown greyed out; missing
  files can be hidden in settings (§3.3). Closed tabs since 2026-12-24.
- **Downloads are display-only:** whether the file exists or was deleted, clicking a
  download or pressing `Enter` does nothing: no file and no folder is opened. The
  `downloads.open` permission is not requested (§3.4).
- **Click actions kept:** open tab → switch to it; closed tab → reopen it;
  favorite → open in a new tab (§3.4).
- **`Ctrl+click` opens next to the current tab** (decided 2026-12-14): a favorite or a
  closed tab opens right after the current tab, in the background. Plain clicks and
  keys keep the browser's usual placement. A closed tab is opened by its URL, not
  restored, to avoid a flash (its history isn't kept). Several opens give
  `current C B A` for now (§3.4).
- **Removing favorites** (decided 2026-12-09): favorite rows have a trash-can button
  that removes the favorite, where open tabs have the `×` that closes them. Its key action,
  `favorite.remove`, has no default key (§3.4, §5.1, §6.2). Since 2026-12-20 it asks
  first: the row greys out under a red **Remove** and a **Cancel** button (§3.4).
- **Minimum Edge version: 159** (decided 2026-12-21, §2): the first version checked
  to put the cursor in the search box. (It was 123, with 159 recommended, for a day.)
- **Spelling: "favorites"**, as Edge says in US English (decided 2026-12-20). Until
  then the panel and settings page said "favourite". In Chrome they say "bookmarks"
  (decided 2026-12-29, §5.5).
- **One build and one zip for both browsers** (decided 2026-12-29): the pages adapt when
  they run, and the manifest says "favorites/bookmarks" (§5.5).
- **Result list:** one list, grouped by source. Each row is Type icon | Icon | Title (at most two
  lines, the whole title in the tooltip) with the time on a line below it, and no
  grid lines (§5.1).
- **Sorting:** by source (open tabs, downloads, favorites, closed tabs; decided
  2026-12-06); within each source, exact matches (as typed, ignoring case) first,
  then other matches; newest first within each group (§3.3).
- **Type column:** small icons, Fluent in Edge and Material in Chrome, with text labels as
  a fallback (§5.1).
- **Global shortcuts** (decided 2026-12-12; §5.3, §6.1): `Ctrl+Shift+F` =
  `focus-search` opens the side panel with an empty search; `Ctrl+Shift+X` =
  `close-panel` closes it. On an open panel, `Ctrl+Shift+F` closes and reopens it,
  so that Edge puts the cursor in the search box; the panel comes back new and empty. Edge 159 puts the cursor in the search box on
  opening; Edge 158 often didn't (§5.3). History: the default key was
  `Alt+Shift+F` until 2026-12-06. From 2026-12-06 to 2026-12-12 `Ctrl+Shift+F`
  cleared an open panel's search, after a first toggle that tracked the panel with
  Edge's events didn't close it in Edge 158. On 2026-12-12 a second toggle, in which
  the panel answered whether it was open, worked in Edge 159 but was replaced the
  same day by the two keys.
- **Theme:** follows the browser's light or dark appearance. Colored browser themes can't
  be read by extensions (§5.2). Edge and Chrome each get their own colors and shapes
  (decided 2026-12-29, built 2026-12-30).
- **UI: side panel only** (decided 2026-12-04). The popup of earlier versions is
  removed; the toolbar icon and `Ctrl+Shift+F` open the side panel (§5.3).
- **`Escape` never closes the side panel** (decided 2026-12-04). It clears the search;
  with an empty search it does nothing. There is no close action or key inside the
  panel; the global `Ctrl+Shift+X` closes it (§5.3, §6.1, §6.2).
- **Keybindings:** every one can be changed at runtime (§6).
- **Duplicate tabs** (designed and built 2026-12-21; §3.5, §5.4): two actions, one
  for the current window and one for all windows. Tabs match by URL without its `#…`
  fragment (kept when it starts with `#/` or `#!`). In each group the tab kept is
  chosen by ranked rules ending with the one viewed last; the active, pinned and
  sound-playing tabs are never closed. "Active" means the panel's window only, so in
  "all windows" a window holding nothing but duplicates closes (decided 2026-12-21);
  a tab visible in another window is still preferred over a background copy. All
  closed in one call. Two buttons in the empty panel, one above the other, the first
  a third of the way down, half a button apart (changed 2026-12-22), greyed out while
  closing, with a message above them that goes away after 2 seconds. Each label gives the number of tabs it would close; a button shows only
  when it has something to close, and keeps a fixed place, so nothing moves.
  A button that disappears with the focus sends the cursor back to the search box.
  A setting turns the buttons off; the key actions keep working.
  The panel counts duplicates with tab listeners of its own (also on `pinned` and
  `audible` changes), only while the search is empty; the buttons and message are one
  element outside the result list, built once and changed in place. New Tab pages are
  included; other non-web pages are not. Two key actions with no default key. No
  Undo in 1.1.0. Gmail-style fragments, unsaved work, silent calls and an Undo are
  left for the next patch (§11, phase 5.1).
- **Switch to the tab used last** (designed and built 2026-12-22; §3.6, §6.1): a
  global shortcut, `last-tab`, `Ctrl+Shift+Insert` by default (none on Mac), that
  switches to the tab with the latest `lastAccessed` other than the current one, in
  the current window only, never between InPrivate and normal tabs, skipping
  background tabs newer than the tab in front of the window (never looked at). One
  step back only; a second press swaps back. With one tab in the window it does
  nothing. No history is kept and no events are listened to: the window's tabs are
  read when the key is pressed. One known weakness is accepted (a background tab
  opened before moving on to another tab). The side panel doesn't change. Released in
  version 1.2.0 (2026-12-23), before the duplicate-tab patch.
  - **Scope narrowed** (2026-12-23): from all windows to the current window, with no
    fall back to other windows and no setting to choose (§3.6, "Why only the current
    window"). It removes the weakness of switching windows without switching tabs,
    and the need to bring another window to the front.

### Open

- **Duplicate tabs** (§3.5): tracking parameters (`?utm_…`) make URLs different for
  now; revisit after use.
- **What `Ctrl+Shift+F` does to an open panel** (§5.3, "Refocusing an open panel:
  not solved", found 2026-12-23). Closing and reopening fails in Chrome and isn't
  reliable in Edge, and every other way tried left the cursor out of the panel.
  The choices:
  1. **Leave an open panel as it is:** no reopening, so no flicker, and the search is
     kept. For a new panel, `Ctrl+Shift+X` then `Ctrl+Shift+F`; to reach the open
     panel, `F6` in Chrome or `Ctrl+F6` then `Tab` in Edge. The simplest, and less
     code than now.
  2. **A toggle:** `Ctrl+Shift+F` closes an open panel, and the next press opens a new
     one with the cursor. It goes against the decision that the open key never closes
     the panel (2026-12-12), and a second press during the close animation runs into
     the same problem in Chrome.
  3. **Keep reopening in Edge only,** and do choice 1 in Chrome. It needs the code to
     tell the browsers apart, and Edge is no longer reliable either.

  Recommended 2026-12-29: choice 1. Not decided yet, and nothing is built.
- Ideas for later: filter by type by typing `tab:`, `dl:` or `fav:` before the query.
