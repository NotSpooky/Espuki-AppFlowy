# Project structure

The app has one state, in Espuki, and core functions change it. A page shows the state: in a browser of this computer or in
the window of the app, from the same functions. JavaScript only does what needs the browser.

```text
what a person does → event → state.espuki → next state and tasks → app.espuki → disk
                                               ↓
                      page_view.espuki → HTML and steps for the document → ui/editor.js
```

## The types

These types decide what the app can and cannot have. The functions come after them.

| Type | File | What it makes impossible |
| --- | --- | --- |
| `BlockId`, `PageId` | `identifiers.espuki` | A page where a block should be, or a name that is no safe file name |
| `Names` | `identifiers.espuki` | Two devices that make the same name without a connection: each run has random letters of its own |
| `LinkAddress` | `rich_text.espuki` | A link that runs code. Only `https://`, `http://` and `mailto:` are links |
| `RichText` | `rich_text.espuki` | Two different forms of the same text. Equal texts have equal runs, so they can be compared |
| `WrittenBlock` | `blocks.espuki` | Code with styles, or a divider with a text |
| `Document` | `document.espuki` | A block inside itself, in two places, in a heading or in no place |
| `Workspace` | `workspace.espuki` | A page inside itself or in the tree and the trash at once, or a favorite that is not in the tree |

`Document` and `Workspace` have constructors, so only their functions can make them. Each one gives the value after one
change, or nothing when the change does not fit. `forests.espuki` has the order of blocks and pages for both.

## Changes are values

- An `Operation` changes a document, and a `WorkspaceChange` changes the workspace. Each one has the stable names of what
  it changes and what was there before, so an operation has an inverse. Undo, the file of a page and the page of the browser
  use the same operations.
- A `Draft` (`drafts.espuki`) is a change on its way: the document so far and its operations. Every key, menu and shortcut
  is a function from a draft to the next one.
- A server can come later. It would use the same core functions on the same changes. Nothing here has code for it yet.

## The document on the page

The browser writes inside a text by itself, so typing does not wait for the program and works with input methods and with
keyboards on a screen. `ui/editor.js` finds what changed and says it. Every other action is a message to `editor.espuki`,
which answers with revisions: steps that change some blocks.

- A person can type while an answer is on its way. Each message has the last revision that the page drew, and `rebased` in
  `editor.espuki` moves its positions over the changes that the page had not seen.
- The page draws the answers when the program has answered everything and nobody composes a letter.
- Only the blocks that changed travel, so a letter costs the same in a document of 10 blocks and in one of 10,000.
- The program keeps the drawn tree of pages while a person only writes (`sessions.espuki`).

## Files on the disk

The folder has `workspace.txt`, `settings.txt`, `lock` and a file in `pages` for each page. `kept.espuki` has their form and
`files.espuki` is the only code that touches the disk.

- A file has a line with its version, a line with everything, and a line for each change after that.
- Saving a change adds a line. A whole file is written beside the old one, flushed to the disk, and takes its place in one
  step.
- Each line has a code made from the line and the code before it. A file with a wrong code is not opened and not changed. A
  last line without an end is a save that the app could not finish, so the reader leaves it out.
- After a save that failed, nothing goes to the disk until the next attempt, everything stays in the state, and the person
  sees why. The page stays open until its changes are saved.
- An added line is flushed about a second after the last one, at least every ten seconds while a person goes on writing, and
  before another page opens or the window closes. So a loss of power can take the last second, and a crash of the app
  nothing. The folder is flushed too after a new file takes the place of the old one.
- Only one page has the workspace at a time. It does not go to another one while a save fails in the first one, unless the
  person decides to leave those changes.
- Settings that the app cannot read get another name in the same folder, and the person sees which one.

## backend (Espuki)

