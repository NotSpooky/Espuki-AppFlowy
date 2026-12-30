# Project structure

The app has one state, in Espuki, and core functions change it. A page shows the state: in a browser of this computer or
in the window of the app, from the same functions. JavaScript only does what needs the browser.

```text
what a person does → event → state.espuki → next state and tasks → app.espuki → disk
                                               ↓
                      page_view.espuki → HTML and steps for the document → ui/editor.js
```

## The types

These types decide what the app can and cannot have. The functions come after them.

| Type | File | What it makes impossible |
| --- | --- | --- |
| `BlockId`, `PageId`, `RowId`, `FieldId`, `ViewId`, `OptionId` | `identifiers.espuki` | A page where a block should be, or a name that is no safe file name |
| `Names` | `identifiers.espuki` | Two devices that make the same name without a connection: each run has random letters of its own |
| `LinkAddress` | `rich_text.espuki` | A link that runs code. Only `https://`, `http://` and `mailto:` are links |
| `RichText` | `rich_text.espuki` | Two different forms of the same text. Equal texts have equal runs, so they can be compared |
| `WrittenBlock` | `blocks.espuki` | Code with styles, or a divider with a text |
| `Document` | `document.espuki` | A block inside itself, in two places, in a heading or in no place |
| `Column` | `columns.espuki` | A cell of another type than its field |
| `Database` | `database.espuki` | A cell in a row that is not there, a view without a row or a field, or no text for the titles |
| `Workspace` | `workspace.espuki` | A page inside itself or in the tree and the trash at once, or a favorite that is not in the tree |

`Document`, `Database` and `Workspace` have constructors, so only their functions can make them. Each one gives the
value after one change, or nothing when the change does not fit. `forests.espuki` has the order of blocks and pages.

## Changes are values

- An `Operation` changes a document, a `DatabaseOperation` a database, and a `WorkspaceChange` the workspace. Each one
  has the stable names of what it changes and what was there before, so an operation has an inverse. Undo, the file of a
  page and the page of the browser use the same operations.
- A `Draft` (`drafts.espuki`) is a change on its way: the document so far and its operations. Every key, menu and shortcut
  is a function from a draft to the next one.
- A server can come later. It would use the same core functions on the same changes. Nothing here has code for it yet.

## Databases

A page is a document or a database. A database has columns, rows and views.

- A **column** (`columns.espuki`) is a field with its cells: `$number` has a format and a map from rows to amounts,
  `$single` has its options and a map from rows to one option. So a cell cannot have another type than its field, and
  reading one column for a filter or a sort does not touch the others.
- A **row** has a name, when it was created and changed, and whether it has a document. That document is a file of its
  own, with the same editor as a page.
- A **view** has a layout (grid, board or calendar), its order of rows, and its settings: the order, width and visibility
  of the fields, filters, sorts, groups, calculations and the days of a calendar. Every view of a database shows the same
  rows.
- `arranging.espuki` gives what a view shows: the rows after its filters and sorts, their groups, and the calculations.
  The editor (`table_editor.espuki`) keeps the result and computes it again after each change. While a person writes in
  a cell it waits until they end, so the row stays in its place.
- The document that a person writes in is in one place of the state: it is the one of the page, or the one of the open
  row. The databases that this document shows are in its part of the state, each one with its own undo and its own file.

`Database` has constructors, as `Document` has. Its operations are values with an inverse, and undo (`history.espuki`),
the file of a page (`kept.espuki`) and the flush are the ones of documents.

| Operation | What it has |
| --- | --- |
| a row added, removed or moved | The row with all of its cells, and its place in each view |
| a cell changed | The cell before and after, and when the row changed before and after |
| a field added or removed | The column with all of its cells, and its place in each view |
| a field changed | Its name, icon and settings before and after. With another type, the whole column before and after |
| a view added, removed, moved or changed | The view, its place before and after, or its settings before and after |

A day (`moments.espuki`) is a day of the calendar and not an instant, so a date stays the same in every time zone. The
times of the app, such as when a row was created, are instants with the offset of the place where they happened.

**A link to a row of another database** is the name of that row. The app reads the other databases when it opens one that links
to them, and `relations.espuki` makes a second database where the links are titles and the rollups numbers or texts. Filters,
sorts, calculations, cards and CSV files read that one, so only rows that exist can show. Nothing ever writes in it.

