# Commands

Run them from the folder of the repository. `espuki` is the compiler. This version needs the one of the commit `dcfcf98`
of Espuki, or a newer one.

## Libraries

- `espuki library fetch .`: copies the libraries of `libraries.espuki`, which a new clone needs before everything else.
- `espuki library add . html <address> <commit>`: takes another version of the components, and `tauri` the one of the window.
  `ui/client.js` has to be the one of the same version of the components, which `node tests/docs.mjs` checks.

## Check

- `CHROMIUM=<path of Chromium> tests/run.sh [espuki]`: every check, in about eight minutes. Without the variable it skips the ones in a
  real browser, and says so. It builds one program at a time, because each one takes a
  lot of memory. It needs Node.js 24 or newer.
- `espuki check backend/browser.espuki`: the errors and warnings of the app.
- `espuki test tests/editing.espuki`: the tests of the core functions that use the same files, and the proofs.
- `espuki prove tests/proofs/safety.espuki`: only some proofs.
- `espuki format backend/state.espuki`: prints a file in the usual form, which `tests/run.sh` asks for.
- `node tests/docs.mjs`: whether these documents still describe the files.

## Run

- `espuki build backend/browser.espuki appflowy && ./appflowy [port]`: the app in a browser. With `--without-proofs` after
  `build`, it takes 4 seconds and not 20, and the program keeps every check.
- `cd src-tauri && cargo run --locked`: the app in its window. `ESPUKI` can name another compiler, which needs `espuki build --object`. The
  repository espuki-tauri has to be next to this one.
- `ESPUKI_APPFLOWY_FOLDER=/tmp/try ./appflowy`: a workspace in another folder.

## Test the page

They need a program: `espuki build --without-proofs backend/browser.espuki /tmp/browser`. The last argument is a part of
the name of a test, to run only some.

- `CHROMIUM=<path of Chromium> node tests/browser.mjs /tmp/browser [name]`: places, drags and presses in a real browser.
- `node tests/writing.mjs /tmp/browser [name]`: a person writes, copies, pastes and uses the menus.
- `node tests/blocks.mjs /tmp/browser [name]`: tables, columns, the outline, callouts, code and the looks of blocks.
- `node tests/mentions.mjs /tmp/browser [name]`: pages and days in a text, links, emojis, and pages inside a document.
- `node tests/reminders.mjs /tmp/browser [name]`: reminders in texts and cells, and the notifications. One test waits up to
  a minute and a half, until a minute of the clock starts.
- `node tests/media.mjs /tmp/browser [name]`: images and files, in a document and in a database.
- `node tests/sites.mjs /tmp/sites /tmp/client [name]`: previews and videos of other sites. It needs two other programs, from
  `tools/browser_with_sites.espuki` and `tools/site_client.espuki`, and `openssl` for a certificate. Nothing leaves
  the computer.
- `node tests/failures.mjs /tmp/failing [name]`: the reports of failures do not have the access key for Unsplash. It needs a
  program from `tools/failing_with_key.espuki`.
- `node tests/pages.mjs /tmp/browser [name]`: export and import, cover, lock, find and replace.
- `node tests/archives.mjs /tmp/browser [name]`: ZIP files of Notion, and damaged and hostile ones.
- `node tests/workspace.mjs /tmp/browser [name]`: pages, crashes, damaged files and full disks.
- `node tests/workspaces.mjs /tmp/browser [name]`: several workspaces, and the data in another folder.
- `node tests/databases.mjs /tmp/browser [name]`: grids, boards, rows with documents, and CSV files.
- `node tests/calendar.mjs /tmp/browser [name]`: the months of a calendar and the rows of each day.
- `node tests/inner.mjs /tmp/browser [name]`: databases inside a document.
- `node tests/search.mjs /tmp/browser [name]`: the search over all the pages, tabs, back and forward.
- `node tests/settings.mjs /tmp/browser [name]`: colors, letters, languages, dates and shortcuts.
- `node tests/random.mjs /tmp/browser [name]`: random writing at full speed, and random presses in databases.
- `node tests/strangers.mjs /tmp/browser [name]`: files and messages with other values in them, and random presses in documents.
  With `SEEDS=7`, it does it with other random numbers.
- `cargo build --manifest-path tests/window/Cargo.toml --target-dir /tmp/window && node tests/window.mjs /tmp/window/debug/appflowy-without-a-window`:
  the same page in the window, with lines in the place of the window, so it needs no display.

## Measure

- `espuki build --without-proofs tools/large.espuki /tmp/large && node tools/measure.mjs /tmp/browser /tmp/large`:
  a document of 10,000 blocks in a tree of 1,000 pages beside a small one, a grid and a calendar of 10,000 rows, and a
  document with 200 images.

## Icons

- `node tools/emojis.mjs <emoji-test.txt of https://unicode.org/Public/emoji/15.0/>`: writes `backend/emoji_names.espuki`.
- `node tools/icons.mjs <frontend/appflowy_flutter/assets/icons/icons.json of AppFlowy>`: writes `ui/icons.svg` and
  `backend/icon_names.espuki` again, when the original has other icons.

## Languages

- `node tools/translations.mjs <frontend/resources/translations of AppFlowy>`: writes `ui/translations` again after a text
  of the app changes, and prints the rows for "Languages" in `COVERAGE.md`.
