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
| Create a page, also inside another one | `rust/flowy-folder/src/manager.rs` | done | `workspace.espuki`, `workspace.mjs`. A document, a grid or a board |
| Rename a page in the tree and in its title | `lib/workspace/presentation/widgets/rename_view_popover.dart` | done | `workspace.espuki`, `workspace.mjs` |
| Icon of a page: an emoji | `lib/shared/icon_emoji_picker` | part | `workspace.mjs`. 201 emojis with English words, or any other one that the person writes. No skin tones and no recent ones |
| Move a page to another place or page | `move_nested_view` in `rust/flowy-folder/src/manager.rs` | done | `workspace.espuki`, `workspace.mjs`: by dragging, and with the menu |
| Duplicate a page with the ones inside | `duplicate_view` in `rust/flowy-folder/src/manager.rs` | done | `workspace.espuki`, `workspace.mjs`. The copy goes right after the page |
| Favorites | `lib/workspace/presentation/home/menu/sidebar/favorites` | part | `workspace.espuki`, `workspace.mjs`. A person cannot change their order |
| Trash: restore, delete, restore all, delete all | `lib/plugins/trash` | part | `workspace.espuki`, `workspace.mjs`. No dates in the list |
| Banner of a page that is in the trash | `lib/plugins/document/presentation/banner.dart` | done | `workspace.mjs` |
| Way to a page above its title | `lib/workspace/presentation/widgets/view_title_bar.dart` | done | `workspace.mjs` |
| Collapse all the pages inside one | `lib/workspace/presentation/home/menu/view/view_action_type.dart` | done | `workspace.mjs` |
| Lock a page | `lib/plugins/shared/share` | not yet | |
| Spaces, public and private | `lib/workspace/presentation/home/menu/sidebar/space` | not yet | |
| Recent pages | `lib/workspace/application/recent` | not yet | |
| Tabs, back and forward | `lib/workspace/application/tabs` | not yet | |
| Search over all the pages (Ctrl+P) | `lib/workspace/presentation/command_palette` | not yet | |
| Icons from the icon set or an image | `lib/shared/icon_emoji_picker` | not yet | |
| More than one workspace | `lib/workspace/presentation/home/menu/sidebar/workspace` | not yet | |
| Width of the sidebar | `lib/workspace/presentation/widgets/sidebar_resizer.dart` | not yet | |

## Documents: blocks

| Feature | Original | State | Check, or what is missing |
| --- | --- | --- | --- |
| Paragraph | `package/block_component/paragraph_block_component` | done | `editing.espuki`, `writing.mjs` |
| Heading 1 to 6 | `package/block_component/heading_block_component` | done | `shortcuts.espuki`, `writing.mjs`. The menus offer 1 to 3, as in the original |
| Bulleted, numbered and to-do list | `package/block_component/*_list_block_component` | done | `editing.espuki`, `shortcuts.espuki`, `writing.mjs`. The styles draw the numbers and letters of the lists, which nobody has seen |
| Toggle list and toggle heading | `editor/toggle` | done | `editing.espuki`, `shortcuts.espuki`, `writing.mjs` |
| Quote | `editor/quote` | done | `editing.espuki`, `shortcuts.espuki` |
| Callout with an icon | `editor/callout` | part | `editing.espuki`, `writing.mjs`. The icon is always 📌 |
| Divider | `package/block_component/divider_block_component` | done | `shortcuts.espuki`, `random.mjs` |
| Code | `editor/code_block` | part | `editing.espuki`, `writing.mjs`. The language stays from a paste, but nobody can choose it. No colors and no button to copy |
| Blocks inside blocks | `package/block_component/base_component` | done | `editing.espuki`, `changes.espuki` |
| Color of a block | `editor/actions/option/color_option_action.dart` | not yet | |
| Alignment and direction of the text | `editor/align_toolbar_item`, `package/block_component/base_component` | not yet | |
| Simple table | `editor/simple_table` | not yet | |
| Columns | `editor/columns` | not yet | |
| Image, gallery of photos | `editor/image` | not yet | |
| File, video | `editor/file`, `editor/video` | not yet | |
| Preview of a link, embedded link | `editor/link_preview`, `editor/link_embed` | not yet | |
| Math equation, block and inline | `editor/math_equation`, `editor/inline_math_equation` | not yet | |
| Outline (table of contents) | `editor/outline` | not yet | |
| Page inside a document | `editor/sub_page` | not yet | |
| Database inside a document | `editor/database` | not yet | |

## Documents: text

| Feature | Original | State | Check, or what is missing |
| --- | --- | --- | --- |
| Bold, italic, underline, strikethrough, code | `package/editor_component/service/shortcuts/command/markdown_commands.dart` | done | `editing.espuki`, `writing.mjs` |
| Color of the text and of its background | `editor/desktop_toolbar/color_picker.dart` | part | `writing.mjs`. The colors with a name, and no own colors |
| Links | `editor/desktop_toolbar/link` | part | `shortcuts.espuki`, `writing.mjs`, `safety.espuki`. No menu over a link, and no links to pages. Ctrl and a click open one |
| Font and size of a text | `editor/font` | not yet | |
| Mention of a page, a date or a reminder | `editor/mention`, `lib/plugins/inline_actions` | not yet | |
| Emoji with `:` | `lib/plugins/emoji` | not yet | |

