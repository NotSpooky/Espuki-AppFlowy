// Takes the drawings of the signs from the icons of the original, which have its license, AGPL-3.0:
//
//   node tools/signs.mjs <frontend/resources/flowy_icons of AppFlowy>
//
// It writes them in `ui/signs.css`, each one without its color, because a sign has the color of its text. The signs that are not here
// have a drawing of this app. It also writes the logo, whose letters are another file (`ui/logo-letters.svg`), because they have the
// color of the text around it. A sign can stand for the same action in several places, so it has the icon of the one that the original
// shows most.

import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const [folder] = process.argv.slice(2);
assert(folder, 'Write the path of the folder `flowy_icons` of the original.');

const icons = {
  '⋯': '16x/three-dots', '⋮': '16x/three-dots-vertical', '⋮⋮': '16x/drag_element', '+': '16x/view_item_add', '−': '16x/minus',
  '✕': '16x/close_viewer', '✓': '16x/check', '⤒': '16x/table_insert_above', '⤓': '16x/table_insert_below', '⇥': '16x/right', '⇤': '16x/left',
  '⇹': '16x/table_distribute_columns_evenly', '↗': '16x/view_item_open_in_new_tab', '⤢': '16x/full_view', '⇄': '16x/relation',
  '«': '24x/double_back_arrow', '‹': '16x/arrow_left', '›': '16x/arrow_right', '▸': '16x/view_item_unexpand', '▾': '16x/view_item_expand',
  '↶': '16x/m_toolbar_undo', '↷': '16x/m_toolbar_redo', '↺': '16x/restore', '↻': '16x/reload', '≡': '16x/text', '☰': '16x/slash_menu_icon_outline',
  '•': '16x/slash_menu_icon_bulleted_list', '—': '16x/slash_menu_icon_divider', '◉': '16x/single_select', '☑': '16x/slash_menu_icon_checkbox',
  '☐': '16x/uncheck', '◷': '16x/date', '⏰': '16x/clock_alarm', '⏱': '16x/timer_start', 'Σ': '16x/icon_math_eq', '¶': '16x/paragraph_mark',
  '#': '16x/number', '📎': '16x/slash_menu_icon_file', '▦': '16x/icon_grid', '▥': '16x/icon_board', '▤': '16x/icon_calendar',
  '◫': '16x/slash_menu_icon_two_columns', '|||': '16x/slash_menu_icon_three_columns', '||||': '16x/slash_menu_icon_four_columns',
  '◌': '16x/hide', '●': '16x/show', '☆': '16x/favorite', '★': '16x/favorited', '✎': '16x/view_item_rename', '⧉': '16x/duplicate',
  '⌫': '16x/table_clear_content', '⭳': '16x/save_as', '🎥': '16x/ft_video', '🌐': '16x/share_publish', '🎨': '16x/cover', '🗂': '16x/file',
  '📄': '16x/icon_document', '📌': '16x/slash_menu_icon_callout', '🔍': '16x/search', '🔒': '16x/lock_page', '🔗': '16x/url',
  '🖼': '16x/slash_menu_icon_image', '🎞': '16x/slash_menu_icon_photo_gallery', '🗑': '16x/delete', '⚙': '16x/settings', '🔔': '16x/notification',
  '🙂': '16x/change_icon', '⚠': '16x/download_warn', '❝': '16x/slash_menu_icon_quote', '</>': '16x/icon_code_block', 'A→': '24x/textdirection_ltr',
  '←A': '24x/textdirection_rtl', 'M↓': '16x/export_markdown', '🗒': '16x/notes',
  // Only these have a drawing in the place of letters or of another sign.
  T: '16x/slash_menu_icon_text', H1: '16x/slash_menu_icon_h1', H2: '16x/slash_menu_icon_h2', H3: '16x/slash_menu_icon_h3',
  '1.': '16x/slash_menu_icon_numbered_list', '▸1': '16x/toggle_heading1', '▸2': '16x/toggle_heading2', '▸3': '16x/toggle_heading3',
  '▸☰': '16x/toggle_list', '⌄': '16x/workspace_drop_down_menu_show', '➜': '16x/move_to', '⇆': '16x/turninto', '⇪': '16x/file_upload',
  '⊢': '16x/table_align_left', '⊤': '16x/table_align_center', '⊣': '16x/table_align_right', '⛓': '20x/toolbar_link_unlink',
  '⤡': '16x/collapse_all_page', B: '20x/toolbar_bold', I: '20x/toolbar_inline_italic', U: '20x/toolbar_underline', S: '20x/type_strikethrough',
  '`': '20x/toolbar_inline_code', '🅰': '20x/toolbar_text_color', 'A↔': '24x/textdirection_auto', Aa: '20x/type_font', '∑': '20x/type_formula', '⟶': '20x/toolbar_link',
  '🏞': '16x/add_cover', '☺': '16x/add_icon',
  '▽': '16x/database_filter', '⇅': '16x/database_sort', '⊞': '16x/group', '⚟': '16x/properties', '🗓': '16x/calendar_layout',
  '▣': '20x/settings_page_workspace', '⛁': '20x/settings_page_database', '🕭': '20x/settings_page_bell', '🌍': '20x/settings_page_earth',
  '⌨': '20x/settings_page_keyboard',
  '✔': '16x/notification_markAsRead', '🗄': '16x/notification_archive', '📤': '16x/notification_unarchive',
};