**The page only has the rows near the ones in sight.** The program makes the rows around the ones in sight, and
`ui/grid.js` says which ones those are. A row is as high as its content, so this file measures the rows of the page, gives
the others the same height on average, and keeps the first row in sight where it was. It also turns the arrows, Enter and
Escape into messages. Everything else of a database is components in Espuki. On a small screen the same rows are cards,
which open the page of the row.

## The document on the page

The browser writes inside a text by itself, so typing does not wait for the program and works with input methods and with
keyboards on a screen. `ui/editor.js` finds what changed and says it. Every other action is a message to `editor.espuki`,
which answers with revisions: steps that change some blocks.

- A person can type while an answer is on its way. Each message has the last revision that the page drew, and `rebased` in
  `editor.espuki` moves its positions over the changes that the page had not seen.
- The page draws the answers when the program has answered everything and nobody composes a letter.
- Only the blocks that changed travel, so a letter costs the same in a document of 10 blocks and in one of 10,000.
- An image, a video or a sound goes to the page in parts through a widget of its own (`ui/media.js`), when it comes near the part of the page
  that the person sees.
- A file can have 2 GB, and nobody has all of it in the memory. The page sends at most four parts more than the program says that
  it has, the program reads each part from its place on the disk, and the browser gets each one at once and puts it on the disk when
  it needs to.
- The databases of a document are parts of the page that the widget of the document holds. `ui/editor.js` puts each one
  inside its block and leaves the keys, the pastes and the selections there to it. The editor says which blocks the page
  shows, and the app reads the databases that it does not have.
- The program keeps the drawn tree of pages while a person only writes (`sessions.espuki`).

## How a page starts

1. A browser asks for the page. The program reads the workspace and answers with all of it, except the text of the open document,
   which `ui/editor.js` draws. This is the event `$visited`. It changes nothing for the page that has the workspace, which can still
   be sending letters, and deletes nothing that its undo needs.
2. The script joins the page, which gets `$started` and takes the workspace. It reads it again when any page had an event in between
   (`Owner` in `sessions.espuki`). Only now the app writes: it deletes the files that nothing needs, saves, and waits for reminders
   (`$left` in `Session`).
3. `$ended` comes some minutes after the last browser went away. The app saves what is left and ends the searching program.

The theme, the colors and the sizes that the person chose are attributes and variables of `html` (`look of _` in
`page_view.espuki`), so the first answer has them. The places that scripts change all the time, such as the one of a menu, are
variables of `.app`, because the program writes the whole attribute `style` of `html`. The window has no first answer: its page
starts empty, and its program sends `$started` itself.

In a browser, `ui/client.js` notices when the program does not answer for some seconds, also when the connection stays open. The page
connects again and gives the program what it does not have yet, each thing once. Meanwhile `html` has the attribute
`data-disconnected`, and the page says so at its lower edge. When it could not go on and nobody knows whether the last change arrived,
`html` has `data-unanswered`, and the page asks the person to look (`words about the connection of _` in `page_view.espuki`, shown by `ui/app.css`). All of this is in `connect`. The window only uses `openPage`, since the program
is in the same process: when the program fails, `ui/main.js` says so and the window stays open, and it can work as long as it needs.

## The search

Reading 1,000 files takes about a second, and Espuki runs one async block at a time, so the app starts itself again as
another program that only searches. It keeps an index of the texts, answers one query after another in lines of JSON, and
reads a file again when the app says that it changed. The names of the pages are in the state, so they show at once. The
program ends when its input closes, also when the app stops all at once. When no file has the words of a query, it goes over
the index again with the words that are close to them.

## Reminders

A reminder is a part of the day in a text or of the date in a cell, so it goes and comes back with them. After a change that
can have changed one, `state.espuki` finds the reminders of that file again and saves the list in `reminders.txt`, which also
says which ones the person read. The app knows all of them from that list without reading the pages, and corrects it whenever a
page opens. Their times are the ones of the clock on the wall. The app waits for the next one, and at least every 30 seconds it
looks at the clock.

## Files on the disk

The folder has `workspace.txt`, `settings.txt`, `reminders.txt`, `lock`, a file in `pages` for each page, a file in `rows` for each
row of a database with a document, and the images and files of the person in `files`. `kept.espuki` has the form of the
pages and rows, and `files.espuki` is the only code that touches the disk.

- `workspaces.txt` has the list of the workspaces and is beside the first one. The app opens one of them at a time and keeps
  the lock of each folder that it opened until it ends. A new workspace gets a folder inside `workspaces`.