## Documents: writing

| Feature | Original | State | Check, or what is missing |
| --- | --- | --- | --- |
| Enter, Shift+Enter | `package/editor_component/service/shortcuts/character/insert_newline.dart` | done | `editing.espuki`, `writing.mjs` |
| Backspace and Delete | `package/editor_component/service/shortcuts/command/backspace_command.dart` | done | `editing.espuki`, `writing.mjs` |
| Tab and Shift+Tab | `package/block_component/base_component/indent_command.dart` | done | `editing.espuki` |
| Markdown shortcuts for blocks | `editor/shortcuts/character_shortcuts.dart` | done | `shortcuts.espuki`, `writing.mjs` |
| Markdown shortcuts inside a text | `package/editor_component/service/shortcuts/character/markdown_syntax_character_shortcut_events.dart` | done | `shortcuts.espuki`, `writing.mjs` |
| Slash menu | `editor/slash_menu` | part | `writing.mjs`. It has the kinds of block that exist here |
| Toolbar of a selection | `editor/desktop_toolbar` | part | `writing.mjs`. No alignment, font or size |
| Turn a block into another kind | `turnIntoBlock` in `editor/actions/block_action_option_cubit.dart` | done | `editing.espuki`, `writing.mjs` |
| Copy, cut and paste blocks | `editor/copy_and_paste` | done | `editing.espuki`, `writing.mjs` |
| Paste from other programs: HTML, Markdown, text | `editor/copy_and_paste/paste_from_html.dart` | part | `pasting.espuki`, `writing.mjs`. Tables become paragraphs, and images are left out |
| Move, duplicate and delete a block, add one below | `editor/actions` | done | `editing.espuki`, `writing.mjs` |
| Undo and redo | `package/../history/undo_manager.dart` | done | `changes.espuki`, `writing.mjs` |
| Title of the page above the document | `editor/header/cover_title.dart` | done | `writing.mjs` |
| Find and replace | `editor/find_and_replace` | not yet | |
| Cover of a page | `editor/header/document_cover_widget.dart` | not yet | |
| Menu of the right click | `editor/context_menu` | not yet | |
| Shortcuts that a person can change | `lib/workspace/presentation/settings/pages/settings_shortcuts_view.dart` | not yet | |

## Files

| Feature | Original | State | Check, or what is missing |
| --- | --- | --- | --- |
| Save each change, open again | `rust/flowy-document/src/manager.rs` | done | `kept.espuki`, `files.espuki`, `workspace.mjs`, `random.mjs` |
| Import Markdown, text, Notion | `rust/flowy-folder/src/share/import.rs` | not yet | CSV is under "Databases" |
| Export Markdown, HTML, text | `rust/flowy-document/src/parser`, `lib/workspace/application/export` | not yet | |
| Open the data of the original | `rust/flowy-user/src/migrations` | not yet | |

## Databases

| Feature | Original | State | Check, or what is missing |
| --- | --- | --- | --- |
| Grid: write in the cells, with keys and with the clipboard | `lib/plugins/database/grid` | done | `tables.espuki`, `databases.mjs`. A copy is of one cell, as in the original |
| Rows: add, insert above and below, duplicate, move, delete | `lib/plugins/database/grid/presentation/widgets/row/action.dart`, `rust/flowy-database2/src/services/database` | done | `tables.espuki`, `databases.mjs` |
| Fields: add, insert left and right, rename, duplicate, move, hide, resize, clear, delete | `lib/plugins/database/widgets/field` | done | `tables.espuki`, `databases.mjs` |
| Wrap the text of a column, icons of fields, compact mode | `lib/plugins/database/widgets/field` | not yet | Every row of a grid has the same height |
| Text, number with 36 formats, checkbox, URL | `rust/flowy-database2/src/services/field/type_options` | done | `amounts.espuki`, `conversions.espuki`, `databases.mjs` |
| Date and time, with an end | `rust/flowy-database2/src/services/field/type_options/date_type_option` | part | `moments.espuki`, `tables.espuki`. Six formats and the clock of 12 or 24 hours. The picker is the one of the browser. No reminders |
| Select and multiselect: options with colors, in an order | `rust/flowy-database2/src/services/field/type_options/selection_type_option` | done | `conversions.espuki`, `tables.espuki`, `databases.mjs` |
| Checklist | `rust/flowy-database2/src/services/field/type_options/checklist_type_option` | part | `arranging.espuki`, `tables.espuki`. Its items have no order that a person can change, and nothing hides the ones that are done |
| Created and modified times | `rust/flowy-database2/src/services/field/type_options/timestamp_type_option` | done | `moments.espuki`, `tables.espuki` |
| Another type for a field, which turns its cells | `rust/flowy-database2/tests/database/field_test` | done | `conversions.espuki`. The cells that do not fit come back with their type |
| Files, relations, rollups, the time that something takes | `rust/flowy-database2/src/services/field/type_options` | not yet | |
| Filters, with all or any of them | `rust/flowy-database2/src/services/filter` | part | `arranging.espuki`, `databases.mjs`. No groups of filters inside others |
| Sorts by several fields | `rust/flowy-database2/src/services/sort` | part | `arranging.espuki`, `databases.mjs`. The order of the sorts only changes by adding them again |
| Calculations below a column | `rust/flowy-database2/src/services/calculations` | done | `arranging.espuki`, `databases.mjs` |
| Several views of one database | `lib/plugins/database/tab_bar` | part | `tables.espuki`, `databases.mjs`. Grids and boards. The views are not in the tree of pages, and nobody can change their order |
| Board: groups by options, checkbox, address and date | `rust/flowy-database2/src/services/group` | done | `arranging.espuki`, `tables.espuki`, `databases.mjs` |
| Cards: add, move, duplicate, delete, more when there are many | `lib/plugins/database/board` | done | `tables.espuki`, `databases.mjs`. A new card opens its page, where the person writes its title |
| Groups: add, rename, move, hide and show | `lib/plugins/database/board/presentation/widgets/board_column_header.dart` | part | `tables.espuki`, `databases.mjs`. Deleting an option takes its group away and keeps the cards |
| Calendar | `lib/plugins/database/calendar` | not yet | |
| Page of a row: its fields and a document | `lib/plugins/database/widgets/row/row_detail.dart` | part | `databases.mjs`. No cover, icon or files, and it takes the place of the grid and not a window over it |
| Import a CSV file as a new page | `rust/flowy-database2/src/services/share/csv/import.rs` | done | `csv.espuki`, `databases.mjs`. At most 20 MB and 1,000 fields |
| Export a view as CSV | `rust/flowy-database2/src/services/share/csv/export.rs` | part | `csv.espuki`, `databases.mjs`. Nobody has tried the download in the window |

