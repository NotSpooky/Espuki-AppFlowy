# Coverage

The features of AppFlowy 0.11.4 and their state in this app. The original is at commit `8fcee27d9`.

| State | What it means |
| --- | --- |
| done | It works, and the check in the last column shows it |
| part | A part works. The last column says what is missing |
| not yet | Nothing exists |
| later | It waits for a server in Espuki |

The paths in the column "Original" are short:

- `editor` is `frontend/appflowy_flutter/lib/plugins/document/presentation/editor_plugins`.
- `package` is `lib/src/editor` of the repository `AppFlowy-IO/appflowy-editor` at commit `470c4e7`.
- `lib` is `frontend/appflowy_flutter/lib`, and `rust` is `frontend/rust-lib`.

## Workspace

| Feature | Original | State | Check, or what is missing |
| --- | --- | --- | --- |
| Tree of pages, open and closed | `lib/workspace/presentation/home/menu/view/view_item.dart` | done | `workspace.mjs` |
| Create a page, also inside another one | `rust/flowy-folder/src/manager.rs` | done | `workspace.espuki`, `workspace.mjs`. A document, a grid, a board or a calendar |
| Rename a page in the tree and in its title | `lib/workspace/presentation/widgets/rename_view_popover.dart` | done | `workspace.espuki`, `workspace.mjs` |
| Icon of a page: an emoji | `lib/shared/icon_emoji_picker` | done | `workspace.mjs`, `icons.espuki`. The 1,870 emojis of Unicode 15.0 in their groups with English names, or any other one that the person writes, with skin tones, the last ones and a random one |
| Move a page to another place or page | `move_nested_view` in `rust/flowy-folder/src/manager.rs` | done | `workspace.espuki`, `workspace.mjs`: by dragging, and with the menu |
| Duplicate a page with the ones inside | `duplicate_view` in `rust/flowy-folder/src/manager.rs` | done | `workspace.espuki`, `workspace.mjs`. The copy goes right after the page |
| Favorites | `lib/workspace/presentation/home/menu/sidebar/favorites` | done | `workspace.espuki`, `workspace.mjs`: also their order, by dragging or in a list |
| Trash: restore, delete, restore all, delete all | `lib/plugins/trash` | done | `workspace.espuki`, `workspace.mjs`: with the day and the time when each page went there. The original shows that moment twice, as the one of the last change and as the one of the creation |
| Banner of a page that is in the trash | `lib/plugins/document/presentation/banner.dart` | done | `workspace.mjs` |
| Way to a page above its title | `lib/workspace/presentation/widgets/view_title_bar.dart` | done | `workspace.mjs` |
| Collapse all the pages inside one | `lib/workspace/presentation/home/menu/view/view_action_type.dart` | done | `workspace.mjs` |
| Lock a page | `lib/features/page_access_level`, `lib/workspace/presentation/widgets/more_view_actions` | done | `pages.mjs`, `inner.mjs`, `mentions.mjs`, `workspace.espuki`. The state refuses the changes, and not only the page. A locked page also stays in its place and out of the trash, and goes along with a page around it |
| Spaces | `lib/workspace/presentation/home/menu/sidebar/space` | part | `workspace.espuki`, `workspace.mjs`: add, choose, rename, icon, color, duplicate, collapse and delete, and pages without a space. Who can see one waits for the server |
| Recent pages | `lib/workspace/application/recent` | done | `search.mjs`. The search shows them before the first letter, as the original does on a computer |
| Tabs, back and forward | `lib/workspace/application/tabs` | done | `trails.espuki`, `search.mjs`: pin, close the others, and the order by dragging or with the menu. The tabs come back after a new start, which the original does not do |
| Search over all the pages (Ctrl+P) | `lib/workspace/presentation/command_palette`, `rust/flowy-search` | done | `searching.espuki`, `close_words.espuki`, `search.mjs`: names of pages, words of documents, rows and their documents. When nothing has the words, it forgives a wrong letter in names, as the original does, and also in texts, where the original does not. Pages in the trash are not there, as in the original, and an empty result leads to the trash |
| Icons from the icon set in a color, or an image | `lib/shared/icon_emoji_picker` | done | `icons.espuki`, `workspace.mjs`, `media.mjs`: for pages, spaces and callouts. The words that find an icon are in English, as in the original |
| More than one workspace | `lib/workspace/presentation/home/menu/sidebar/workspace` | done | `known_workspaces.espuki`, `deleting_data.espuki`, `workspaces.mjs`: add, open, rename, an emoji as its icon, take out of the list, and delete with its files. The question says the name, the folder and how many pages and files go, and its usual answer keeps the workspace. The app only deletes files with a name that it gave. Every link and every other file stays, and the app says so. A deletion that stops in the middle goes on at the next start. The app finds its workspaces after somebody moves its folder. When the files of one are gone, the person can open another one or say the new folder |
| Hide the sidebar | `lib/workspace/presentation/home/home_layout.dart` | done | `settings.mjs`: with a button or with `Ctrl+\`, also after a new start |
| Width of the sidebar | `lib/workspace/presentation/widgets/sidebar_resizer.dart` | done | `workspace.mjs`, `browser.mjs`: by dragging or with the arrows, from 268 to 468 pixels |

## Documents: blocks

| Feature | Original | State | Check, or what is missing |
| --- | --- | --- | --- |
| Paragraph | `package/block_component/paragraph_block_component` | done | `editing.espuki`, `writing.mjs` |
| Heading 1 to 6 | `package/block_component/heading_block_component` | done | `shortcuts.espuki`, `writing.mjs`. The menus offer 1 to 3, as in the original |
| Bulleted, numbered and to-do list | `package/block_component/*_list_block_component` | done | `editing.espuki`, `shortcuts.espuki`, `writing.mjs`. The styles draw the numbers and letters of the lists |
| Toggle list and toggle heading | `editor/toggle` | done | `editing.espuki`, `shortcuts.espuki`, `writing.mjs` |
| Quote | `editor/quote` | done | `editing.espuki`, `shortcuts.espuki` |
| Callout with an icon | `editor/callout` | done | `editing.espuki`, `blocks.mjs`, `media.mjs` |
| Divider | `package/block_component/divider_block_component` | done | `shortcuts.espuki`, `random.mjs` |
| Code | `editor/code_block` | done | `editing.espuki`, `blocks.mjs`, `code_colors.espuki`, `code_sheets.espuki`, `browser.mjs`: 66 languages with colors, a guess when the person chooses none, and a button that copies the code |
| Blocks inside blocks | `package/block_component/base_component` | done | `editing.espuki`, `changes.espuki` |
| Color of a block | `editor/actions/option/color_option_action.dart` | done | `blocks.espuki`, `blocks.mjs`: the colors with a name, and own colors with their opacity |
| Alignment and direction of the text | `editor/align_toolbar_item`, `package/block_component/base_component` | done | `blocks.espuki`, `blocks.mjs` |
| Simple table | `editor/simple_table` | done | `blocks.espuki`, `blocks.mjs`: write, move with the keys, add, duplicate, clear, delete and move rows and columns, header row and column, colors, alignment and width. A table can be inside a list, a quote or a toggle, but not inside another table |
| Columns | `editor/columns` | done | `blocks.espuki`, `blocks.mjs`: with the menu, by dragging a block to the side of another one, and with `Put beside the block above` for a finger. Columns only go at the top of the page. `browser.mjs`: their widths with a real mouse, as the ones of a table, an image and a grid |
| Image | `editor/image` | done | `media.espuki`, `media.mjs`: chosen, pasted, dropped or with an address, with its width and alignment. An image of the internet loads when the person asks for it |
| Image over the whole screen | `lib/workspace/presentation/widgets/image_viewer` | done | `media.mjs`, `browser.mjs`: with a button or a double press, larger and smaller, with the other images of a gallery. Also the images of a cell |
| Gallery of photos | `editor/image/multi_image_block_component` | done | `blocks.espuki`, `exports.espuki`, `media.mjs`: several images at once, or with an address, their order, a large one with the others below it or a grid |
| File | `editor/file` | done | `media.espuki`, `media.mjs`, `browser.mjs`. At most 2 GB. A file of 20 MB or more shows how much of it arrived, and a video or a sound of that size waits for a press, because the page needs all of its bytes. A video or a sound plays in the page and in the panel of a cell |
| Math equation | `editor/math_equation` | done | `formulas.espuki`, `exports.espuki`, `blocks.mjs`, `browser.mjs`: written in TeX and drawn as MathML with a font of the app. A formula that is wrong shows what is wrong, in the language of the app |
| Outline (table of contents) | `editor/outline` | done | `blocks.espuki`, `blocks.mjs` |
| Page inside a document | `editor/sub_page` | done | `mentions.espuki`, `mentions.mjs`: the copy of a block copies its page, and a cut moves it |
| Database inside a document | `editor/database` | done | `inner.mjs`, `random.mjs`: a new one, or one of another page in a view that the document gets for it. A document can show several views of the same database |

## Documents: text

| Feature | Original | State | Check, or what is missing |
| --- | --- | --- | --- |
| Bold, italic, underline, strikethrough, code | `package/editor_component/service/shortcuts/command/markdown_commands.dart` | done | `editing.espuki`, `writing.mjs` |
| Color of the text and of its background | `editor/desktop_toolbar/color_picker.dart` | done | `exports.espuki`, `writing.mjs`: the colors with a name, and own colors with their opacity |
| Links | `editor/desktop_toolbar/link` | done | `shortcuts.espuki`, `mentions.espuki`, `mentions.mjs`, `safety.espuki`: to addresses and to pages, with a menu to open, copy, change or remove one |
| Preview of a link, embedded link | `editor/link_preview`, `editor/link_embed` | part | `sites.mjs`, `site_pages.espuki`: a pasted address offers "URL", "Bookmark", "Embed" and "Video", and the menu of the block changes between them, reloads, and writes another address. The program asks the site, once and only then, and keeps the texts and a copy of the image. No mention of a link inside a text |
| Video with an address | `editor/video` | done | `sites.mjs`: the address of a video file, which loads when the person plays it. A video of YouTube shows its title and its image, and opens there |
| Font and size of a text | `editor/font` | done | `exports.espuki`, `writing.mjs`, `sites.mjs`: a font of the device, or one of Google that the app has. The original has no size for a part of a text |
| Mention of a page, a block or a date | `editor/mention`, `lib/plugins/inline_actions` | done | `mentions.espuki`, `mentions.mjs`, `reminders.mjs`. A day can have a time and a reminder. `[[` and `+` only offer pages. A `+` does it at the start of a word and not before a number, while in the original it does it everywhere. "Copy link to block" copies an address, whose paste names the block, also in the document of a row |
| Math equation in a text | `editor/inline_math_equation` | done | `editing.espuki`, `mentions.mjs`, `browser.mjs`: from the selected letters and back, with a button and Ctrl+Shift+E |
| Emoji with `:` | `lib/plugins/emoji` | done | `mentions.mjs`. The emojis of the icons |

## Documents: writing

| Feature | Original | State | Check, or what is missing |
| --- | --- | --- | --- |
| Enter, Shift+Enter | `package/editor_component/service/shortcuts/character/insert_newline.dart` | done | `editing.espuki`, `writing.mjs` |
| Backspace and Delete | `package/editor_component/service/shortcuts/command/backspace_command.dart` | done | `editing.espuki`, `writing.mjs` |
| Tab and Shift+Tab | `package/block_component/base_component/indent_command.dart` | done | `editing.espuki` |
| Markdown shortcuts for blocks | `editor/shortcuts/character_shortcuts.dart` | done | `shortcuts.espuki`, `writing.mjs` |
| Markdown shortcuts inside a text | `package/editor_component/service/shortcuts/character/markdown_syntax_character_shortcut_events.dart` | done | `shortcuts.espuki`, `writing.mjs` |
| Slash menu | `editor/slash_menu` | done | `writing.mjs`, `mentions.mjs`, `inner.mjs`. It has the kinds of block that exist here |
| Toolbar of a selection | `editor/desktop_toolbar` | done | `writing.mjs`, `blocks.mjs` |
| Turn a block into another kind | `turnIntoBlock` in `editor/actions/block_action_option_cubit.dart` | done | `editing.espuki`, `writing.mjs` |
| Copy, cut and paste blocks | `editor/copy_and_paste` | done | `editing.espuki`, `writing.mjs` |
| Paste from other programs: HTML, Markdown, text, images | `editor/copy_and_paste/paste_from_html.dart` | done | `pasting.espuki`, `writing.mjs`, `media.mjs` |
| Move, duplicate and delete a block, add one below | `editor/actions` | done | `editing.espuki`, `writing.mjs` |
| Undo and redo | `package/../history/undo_manager.dart` | done | `changes.espuki`, `writing.mjs` |
| Title of the page above the document | `editor/header/cover_title.dart` | done | `writing.mjs` |
| Find and replace | `editor/find_and_replace` | done | `pages.mjs`: with or without the same capital letters, one by one or all at once |
| Cover of a page | `editor/header/document_cover_widget.dart` | done | `pages.mjs`, `sites.mjs`: a color, a gradient, an image of the person or a photo of Unsplash |
| Photos of Unsplash | `editor/image/unsplash_image_widget.dart` | done | `photos.espuki`, `sites.mjs`: 18 photos with some words, or any ones, for a cover, a document or a gallery, with the name of who made each one. They need an access key of the person. The app never uses the ones of the original. Only a server of the tests stood for Unsplash |
| Menu of the right click | `editor/context_menu`, `lib/plugins/database/tab_bar` | done | `blocks.mjs`, `databases.mjs`: pages, rows, cards, fields, views and blocks without a text. A text keeps the menu of the browser, which cuts, copies, pastes and corrects the spelling |
| Shortcuts that a person can change | `lib/workspace/presentation/settings/pages/settings_shortcuts_view.dart` | done | `preferences.espuki`, `settings.mjs`: 31 shortcuts, with a warning when two have the same keys. `Ctrl+Shift+L` changes the theme, and in the original it also aligns a text to the left, which has `Ctrl+Alt+Shift+L` here. The keys that move the caret, delete a word or copy are the ones of the browser. A browser keeps `Ctrl+W` for its own tabs, and the window gives it to the app |

## Files

| Feature | Original | State | Check, or what is missing |
| --- | --- | --- | --- |
| Save each change, open again | `rust/flowy-document/src/manager.rs` | done | `kept.espuki`, `files.espuki`, `workspace.mjs`, `random.mjs` |
| Import Markdown, text and HTML | `rust/flowy-folder/src/share/import.rs` | done | `exports.espuki`, `pasting.espuki`, `pages.mjs`. CSV is under "Databases" |
| Import of Notion (ZIP) | `rust/flowy-folder/src/share/import.rs`, `collab-importer` | done | `archives.espuki` and `archives.mjs`, with the trees, names and types of the original's tests. See "Data from other programs" |
| Export Markdown, HTML, text | `rust/flowy-document/src/parser`, `lib/workspace/application/export` | done | `exports.espuki`, `pages.mjs`. "What an export loses" has the rest. Nobody has tried the download in the window |
| Open the data of the original | `rust/flowy-user/src/migrations` | not yet | The app imports what the original exports. "Data from other programs" has the work that a reader needs. It is not decided yet whether to write it |

## Databases

| Feature | Original | State | Check, or what is missing |
| --- | --- | --- | --- |
| Grid: write in the cells, with keys and with the clipboard | `lib/plugins/database/grid` | done | `tables.espuki`, `databases.mjs`. A copy is of one cell, as in the original |
| Rows: add, insert above and below, duplicate, move, delete | `lib/plugins/database/grid/presentation/widgets/row/action.dart`, `rust/flowy-database2/src/services/database` | done | `tables.espuki`, `databases.mjs` |
| Fields: add, insert left and right, rename, duplicate, move, hide, resize, clear, delete | `lib/plugins/database/widgets/field` | done | `tables.espuki`, `databases.mjs` |
| Wrap the text of a column, compact mode | `lib/plugins/database/widgets/field`, `widgets/setting/database_layout_selector.dart` | done | `databases.mjs`. A row is as high as its content. Compact mode is of a view, and the original keeps it for all the views of a page |
| Icons of fields | `lib/plugins/database/widgets/field/field_editor.dart` | done | `databases.mjs` |
| Text, number with 36 formats, checkbox, URL | `rust/flowy-database2/src/services/field/type_options` | done | `amounts.espuki`, `conversions.espuki`, `databases.mjs` |
| Date and time, with an end | `rust/flowy-database2/src/services/field/type_options/date_type_option` | done | `moments.espuki`, `tables.espuki`, `day_picker.espuki`, `calendar.mjs`, `browser.mjs`. Six formats and the clock of 12 or 24 hours. The calendar where a person picks a day or a range is also the one of the mentions and the filters. A phone has no wheel for the time: a person writes it, and `1805` is enough |
| Select and multiselect: options with colors, in an order | `rust/flowy-database2/src/services/field/type_options/selection_type_option` | done | `conversions.espuki`, `tables.espuki`, `databases.mjs` |
| Checklist | `rust/flowy-database2/src/services/field/type_options/checklist_type_option` | done | `arranging.espuki`, `tables.espuki`, `databases.mjs`: also the order of its items, and only the open ones |
| Created and modified times | `rust/flowy-database2/src/services/field/type_options/timestamp_type_option` | done | `moments.espuki`, `tables.espuki` |
| Another type for a field, which turns its cells | `rust/flowy-database2/tests/database/field_test` | done | `conversions.espuki`. The cells that do not fit come back with their type |
| Files and images in a cell | `rust/flowy-database2/src/services/field/type_options/media_type_option` | done | `arranging.espuki`, `conversions.espuki`, `media.mjs` |
| The time that something takes | `rust/flowy-database2/src/services/field/type_options/time_type_option` | done | `durations.espuki`, `arranging.espuki`, `databases.mjs`: written as `90` or `1h 30m`. The original has it in its code and does not offer it |
| Relation: links to the rows of another database | `rust/flowy-database2/src/services/field/type_options/relation_type_option`, `lib/plugins/database/widgets/cell_editor/relation_cell_editor.dart` | done | `relations.espuki`, `tables.espuki`, `databases.mjs`, `inner.mjs`. Links go one way, as in the code of the original. Its filters and sorts do nothing for a relation, and here they use the titles of the rows |
| Rollup: what the linked rows have, or a calculation of it | Only in `CHANGELOG.md` | done | `relations.espuki`, `databases.mjs`. It gathers any property but another relation or rollup |
| Filters, with all or any of them | `rust/flowy-database2/src/services/filter` | done | `arranging.espuki`, `databases.mjs`: also groups of filters inside others, up to three deep. The original has the groups in its code, and its app shows one list |
| Sorts by several fields | `rust/flowy-database2/src/services/sort` | done | `arranging.espuki`, `tables.espuki`, `databases.mjs`: also their order |
| Calculations below a column | `rust/flowy-database2/src/services/calculations` | done | `arranging.espuki`, `databases.mjs` |
| Several views of one database | `lib/plugins/database/tab_bar` | done | `tables.espuki`, `databases.mjs`. Grids, boards and calendars, and their order. The page opens at the first one, and the others are below it in the tree of pages, as in the original. The menu of a view, on its tab or in the tree, names, moves or deletes it |
| Board: groups by options, checkbox, address and date | `rust/flowy-database2/src/services/group` | done | `arranging.espuki`, `tables.espuki`, `databases.mjs` |
| Cards: add, move, duplicate, delete, more when there are many | `lib/plugins/database/board` | done | `tables.espuki`, `databases.mjs`. A new card opens its page, where the person writes its title. `browser.mjs`: a box on a card of a board or a calendar changes with a press, with the mouse, the keys or a finger, and the rest of the card opens the row. The card moves from its box too. It shows where it goes while a person drags it, over the whole height of a column. The field that groups the board is not on its cards, as in the original |
| Groups: add, rename, move, hide, show and delete with the cards | `lib/plugins/database/board/presentation/widgets/board_column_header.dart` | done | `tables.espuki`, `databases.mjs`, `browser.mjs`. A drag by the title moves a group and scrolls the board at its edge, and the menu moves it too. A press on the title of an option changes its name. Undo brings a group and its cards back at once |
| Calendar: months, a new row on a day, dragging to another day, rows without a date, first day of the week | `lib/plugins/database/calendar` | done | `calendars.espuki`, `calendar.mjs`. Only months, as in the original. A press on a row opens its page and not a small window |
| Page of a row: its fields and a document | `lib/plugins/database/widgets/row/row_detail.dart` | done | `databases.mjs`, `tables.espuki`: with an icon and a cover, in a window over the grid or in the whole page. A row of a database inside a document opens over the page of its database |
| Import a CSV file as a new page | `rust/flowy-database2/src/services/share/csv/import.rs` | done | `csv.espuki`, `databases.mjs`. At most 20 MB and 1,000 fields |
| Export a view as CSV | `rust/flowy-database2/src/services/share/csv/export.rs` | part | `csv.espuki`, `databases.mjs`. Nobody has tried the download in the window |

## Appearance and settings

| Feature | Original | State | Check, or what is missing |
| --- | --- | --- | --- |
| Light and dark themes, or the one of the system | `lib/workspace/application/settings/appearance` | done | `settings.mjs` checks that the choice stays, and `browser.mjs` that a person can read the words in each theme, light and dark |
| Other color themes, own themes | `packages/flowy_infra/lib/colorscheme`, `lib/workspace/presentation/settings/widgets/theme_upload` | done | `settings.mjs`, `color_themes.espuki`, `browser.mjs`: the three of the original, with darker words where its yellow and violet are hard to read, and own ones from the two files of a theme of the original. The app takes ten colors from the files, refuses anything else in their place, and moves them until a person can read every word |
| Language of the app | `frontend/resources/translations` | part | `preferences.espuki`, `settings.mjs`: 34 languages, also from right to left. "Languages" has how much of the texts each one has |
| Font, size, width and direction of the documents, colors of the cursor and of the selection | `lib/plugins/document/presentation/editor_style.dart` | part | `preferences.espuki`, `settings.mjs`. The fonts of the device, and any one of Google (`google_fonts.espuki`, `sites.mjs`): a list has 140 names, and a person can write another one. The app gets the files once, when the person chooses the font, and keeps them. Only a server of the tests stood for Google. The height of the lines is only for phones in the original |
| Formats of dates and times, first day of the week | `lib/workspace/application/settings/date_time` | part | `preferences.espuki`, `settings.mjs`: for the days in a text, the calendar where a person picks days and new calendars. A field of a database has its own format |
| Folder of the data | `lib/workspace/presentation/settings/widgets/files` | done | `workspaces.mjs`, `window.mjs`: move the data, or open a folder with a workspace. The person writes the path of the folder or chooses it in a dialog: the one of Tauri in the window, and the one of `kdialog`, `zenity` or a Mac for the app in a browser. Nobody has tried it on a Mac |
| Reminders and notifications | `lib/user/application/reminder`, `lib/workspace/presentation/notifications` | part | `reminders.espuki`, `reminders.mjs`, `window.mjs`. The choices, the inbox, the unread and the archived ones. They come while the app runs, and the ones that came before show at the next start. While the person does something else, they are messages of the system too: of the browser, when the person allowed it, or of the desktop, which Tauri shows for the window, and `notify-send` or a Mac for the app in a browser. A press on a message of the browser opens the page, and one of the desktop only says it. `@remind` gives a reminder at 9:00 of its day, and the original one a day after this moment. |

## Mobile

The original has its own pages for phones in `lib/mobile/presentation`. This app has one page for all sizes. Building for
phones is not part of this repository yet. The search still starts the app again as another program, which phones do not allow.

| Feature | Original in `lib/mobile/presentation` | State | Check, or what is missing |
| --- | --- | --- | --- |
| Tree of pages for a small screen | `home`, `page_item` | part | A drawer. No check looks at the styles |
| Actions of a page in a sheet at the bottom | `bottom_sheet/bottom_sheet_view_item.dart` | part | `workspace.mjs` uses the actions. No check looks at the styles |
| Toolbar above the keyboard | `editor/mobile_toolbar_v3` of the plugins | part | `writing.mjs` uses the buttons, and `browser.mjs` looks at their place. Nobody has tried a real phone |
| Actions of a block without a pointer | `bottom_sheet/bottom_sheet_block_action_widget.dart` | done | `writing.mjs` |
| Slash menu for a finger | `selection_menu` | part | `writing.mjs` uses it with a keyboard on a screen that sends no keys. Nobody has tried a real phone |
| Bar at the bottom: home, search, new page, notifications | `mobile_bottom_navigation_bar.dart` | not yet | |
| Home with recent pages, favorites and spaces in tabs | `home/tab`, `home/recent_folder` | not yet | |
| Slide a page to see its actions | `page_item/mobile_slide_action_button.dart` | not yet | |
| Style of a page: cover, icon, font, spacing | `editor/page_style` of the plugins | not yet | |
| Search | `search` | part | `search.mjs`. No check looks at the styles |
| Databases on a small screen: sheets for fields, cells and rows | `database` | part | `databases.mjs` uses the page of a row and the button for a new one with a keyboard on a screen, and `browser.mjs` looks at the cards and ticks a box on one with a finger. Nobody has tried a real phone |
| Settings: appearance, language, font | `setting` | part | `settings.mjs`. No check looks at the styles |
| Notifications | `notifications` | later | They need the server for what happens on other devices |

## What a real browser showed

Until 25 December 2026 all the checks of the page used a simulated one, without a layout. Chromium 156 showed these errors, which
are corrected now. `tests/browser.mjs` checks most of them again when there is a browser.

| What was wrong | Why no check found it |
| --- | --- |
| Nobody could drag a block by its button, because the page cancelled the press before the drag | The simulated page started the drag by itself |
| A press below the last block did nothing | It has no sizes |
| The text after `**bold**` stayed bold | The expected result was wrong: the original ends the style with the signs |
| The menus of `/`, `@` and `:` were far below the caret, and the toolbar showed without a selection | The styles asked for a mouse in a way that some browsers do not answer |
| Every menu was in the middle of the window over a dark page | It has no layout |
| A table had two scroll bars, and its empty cells said "Type '/' to insert a block" | It has no layout |
| Escape did not close the menu of a block, and the buttons went away from the block of the menu | No test asked for it |
| A list of five kinds of page had a scroll bar | It has no layout |
| The menus of `/` and of the search did not follow the arrows when they were longer than their space | It has no layout |
| The panel of a gallery was far from it, with its images as large as the panel | It has no layout |
| The signs of the buttons were letters and emojis of each computer. The app draws them now (`ui/signs.css`) | It draws nothing |
| Cards on a phone had only the borders of their sides, and a box without the name of its field | It has no layout |
| A grid with a chosen cell had a blue line around its whole area, in pieces | It has no layout |
| On a phone, a press on the box or on the link of a card opened the row | It has no layout |
| On a phone, the button for a new row of a board in a document had about one letter in each line | It has no layout |
| A card that a person let go at the moment in which its place showed went back | The tests waited between the two |
| After a new database without a name, the title of the next one did not have the focus | The tests give each page a name |
| A card that a person let go far below the title of an empty column went back, because the column was only as high as its cards | It has no layout |
| On a phone, the mark of a day with rows was a list drawn over the number of the day. It is a dot below it, as in the original | It draws nothing |
| The edge of the sidebar had no height after the new look, so nobody could drag it | It has no layout |
| With three columns on a page, a drag of one edge changed the width of all of them | No test dragged the edge of a column of a page |
| A page that went inside a closed one seemed to disappear. The other one opens now | The test opened it before it looked |
| The emoji 🙂 showed as the sign of "Change icon", and so did the icon 📌 of a page | The tests read a sign and an emoji as the same letter |
| On a phone, "No Date" of a calendar was cut and the name of the month took two lines | It has no layout |

A finger can drag pages, rows and cards after a long press, in the browsers that do it themselves: Safari on an iPhone, and
Chrome on Android. The original does the same with a long press. For the others there are the menus. A block has no button to
drag on a phone, as in the original, and its menu moves it.

## What the app needs from a browser

The window uses the browser of the system: WebKit on Linux and Mac, and Chromium on Windows. The versions here are the ones
of the compatibility data of MDN on 25 December 2026. Nobody has tried the app in WebKit or in Firefox, only in Chromium 156.

**It needs Safari 17.5, Chrome 123 or Firefox 120**, because every color comes from `light-dark()`. The rest of what it cannot
do without is older. These parts have another way in an older browser:

| Part | Since Safari | Without it |
| --- | --- | --- |
| A number that is too long for its cell shows its start (`safe`) | 17.6 | It shows its end |
| The space for a scroll bar stays free (`scrollbar-gutter`) | 18.2 | The page moves a little when the bar comes |
| Fields that grow with their text (`field-sizing`) | 26.2 | They have one size, and the text moves inside |
| Menus beside what opened them (anchor positions) | 27 | They open in the middle of the window |
| A press beside a menu closes it (`closedby`) | 27.3 | Escape and the button to close it do |

A video or a sound only plays when the browser knows its form. WebKit on Linux needs the plugins of GStreamer for it. Without
them, the page says that the device cannot play the file, and the person can still save it.

Firefox shows the colors of code and the places that a search found since 140. An older one shows the text without them.

`tests/archives.mjs` runs without the shorter way to read a stream, which WebKit only has since 27.

## Data from other programs

A ZIP file of Notion, or any other one with Markdown and CSV files, becomes pages with their tables, rows, images and links.
The original exports each page as Markdown, in a ZIP file when it has images, and each database as CSV, so a person can move
these one by one. It only offers its data of a whole workspace in builds for its developers.

What the app does in another way than the original:

- It keeps the pages in the folder of a table that belong to no row, which are the templates of Notion. The original leaves
  them out and does not say so.
- It reads the callouts of Notion. In the original they are text with `<aside>` around it.
- A folder without any page inside does not come over. The original makes empty pages of them.
- It says which files it left out: damaged ones, ones with a password, texts of more than 20 MB and other files of more than 2 GB.

A file cannot write anywhere, because its paths are only names: the app gives each page and image a name of its own. The
page unpacks each file up to the size that it says and up to the limit for its kind. A whole import, with the ZIP files inside it, has at
most 20,000 files, 4 GiB and 100 million letters, and one with more stops with a message. An import takes about 5 ms for
each page, since the disk confirms every one.

**The data of the original itself.** A workspace of the original is a RocksDB database whose values are updates of `yrs`, the
library for shared documents. A reader in Espuki is about 2,200 to 2,700 lines and its tests:

| Part | Lines |
| --- | --- |
| The log of RocksDB (`.log`) with its checks | 150 |
| The list of its files (`MANIFEST`) | 120 |
| The files with sorted keys (`.sst`): index, blocks and shared starts of keys | 200 |
| Zstandard, which newer versions use for the blocks | 450 |
| The keys of the original: users, workspaces, documents and their updates | 80 |
| `yrs`: reading the updates and putting them together as the library does | 400 |
| The tree of pages, the documents and the databases as the ones of this app | 600 |
| Reading a folder or a ZIP file in the program instead of in the page | 200 to 700 |

The largest risk is `yrs`: an update that arrives in another order must give the same document, and only the library itself
could tell whether it does. A program of the original that exports a whole workspace would be much less work, and safer. Whether to
write the reader is an open question.

## Languages

The app has 711 texts. `tools/translations.mjs` takes the ones that the original has with the same words in English, and
the others stay in English. The names of the days and months come from the browser. The names of the kinds of amounts, the
words that find a block in the menu of `/`, and the first page are only in English, as the dates in the cells of a
database are in the original. `ga-IE` has fewer than ten of these texts, so the app does not offer it, and neither does the
original.

| Language | Texts | Part of our texts |
| --- | --- | --- |
| 繁體中文 (`zh-TW`) | 458 | 64 % |
| العربية (`ar-SA`) | 455 | 64 % |
| русский (`ru-RU`) | 455 | 64 % |
| English (GB) (`en-GB`) | 451 | 63 % |
| 한국어 (`ko-KR`) | 448 | 63 % |
| Français (FR) (`fr-FR`) | 439 | 62 % |
| 日本語 (`ja-JP`) | 437 | 61 % |
| Türkçe (`tr-TR`) | 436 | 61 % |
| ไทย (`th-TH`) | 434 | 61 % |
| Tiếng Việt (`vi-VN`) | 414 | 58 % |
| українська (`uk-UA`) | 409 | 58 % |
| Deutsch (`de-DE`) | 407 | 57 % |
| मराठी (`mr-IN`) | 394 | 55 % |
| עברית (`he`) | 386 | 54 % |
| 简体中文 (`zh-CN`) | 378 | 53 % |
| Español (`es-VE`) | 345 | 49 % |
| Italiano (`it-IT`) | 335 | 47 % |
| Français (CA) (`fr-CA`) | 310 | 44 % |
| Português (`pt-BR`) | 307 | 43 % |
| Čeština (`cs-CZ`) | 295 | 41 % |
| Polski (`pl-PL`) | 281 | 40 % |
| Bahasa Indonesia (`id-ID`) | 253 | 36 % |
| کوردی سۆرانی (`ckb-KU`) | 241 | 34 % |
| አማርኛ (`am-ET`) | 234 | 33 % |
| Português (PT) (`pt-PT`) | 229 | 32 % |
| हिन्दी (`hin`) | 209 | 29 % |
| Català (`ca-ES`) | 206 | 29 % |
| اردو (`ur`) | 206 | 29 % |
| فارسی (`fa`) | 196 | 28 % |
| Euskera (`eu-ES`) | 169 | 24 % |
| Svenska (`sv-SE`) | 167 | 23 % |
| Magyar (`hu-HU`) | 166 | 23 % |
| Ελληνικά (`el-GR`) | 110 | 15 % |

## What is different on purpose

| Here | In the original |
| --- | --- |
| Deleting a selection keeps the blocks inside the last ones that it does not touch | They go away with the block around them |
| Delete at the end of the last block inside another one joins the next block of the page | Nothing happens |
| Enter in an empty item inside a quote, a callout or a toggle makes it a paragraph | Nothing happens |
| Enter in a callout that has blocks inside writes before them | Nothing happens |
| Nothing joins a text to one that a closed toggle hides | The text goes to a place that nobody sees |
| Undo after a shortcut at the start of a block gives back the signs with their space | It gives back the signs without it |
| A link in Markdown with an address that is not safe stays as text | It becomes a link |
| On a small screen the rows of a grid are cards that open the page of the row | They are rows that move sideways |
| A text that a spreadsheet would run as a formula leaves the app with a `'` before it. A spreadsheet can show the sign, and this app takes it away when it reads the file | It leaves as it is |
| Undo and redo work for every change of a database, with the same keys in a grid, a board and a calendar | Databases have no undo |
| A link to a deleted row shows nowhere, comes back when somebody undoes the deletion, and goes with the next change of the cell | The cell keeps the link |
| A CSV file has the titles of the linked rows | It has their identifiers |
| A video or a sound of the person plays in the page, when its first bytes say that it is one | It is a file that opens in another program |
| An image of the internet shows its address and a button, and loads when the person presses it, because its server learns who opened the page | It loads at once |
| A photo of Unsplash is a copy in the workspace, so a page that opens asks nobody. The rules of Unsplash for apps that many people use want its own address in the page | The address of the photo, which every page that opens asks |
| The preview of a link comes once, after the person asks for it, and stays in the workspace. Each request says what the site learns, only goes to addresses of the internet, and needs the encryption of Espuki. One switch in the settings turns off everything of other sites | Every page that opens asks the site of each link again, and another service for its icon |
| In a calendar, a row with an end can go to another day, and its end moves as many days | Nothing happens |
| An amount in shekels has the sign `₪`, and one in dollars of Hong Kong `HK$` | `Kč`, the sign of the Czech koruna, and `HZ$` |

## How it looks

`ui/look.css` has every color, size, space, corner, shadow and movement, with the file of the original that each one comes from. These
are different on purpose. The contrast is the one of the guidelines of the web (WCAG 2.2), which ask for 4.5 to 1 for words, and
`tests/browser.mjs` checks it in the four themes, light and dark. It also checks that
nothing moves for a person whose system asks for less movement, that each sheet on a phone goes from one edge to the other, and that
nothing is over what a person presses.

| Here | In the original |
| --- | --- |
| The place where the pointer takes an edge that changes a width is 10 pixels wide, and the arrows move the edge too. The line in it has 2 pixels everywhere | It has from 3 to 6 pixels, and the line of a table and of a grid is a little wider |
| The narrowest image has a tenth of the page, and the narrowest column of a grid 60 pixels, because the files have no smaller ones | They have 30 and 50 pixels |
| The letters on the main color are dark, as on the button of a question | They are white in the light theme, with a contrast of 2.2 |
| Hints and other quiet words are darker in the light theme and lighter in the dark one | Their contrast is 3.9 and 2.7 |
| A link has a darker or lighter blue | It has the main color, with a contrast of 2.2 on white |
| The letters of code in a line are a darker red | Their contrast is 3.6 |
| The colors that a person gives to letters are darker in the light theme and lighter in the dark one. Six of the backgrounds are weaker in the dark theme | Some of them are hard to read together |
| The letter of a workspace without an icon is darker in six of the eight pairs of colors | Its contrast goes down to 2.2 |
| The dialog for a new space does not ask who can see it, because there is only one person without a server | It asks |
| The search has no preview of a page | It shows one beside the list in a wide window |
| The page of a database can have a cover, from the menu of the page | It has none |
| The button that deletes something is a darker red | Its letters have a contrast of 3.9 |
| The bars that scroll always show | They show while something scrolls |
| On a phone and with a finger, the buttons that need a pointer always show, and are at least 44 pixels high | A phone has other pages, with their actions in menus |
| The sidebar has the trash at its end | It also has a button for the templates of the website of AppFlowy |

## What an export loses

`exports.espuki` writes and reads 60 random documents and one with every kind of block in both forms.

- **HTML** gives the same document again. Other programs see the letters of a formula. Only the bytes of images and files are not in it: it has their names in the
  folder of the workspace, so the same workspace shows them again.
- **Markdown** has no place for colors, fonts and sizes, alignment, direction, the width of an image or of a column, empty paragraphs,
  header rows and columns, the images of a gallery together, or the depth of an outline. A toggle becomes an item of a list, a toggle heading a heading, and columns the blocks one below the other. The blocks of
  a cell become one paragraph with `<br>` between them. Spaces at the end of a line and next to bold or italic letters
  lose their style or go away. A quote with only an emoji and other blocks inside comes back as a callout.
  An icon of the set or an image of a callout becomes 📌, since other programs do not have it. A page of HTML keeps the icon of
  the set for this app.
- **Text** only has the letters.

## What needs a package or another site

These parts are left out. Each one needs something that this repository does not use now.

| Feature | Original | What it would need |
| --- | --- | --- |

## Later, with a server in Espuki

Nothing of this has code here. Changes are already values with identifiers that are unique between devices, and core
functions apply them, so a server can use the same functions.

| Feature | Original | What it needs |
| --- | --- | --- |
| Sync between devices | `rust/flowy-server`, `rust/collab-integrate` | The server, and rules for two changes of the same text |
| Accounts and signing in | `rust/flowy-user`, `lib/user` | The server, and the ways to sign in |
| Several people in one document | `lib/plugins/document/presentation/document_collaborators.dart` | Sync, and who is there now |
| Members, guests and shared pages | `lib/features/share_tab`, `lib/workspace/presentation/settings/widgets/members` | Accounts and permissions |
| Publish a page to the web, templates, comments | `lib/plugins/shared/share` | The server and public addresses |
| Plans and billing | `lib/workspace/presentation/settings/pages/settings_billing_view.dart` | An open decision about payments |

## Left out on purpose

AI: chat, writer, search with answers, prompts, transcripts, meeting notes, summary and translation fields
(`lib/ai`, `lib/plugins/ai_chat`, `editor/ai`, `rust/flowy-ai`).

## In the changelog, but not in the code of the original

`CHANGELOG.md` also lists features whose code is not in the repository, so there is nothing to compare with: the views
Feed, Gallery, List and Chart, groups in a grid, relations that go both ways, the fields for persons, the blocks for PDF, audio and Google
Drive, export as PDF, Mermaid diagrams, and widgets for phones.