- When a workspace had files and they are gone, for example with a disk, the app never starts an empty one there. It opens
  the first one and says why.
- The data can go to another folder. The app copies each file to a new one, reads the copy again and compares it, and
  overwrites nothing. The list names the new folder after the last file, and the old folder stays as it was.
- A file has a line with its version, a line with everything, and a line for each change after that.
- Saving a change adds a line. A whole file is written beside the old one, flushed to the disk, and takes its place in one
  step.
- Each line has a code made from the line and the code before it. A file with a wrong code is not opened and not
  changed. A last line without an end is a save that the app could not finish, so the reader leaves it out.
- After a save that failed, nothing goes to the disk until the next attempt, everything stays in the state, and the person
  sees why. The page stays open until its changes are saved.
- An added line is flushed about a second after the last one, at least every ten seconds while a person goes on writing,
  and before another page opens or the window closes. So a loss of power can take the last second, and a crash of the
  app nothing. The folder is flushed too after a new file takes the place of the old one.
- Only one page has the workspace at a time. It does not go to another one while a save fails in the first one, unless the
  person decides to leave those changes.
- The document of a row gets a file when somebody writes in it, and that file is saved before the database that names it.
  The files of deleted rows go when the database closes, because undo can bring a row back until then.
- An image or a file of the person is a copy with a name that the app makes. Its type comes from its first bytes, and a
  file of another type is only a file to save again. The app never runs or opens one, and an SVG only shows as an image. The
  browser plays a video or a sound, from the memory of the page (`ui/player.js`).
- `files/changed.txt` has the name of every file that a saved line names. The next page that takes the workspace looks whether a
  page, a row or the trash still needs each one, before undo could need it, and deletes the others. When the app cannot
  read something, all of them stay for another time.
- The version of the form is 10. Version 1 only had documents, version 2 no tables, columns, images or looks of blocks,
  version 3 no groups of filters, version 4 only emojis as icons and no fonts, sizes or own colors of texts, version 5 no
  formulas, version 6 no mentions of blocks, icons or covers of rows, views of a database for one block of a document, or
  tabs, version 7 no videos or sounds, version 8 no opacity of own colors or own color themes, and version 9 no pages or videos of other sites in a document. Their files open as they are, and the next save
  writes them in the new form.
- `fonts` has the files of the fonts that came from Google, and `unsplash.txt` the access key of the person for Unsplash, which only
  the person can read. The page never gets the key, no other file has it, and error messages hide it. Both are beside the first
  workspace too, and a copy of a workspace for another folder does not have them.
- `preferences.txt` has what a person prefers, and `language.txt` the texts of their language. They are beside the first
  workspace, because they are for all of them.
- Settings, preferences and lists that the app cannot read get another name in the same folder, and the person sees which
  one.

## backend (Espuki)

