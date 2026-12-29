# AppFlowy in Espuki

A workspace app for this computer: a tree of pages, documents made of blocks, and databases as grids, boards and calendars. It is a
migration of [AppFlowy](https://github.com/AppFlowy-IO/AppFlowy) to Espuki, with the same features and new code inside.

## Licenses

The app has the same license as the original, AGPL-3.0 (`LICENSE`). These files come from others:

- `ui/signs.css` has the button icons of the original, without their colors and under the same license. The logo in the sidebar is
  AppFlowy's (`tools/signs.mjs`).
- `ui/icons.svg` has the free set "Core Solid" of [Streamline](https://www.streamlinehq.com), which the original also uses, under
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We made the icons smaller and removed their color with
  `tools/icons.mjs`.
- `ui/fonts/STIXTwoMath-Regular.woff2`, the font for formulas, is [STIX Two Math](https://github.com/stipub/stixfonts), under the
  SIL Open Font License 1.1 (`ui/fonts/OFL.txt`).

This is a first version, with the workspace, the documents and the databases. In [COVERAGE.md](COVERAGE.md) you can see which
features of the original are here, what is different on purpose, and which browsers work.

## Try it in a browser

You need the `espuki` compiler and clang.

```sh
espuki library fetch .
espuki build backend/browser.espuki appflowy
./appflowy
```

The first command copies the libraries listed in `libraries.espuki` to `.espuki`. Run it once in a new clone, and again when that
file changes.

The app prints an address with a key, which only works on this computer. `New page` adds a document. The `+` beside `Workspace`
also offers a grid, a board, a calendar, a space, or a file (Markdown, text, HTML, CSV, or a ZIP file of Notion). Your pages are
saved in `~/.local/share/espuki-appflowy`, or in the folder that you set in `ESPUKI_APPFLOWY_FOLDER`.

## Open it in its window

You also need Rust and the [system libraries of Tauri](https://v2.tauri.app/start/prerequisites/). In a new clone, run `espuki
library fetch .` first, as above.

```sh
cd src-tauri
cargo run --locked
```

## Change it

[PROJECT_STRUCTURE.md](PROJECT_STRUCTURE.md) explains how the app works and what is in each file, and [COMMANDS.md](COMMANDS.md)
has the commands for tests and measurements. The problems that we had with the language or its tools are in
[ESPUKI_NOTES.md](ESPUKI_NOTES.md).
