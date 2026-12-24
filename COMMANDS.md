# Commands

Run them from the folder of the repository. `espuki` is the compiler. This version needs the one of the commit `dd00b39`
of Espuki, or a newer one.

## Check

- `tests/run.sh [espuki]`: every check, in about a minute. It needs Node.js 24 or newer.
- `espuki check backend/browser.espuki`: the errors and warnings of the app.
- `espuki test tests/editing.espuki`: the tests of the core functions that use the same files, and the proofs.
- `espuki prove tests/proofs/safety.espuki`: only some proofs.
- `espuki format backend/state.espuki`: prints a file in the usual form, which `tests/run.sh` asks for.
- `node tests/docs.mjs`: whether these documents still describe the files.

## Run

- `espuki build backend/browser.espuki appflowy && ./appflowy [port]`: the app in a browser. With `--without-proofs` after
  `build`, it takes 4 seconds and not 20, and the program keeps every check.
- `cd src-tauri && cargo run --locked`: the app in its window. `ESPUKI` can name another compiler.
- `ESPUKI_APPFLOWY_FOLDER=/tmp/try ./appflowy`: a workspace in another folder.

## Test the page

They need a program: `espuki build --without-proofs backend/browser.espuki /tmp/browser`. The last argument is a part of
the name of a test, to run only some.

- `node tests/writing.mjs /tmp/browser [name]`: a person writes, copies, pastes and uses the menus.
- `node tests/workspace.mjs /tmp/browser [name]`: pages, crashes, damaged files and full disks.
- `node tests/databases.mjs /tmp/browser [name]`: grids, boards, rows with documents, and CSV files.
- `node tests/random.mjs /tmp/browser [name]`: random writing at full speed.
- `node tests/window.mjs /tmp/window`: the same page in the window, with a program built from `backend/window.espuki`.

## Measure

- `espuki build --without-proofs tools/large.espuki /tmp/large && node tools/measure.mjs /tmp/browser /tmp/large`:
  a document of 10,000 blocks in a tree of 1,000 pages, beside a small one.