| File | What it has |
| --- | --- |
| `browser.espuki` | The app in a browser |
| `serving.espuki` | The server for that: `serve` with the state and the page, and what the page can load from other sites, which is pictures, sounds and videos |
| `window.espuki` | The app in its window: the requests of the page, the title of the window, its dialogs and the messages of the desktop, with the functions of Tauri |
| `app.espuki` | What each event does on the disk, and which page has the workspace |
| `files.espuki` | Reading, saving, adding lines, deleting, and the lock of the folder |
| `places.espuki` | Where the folder of the app is on this computer |
| `sessions.espuki` | What a page shows, with the tree that it drew |
| `state.espuki` | The state, the events, the dialogs, and what has to go to the disk |
| `workspace.espuki` | The pages, the favorites and the trash |
| `covers.espuki` | The covers of pages and rows |
| `document.espuki` | The document and its operations |
| `database.espuki` | A database: its fields, rows and views, and its operations |
| `columns.espuki` | The kinds of field, with their settings and cells |
| `conversions.espuki` | Cells as texts and back, and what a field keeps when its type changes |
| `amounts.espuki`, `moments.espuki` | Numbers with their formats, and days, times and instants |
| `durations.espuki` | The time that something takes, as `90` or `1h 30m` |
| `arranging.espuki` | What a view shows: filters, sorts, groups and calculations |
| `reminder_times.espuki` | When a reminder comes, and a day in a text with its time and its reminder |
| `reminders.espuki` | The reminders of documents and databases, and the list with what the person read |
| `relations.espuki` | Links to the rows of other databases, rollups, and the database with what both show |
| `known_workspaces.espuki` | The workspaces of a person with their folders, and which path can be one |
| `kept_files.espuki` | Where each thing of a workspace is in its folder |
| `moving_data.espuki` | Copies the files of a workspace to another folder, and compares them |
| `trails.espuki` | The tabs, and the places before and after the open one in each of them |
| `searching.espuki` | The index of the texts of the pages, and what a query finds there |
| `close_words.espuki` | Whether a word is nearly the start of another one, for words with a wrong letter |
| `finder.espuki` | The program that reads the files and answers the queries, which is the app itself with other arguments |
| `search_program.espuki` | How the app starts that program, talks with it and ends it |
| `lines.espuki` | Lines of a stream, for two programs that talk with each other |
| `calendars.espuki` | The weeks of a month, the rows of each day, and a row that goes to another day |
| `table_changes.espuki` | How a view, a cell and a field change |
| `table_editor.espuki`, `table_actions.espuki` | The open database: the chosen cell, undo, and what each action does |
| `first_databases.espuki` | The grid, the board and the calendar that a new page starts with |
| `csv.espuki` | Databases as CSV and back, without formulas for a spreadsheet |
| `history.espuki` | Undo and redo, for documents and databases |
| `clock.espuki` | The time now and how far the clocks of this place are from UTC |
| `forests.espuki` | Things in order with others inside them, for documents and workspaces |
| `blocks.espuki` | The kinds of block, what each one has, and which ones can be inside others |
| `block_looks.espuki` | The background, the alignment and the direction of blocks, the icon of a callout and the language of code |
| `regions.espuki` | The parts of a document that writing does not cross: cells and columns |
| `block_tables.espuki` | What a person does with rows, columns and cells |
| `media.espuki` | The names and the types of the images and files of a person |
| `desktop.espuki` | What the app wants from the desktop, a folder or a message, and the programs of the desktop that do it for the app in a browser |
| `deleting_data.espuki` | The files of a workspace that a person deletes: how many there are, and only the ones with a name that the app gave go, never a link |
| `transfers.espuki` | Images and files on their way between the page and the disk, in parts |
| `base64.espuki` | The bytes of those parts as text, faster than the library does it |
| `site_addresses.espuki` | The addresses of sites that the app can ask: only of the internet, never of this computer or a private network, and always with encryption |
| `site_answers.espuki` | A request of HTTP and the bytes of its answer, up to a limit |
| `sites.espuki` | The connection to a site: its name, its encryption, its limits, and the other addresses where it sends the app |
| `site_pages.espuki` | What a page says about itself: a title, a description, a name and the address of an image |
| `site_errands.espuki` | What a person can want from a site, and what comes back |
| `google_fonts.espuki` | The names of the fonts of Google, the address that lists the files of one, and what the list says |
| `photos.espuki`, `photos_view.espuki` | The search of photos of Unsplash with the key of the person, and its dialog |
| `site_panels.espuki` | The panels for the address of a page or a video of another site |
| `rich_text.espuki` | Texts with styles, colors and links |
| `identifiers.espuki` | The names of pages, blocks, rows, fields, views and options |
| `lists.espuki` | The splice, which every change of an order or a text is, and what else lists need |
| `drafts.espuki` | The steps that all the changes of a document share |
| `editing.espuki` | Enter, Backspace, Delete, Tab, typing, selections and styles |
| `shortcuts.espuki` | The Markdown shortcuts |
| `block_actions.espuki` | Turn into, duplicate, move, drop, paste |
| `editor.espuki` | The open document: undo, the revisions for the page, the menu of `/`, the clipboard |
| `editor_commands.espuki` | What the buttons and menus do to the editor |
| `markdown.espuki`, `written_markdown.espuki` | Markdown as blocks, and blocks as Markdown and plain text |
| `markdown_lines.espuki` | The links, code and styles of one line of Markdown |
| `formulas.espuki` | A formula from its text in TeX, or what is wrong in the text and where |
| `formula_parts.espuki` | What a formula is made of, and the table with what each command of TeX makes |
| `formula_view.espuki` | A formula as MathML, as a block or in a line, with the spaces of TeX |
| `formula_panels.espuki` | How the formulas of a document show, the words for their problems, and where a person writes them |
| `archives.espuki` | The pages, tables and links in a ZIP file of Notion |
| `own_pages.espuki` | Documents as pages of HTML, and back |
| `exchange.espuki` | Which form a file has, for what a person exports and imports |
| `finding.espuki` | Find and replace |
| `pasted_pages.espuki` | A pasted page as blocks |
| `sign_menus.espuki` | What the menus of `/`, `@`, `:`, `+` and `[[` offer |
| `page_names.espuki` | The names and the icons that a page, a workspace and a problem of a folder show |
| `languages.espuki` | The languages for blocks of code |
| `code_colors.espuki` | The colors of code: the parts of one line, what it leaves open for the next one, and a guess of the language |
| `code_languages.espuki` | The languages with colors as data: their comments, texts, words, names and numbers |
| `code_sheets.espuki` | The colors of the code that the page shows, which only change from the changed line on |
| `texts.espuki` | What several files ask about letters, and texts without a difference between large and small ones, for searches |
| `kinds.espuki` | The kinds that the menus offer, and how to find them |
| `emojis.espuki` | The emojis for the icons with the words that find them, and the color of the skin of some of them |
| `emoji_names.espuki` | The emojis of Unicode 15.0 with their names (© Unicode, Inc., Unicode License), which `tools/emojis.mjs` writes |
| `icons.espuki` | The icon that a person chooses: an emoji, one of the icon set or an image, and what each press in the picker does |
| `icon_names.espuki` | The names of the icon set, and the words that find each icon |
| `icon_picker.espuki` | The picker of an icon, for pages, spaces, callouts and fields |
| `colors.espuki` | The colors that a person makes |
| `fonts.espuki` | The fonts and the sizes of letters that a person can choose |
| `labels.espuki` | Every text for people, in English |
| `spoken_languages.espuki` | The languages of the app, and the texts of the one that the person chose |
| `named_days.espuki` | Days and months in the language of the person |
| `day_picker.espuki` | The calendar where a person picks days for a cell, a mention or a filter: what a press or a written text does |
| `day_picker_view.espuki` | Draws that calendar with its fields |
| `color_themes.espuki` | Color themes from the files of a person: only colors, which it moves until a person can read the words |
| `preferences.espuki` | What a person prefers: colors, letters, dates and shortcuts, with their limits |
| `settings_view.espuki` | The settings and the shortcuts |
| `json_values.espuki` | The values of the app as JSON and back |
| `kept.espuki` | The form of the files, their codes and their versions |
| `page_view.espuki` | The whole page, the bar, the title, the trash and the notices |
| `cover_view.espuki` | How a cover looks |
| `tree_view.espuki` | The tree of pages |
| `dialogs_view.espuki` | The menu of a page, its icon, where it goes, and the questions |
| `signs.espuki` | The signs of the buttons and menus, which the app draws itself |
| `sheets_view.espuki` | What a menu, a question or a panel is made of, and the buttons of the whole app |
| `editor_view.espuki` | The document, its toolbar and its menus |
| `block_panels.espuki`, `menu_parts.espuki` | The menus of a block and of a cell, and the parts that all the menus share |
| `table_view.espuki` | The page of a database: its views, its buttons, and the layout of the open one |
| `grid_view.espuki`, `board_view.espuki`, `calendar_view.espuki` | The three layouts |
| `cell_view.espuki` | What a cell shows and what writes in it |
| `row_view.espuki` | The page of a row |
| `panels_view.espuki` | The panels of fields, filters, sorts, groups, rows and views |

