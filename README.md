# AppFlowy in Espuki

A workspace app for this computer: a tree of pages, documents made of blocks, and databases as grids, boards and calendars. It is a
migration of [AppFlowy](https://github.com/AppFlowy-IO/AppFlowy) to Espuki, with the same features and new code inside.
The license is the one of the original, AGPL-3.0 (`LICENSE`). The drawings of the buttons in `ui/signs.css` are icons of the original, with
its license, without their colors, and the logo in the sidebar is the one of AppFlowy (`tools/signs.mjs`). The icons in `ui/icons.svg` are the free set "Core Solid" of
[Streamline](https://www.streamlinehq.com), as in the original, with the license
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). `tools/icons.mjs` made them smaller and took their color away.
The font of the formulas, `ui/fonts/STIXTwoMath-Regular.woff2`, is [STIX Two Math](https://github.com/stipub/stixfonts) with the
SIL Open Font License 1.1 (`ui/fonts/OFL.txt`).

This is a first version, with the workspace, the documents and the databases. [COVERAGE.md](COVERAGE.md) lists the
features of the original and their state here, what is different on purpose, and which browsers it needs.

## Try it in a browser

You need the `espuki` compiler and clang.

```sh
espuki library fetch .
espuki build backend/browser.espuki appflowy
./appflowy
```

The first line copies the libraries of `libraries.espuki` to `.espuki`. A new clone needs it once, and again after a change of that file.

It prints an address with a key, which only works on this computer. `New page` adds a document. The `+` beside `Workspace`
also offers a grid, a board, a calendar, a space, or a file (Markdown, text, HTML, CSV, or a ZIP file of Notion). The pages go to `~/.local/share/espuki-appflowy`, or to the folder in `ESPUKI_APPFLOWY_FOLDER`.

## Open it in its window

You also need Rust and the [system libraries of Tauri](https://v2.tauri.app/start/prerequisites/). A new clone needs
`espuki library fetch .` first, as above.

```sh
cd src-tauri
cargo run --locked
```

## Change it

[PROJECT_STRUCTURE.md](PROJECT_STRUCTURE.md) says how the app works and what each file has, and
[COMMANDS.md](COMMANDS.md) has the commands for tests and measurements. [ESPUKI_NOTES.md](ESPUKI_NOTES.md) lists where
the language or its tools got in the way.
