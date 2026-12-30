# Contributing

Thanks for your interest in Kakozenchi. Bug reports, ideas and pull requests are
welcome.

## Reporting a bug or asking for a feature

Open an issue. For a bug, include the Edge version (`edge://version`), the Kakozenchi
version (on its card in `edge://extensions`), what you did, what you expected and
what happened. For a security problem, see [SECURITY.md](SECURITY.md) instead.

For a larger change, please open an issue first, so we can agree on the approach
before you spend time on it.

## Setting up

See [Development](README.md#development) in the README: install Node.js, run
`npm install`, then `npm run dev` and load `dist/` in Edge.

## Making a change

1. Read the relevant part of the [design](docs/design.md). It is the source of truth
   for how Kakozenchi behaves; if your change alters that behaviour, update the
   design in the same pull request.
2. Keep to the ground rules:
   - No network requests, analytics or remote code.
   - No new permissions without discussing them in an issue first.
   - Downloads are display-only: never open a downloaded file or its folder.
3. Add or update tests in `tests/` for logic you change.
4. Add a line under **[Unreleased]** in the [changelog](CHANGELOG.md) for anything a
   user would notice.
5. Before opening the pull request, run:

   ```bash
   npm run format
   npm run lint
   npm test
   npm run build
   ```

   The same checks run automatically on every pull request.

6. If you changed something only Edge can show (the side panel, shortcuts, icons,
   anything calling `chrome.*`), try it in Edge with the relevant part of the
   [manual test checklist](docs/manual-testing.md).

## Commit messages

Short, lower-case, with a type in front, for example:

```text
feat: add an address-bar keyword;
fix: keep the selection after a live update;
chore: refining ui/ux to limit result titles to two lines;
docs: explain the two-line limit;
```

## Releases

Maintainers release by bumping the version in `package.json` and
`public/manifest.json`, moving **[Unreleased]** in the changelog to the new version,
tagging `vX.Y.Z`, and running `npm run package` to build the zip, which
is the same for the Edge Add-ons store and the Chrome Web Store.

## Licence

By contributing, you agree that your contribution is licensed under the
[MIT License](LICENSE), like the rest of the project.