`app.espuki`, `browser.espuki`, `clock.espuki`, `deleting_data.espuki`, `desktop.espuki`, `files.espuki`, `finder.espuki`,
`moving_data.espuki`, `search_program.espuki`, `serving.espuki`, `site_errands.espuki`, `sites.espuki` and `window.espuki` have shell functions, and
`places.espuki` an input function. The other files of the app only have core functions, which know nothing about
windows, processes or paths.

The file `libraries.espuki` names two libraries of other repositories and the version of each one: `html`, the components of
espuki-html, and `tauri`, the functions of the window from espuki-tauri. `espuki library fetch .` copies them to
`.espuki/libraries`, which is not part of this repository, and an import such as `"html:html.espuki"` uses them.

## ui (the page)

| File | What it has |
| --- | --- |
| `editor.js` | Draws the document, and says what a person typed, selected, pasted or dragged |
| `code.js` | Paints the colors of code over its text, and finds which lines of it a person sees |
| `elements.js` | Makes the elements that the other scripts put in the page: buttons, signs, images and what opens a file |
| `letters.js` | Positions that count characters, as in the program |
| `logo.svg`, `logo-letters.svg` | The logo of the original: its colors, and its letters, which have the color of the text |
| `icons.svg` | The drawings of the icon set, the free set "Core Solid" of Streamline (CC BY 4.0) |
| `icons.js` | Draws the icons that a person chose in the document |
| `clipboard.js` | What goes to the clipboard and what comes from it |
| `grid.js` | The rows in sight, the keys, the clipboard and the edges of the columns of a grid |
| `copy.js` | A button that copies a text |
| `media.js` | The images and files that the page has, and the ones that it sends |
| `player.js` | The player of the browser for a video or a sound |
| `color.js` | A color that a person makes, with its opacity |
| `theme.js` | A button that reads the files of a color theme |
| `viewer.js` | An image over the whole screen, with the others of its gallery |
| `picture.js` | An image of the person, such as a cover |
| `picker.js` | A button that picks a file of the person |
| `edge.js` | The edges that a person drags to change a width, of everything that has one, and the widget for the one of the tree |
| `fonts.js` | The fonts that came from Google, once something of the page uses them |
| `notifier.js` | The messages of the browser for the reminders that come |
| `keys.js` | The shortcuts of the whole app, and the keys of the calendar where a person picks days |
| `undo.js` | The keys that take back and repeat the changes of a database, in all of its views |
| `shortcut.js` | A button of the settings that waits for new keys |
| `preferences.js` | Gives the font of the person to the styles, and brings the texts of their language |
| `translations` | The texts of the other languages, which `tools/translations.mjs` takes from the original |
| `days.js` | The days of a document as the person chose, and the names of months and days that the browser has |
| `direction.js` | The side where a line starts |
| `save_file.js` | A button that gives the person a file of theirs again |
| `files.js` | Reads a file that the person imports, and gives them one |
| `archive.js` | Unpacks a ZIP file, with a limit for everything in it |
| `look.css` | Every value of the look: colors, letters, spaces, corners, shadows and movements, with the file of the original that has each one |
| `app.css` | The page for wide and small screens |
| `table.css` | Grids, boards, the page of a row and the panels |
| `code.css` | The colors of the parts of code, for the light and dark themes |
| `signs.css` | The drawings of the signs, in the color of the text |
| `formulas.css` | How formulas look. Its font is `ui/fonts/STIXTwoMath-Regular.woff2`, STIX Two Math v2.13b171 of https://github.com/stipub/stixfonts, not changed. Its license, the SIL Open Font License 1.1, is `ui/fonts/OFL.txt` |
| `client.js` | The page of the library `html`, a copy for the window, which `tests/docs.mjs` compares with the one of the library |
| `index.html`, `main.js` | The page in the window |
| `favicon.ico` | The icon of the window, for the tab of a browser |
| `espuki.js` | The requests to the program and its events, for the window |