| File | What it has |
| --- | --- |
| `browser.espuki` | The app in a browser: `serve` with the state and the page |
| `window.espuki` | The app in its window: the messages of Tauri |
| `app.espuki` | What each event does on the disk, and which page has the workspace |
| `files.espuki` | Reading, saving, adding lines, deleting, and the lock of the folder |
| `places.espuki` | Where the folder of the app is on this computer |
| `sessions.espuki` | What a page shows, with the tree that it drew |
| `state.espuki` | The state, the events, the dialogs, and what has to go to the disk |
| `workspace.espuki` | The pages, the favorites and the trash |
| `document.espuki` | The document and its operations |
| `forests.espuki` | Things in order with others inside them, for documents and workspaces |
| `blocks.espuki` | The kinds of block |
| `rich_text.espuki` | Texts with styles, colors and links |
| `identifiers.espuki` | The names of pages and blocks |
| `lists.espuki` | The splice, which every change of an order or a text is |
| `drafts.espuki` | The steps that all the changes of a document share |
| `editing.espuki` | Enter, Backspace, Delete, Tab, typing, selections and styles |
| `shortcuts.espuki` | The Markdown shortcuts |
| `block_actions.espuki` | Turn into, duplicate, move, drop, paste |
| `editor.espuki` | The open document: undo, the revisions for the page, the menu of `/`, the clipboard |
| `editor_commands.espuki` | What the buttons and menus do to the editor |
| `markdown.espuki` | Markdown as blocks |
| `pasted_pages.espuki` | A pasted page as blocks |
| `kinds.espuki` | The kinds that the menus offer, and how to find them |
| `emojis.espuki` | The emojis for the icons |
| `labels.espuki` | Every text for people |
| `json_values.espuki` | The values of the app as JSON and back |
| `kept.espuki` | The form of the files, their codes and their versions |
| `page_view.espuki` | The whole page, the bar, the title, the trash and the notices |
| `tree_view.espuki` | The tree of pages |
| `dialogs_view.espuki` | The menu of a page, its icon, where it goes, and the questions |
| `editor_view.espuki` | The document, its toolbar and its menus |
| `tauri.espuki` | The messages of the window, a copy from espuki-tauri |
| `backend/html` | The components, a copy of espuki-html |

`app.espuki`, `files.espuki`, `browser.espuki` and `window.espuki` have shell functions, and `places.espuki` an input
function. The other files of the app only have core functions, which know nothing about windows, processes or paths.

## ui (the page)

| File | What it has |
| --- | --- |
| `editor.js` | Draws the document, and says what a person typed, selected, pasted or dragged |
| `clipboard.js` | What goes to the clipboard and what comes from it |
| `app.css` | The themes, and the page for wide and small screens |
| `client.js` | The page of espuki-html, a copy |
| `index.html`, `main.js` | The page in the window |
| `espuki.js` | The messages with the window, a copy from espuki-tauri |

On a screen of less than 720 pixels the tree is a drawer and the dialogs are sheets at the bottom. With a finger, the toolbar
is above the keyboard and also has what other people do with keys: indent, outdent, undo, redo, the menu of `/` and the menu
of the block. A page and a block also move with their menus. Only a drop inside a quote, a callout or a
toggle has no menu: there, cut and paste do the same.

## src-tauri (the window)

`main.rs` starts the program of the window and passes its messages on, and `backend.rs` comes from espuki-tauri.

## tests

| File | What it has |
| --- | --- |
| `run.sh` | Runs everything |
| `editing.espuki`, `shortcuts.espuki` | The keys, the shortcuts and the actions on blocks, with the results of the original |
| `pasting.espuki` | Pasted pages and Markdown |
| `workspace.espuki` | The tree, the favorites and the trash, with the results of the original |
| `kept.espuki`, `files.espuki`, `saving.espuki` | Files that are whole, cut or damaged, a full disk, and when lines are flushed |
| `changes.espuki` | Undo, redo and saving after random actions |
| `lists.espuki`, `safety.espuki` in `tests/proofs` | Proofs for all values: a splice has an inverse, names of pages stay in their folder, no link runs code |
| `writing.mjs`, `workspace.mjs`, `window.mjs` | A person uses the app over its real server or the messages of the window |
| `random.mjs` | Random writing at full speed: the page ends with what the disk has |
| `docs.mjs` | Whether the documents name what is there |
| `tests/tools/outline.espuki`, `tests/tools/cases.espuki` | Documents as texts, and lists of cases |
| `tests/tools/app.mjs`, `tests/tools/dom.mjs` | The program, its pages, and a small copy of a browser with a person who writes |

## tools

`tools/large.espuki` makes a large workspace in an empty folder, and `tools/measure.mjs` measures the app with it. They are not
in `tests`, because `espuki test` runs every program there.

## Contracts

These shapes are agreed on by files that no compiler compares. `grep -rn "@contract <name>" backend ui` finds them.

| Name | What it is |
| --- | --- |
| `editor-messages` | The messages between `editor.espuki` and `ui/editor.js`, and how `json_values.espuki` writes them |
| `kept-files` | The files on the disk. A change needs a new version of the form, and a reader for the one before |
