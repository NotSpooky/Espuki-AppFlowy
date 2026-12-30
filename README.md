# AppFlowy in Espuki

This is a workspace app for your computer. You can organize your notes as a tree of pages, write documents made of blocks, and keep databases
as grids, boards or calendars.

It's a version of [AppFlowy](https://github.com/AppFlowy-IO/AppFlowy) written in Espuki, with the same features and new code. Not everything
is ready yet. See [COVERAGE.md](COVERAGE.md) for the state of each feature, the intended differences and the supported browsers.

## Getting started

You will need the [`espuki` compiler](https://github.com/NotSpooky/Espuki) and clang. To use the app in your browser:

```sh
espuki library fetch .
espuki build backend/browser.espuki appflowy
./appflowy
```

Open the address that is printed at the end. It includes a key and only works on your own computer.

Click on `New page` to write your first document. For anything else, use the `+` next to `Workspace`: grids, boards, calendars and spaces, or
files that you want to import (Markdown, text, HTML, CSV, or a ZIP file from Notion).

Your pages are saved in `~/.local/share/espuki-appflowy`. To use another folder, set `ESPUKI_APPFLOWY_FOLDER`.

After pulling new changes, run `espuki library fetch .` again if `libraries.espuki` is different.

### Desktop window

To use the app in its own window, you will also need Rust, the [system libraries of Tauri](https://v2.tauri.app/start/prerequisites/) and the
repository [Espuki-Tauri](https://github.com/NotSpooky/Espuki-Tauri) next to this one, in a folder called `espuki-tauri`. Run
`espuki library fetch .` first, if you haven't yet, and then:

```sh
cd src-tauri
cargo run --locked
```

## Contributing

* [PROJECT_STRUCTURE.md](PROJECT_STRUCTURE.md): how the app works, and the contents of each file
* [COMMANDS.md](COMMANDS.md): tests and measurements
* [ESPUKI_NOTES.md](ESPUKI_NOTES.md): problems we have had with the language and its tools

## License

The license is AGPL-3.0, the same as the original (see `LICENSE`). Some files are from other projects:

* The button icons in `ui/signs.css` and the logo in the sidebar are from AppFlowy, with the same license. We removed the colors of the icons.
  See `tools/signs.mjs`.
* The icons in `ui/icons.svg` are the free set "Core Solid" by [Streamline](https://www.streamlinehq.com), with the license
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The original also uses them. We made them smaller and removed the colors with
  `tools/icons.mjs`.
* The font for formulas, `ui/fonts/STIXTwoMath-Regular.woff2`, is [STIX Two Math](https://github.com/stipub/stixfonts), with the SIL Open Font
  License 1.1 (see `ui/fonts/OFL.txt`).
