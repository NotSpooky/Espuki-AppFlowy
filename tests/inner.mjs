// A person works with databases inside a document, over the real server:
//
//   node tests/inner.mjs <program built from backend/browser.espuki> [part of the name of a test]

import assert from 'node:assert/strict';
import { inNewPage, newFolder, openPage, runTests, start } from './tools/app.mjs';
import { Clipboard } from './tools/dom.mjs';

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

// The blocks that have a database in them.
const shownPlaces = (page) => page.all('.inner-database').map((part) => part.closest('[data-block]').getAttribute('data-block'));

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
    assert.equal(shownPlaces(page).length, 1);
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

  async 'should leave the keys and the pastes in a database to it'() {
    await inPage(async (page, writer) => {
      writer.type('Before');
      writer.press('Enter');
      await putGrid(page, writer);
      const chosen = () => page.all((node) => node.getAttribute('aria-selected') === 'true')[0];
      page.grid.focus();
      page.key('ArrowDown');
      await page.until(() => chosen() === page.cell(0, 'Name'), 'the first cell');
      page.key('ArrowDown');
      await page.until(() => chosen() === page.cell(1, 'Name'), 'the cell below');
      const clipboard = new Clipboard();
      clipboard.setData('text/plain', 'pasted');
      page.grid.dispatch('paste', { clipboardData: clipboard });
      await page.until(() => page.rows()[1] === 'pasted||☐', 'the text in the cell');
      page.key('Backspace');
      await page.until(() => page.rows()[1] === '||☐', 'an empty cell');
      page.key('z', { ctrlKey: true });
      await page.until(() => page.rows()[1] === 'pasted||☐', 'the text again');
      // The letters of a field of the grid are not letters of the document, and the keys stay in the grid.
      page.key('h');
      await page.until(() => page.cell(1, 'Name').querySelector('.cell-input')?.value === 'h', 'the letter in the cell');
      const field = page.cell(1, 'Name').querySelector('.cell-input');
      for (const name of ['beforeinput', 'input']) field.dispatch(name, { inputType: 'insertText', data: 'x' });
      assert.equal(globalThis.document.activeElement, field);
      page.key('Escape');
      await page.until(() => !page.cell(1, 'Name').querySelector('.cell-input'), 'no field');
      assert.equal(globalThis.document.activeElement, page.grid);
      assert.equal(page.plain(), 'p Before\ndatabase\np');
      // The document has its own undo. The cell kept the letter that the person wrote before Escape.
      assert.equal(page.rows()[1], 'h||☐');
      writer.put(0, 6);
      writer.type(' it');
      await page.shows('p Before it|\ndatabase\np');
      writer.press('z', { ctrlKey: true });
      await page.until(() => page.plain() === 'p Before\ndatabase\np', 'the document without the last words');
      assert.equal(page.rows()[1], 'h||☐');
    });
  },

  async 'should take a database along when somebody drags its block'() {
    await inPage(async (page, writer) => {
      writer.type('Before');
      writer.press('Enter');
      await putGrid(page, writer);
      await write(page, 0, 'Name', 'Shoes');
      const { grid } = page;
      // The buttons beside the block are there while a pointer is over its database.
      page.cell(0, 'Name').dispatch('pointermove', { pointerType: 'mouse' });
      const grip = page.button('Click to open menu. Drag to move');
      const [first] = page.all((node) => node.getAttribute('class') === 'line');
      grip.dispatch('dragstart', { dataTransfer: new Clipboard() });
      first.dispatch('dragover', { clientY: 21, clientX: 20 });
      first.dispatch('drop');
      grip.dispatch('dragend');
      await page.until(() => page.plain() === 'database\np Before\np', 'the block before the text');
      assert.equal(page.grid, grid);
      assert(page.all('.document')[0].contains(grid));
      await write(page, 1, 'Name', 'Socks');
      // Without its block and with it again. Undo takes back changes that come at once together.
      await new Promise((resolve) => { setTimeout(resolve, 100); });
      page.cell(0, 'Name').dispatch('pointermove', { pointerType: 'mouse' });
      page.press('Click to open menu. Drag to move');
      await page.until(() => page.panel('Actions of the block'), 'the menu of the block');
      page.press('Delete');
      await page.until(() => page.plain() === 'p Before\np' && !page.grid, 'no database');
      page.press('Undo');
      await page.until(() => page.grid && page.rows()[1]?.startsWith('Socks'), 'the database again');
    });
  },

  async 'should show a database in two views of the document, each one with its own look'() {
    const folder = await newFolder();
    let app = await start(program, folder);
    let page = await openPage(app.line.replace('Open ', ''));
    await page.until(() => page.outline() !== '', 'the first page');
    await page.add('Grid');
    await page.until(() => page.grid && page.rows().length === 3, 'the grid');
    page.fill('Page name', 'Things');
    await page.until(() => page.tree().includes('Things'), 'its name');
    await page.add();
    await page.until(() => !page.grid && page.outline() !== '', 'the document');
    page.fill('Page name', 'Plans');
    await page.until(() => page.tree().includes('Plans'), 'its name');
    const { writer } = page;
    const parts = () => page.all('.inner-database');
    const link = async (count) => {
      writer.type('/things');
      await page.until(() => page.panel('Blocks')?.textContent.includes('Linked Grid: Things'), 'the menu');
      writer.press('Enter');
      await page.until(() => parts().length === count && parts().at(-1).querySelectorAll('.grid-row').length === 3, `the view ${count}`);
    };
    writer.put(0, 0);
    await link(1);
    page.all('.tail')[0].dispatch('click');
    await page.until(() => writer.texts.length === 1, 'a paragraph below');
    writer.put(0, 0);
    await link(2);
    const views = (part) => part.querySelectorAll('.view').map((view) => view.textContent);
    const rowsOf = (part) => part.querySelectorAll('.grid-row').map((row) => row.querySelectorAll('.cell')[0].textContent);
    const cardsOf = (part) => part.querySelectorAll('.card').map((card) => card.querySelector('.card-title').textContent);
    assert.deepEqual(parts().map(views), [['View of Things'], ['View of Things']]);
    // The second one becomes a board, and the first one stays as it is.
    parts()[1].querySelector('.view').dispatch('click');
    await page.until(() => page.dialog(), 'the menu of the view');
    page.choose('Layout', 'Board');
    await page.until(() => parts()[1].querySelector('.board'), 'the board');
    if (page.dialog()) page.press('Close');
    await page.until(() => !page.dialog(), 'no menu');
    assert.deepEqual(rowsOf(parts()[0]), ['', '', '']);
    // A row that a person writes in one of them shows in the other one.
    const cell = () => parts()[0].querySelectorAll('.grid-row')[0].querySelectorAll('.cell')[0];
    cell().querySelector('button').dispatch('click');
    await page.until(() => cell().querySelector('.cell-input'), 'the field of the title');
    const field = cell().querySelector('.cell-input');
    field.value = 'Shoes';
    field.dispatch('input');
    field.parentNode.dispatch('submit');
    await page.until(() => cardsOf(parts()[1]).includes('Shoes'), 'the card with the title');
    // The card has each letter at once, and the row gets the text when the writing ends.
    await page.until(() => rowsOf(parts()[0])[0] === 'Shoes', 'the row with the title');
    await page.leave();
    await app.stop();
    app = await start(program, folder);
    page = await openPage(app.line.replace('Open ', ''));
    await page.until(() => parts().length === 2 && parts()[0].querySelector('.grid') && parts()[1].querySelector('.board'), 'both views after a new start');
    assert.deepEqual(rowsOf(parts()[0]), ['Shoes', '', '']);
    // The page of the database has them beside its own.
    page.press('Things');
    await page.until(() => page.field('Page name')?.value === 'Things', 'the page of the database');
    const all = ['Grid', 'View of Things', 'View of Things'];
    assert.deepEqual(page.all('.view').map((view) => view.textContent), all);
    // While the page is locked, another document does not give it one more, and shows the ones that are there.
    page.press('Remove, rename, and more...');
    await page.until(() => page.dialog(), 'the menu of the page');
    page.press('Lock page');
    await page.until(() => page.all('.locked').length === 1 && !page.dialog(), 'the lock');
    await page.add();
    await page.until(() => parts().length === 0 && page.outline() === 'p', 'another document');
    page.writer.put(0, 0);
    page.writer.type('/things');
    await page.until(() => page.panel('Blocks')?.textContent.includes('Linked Grid: Things'), 'the menu');
    page.writer.press('Enter');
    await page.until(() => parts().length === 1 && parts()[0].querySelector('.grid-row'), 'the database');
    assert.deepEqual(views(parts()[0]), all);
    page.close();
    await app.stop();
  },

  async 'should only have the rows in sight of a long database'() {
    await inPage(async (page, writer) => {
      page.press('Add a new page');
      const field = () => page.all((node) => node.getAttribute('type') === 'file')[0];
      await page.until(field, 'the field for a file');
      const chosen = field();
      chosen.files = [new File([['Name', ...Array.from({ length: 5000 }, (_, place) => `Row ${place}`)].join('\n')], 'Long.csv')];
      chosen.dispatch('change');
      await page.until(() => page.grid && page.tree().includes('Long'), 'the page of the file');
      page.press('Untitled');
      await page.until(() => !page.grid, 'the document');
      writer.put(0, 0);
      writer.type('/long');
      await page.until(() => page.panel('Blocks')?.textContent.includes('Linked Grid: Long'), 'the databases');
      writer.press('Enter');
      await page.until(() => page.grid && page.rows().length > 0, 'the database');
      page.grid.scrollTop = 36 * 3000;
      page.grid.dispatch('scroll', { bubbles: false });
      await page.until(() => page.rows().includes('Row 3000'), 'the rows in the middle');
      assert(page.rows().length <= 60, `The page has ${page.rows().length} rows.`);
    });
  },

  async 'should show at once what changes in another database that a field links to'() {
    await inPage(async (page, writer) => {
      await putGrid(page, writer);
      const grids = () => page.all('.inner-database');
      const cell = (grid, row, name) => {
        const head = grid.querySelectorAll('.grid-field').findIndex((node) => node.querySelector('.field-text').textContent === name);
        return grid.querySelectorAll('.grid-row')[row]?.querySelectorAll('.cell')[head];
      };
      // Writes in the title of a row of one of the grids.
      const title = async (grid, row, text) => {
        cell(grid, row, 'Name').querySelector('button').dispatch('click');
        await page.until(() => cell(grid, row, 'Name').querySelector('.cell-input'), 'the field of the title');
        const field = cell(grid, row, 'Name').querySelector('.cell-input');
        field.value = text;
        field.dispatch('input');
        field.parentNode.dispatch('submit');
        await page.until(() => cell(grid, row, 'Name').textContent === text, `the title ${text}`);
      };
      await title(grids()[0], 0, 'Pen');
      // Another grid after the first one.
      page.all('.tail')[0].dispatch('click');
      await page.until(() => writer.texts.length === 1, 'a paragraph below');
      writer.put(0, 0);
      writer.type('/grid');
      await page.until(() => page.panel('Blocks')?.textContent.includes('Grid'), 'the menu');
      writer.press('Enter');
      await page.until(() => grids().length === 2 && grids().every((grid) => grid.querySelectorAll('.grid-row').length === 3), 'both grids');
      const orders = () => grids().find((grid) => cell(grid, 0, 'Name').textContent === '');
      const products = () => grids().find((grid) => cell(grid, 0, 'Name').textContent !== '');
      orders().querySelector('.new-field').dispatch('click');
      await page.until(() => page.has('Numbers'), 'the types');
      page.press('Relation', -1);
      await page.until(() => cell(orders(), 0, 'Relation'), 'the field with links');
      cell(orders(), 0, 'Relation').querySelector('button').dispatch('click');
      await page.until(() => page.has('No database selected'), 'the databases');
      // Both have no name, and only one of them has the row.
      const listed = () => page.dialog().querySelectorAll('.actions').at(-1).querySelectorAll('button').filter((node) => node.textContent === 'Untitled');
      listed()[0].dispatch('click');
      await page.until(() => page.has('Link another row'), 'the rows of a database');
      if (!page.offers('Open as a page: Pen')) {
        page.press('Close');
        await page.until(() => !page.dialog(), 'no panel');
        orders().querySelectorAll('.field-name').find((node) => node.textContent.includes('Relation')).dispatch('click');
        await page.until(() => page.dialog(), 'the panel of the field');
        const field = page.dialog().querySelectorAll('select')[0];
        field.value = '2';
        field.dispatch('change');
        page.press('Close');
        await page.until(() => !page.dialog(), 'no panel');
        cell(orders(), 0, 'Relation').querySelector('button').dispatch('click');
      }
      await page.until(() => page.offers('Open as a page: Pen'), 'the rows of the other grid');
      page.all('.option-row').find((node) => node.textContent.startsWith('Pen')).querySelector('button').dispatch('click');
      await page.until(() => cell(orders(), 0, 'Relation').textContent === 'Pen', 'the link');
      page.press('Close');
      await page.until(() => !page.dialog(), 'no panel');
      await title(products(), 0, 'Red pen');
      await page.until(() => cell(orders(), 0, 'Relation').textContent === 'Red pen', 'the new title in the link');
    });
  },

  async 'should open a row on the page of its database'() {
    await inPage(async (page, writer) => {
      await putGrid(page, writer);
      await write(page, 0, 'Name', 'Shoes');
      page.all('.grid-row')[0].querySelectorAll('button').find((button) => button.querySelector('.sign')?.getAttribute('data-sign') === '⤢').dispatch('click');
      await page.until(() => page.field('Name')?.value === 'Shoes', 'the page of the row');
      page.press('Back to Grid');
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
      page.press('New row');
      page.press('New row');
      page.all('.locked')[0].dispatch('click');
      await page.until(() => !page.has('Locked'), 'no lock');
      page.press('New row', 1);
      await page.until(() => page.rows().length === 4, 'one more row, and not three');
    });
  },

  async 'should show a page of the trash under its notice, and change nothing in it'() {
    const app = await start(program, await newFolder());
    const page = await openPage(app.line.replace('Open ', ''));
    await page.until(() => page.outline().startsWith('h1 Welcome'), 'the first page');
    await page.add();
    await page.shows('p');
    page.writer.put(0, 0);
    await putGrid(page, page.writer);
    page.all('.inner-database')[0].dispatch('pointermove', { pointerType: 'mouse' });
    page.press('Click to open menu. Drag to move');
    await page.until(() => page.offers('Duplicate'), 'the menu of the block');
    // A quick person opens the page of the block before the program answers that it is gone.
    const open = page.button('Open as a page');
    page.press('Delete');
    open.dispatch('click');
    await page.until(() => page.has('This page is in Trash'), 'the notice');
    assert.equal(page.rows().length, 3);
    assert(page.field('Page name').hasAttribute('readonly'));
    const before = page.rows();
    page.press('New row');
    await page.settled();
    assert.deepEqual(page.rows(), before);
    page.press('Restore page');
    await page.until(() => !page.has('This page is in Trash'), 'the page again');
    page.press('New row');
    await page.until(() => page.rows().length === 4, 'another row');
    page.close();
    await app.stop();
  },
};

process.exit(await runTests(tests) ? 0 : 1);