## Appearance and settings

| Feature | Original | State | Check, or what is missing |
| --- | --- | --- | --- |
| Light and dark themes, or the one of the system | `lib/workspace/application/settings/appearance` | part | `workspace.mjs` checks that the choice stays. Nobody has seen the colors |
| Other color themes, own themes | `lib/workspace/presentation/settings/widgets/theme_upload` | not yet | |
| Language of the app | `frontend/resources/translations` | not yet | |
| Font, size and width of a document | `lib/plugins/document/presentation/editor_style.dart` | not yet | |
| Formats of dates and times, first day of the week | `lib/workspace/application/settings/date_time` | not yet | |
| Folder of the data | `lib/workspace/presentation/settings/widgets/files` | not yet | |
| Reminders and notifications | `lib/user/application/reminder` | not yet | |

## Mobile

The original has its own pages for phones in `lib/mobile/presentation`. This app has one page for all sizes. Building for
phones is not part of this repository yet, because `espuki-tauri` starts the backend as another program.

| Feature | Original in `lib/mobile/presentation` | State | Check, or what is missing |
| --- | --- | --- | --- |
| Tree of pages for a small screen | `home`, `page_item` | part | A drawer. No check looks at the styles |
| Actions of a page in a sheet at the bottom | `bottom_sheet/bottom_sheet_view_item.dart` | part | `workspace.mjs` uses the actions. No check looks at the styles |
| Toolbar above the keyboard | `editor/mobile_toolbar_v3` of the plugins | part | `writing.mjs` uses the buttons. No check looks at the styles, and nobody has tried a phone |
| Actions of a block without a pointer | `bottom_sheet/bottom_sheet_block_action_widget.dart` | done | `writing.mjs` |
| Slash menu for a finger | `selection_menu` | part | `writing.mjs` uses it with a keyboard on a screen that sends no keys. Nobody has tried a phone |
| Bar at the bottom: home, search, new page, notifications | `mobile_bottom_navigation_bar.dart` | not yet | |
| Home with recent pages, favorites and spaces in tabs | `home/tab`, `home/recent_folder` | not yet | |
| Slide a page to see its actions | `page_item/mobile_slide_action_button.dart` | not yet | |
| Style of a page: cover, icon, font, spacing | `editor/page_style` of the plugins | not yet | |
| Search | `search` | not yet | |
| Databases on a small screen: sheets for fields, cells and rows | `database` | part | `databases.mjs` uses the page of a row and the button for a new one with a keyboard on a screen. No check looks at the styles, and nobody has tried a phone |
| Settings: appearance, language, font | `setting` | not yet | |
| Notifications | `notifications` | later | They need the server for what happens on other devices |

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
| Undo and redo work for every change of a database | Databases have no undo |
| What writes in a cell with options, dates or tasks opens in the middle of the page | It opens beside the cell |
| `Link` and `Remove link` in the toolbar need a selection | A menu opens with the pointer over a link |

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
Feed, Gallery, List and Chart, groups in a grid, rollups, the fields for persons, the blocks for PDF, audio and Google
Drive, export as PDF, Mermaid diagrams, and widgets for phones.