A menu is a dialog beside the element that opened it, with the class `menu`, and a question or something large is one in the
middle. On a screen of less than 720 pixels the tree is a drawer, the dialogs are sheets at the bottom, and the rows of a grid
are cards. With a finger, the toolbar is above the keyboard and also has what other people do with keys: indent,
outdent, undo, redo, the menu of `/` and the menu of the block. A page and a block also move with their menus. Only a
drop inside a quote, a callout or a toggle has no menu: there, cut and paste do the same.

## src-tauri (the window)

`build.rs` links `backend/window.espuki` into the executable of the window, and `main.rs` runs both as one process. The crates
`espuki-tauri-window` and `espuki-tauri-build` do the work. They are in the repository espuki-tauri, which has to be next to this one.

## tests

| File | What it has |
| --- | --- |
| `run.sh` | Runs everything |
| `editing.espuki`, `shortcuts.espuki` | The keys, the shortcuts and the actions on blocks, with the results of the original |
| `blocks.espuki` | Tables, columns and how blocks look, with the results of the original |
| `exports.espuki` | What the app exports and reads again: the results of the original, and many random documents |
| `media.espuki` | What a file is by its first bytes, the names and the parts of files |
| `base64.espuki` | The base64 of the app is the one of the library |
| `deleting_data.espuki` | Which files go with a deleted workspace, and which ones never do |
| `google_fonts.espuki`, `photos.espuki` | What the app asks Google for a font and Unsplash for photos, and what it takes from the answers |
| `site_addresses.espuki`, `site_answers.espuki`, `site_pages.espuki` | Which addresses the app asks, answers in any pieces, and what a page says about itself |
| `sites.mjs` | Previews, videos, fonts and photos of other sites, with a server of this computer in their place, and what the app refuses |
| `failures.mjs` | The report of a failure does not have the access key for Unsplash |
| `mentions.espuki` | Mentions, links to pages, the menus of `@`, `:`, `+` and `[[`, and the pages whose blocks come and go |
| `panels.espuki` | What the panels of a block show of the way it looks now, and of an address that is none |
| `pasting.espuki` | Pasted pages and Markdown |
| `archives.espuki` | The pages, links and types in a ZIP file of Notion |
| `workspace.espuki` | The tree, the favorites and the trash, with the results of the original |
| `moments.espuki`, `amounts.espuki`, `durations.espuki` | The formats of dates, numbers and times of the original |
| `arranging.espuki` | Filters, sorts, groups and calculations, with the grid and the results of the original |
| `conversions.espuki` | Another type for a field, with the results of the original |
| `known_workspaces.espuki` | The list of workspaces, and paths that are no folder |
| `color_themes.espuki` | What the app takes from the files of a theme and what it refuses, and 300 random themes that a person can read |
| `preferences.espuki` | The limits of the preferences, shortcuts with the same keys, and texts in other languages |
| `trails.espuki` | Tabs, and the ways back and forward |
| `searching.espuki` | What the search finds in files, and which files it reads again |
| `close_words.espuki` | Words with wrong letters, with the case of the original |
| `calendars.espuki` | The days of a calendar, with the data of the original, and what a person does there |
| `day_picker.espuki` | What a person does in the calendar where they pick days, and what the cell gets |
| `icons.espuki` | What files and exported pages keep of an icon, the skin of an emoji, and the last icons |
| `formulas.espuki` | Formulas with the spaces of TeX and the elements of MathML Core, what is wrong in a text, the limits, and 3,000 random texts |
| `formulas.espuki` in `tests/proofs` | Proofs for all values: which signs have spaces, and that a color adds no other styles |
| `relations.espuki` | Links, rows that are gone, and what a rollup makes of the linked rows |
| `reminders.espuki` | The choices and the times of the original, and what the app does when a reminder comes |
| `tables.espuki` | What a person does in a grid and a board, and undo, redo and saving after random actions |
| `kept.espuki`, `files.espuki`, `saving.espuki` | Files that are whole, cut or damaged, a full disk, and when lines are flushed |
| `changes.espuki` | Undo, redo and saving after random actions |
| `lists.espuki`, `safety.espuki` in `tests/proofs` | Proofs for all values: a splice has an inverse, names of pages stay in their folder, no link runs code |
| `code_colors.espuki` in `tests/proofs` | A proof for all texts: the parts of a line with colors are the line |
| `csv.espuki` | CSV files, and cells that a spreadsheet would run |
| `code_colors.espuki` | The parts of code in each language, with what the specifications of the languages say, random texts, long lines, and the guess of a language |
| `code_sheets.espuki` | The colors of code after random changes are the ones of the whole code |
| `writing.mjs`, `blocks.mjs`, `mentions.mjs`, `reminders.mjs`, `media.mjs`, `pages.mjs`, `archives.mjs`, `workspace.mjs`, `workspaces.mjs`, `databases.mjs`, `calendar.mjs`, `inner.mjs`, `search.mjs`, `settings.mjs`, `window.mjs` | A person uses the app over its real server or the messages of the window |
| `browser.mjs` | What only a real browser shows: where menus are, what a drag does, and what fits on a phone |
| `random.mjs` | Random writing at full speed, and random presses in databases: the page ends with what the disk has |
| `strangers.mjs` | Random changes in the files of a workspace and in the messages of the page, and random presses in documents: the program never ends |
| `extremes.espuki` | Strange texts through every pair of kinds of field, and strange Markdown, pages and tables |
| `docs.mjs` | Whether the documents name what is there |
| `tests/tools/outline.espuki`, `tests/tools/block_words.espuki`, `tests/tools/page_parts.espuki`, `tests/tools/sheet.espuki` | Documents and databases as texts |
| `tests/tools/table_use.espuki` | A person who uses a database at one moment |
| `tests/tools/page_use.espuki` | A person who writes in a page |
| `tests/tools/presses.mjs` | A person who presses and writes anything in any order, which a seed repeats |
| `tests/tools/reminders.mjs` | A person who writes days, times and reminders |
| `tests/tools/kept_files.mjs` | Changes a file of the app, with right codes for its lines |
| `tests/tools/zip.mjs` | Makes ZIP files, also ones that say something wrong about what they have |
| `tests/tools/cases.espuki`, `tests/tools/chance.espuki` | Lists of cases, and numbers that look random |
| `tests/tools/chromium.mjs` | A real Chromium that a test controls, from espuki-html with the waits of `waiting.mjs` |
| `tests/tools/waiting.mjs` | Waits for what a program or a page does, with a time that is enough for a busy computer |
| `tests/tools/sites.mjs` | A server that stands for all the sites of the internet |
| `tests/tools/covered.mjs` | What a person cannot press in a page, because something else is over it or it is too small |
| `tests/tools/contrast.mjs` | Whether a person can read the texts of a page, from the contrast of each color with what is behind it |
| `tests/tools/app.mjs`, `tests/tools/dom.mjs` | The program, its pages, and a small copy of a browser with a person who writes |

