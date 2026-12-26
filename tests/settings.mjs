// The settings of a person in the page: the themes, the letters, the dates, the language and the shortcuts.
//
//   node tests/settings.mjs <program built from backend/browser.espuki>
//
// `frontend/appflowy_flutter/integration_test/desktop/settings` and `.../uncategorized/language_test.dart` of the original
// check the same things. The names of the languages and the texts are the ones of its translations.

import assert from 'node:assert/strict';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { newFolder, openPage, runTests, start } from './tools/app.mjs';

const [program] = process.argv.slice(2);
assert(program, 'Write the path of the program after the name of this file.');

async function open(folder) {
  const app = await start(program, folder);
  const page = await openPage(app.line.replace('Open ', ''));
  await page.until(() => page.all('.app').length === 1, 'the app');
  return { app, page };
}

async function again(now, folder) {
  await now.page.leave();
  await now.app.stop();
  return open(folder);
}

const appOf = (page) => page.all((node) => node.hasAttribute('data-theme'))[0];
const look = () => {
  const { style } = globalThis.document.documentElement;
  return ['--text-font', '--text-size', '--page-width'].map((name) => style.getPropertyValue(name));
};

function change(page, label, value) {
  const field = page.field(label);
  field.value = value;
  field.dispatch('change');
}

// A new empty document with the caret in it.
async function write(page) {
  await page.until(() => page.outline().startsWith('h1 Welcome'), 'the first page');
  await page.add();
  await page.shows('p');
  page.writer.put(0, 0);
}

// Presses the keys while a shortcut waits for them.
function record(page, name, keys) {
  const button = page.all('.shortcut-keys').find((node) => node.getAttribute('aria-label').startsWith(`${name}, `));
  assert(button, `There is no shortcut "${name}".`);
  button.dispatch('click');
  button.dispatch('keydown', { key: '', code: '', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...keys });
}

const keysOf = (page, name) => page.all('.shortcut-keys').find((node) => node.getAttribute('aria-label').startsWith(`Change the keys: ${name}, `))?.textContent;

// The files of a theme, with some of its colors in each one.
const themeFiles = (light, dark, name = 'Forest') => [['light', light], ['dark', dark]].map(([kind, colors]) => new File([typeof colors === 'string' ? colors : JSON.stringify(colors)], `${name}.${kind}.json`));

function bring(page, files) {
  const field = page.field('Upload');
  field.files = files;
  field.dispatch('change');
}

