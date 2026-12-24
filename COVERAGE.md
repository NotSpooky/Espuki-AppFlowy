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
| Tree of pages, open and closed | `lib/workspace/presentation/home/menu/view/view_item.dart` | not yet | |
| Create a page, also inside another one | `rust/flowy-folder/src/manager.rs` | not yet | |
| Rename a page in the tree and in its title | `lib/workspace/presentation/widgets/rename_view_popover.dart` | not yet | |
| Icon of a page: an emoji | `lib/shared/icon_emoji_picker` | not yet | |
| Move a page to another place or page | `move_nested_view` in `rust/flowy-folder/src/manager.rs` | not yet | |
| Duplicate a page with the ones inside | `duplicate_view` in `rust/flowy-folder/src/manager.rs` | not yet | |
| Favorites | `lib/workspace/presentation/home/menu/sidebar/favorites` | not yet | |
| Trash: restore, delete, restore all, delete all | `lib/plugins/trash` | not yet | |
| Banner of a page that is in the trash | `lib/plugins/document/presentation/banner.dart` | not yet | |
| Way to a page above its title | `lib/workspace/presentation/widgets/view_title_bar.dart` | not yet | |
| Collapse all the pages inside one | `lib/workspace/presentation/home/menu/view/view_action_type.dart` | not yet | |
| Lock a page | `lib/workspace/application/view/view_lock_status_bloc.dart` | not yet | |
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
| Paragraph | `package/block_component/paragraph_block_component` | not yet | |
| Heading 1 to 6 | `package/block_component/heading_block_component` | not yet | |
| Bulleted, numbered and to-do list | `package/block_component/*_list_block_component` | not yet | |
| Toggle list and toggle heading | `editor/toggle` | not yet | |
| Quote | `editor/quote` | not yet | |
| Callout with an icon | `editor/callout` | not yet | |
| Divider | `package/block_component/divider_block_component` | not yet | |
| Code | `editor/code_block` | not yet | |
| Blocks inside blocks | `package/block_component/base_component` | not yet | |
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
| Bold, italic, underline, strikethrough, code | `package/editor_component/service/shortcuts/command/markdown_commands.dart` | not yet | |
| Color of the text and of its background | `editor/desktop_toolbar/color_picker.dart` | not yet | |
| Links | `editor/desktop_toolbar/link` | not yet | |
| Font and size of a text | `editor/font` | not yet | |
| Mention of a page, a date or a reminder | `editor/mention`, `lib/plugins/inline_actions` | not yet | |
| Emoji with `:` | `lib/plugins/emoji` | not yet | |

## Documents: writing

| Feature | Original | State | Check, or what is missing |
| --- | --- | --- | --- |
| Enter, Shift+Enter | `package/editor_component/service/shortcuts/character/insert_newline.dart` | not yet | |
| Backspace and Delete | `package/editor_component/service/shortcuts/command/backspace_command.dart` | not yet | |
| Tab and Shift+Tab | `package/block_component/base_component/indent_command.dart` | not yet | |
| Markdown shortcuts for blocks | `editor/shortcuts/character_shortcuts.dart` | not yet | |
| Markdown shortcuts inside a text | `package/editor_component/service/shortcuts/character/markdown_syntax_character_shortcut_events.dart` | not yet | |
| Slash menu | `editor/slash_menu` | not yet | |
| Toolbar of a selection | `editor/desktop_toolbar` | not yet | |
| Turn a block into another kind | `turnIntoBlock` in `editor/actions/block_action_option_cubit.dart` | not yet | |
| Copy, cut and paste blocks | `editor/copy_and_paste` | not yet | |
| Paste from other programs: HTML, Markdown, text | `editor/copy_and_paste/paste_from_html.dart` | not yet | |
| Move, duplicate and delete a block, add one below | `editor/actions` | not yet | |
| Undo and redo | `package/../history/undo_manager.dart` | not yet | |
| Title of the page above the document | `editor/header/cover_title.dart` | not yet | |
| Find and replace | `editor/find_and_replace` | not yet | |
| Cover of a page | `editor/header/document_cover_widget.dart` | not yet | |
| Menu of the right click | `editor/context_menu` | not yet | |
| Shortcuts that a person can change | `lib/workspace/presentation/settings/pages/settings_shortcuts_view.dart` | not yet | |

## Files

| Feature | Original | State | Check, or what is missing |
| --- | --- | --- | --- |
| Save each change, open again | `rust/flowy-document/src/manager.rs` | not yet | |
| Import Markdown, text, CSV, Notion | `rust/flowy-folder/src/share/import.rs` | not yet | |
| Export Markdown, HTML, text | `rust/flowy-document/src/parser`, `lib/workspace/application/export` | not yet | |
| Open the data of the original | `rust/flowy-user/src/migrations` | not yet | |

## Databases

| Feature | Original | State | Check, or what is missing |
| --- | --- | --- | --- |
| Grid, board, calendar | `lib/plugins/database` | not yet | |
| Types of fields: text, number, date, select, checkbox, checklist, URL, media, relation, time | `rust/flowy-database2/src/services/field/type_options` | not yet | |
| Filters, sorts, groups, calculations | `rust/flowy-database2/src/services` | not yet | |
| Page of a row | `lib/plugins/database/widgets/row` | not yet | |
| Import and export of CSV | `rust/flowy-database2/src/services/share` | not yet | |

## Appearance and settings

| Feature | Original | State | Check, or what is missing |
| --- | --- | --- | --- |
| Light and dark themes, or the one of the system | `lib/workspace/application/settings/appearance` | not yet | |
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
| Tree of pages for a small screen | `home`, `page_item` | not yet | |
| Actions of a page in a sheet at the bottom | `bottom_sheet/bottom_sheet_view_item.dart` | not yet | |
| Toolbar above the keyboard | `editor/mobile_toolbar_v3` of the plugins | not yet | |
| Actions of a block without a pointer | `bottom_sheet/bottom_sheet_block_action_widget.dart` | not yet | |
| Slash menu for a finger | `selection_menu` | not yet | |
| Bar at the bottom: home, search, new page, notifications | `mobile_bottom_navigation_bar.dart` | not yet | |
| Home with recent pages, favorites and spaces in tabs | `home/tab`, `home/recent_folder` | not yet | |
| Slide a page to see its actions | `page_item/mobile_slide_action_button.dart` | not yet | |
| Style of a page: cover, icon, font, spacing | `editor/page_style` of the plugins | not yet | |
| Search | `search` | not yet | |
| Databases as cards, sheets for fields and dates | `database` | not yet | |
| Settings: appearance, language, font | `setting` | not yet | |
| Notifications | `notifications` | later | They need the server for what happens on other devices |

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