## tools

`tools/large.espuki` makes a large workspace in an empty folder, and `tools/measure.mjs` measures the app with it.
`tools/browser_with_sites.espuki` is the app with the sites of the tests in the place of the internet, `tools/site_client.espuki`
only asks them, and `tools/stand_in_sites.espuki` has the names that lead to their server. `tools/failing_with_key.espuki`
fails while it has the access key for Unsplash. These programs are not in `tests`,
because `espuki test` runs every program there. `tools/signs.mjs` takes the drawings of the signs and the logo from the icons of the original. `tools/icons.mjs` makes the icon set from the file of the
original. `tools/translations.mjs` takes the texts of the other
languages from the original.

## Contracts

These shapes are agreed on by files that no compiler compares. `grep -rn "@contract <name>" backend ui` finds them.
The ones of `ui/client.js` are in espuki-html.

| Name | What it is |
| --- | --- |
| `editor-messages` | The messages between `editor.espuki`, `code_sheets.espuki`, `ui/editor.js` and `ui/code.js`, and how `json_values.espuki` writes them |
| `grid-messages` | The messages between `table_editor.espuki`, `grid_view.espuki` and `ui/grid.js` |
| `media-messages` | The messages between `transfers.espuki` and `ui/media.js`, with the size of the parts and of the largest file, and the types of `media.espuki` |
| `picker-widget` | What `block_panels.espuki` gives to `ui/picker.js` |
| `picture-widget` | What `signs.espuki` gives to `ui/picture.js` |
| `viewer-words` | The words that `signs.espuki` gives to `ui/viewer.js` |
| `color-widget` | What `menu_parts.espuki` gives to `ui/color.js` |
| `system-messages` | The reminders that `page_view.espuki` gives to `ui/notifier.js`, and its answers to `state.espuki` |
| `theme-files` | The messages between `color_themes.espuki` and `ui/theme.js` |
| `player-widget` | What `cell_view.espuki` and `ui/editor.js` give to `ui/player.js` |
| `tree-edge` | What `tree_view.espuki` gives to `ui/edge.js` |
| `app-keys` | What `page_view.espuki` gives to `ui/keys.js` |
| `undo-keys` | What `page_view.espuki` gives to `ui/undo.js` |
| `shortcut-recorder` | What `settings_view.espuki` gives to `ui/shortcut.js` |
| `language-words` | What `page_view.espuki` gives to `ui/preferences.js`, and the texts of a language that it sends back |
| `save-widget` | What `cell_view.espuki` gives to `ui/save_file.js` |
| `database-parts` | The parts with the names of places that `page_view.espuki` gives, for databases and formulas, and `ui/editor.js` puts there |
| `signs` | The signs of `signs.espuki` and `ui/editor.js` that `ui/signs.css` draws |
| `copy-widget` | What `editor_view.espuki` gives to `ui/copy.js` |
| `code-kinds` | The kinds of the parts of code, which `code_languages.espuki` names, `ui/code.js` paints and `ui/code.css` colors |
| `file-parts` | The messages between `state.espuki`, `sheets_view.espuki` and `ui/files.js` |
| `formula-classes` | The classes that `formula_view.espuki` gives to the parts of a formula and `ui/formulas.css` styles |
| `kept-files` | The files on the disk. A change needs a new version of the form, and a reader for the one before |