const tests = {
  async 'should take a color theme from two files, and forget it'() {
    const folder = await newFolder();
    let now = await open(folder);
    const colors = () => appOf(now.page).getAttribute('data-colors');
    const color = (name) => globalThis.document.documentElement.style.getPropertyValue(`--own-${name}`);
    now.page.press('Settings');
    await now.page.until(() => now.page.offers('Upload theme'), 'the settings');
    now.page.press('Upload theme');
    await now.page.until(() => now.page.field('Upload'), 'the place for the files');
    const refused = async (files, why) => {
      bring(now.page, files);
      await now.page.until(() => now.page.dialog().querySelector('.warning')?.textContent === why, why);
      assert.equal(colors(), 'usual');
    };
    await refused(themeFiles({}, {}).slice(0, 1), 'A theme has two files. Choose both at once, such as Forest.light.json and Forest.dark.json.');
    await refused(themeFiles({}, { primary: 'url(https://example.com)' }), 'Forest.dark.json: There is no color in primary');
    await refused(themeFiles('{', {}), 'Forest.light.json: The app cannot read this file');
    await refused(themeFiles({}, ' '.repeat(70_000)), 'Forest.dark.json: The file is too large for a theme');
    bring(now.page, themeFiles({ surface: '0xfffefefe', primary: '0xff2e7d32', sidebarBg: '0xff102030' }, {}));
    await now.page.until(() => colors() === 'own', 'the theme');
    const isThere = () => color('surface') === 'light-dark(#fefefe, #1a202c)' && color('main') === 'light-dark(#2e7d32, #00bcf0)' && color('tree') === 'light-dark(#102030, #232b38)';
    await now.page.until(isThere, 'its colors');
    now = await again(now, folder);
    await now.page.until(() => colors() === 'own' && isThere(), 'the same theme');
    now.page.press('Settings');
    await now.page.until(() => now.page.offers('Delete theme: Forest'), 'the settings again');
    now.page.choose('Theme', 'Lemonade');
    await now.page.until(() => colors() === 'lemonade' && color('surface') === '', 'another theme');
    now.page.choose('Theme', 'Forest');
    await now.page.until(() => colors() === 'own' && isThere(), 'the theme again');
    now.page.press('Delete theme: Forest');
    await now.page.until(() => colors() === 'usual' && color('surface') === '', 'the usual colors');
    assert(!now.page.offers('Delete theme: Forest'));
    await now.page.leave();
    await now.app.stop();
  },

  async 'should keep what a person prefers after a restart'() {
    const folder = await newFolder();
    let now = await open(folder);
    assert.deepEqual(look(), ['', '16px', '1920px']);
    now.page.press('Settings');
    await now.page.until(() => now.page.has('Appearance'), 'the settings');
    now.page.press('Dark');
    now.page.choose('Theme', 'Lavender');
    change(now.page, 'Font Family', 'Noto Serif');
    change(now.page, 'Font Size', '20');
    change(now.page, 'Document width', '1000');
    const isLike = ({ page }) => appOf(page).getAttribute('data-theme') === 'dark' && appOf(page).getAttribute('data-colors') === 'lavender' && look().join() === '"Noto Serif",20px,1000px';
    await now.page.until(() => isLike(now), 'the new look');
    now = await again(now, folder);
    await now.page.until(() => isLike(now), 'the same look');
    now.page.press('Settings');
    await now.page.until(() => now.page.has('Appearance'), 'the settings again');
    now.page.press('Reset');
    await now.page.until(() => look().join() === ',16px,1920px', 'the letters of the app');
    assert.equal(appOf(now.page).getAttribute('data-theme'), 'dark');
    await now.app.stop();
  },

  async 'should give a document the direction and the colors that a person chose, and take them away'() {
    const folder = await newFolder();
    let now = await open(folder);
    await write(now.page);
    const { writer } = now.page;
    writer.type('One');
    writer.press('Enter');
    writer.type('Two');
    await now.page.shows('p One\np Two|');
    const directions = () => now.page.all('.document')[0].querySelectorAll('.line').map((line) => line.getAttribute('dir')).join();
    const colors = () => ['--caret-color', '--selection-color'].map((name) => globalThis.document.documentElement.style.getPropertyValue(name)).join();
    assert.equal(directions(), 'auto,auto');
    now.page.press('Settings');
    await now.page.until(() => now.page.has('Appearance'), 'the settings');
    now.page.choose('Text direction', 'Right to left');
    await now.page.until(() => directions() === 'rtl,rtl', 'the lines from the right');
    change(now.page, 'Document cursor color', '#aa0000');
    change(now.page, 'Document selection color', '#00aa00');
    await now.page.until(() => colors() === '#aa0000,#00aa00', 'the colors');
    now.page.press('Close');
    now = await again(now, folder);
    await now.page.until(() => directions() === 'rtl,rtl' && colors() === '#aa0000,#00aa00', 'the same after a new start');
    now.page.press('Settings');
    await now.page.until(() => now.page.has('Appearance'), 'the settings');
    now.page.press('Reset');
    await now.page.until(() => directions() === 'auto,auto' && colors() === ',', 'the usual ones');
    now.page.close();
    await now.app.stop();
  },

  async 'should start the weeks of a new calendar with the day that a person chose'() {
    const folder = await newFolder();
    const { app, page } = await open(folder);
    page.press('Settings');
    await page.until(() => page.has('Appearance'), 'the settings');
    page.choose('Start week on', 'Monday');
    await page.until(() => page.field('Font Family') && !page.root.querySelector('[data-waiting]'), 'the answer');
    page.press('Close');
    await page.until(() => !page.dialog(), 'no settings');
    await page.add('Calendar');
    await page.until(() => page.all('.week-days').length === 1, 'the calendar');
    assert.equal(page.all('.week-days')[0].querySelector('.not-small').textContent, 'Monday');
    await app.stop();
  },

  async 'should show the app and the days in the language that a person chose'() {
    const folder = await newFolder();
    let now = await open(folder);
    await write(now.page);
    now.page.writer.type('@2022-03-04');
    await now.page.until(() => now.page.panel('Link to page')?.textContent.includes('Mar 04, 2022'), 'the day in the menu');
    now.page.writer.press('Enter');
    await now.page.until(() => now.page.outline() === 'p @Mar 04, 2022', 'the mention');
    now.page.press('Settings');
    await now.page.until(() => now.page.has('Appearance'), 'the settings');
    now.page.choose('Language', 'Deutsch');
    await now.page.until(() => now.page.has('Papierkorb'), 'the texts in German');
    assert.equal(appOf(now.page).getAttribute('lang'), 'de-DE');
    await now.page.until(() => now.page.all('.mention')[0]?.textContent === '@Mär 04, 2022', 'the day in German');
    // A text without a translation stays in English.
    assert(now.page.has('What a language does not have stays in English.'));
    now.page.choose('Datumsformat', 'Tag/Monat/Jahr');
    await now.page.until(() => now.page.all('.mention')[0]?.textContent === '@04/03/2022', 'the day with numbers');
    now = await again(now, folder);
    // The texts are on the disk, so the page has them from the start.
    assert(now.page.has('Papierkorb'));
    await now.app.stop();
  },

  async 'should turn the page around for a language that people write from right to left'() {
    const folder = await newFolder();
    const { app, page } = await open(folder);
    page.press('Settings');
    await page.until(() => page.has('Appearance'), 'the settings');
    page.choose('Language', 'العربية');
    await page.until(() => appOf(page).getAttribute('dir') === 'rtl', 'the page from right to left');
    // To the left, the tree at the right gets wider.
    const [edge] = page.all('.of-tree');
    const width = () => globalThis.document.documentElement.style.getPropertyValue('--tree-width');
    edge.dispatch('keydown', { key: 'ArrowLeft' });
    assert.equal(width(), '284px');
    page.choose('لغة', 'English (US)');
    await page.until(() => appOf(page).getAttribute('dir') === 'ltr' && page.has('Appearance'), 'the page in English');
    await app.stop();
  },

  async 'should turn, align and mark a text with the keys of the original'() {
    const { app, page } = await open(await newFolder());
    await write(page);
    const { writer } = page;
    const both = { ctrlKey: true, shiftKey: true };
    writer.type('Plans');
    await page.shows('p Plans|');
    writer.press('T', both);
    await page.shows('h1 Plans|');
    writer.press('G', both);
    await page.shows('h2 Plans|');
    // The same keys again take the heading away.
    writer.press('G', both);
    await page.shows('p Plans|');
    writer.press('J', both);
    await page.shows('h3 Plans|');
    writer.press('B', both);
    await page.shows('p Plans|');
    const line = () => page.all('.block')[0].getAttribute('data-align');
    writer.press('R', both);
    await page.until(() => line() === 'right', 'the text at the right');
    writer.press('C', both);
    await page.until(() => line() === 'center', 'the text in the middle');
    writer.press('L', { ...both, altKey: true });
    await page.until(() => line() === 'left', 'the text at the left');
    // A link needs letters.
    writer.press('k', { ctrlKey: true });
    await page.settled();
    assert.equal(page.panel('Link'), undefined);
    writer.put(0, 0, 0, 5);
    await page.settled();
    writer.press('H', both);
    await page.shows('p <background-yellow:Plans|>');
    writer.press('H', both);
    await page.shows('p Plans|');
    writer.press('k', { ctrlKey: true });
    await page.until(() => page.panel('Link'), 'the panel of the link');
    writer.press('Escape');
    writer.put(0, 5);
    writer.press('e', { ctrlKey: true, altKey: true });
    await page.until(() => page.panel('Emoji'), 'the emojis');
    page.close();
    await app.stop();
  },

  async 'should go through the tabs and the spaces, name a page and hide the tree with the keys of the original'() {
    const folder = await newFolder();
    let { app, page } = await open(folder);
    const isHidden = () => appOf(page).getAttribute('class').includes('without-tree');
    page.key('\\', { ctrlKey: true });
    await page.until(isHidden, 'no tree');
    // It stays away after a new start, and the button of the bar brings it back.
    page.close();
    await app.stop();
    ({ app, page } = await open(folder));
    await page.until(isHidden, 'no tree after a new start');
    page.press('Open sidebar');
    await page.until(() => !isHidden(), 'the tree');
    page.press('Close sidebar', 1);
    await page.until(isHidden, 'no tree again');
    page.key('.', { ctrlKey: true });
    await page.until(() => !isHidden(), 'the tree again');
    page.key('F2');
    await page.until(() => page.field('Page name', 0) && page.dialog(), 'the dialog for the name');
    page.dialog().querySelector('input').value = 'Home';
    page.dialog().querySelector('input').dispatch('input');
    page.dialog().querySelector('form').dispatch('submit');
    await page.until(() => page.tree().includes('Home') && !page.dialog(), 'the new name');
    page.close();
    await app.stop();
  },

  async 'should do what a person chose for some keys, and nothing for the old ones'() {
    const folder = await newFolder();
    let now = await open(folder);
    const openShortcuts = async () => {
      await now.page.openSettings('Shortcuts');
      await now.page.until(() => now.page.all('.shortcut-keys').length === 31, 'the shortcuts');
    };
    await openShortcuts();
    assert.equal(keysOf(now.page, 'Bold'), 'Ctrl+B');
    record(now.page, 'Change the keys: Bold', { key: 'j', ctrlKey: true });
    await now.page.until(() => keysOf(now.page, 'Bold') === 'Ctrl+J', 'the new keys');
    // While a button waits, the keys are for it, also the ones of another shortcut.
    record(now.page, 'Change the keys: Italic', { key: 'p', ctrlKey: true });
    await now.page.until(() => keysOf(now.page, 'Italic') === 'Ctrl+P', 'keys that another one has');
    assert(now.page.has('Another shortcut has the same keys, and only the first one of this list works: Search'));
    now.page.press('Reset: Italic');
    await now.page.until(() => keysOf(now.page, 'Italic') === 'Ctrl+I', 'the usual keys');
    assert(!now.page.has('Another shortcut has the same keys'));
    // The letters of a search leave the ones whose name has them.
    now.page.fill('Search shortcuts', 'heading');
    await now.page.until(() => now.page.all('.shortcut-keys').length === 3, 'the shortcuts for headings');
    now.page.fill('Search shortcuts', '');
    await now.page.until(() => now.page.all('.shortcut-keys').length === 31, 'all the shortcuts');
    // A letter alone writes, so it is no shortcut.
    record(now.page, 'Change the keys: Undo', { key: 'u' });
    now.page.press('Close');
    await now.page.until(() => !now.page.dialog(), 'no settings');
    now = await again(now, folder);
    await write(now.page);
    const { writer } = now.page;
    writer.type('one');
    await now.page.shows('p one|');
    // Undo takes back together what happens at almost the same time.
    await new Promise((resolve) => { setTimeout(resolve, 100); });
    writer.put(0, 0, 0, 3);
    await now.page.until(() => now.page.all((node) => node.getAttribute('class') === 'toolbar for-letters').length === 1, 'the toolbar');
    writer.press('b', { ctrlKey: true });
    writer.press('j', { ctrlKey: true });
    await now.page.until(() => now.page.plain() === 'p <b:one>', 'bold letters');
    await new Promise((resolve) => { setTimeout(resolve, 100); });
    writer.press('z', { ctrlKey: true });
    await now.page.until(() => now.page.plain() === 'p one', 'plain letters');
    // The keys that take back a change are the same ones in a database.
    await openShortcuts();
    record(now.page, 'Change the keys: Undo', { key: 'u', ctrlKey: true, altKey: true });
    await now.page.until(() => keysOf(now.page, 'Undo') === 'Ctrl+Alt+U', 'the other keys');
    now.page.press('Close');
    await now.page.until(() => !now.page.dialog(), 'no settings');
    now.page.press('Add a new page');
    await now.page.until(() => now.page.dialog(), 'the kinds of page');
    now.page.press('Grid');
    const box = () => now.page.rows()[0]?.at(-1);
    await now.page.until(() => now.page.grid && box() === '☐', 'the grid');
    now.page.cell(0, 'Done').querySelector('.check').dispatch('click');
    await now.page.until(() => box() === '☑', 'the ticked box');
    now.page.grid.focus();
    now.page.key('z', { ctrlKey: true });
    now.page.key('y', { ctrlKey: true });
    now.page.key('u', { ctrlKey: true, altKey: true });
    await now.page.until(() => box() === '☐', 'the box as before');
    now.page.key('y', { ctrlKey: true });
    await now.page.until(() => box() === '☑', 'the ticked box again');
    await now.app.stop();
  },

  async 'should start with new preferences when it cannot read the ones of the disk'() {
    const folder = await newFolder();
    let now = await open(folder);
    now.page.press('Settings');
    await now.page.until(() => now.page.has('Appearance'), 'the settings');
    now.page.press('Dark');
    await now.page.until(() => appOf(now.page).getAttribute('data-theme') === 'dark', 'the dark theme');
    await now.page.leave();
    await now.app.stop();
    const damaged = (await readFile(join(folder, 'preferences.txt'), 'utf8')).replace('dark', 'pink');
    await writeFile(join(folder, 'preferences.txt'), damaged);
    now = await open(folder);
    assert(now.page.has('The app could not read your preferences'));
    assert.equal(appOf(now.page).getAttribute('data-theme'), 'system');
    const [name] = (await readdir(folder)).filter((file) => file.startsWith('preferences-damaged-'));
    assert.equal(await readFile(join(folder, name), 'utf8'), damaged);
    await now.app.stop();
  },
};

process.exit(await runTests(tests) ? 0 : 1);