// The shapes of an icon in black. A part that only cuts what is outside of the icon has no use here.
function shapes(name, text) {
  const inside = text.replace(/<(defs|mask)\b.*?<\/\1>/gs, '').replace(/\s(clip-path|clip-rule|mask|id|class|xmlns:\w+)="[^"]*"/g, '');
  const [, viewBox] = /viewBox="([\d. -]+)"/.exec(text) ?? [, `0 0 ${/width="(\d+)/.exec(text)[1]} ${/height="(\d+)/.exec(text)[1]}`];
  const body = /<svg[^>]*>(.*)<\/svg>/s.exec(inside)[1].replace(/<!--.*?-->|<(title|desc)>.*?<\/\1>/gs, '')
    .replace(/(fill|stroke)="(?!none)[^"]*"/g, '$1="black"').replace(/\s(fill-|stroke-)?opacity="[^"]*"/g, '')
    .replace(/<g>\s*|(?<=<\/?)\s+|\s+(?=\/?>)/g, (part) => (part.startsWith('<g>') ? '<g>' : '')).replace(/\s+/g, ' ').replaceAll('> <', '><').trim();
  const elements = new Set([...body.matchAll(/<([\w-]+)/g)].map(([, element]) => element));
  for (const element of elements) assert(['g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon'].includes(element), `${name} has the element ${element}.`);
  assert(!/["\\]|url|on\w+=/.test(body.replace(/="[^"\\]*"/g, '')), `${name} has something else.`);
  const root = /<svg([^>]*)>/.exec(text)[1];
  const fill = /\sfill="([^"]*)"/.exec(root)?.[1] === 'none' ? 'none' : 'black';
  return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='${viewBox}' fill='${fill}'>${body.replaceAll('"', "'")}</svg>`;
}

const path = fileURLToPath(new URL('../ui/signs.css', import.meta.url));
let styles = await readFile(path, 'utf8');
for (const [sign, name] of Object.entries(icons)) {
  const drawing = shapes(name, await readFile(`${folder}/${name}.svg`, 'utf8'));
  assert(!drawing.includes('#'), `${name} has the name of something.`);
  const rule = `[data-sign="${sign}"] { --drawing: url("data:image/svg+xml,${drawing}"); }`;
  const start = styles.indexOf(`[data-sign="${sign}"] {`);
  if (start === -1) styles = `${styles.trimEnd()}\n\n${rule}\n`;
  else styles = `${styles.slice(0, start)}${rule}${styles.slice(styles.indexOf('}\n', start) + 1)}`;
}
await writeFile(path, styles);

const logo = await readFile(`${folder}/40x/app_logo_with_text_light.svg`, 'utf8');
const parts = [...logo.matchAll(/<path\s+d="([^"]+)"\s+fill="(#[\dA-F]+)"\s*\/>/g)].map(([, line, color]) => ({ line, color }));
assert(parts.length > 2, 'The logo has another form.');
const [, size] = /<svg (width="\d+" height="\d+")/.exec(logo);
const letters = parts.filter(({ color }) => color === '#000');
for (const [name, some] of [['logo', parts.filter((part) => !letters.includes(part))], ['logo-letters', letters]]) {
  const drawn = some.map(({ line, color }) => `<path fill="${color}" d="${line}"/>`).join('');
  await writeFile(new URL(`../ui/${name}.svg`, import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" ${size}>${drawn}</svg>\n`);
}
