// A person works with databases inside a document, over the real server:
//
//   node tests/inner.mjs <program built from backend/browser.espuki> [part of the name of a test]

import assert from 'node:assert/strict';
import { inNewPage, newFolder, openPage, runTests, start } from './tools/app.mjs';

const program = process.argv[2];
assert(program, 'Write the path of the program.');

const inPage = (act, options) => inNewPage(program, act, options);

// Puts a new grid in the open document and waits until it has its rows.
async function putGrid(page, writer) {
  writer.type('/grid');
  await page.until(() => page.panel('Blocks')?.textContent.includes('Grid'), 'the menu');
  writer.press('Enter');
  await page.until(() => page.grid && page.rows().length === 3, 'the grid in the document');
}

// Writes in a cell with a press, the letters and Enter.
async function write(page, row, name, text) {
  page.cell(row, name).querySelector('button').dispatch('click');
  await page.until(() => page.cell(row, name).querySelector('.cell-input'), `the field of ${name}`);
  const field = page.cell(row, name).querySelector('.cell-input');
  field.value = text;
  field.dispatch('input');
  field.parentNode.dispatch('submit');
  await page.until(() => page.cell(row, name).textContent.includes(text), `the text in ${name}`);
}

const shownPlaces = (page) => page.all('[data-place]').map((part) => part.getAttribute('data-place'));

const tests = {
  async 'should write in a database of a document, and keep it'() {
    const folder = await newFolder();
    let app = await start(program, folder);
    let page = await openPage(app.line.replace('Open ', ''));
    await page.until(() => page.outline() !== '', 'the first page');
    await page.add();
    page.press('Untitled');
    page.writer.put(0, 0);
    page.writer.type('Before');
    page.writer.press('Enter');
    await putGrid(page, page.writer);
    assert.deepEqual(shownPlaces(page), page.all('.database-place').map((place) => place.parentNode.parentNode.getAttribute('data-block')));
    await write(page, 0, 'Name', 'Shoes');
    await write(page, 1, 'Name', 'Socks');
    // The document and the database go on with their own changes and their own undo.
    page.writer.put(0, 6);
    page.writer.type(' them');
    await page.until(() => page.plain().startsWith('p Before them'), 'the words of the document');
    page.press('Undo');
    await page.until(() => page.rows()[1].startsWith('|'), 'the row without its name');
    assert(page.plain().startsWith('p Before them'));
    await page.leave();
    await app.stop();
    app = await start(program, folder);
    page = await openPage(app.line.replace('Open ', ''));
    await page.until(() => page.grid && page.rows()[0]?.startsWith('Shoes'), 'the database again');
    assert.equal(page.rows()[1][0], '|');
    page.close();
    await app.stop();
  },

  async 'should open a row on the page of its database'() {
    await inPage(async (page, writer) => {
      await putGrid(page, writer);
      await write(page, 0, 'Name', 'Shoes');
      page.all('.grid-row')[0].querySelectorAll('button').find((button) => button.textContent === '⤢').dispatch('click');
      await page.until(() => page.field('Name')?.value === 'Shoes', 'the page of the row');
      page.press('← Back to Grid');
      await page.until(() => page.grid && page.rows()[0].startsWith('Shoes'), 'the page of the database');
      assert.deepEqual(shownPlaces(page), []);
      page.press('Untitled');
      await page.until(() => shownPlaces(page).length === 1 && page.rows()[0]?.startsWith('Shoes'), 'the document again');
    });
  },

  async 'should show the database of another page, which stays when its block goes'() {
    await inPage(async (page, writer) => {
      await page.add('Grid');
      await page.until(() => page.grid && page.rows().length === 3, 'the page of a grid');
      page.fill('Page name', 'Tasks');
      await write(page, 0, 'Name', 'Shoes');
      page.press('Untitled');
      await page.until(() => !page.grid, 'the document');
      writer.put(0, 0);
      writer.type('/linked grid');
      await page.until(() => page.panel('Blocks')?.textContent.includes('Linked Grid: Tasks'), 'the databases');
      writer.press('Enter');
      await page.until(() => page.grid && page.rows()[0]?.startsWith('Shoes'), 'the database');
      await write(page, 1, 'Name', 'Socks');
      const [block] = shownPlaces(page);
      page.all(`[data-block="${block}"]`)[0].querySelector('.line').dispatch('pointermove', { pointerType: 'mouse' });
      page.press('Click to open menu. Drag to move');
      await page.until(() => page.panel('Actions of the block'), 'the menu of the block');
      page.press('Delete');
      await page.until(() => !page.grid, 'no database');
      page.press('Tasks');
      await page.until(() => page.grid && page.rows()[1]?.startsWith('Socks'), 'the page of the database');
      page.press('Untitled');
      await page.until(() => !page.grid, 'the document again');
    });
  },

  async 'should not change a database in a locked page'() {
    await inPage(async (page, writer) => {
      await putGrid(page, writer);
      page.press('Remove, rename, and more...');
      await page.until(() => page.offers('Lock page'), 'the menu of the page');
      page.press('Lock page');
      await page.until(() => page.has('Locked'), 'the lock');
      page.press('+ New row');
      page.press('+ New row');
      page.all('.locked')[0].dispatch('click');
      await page.until(() => !page.has('Locked'), 'no lock');
      page.press('+ New row', 1);
      await page.until(() => page.rows().length === 4, 'one more row, and not three');
    });
  },
};

process.exit(await runTests(tests) ? 0 : 1);
