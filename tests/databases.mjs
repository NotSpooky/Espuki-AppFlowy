// A person works with grids and boards in the app over its real server:
//
//   node tests/databases.mjs <program built from backend/browser.espuki> [part of the name of a test]
//
// The rules of filters, sorts, groups and types have their own tests with the results of the original
// (`arranging.espuki`, `conversions.espuki`, `tables.espuki`).

import assert from 'node:assert/strict';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { inMenu, newFolder, openPage, runTests, start } from './tools/app.mjs';
import { Clipboard } from './tools/dom.mjs';

const program = process.argv[2];
assert(program, 'Write the path of the program.');

async function open(folder, options) {
  const app = await start(program, folder);
  const page = await openPage(app.line.replace('Open ', ''), options);
  await page.until(() => page.root.textContent !== '' && !page.has('Opening...'), 'the app');
  return { app, page };
}

async function again({ app, page }, folder) {
  await page.leave();
  await app.stop();
  return open(folder);
}

async function withNew(kind, options) {
  const folder = await newFolder();
  const now = await open(folder, options);
  await now.page.add(kind);
  await now.page.until(() => (kind === 'Grid' ? now.page.grid : now.page.board().length > 0), `the ${kind}`);
  return { folder, ...now };
}

// Writes in a cell as a person with a keyboard: a press, the letters and Enter.
async function write(page, row, name, text) {
  page.cell(row, name).querySelector('button').dispatch('click');
  await page.until(() => page.cell(row, name).querySelector('.cell-input'), `the field of ${name}`);
  const field = page.cell(row, name).querySelector('.cell-input');
  field.value = text;
  field.dispatch('input');
  field.parentNode.dispatch('submit');
  await page.until(() => !page.cell(row, name).querySelector('.cell-input'), `the text in ${name}`);
}

// Adds an option to a cell from its panel.
async function option(page, row, name, text) {
  page.cell(row, name).querySelector('button').dispatch('click');
  await page.until(() => page.field('Search for an option or create one'), 'the options');
  page.fill('Search for an option or create one', text);
  await page.until(() => page.has(`Create ${text}`), 'the button for a new option');
  page.dialog().querySelector('form').dispatch('submit');
  await page.until(() => page.cell(row, name).textContent.includes(text), 'the option in the cell');
  if (page.dialog()) page.press('Close');
  await page.until(() => !page.dialog(), 'no panel');
}

const rowFiles = async (folder) => (await readdir(join(folder, 'rows'))).sort();

// Reads a file of the person as a new page.
async function importFile(page, file) {
  page.press('Add a new page');
  const field = () => page.all((node) => node.getAttribute('type') === 'file')[0];
  await page.until(field, 'the field for a file');
  const chosen = field();
  chosen.files = [file];
  chosen.dispatch('change');
}

const tests = {
  // On a slow computer the page can hear a second press before it shows what the first one opened.
  async 'should have only the last thing that two quick presses open'() {
    const { app, page } = await withNew('Grid', { delay: 30 });
    for (const [first, last, title] of [['Filter', 'Add icon', 'Change icon'], ['Add icon', 'Filter', 'Filter']]) {
      page.press(first);
      page.press(last);
      await page.settled();
      assert.equal(page.all((node) => node.localName === 'dialog').length, 1);
      assert(page.dialog().textContent.startsWith(title), page.dialog().textContent.slice(0, 40));
      page.press('Close');
      await page.settled();
      assert(!page.dialog());
    }
    await app.stop();
  },

  async 'should start a grid with the fields and the rows of the original, and keep what a person writes'() {
    const now = await withNew('Grid');
    const { page, folder } = now;
    assert.deepEqual(page.fields(), ['Name', 'Type', 'Done']);
    assert.deepEqual(page.rows(), ['||☐', '||☐', '||☐']);
    page.fill('Page name', 'Things');
    await write(page, 0, 'Name', 'One "thing", = 1');
    await write(page, 1, 'Name', 'Two');
    await option(page, 1, 'Type', 'Tool');
    page.cell(2, 'Done').querySelector('.check').dispatch('click');
    await page.until(() => page.rows()[2] === '||☑', 'the checked box');
    page.press('New row', -1);
    await page.until(() => page.rows().length === 4 && page.cell(3, 'Name').querySelector('.cell-input'), 'a new row with the field of its title');
    const { app, page: other } = await again(now, folder);
    await other.until(() => other.grid, 'the grid again');
    assert.deepEqual(other.rows(), ['One "thing", = 1||☐', 'Two|Tool|☐', '||☑', '||☐']);
    assert.deepEqual(other.tree(), ['Things', 'Getting started']);
    await app.stop();
  },

  async 'should offer to open an address of the internet, but not one of a page of the app'() {
    const { app, page } = await withNew('Grid');
    page.press('New property');
    await page.until(() => page.has('Numbers'), 'the types');
    page.press('URL');
    await page.until(() => page.fields().length === 4, 'a new field');
    page.press('Close');
    await page.until(() => !page.dialog(), 'no panel');
    await write(page, 0, 'URL', 'https://example.org/a');
    await write(page, 1, 'URL', 'page:0123456789abcdef-1');
    await page.until(() => page.rows()[1].includes('page:0123456789abcdef-1'), 'both addresses');
    assert.deepEqual(page.all('.way-out').map((link) => link.getAttribute('href')), ['https://example.org/a']);
    await app.stop();
  },

  async 'should move, write, copy and undo with the keys'() {
    const { page, app } = await withNew('Grid');
    page.grid.focus();
    const chosen = () => page.all((node) => node.getAttribute('aria-selected') === 'true')[0];
    page.key('ArrowDown');
    await page.until(() => chosen() === page.cell(0, 'Name'), 'the first cell');
    page.key('ArrowDown');
    await page.until(() => chosen() === page.cell(1, 'Name'), 'the cell below');
    // A letter starts a new text, and the keys after it go to the field.
    page.key('h');
    await page.until(() => page.cell(1, 'Name').querySelector('.cell-input')?.value === 'h', 'the letter');
    const field = page.cell(1, 'Name').querySelector('.cell-input');
    assert.equal(document.activeElement, field);
    field.value = 'hello';
    field.dispatch('input');
    page.key('Tab');
    await page.until(() => chosen() === page.cell(1, 'Type'), 'the next cell');
    assert.deepEqual(page.rows(), ['||☐', 'hello||☐', '||☐']);
    // The keys are for the grid again.
    assert.equal(document.activeElement, page.grid);
    page.key('ArrowLeft');
    await page.until(() => chosen() === page.cell(1, 'Name'), 'the cell with the text');
    const clipboard = new Clipboard();
    page.grid.dispatch('copy', { clipboardData: clipboard });
    assert.equal(clipboard.getData('text/plain'), 'hello');
    page.key('ArrowDown');
    await page.until(() => chosen() === page.cell(2, 'Name'), 'the last row');
    page.grid.dispatch('paste', { clipboardData: clipboard });
    await page.until(() => page.rows()[2] === 'hello||☐', 'the pasted text');
    page.key('Delete');
    await page.until(() => page.rows()[2] === '||☐', 'an empty cell');
    page.key('z', { ctrlKey: true });
    await page.until(() => page.rows()[2] === 'hello||☐', 'the text again');
    page.key('z', { ctrlKey: true });
    page.key('z', { ctrlKey: true });
    await page.until(() => page.rows()[1] === '||☐', 'the text of the first keys gone at once');
    page.key('z', { ctrlKey: true, shiftKey: true });
    await page.until(() => page.rows()[1] === 'hello||☐', 'the text again after redo');
    await app.stop();
  },

  async 'should add, name, turn, hide, move and delete fields'() {
    const { page, app } = await withNew('Grid');
    await write(page, 0, 'Name', 'Shoes');
    page.press('New property');
    await page.until(() => page.has('Numbers'), 'the types');
    page.press('Numbers');
    await page.until(() => page.fields().length === 4, 'a new field');
    page.fill('Property name', 'Price');
    await page.until(() => page.fields()[3] === 'Price', 'its name');
    page.choose('Number format', 'Euro');
    page.press('Close');
    await page.until(() => !page.dialog(), 'no panel');
    await write(page, 0, 'Price', '1234.5');
    assert.equal(page.rows()[0], 'Shoes||☐|€1.234,5');
    await page.inPanel('Price', async () => {
      page.press('Move left');
      await page.until(() => page.fields().join() === 'Name,Type,Price,Done', 'the field one place to the left');
      page.press('Property type: Numbers');
      await page.until(() => page.has('Multiselect'), 'the types');
      page.press('Text');
      await page.until(() => page.dialog().textContent.includes('Property type: Text'), 'a text');
    });
    assert.equal(page.rows()[0], 'Shoes||€1.234,5|☐');
    await page.inPanel('Type', async () => {
      page.press('Hide property');
      await page.until(() => !page.fields().includes('Type'), 'no field Type');
    });
    await page.inPanel('Properties', async () => {
      page.press('Show property: Type');
      await page.until(() => page.fields().includes('Type'), 'the field Type');
    });
    page.press('Price');
    await page.until(() => page.dialog(), 'the menu of the field');
    page.press('Delete');
    await page.until(() => page.has('This property and all its data will be deleted'), 'the question');
    page.press('Delete');
    await page.until(() => page.fields().join() === 'Name,Type,Done', 'three fields');
    page.press('Undo');
    await page.until(() => page.rows()[0] === 'Shoes||€1.234,5|☐', 'the field with its cells');
    // The edge of a column.
    const [edge] = page.all((node) => node.getAttribute('class') === 'edge');
    edge.dispatch('pointerdown', { clientX: 150, pointerId: 1 });
    edge.dispatch('pointermove', { clientX: 210, pointerId: 1 });
    edge.dispatch('pointerup', { clientX: 210, pointerId: 1 });
    await page.until(() => page.grid.style.getPropertyValue('--columns').split(' ')[1] === '210px', 'a wider column');
    await app.stop();
  },

  async 'should filter, sort and calculate, with the rows in their place while a person writes'() {
    const { page, app } = await withNew('Grid');
    for (const [row, name] of ['banana', 'Cherry', 'apple'].entries()) await write(page, row, 'Name', name);
    const first = () => page.dialog().querySelector('li').querySelector('button').dispatch('click');
    await page.inPanel('Sort', async () => {
      page.press('Add sort');
      await page.until(() => page.dialog().getAttribute('aria-label') === 'Add sort', 'the fields');
      first();
      // As in the original, uppercase letters go before the others.
      await page.until(() => page.rows()[0].startsWith('Cherry'), 'the rows in order');
      page.choose('Name', 'Descending');
      await page.until(() => page.rows()[0].startsWith('banana'), 'the rows backwards');
    });
    await page.inPanel('Filter', async () => {
      page.press('Add filter');
      await page.until(() => page.dialog().getAttribute('aria-label') === 'Add filter', 'the fields');
      first();
      await page.until(() => page.field('Type a value...'), 'the filter');
      page.fill('Type a value...', 'AN');
      await page.until(() => page.rows().join() === 'banana||☐', 'the rows with "an"');
      page.choose('Condition', 'Does not contain');
      await page.until(() => page.rows().join() === 'apple||☐,Cherry||☐', 'the other rows');
    });
    page.press('Calculate');
    await page.until(() => page.has('Count not empty'), 'the calculations');
    page.press('Count');
    await page.until(() => page.has('Count 2'), 'the number of rows');
    // The row stays while the person writes, and goes to its place at the end.
    page.cell(1, 'Name').querySelector('button').dispatch('click');
    await page.until(() => page.cell(1, 'Name').querySelector('.cell-input'), 'the field');
    const field = page.cell(1, 'Name').querySelector('.cell-input');
    field.value = 'zebra';
    field.dispatch('input');
    await new Promise((resolve) => { setTimeout(resolve, 100); });
    assert.equal(page.cell(1, 'Name').querySelector('.cell-input'), field);
    field.parentNode.dispatch('submit');
    await page.until(() => page.rows()[0] === 'zebra||☐', 'the row in its place');
    await app.stop();
  },

  async 'should take back a new row after a person wrote in its document, and give it again with the text'() {
    const { page, app } = await withNew('Grid');
    page.press('New row');
    await page.until(() => page.rows().length === 4, 'the new row');
    page.press('Open as a page', 3);
    await page.until(() => page.field('Name'), 'the page of the row');
    page.writer.put(0, 0);
    page.writer.type('Words');
    await page.shows('p Words|');
    const back = async () => {
      page.all((node) => node.localName === 'button' && (node.getAttribute('aria-label') ?? node.textContent).startsWith('Back to'))[0].dispatch('click');
      await page.until(() => page.grid && !page.field('Name'), 'the grid');
      await page.settled();
    };
    await back();
    page.press('Undo');
    await page.until(() => page.rows().length === 3, 'no new row');
    page.press('Redo');
    await page.until(() => page.rows().length === 4, 'the row again');
    page.press('Open as a page', 3);
    await page.until(() => page.outline() === 'p Words', 'the text of the row');
    await back();
    await app.stop();
  },

  async 'should go on after the trash deleted the text of a row that is gone, or a page, right after somebody wrote it'() {
    const { page, app } = await withNew('Grid');
    page.press('New row');
    await page.until(() => page.rows().length === 4, 'the new row');
    page.press('Open as a page', 3);
    await page.until(() => page.field('Name'), 'the page of the row');
    page.writer.put(0, 0);
    page.writer.type('Words');
    await page.settled();
    page.all((node) => node.localName === 'button' && (node.getAttribute('aria-label') ?? node.textContent).startsWith('Back to'))[0].dispatch('click');
    await page.until(() => page.grid && !page.field('Name'), 'the grid');
    page.press('Undo');
    await page.until(() => page.rows().length === 3, 'no new row');
    page.press('Trash');
    await page.until(() => page.has('No pages or spaces in Trash'), 'the trash');
    // The program makes sure up to two seconds later that the disk has the last lines.
    await new Promise((resolve) => { setTimeout(resolve, 2600); });
    assert(!page.has('The last changes are not saved.'));
    await page.add();
    await page.until(() => page.outline() === 'p', 'a page');
    page.writer.put(0, 0);
    page.writer.type('More words');
    await page.settled();
    await inMenu(page, 'Untitled', 'Delete');
    page.press('Trash');
    await page.until(() => page.offers('Delete All'), 'the page in the trash');
    page.press('Delete All');
    await page.until(() => page.has('This action cannot be undone'), 'the question');
    page.press('Delete All', -1);
    await page.until(() => page.has('No pages or spaces in Trash'), 'an empty trash');
    await new Promise((resolve) => { setTimeout(resolve, 2600); });
    assert(!page.has('The last changes are not saved.'));
    await app.stop();
  },

  async 'should put filters in a group inside others, and keep them'() {
    const now = await withNew('Grid');
    const { page, folder } = now;
    for (const [row, name] of ['apple', 'banana', 'cherry'].entries()) await write(page, row, 'Name', name);
    page.cell(2, 'Done').querySelector('.check').dispatch('click');
    await page.until(() => page.rows()[2] === 'cherry||☑', 'the checked box');
    const title = () => page.dialog()?.getAttribute('aria-label');
    // A filter for the text of a name, from the panel of its group.
    const contains = async (group, text) => {
      page.press('Add filter');
      await page.until(() => title() === 'Add filter', 'the fields');
      page.dialog().querySelector('li').querySelector('button').dispatch('click');
      await page.until(() => page.field('Type a value...'), 'the filter');
      page.fill('Type a value...', text);
      await page.until(() => page.field('Type a value...').value === text && !page.root.querySelector('[data-waiting]'), 'the text');
      page.press('Close');
      await page.until(() => !page.dialog(), 'no panel');
      page.press(page.offers('Filter') ? 'Filter' : `Filter (${group})`);
      await page.until(() => title() === 'Filter', 'the filters');
    };
    page.press('Filter');
    await page.until(() => title() === 'Filter', 'the filters');
    await contains(1, 'an');
    await page.until(() => page.rows().join() === 'banana||☐', 'the row with "an"');
    page.press('Add filter group');
    await page.until(() => title() === 'Filter group' && page.has('This group has no filters, so every row passes.'), 'the new group');
    // An empty group asks nothing.
    assert.equal(page.rows().join(), 'banana||☐');
    page.press('Add filter');
    await page.until(() => title() === 'Add filter', 'the fields');
    page.dialog().querySelectorAll('button').find((node) => node.textContent.includes('Done')).dispatch('click');
    await page.until(() => title() === 'Filter: Done', 'the filter of the box');
    await page.until(() => page.rows().length === 0, 'no row with both');
    page.press('Close');
    await page.until(() => !page.dialog(), 'no panel');
    page.press('Filter (2)');
    await page.until(() => title() === 'Filter', 'the filters');
    page.choose('And / or', 'One of them has to match');
    await page.until(() => page.rows().join() === 'banana||☐,cherry||☑', 'the rows with one of them');
    const later = await again(now, folder);
    await later.page.until(() => later.page.grid && later.page.rows().length > 0, 'the grid again');
    assert.equal(later.page.rows().join(), 'banana||☐,cherry||☑');
    later.page.press('Filter (2)');
    const group = () => later.page.dialog()?.querySelectorAll('button').find((node) => node.textContent.endsWith('Done'));
    await later.page.until(group, 'the group with the name of its field');
    group().dispatch('click');
    await later.page.until(() => later.page.offers('Delete filter group'), 'the group');
    later.page.press('Delete filter group');
    await later.page.until(() => later.page.rows().join() === 'banana||☐', 'the rows without the group');
    await later.app.stop();
  },

  async 'should write times, and move tasks, sorts and views'() {
    const { page, app } = await withNew('Grid');
    const add = async (kind) => {
      page.press('New property');
      await page.until(() => page.has('Numbers'), 'the types');
      page.press(kind);
      await page.until(() => page.fields().includes(kind), `the field ${kind}`);
    };
    await add('Time');
    await write(page, 0, 'Time', '90');
    await page.until(() => page.cell(0, 'Time').textContent === '1h 30m', 'the time in hours and minutes');
    await write(page, 1, 'Time', '1h 5m');
    await add('Checklist');
    page.cell(0, 'Checklist').querySelector('button').dispatch('click');
    await page.until(() => page.dialog()?.querySelector('form'), 'the tasks');
    const task = page.dialog().querySelector('form');
    for (const name of ['One', 'Two']) {
      const field = task.querySelector('input');
      field.value = name;
      field.dispatch('input');
      task.dispatch('submit');
      await page.until(() => page.offers(`Move up: ${name}`), `the task ${name}`);
    }
    const tasks = () => page.all('.task-row').map((node) => node.querySelector('input').value).join();
    page.press('Move up: Two');
    await page.until(() => tasks() === 'Two,One', 'the task in its new place');
    page.all('.task-row')[0].querySelector('.check').dispatch('click');
    await page.until(() => page.has('50%'), 'a task that is done');
    page.press('Hide completed tasks');
    await page.until(() => tasks() === 'One', 'only the open task');
    page.press('Show all tasks');
    await page.until(() => tasks() === 'Two,One', 'all the tasks');
    page.press('Close');
    await page.until(() => !page.dialog(), 'no panel');
    page.press('New view');
    await page.until(() => page.dialog(), 'the kinds of view');
    page.press('Board');
    await page.until(() => page.board().length > 0, 'the board');
    const views = () => page.all((node) => node.getAttribute('class')?.split(' ')[0] === 'view').map((node) => node.childNodes.at(-1).data ?? node.childNodes.at(-1).textContent).join();
    assert.equal(views(), 'Grid,Board');
    page.press('Board');
    await page.until(() => page.field('View name'), 'the menu of the view');
    page.press('Move left');
    await page.until(() => views() === 'Board,Grid', 'the view in its new place');
    await app.stop();
  },

  async 'should link the rows of two databases, and gather their numbers'() {
    const now = await withNew('Grid');
    let { page } = now;
    const { folder } = now;
    const title = () => page.dialog()?.getAttribute('aria-label');
    const close = async () => {
      page.press('Close');
      await page.until(() => !page.dialog(), 'no panel');
    };
    const add = async (kind) => {
      page.press('New property');
      await page.until(() => page.has('Numbers'), 'the types');
      page.press(kind);
      await page.until(() => page.fields().includes(kind), `the field ${kind}`);
    };
    const openField = async (name) => {
      page.press(name);
      await page.until(() => title() === name, `the panel of ${name}`);
    };
    // The products and their prices.
    page.fill('Page name', 'Products');
    await write(page, 0, 'Name', 'Pen');
    await write(page, 1, 'Name', 'Ink');
    await add('Numbers');
    await write(page, 0, 'Numbers', '2');
    await write(page, 1, 'Numbers', '3.5');
    // The orders, which link to them.
    await page.add('Grid');
    await page.until(() => page.tree()[0] === 'Untitled' && page.grid && page.rows().every((row) => row === '||☐'), 'the other grid');
    page.fill('Page name', 'Orders');
    await write(page, 0, 'Name', 'First');
    await add('Relation');
    page.cell(0, 'Relation').querySelector('button').dispatch('click');
    await page.until(() => page.has('No database selected, please select one first from the list below:'), 'the databases');
    page.dialog().querySelectorAll('button').find((node) => node.textContent === 'Products').dispatch('click');
    await page.until(() => page.offers('Pen') && page.offers('Ink'), 'the rows of the other database');
    page.press('Pen');
    await page.until(() => page.cell(0, 'Relation').textContent === 'Pen', 'the first link');
    page.fill('Search', 'in');
    await page.until(() => !page.offers('Open as a page: Pen') && page.offers('Open as a page: Ink'), 'the rows with the words');
    page.press('Ink');
    await page.until(() => page.cell(0, 'Relation').textContent === 'Pen, Ink', 'both links');
    await close();
    await add('Rollup');
    await openField('Rollup');
    page.choose('Relation', 'Relation');
    await page.until(() => page.has('Property') && page.all((node) => node.localName === 'select' && node.getAttribute('aria-label') === 'Property').length === 1, 'the properties of the products');
    page.choose('Property', 'Numbers');
    await page.until(() => page.cell(0, 'Rollup').textContent === '2, 3.5', 'the values');
    page.choose('Calculate', 'Sum');
    await page.until(() => page.cell(0, 'Rollup').textContent === '5.50', 'their sum');
    await close();
    // From the link to the page of the row, where somebody deletes it.
    page.cell(0, 'Relation').querySelector('button').dispatch('click');
    await page.until(() => page.offers('Open as a page: Pen'), 'the links');
    page.press('Open as a page: Pen');
    await page.until(() => page.offers('Back to Grid'), 'the page of the row');
    page.press('Back to Grid');
    await page.until(() => page.rows().length === 3 && !page.offers('Back to Grid'), 'the products');
    page.all('.row-menu')[0].dispatch('click');
    await page.until(() => page.dialog(), 'the menu of the row');
    page.press('Delete');
    await page.until(() => page.has('Are you sure you want to delete this row?') || title() === 'Delete', 'the question');
    page.press('Delete');
    await page.until(() => page.rows().length === 2, 'the products without the pen');
    const later = await again(now, folder);
    page = later.page;
    page.press('Orders');
    await page.until(() => page.grid && page.rows()[0]?.startsWith('First'), 'the orders again');
    assert.equal(page.cell(0, 'Relation').textContent, 'Ink');
    assert.equal(page.cell(0, 'Rollup').textContent, '3.50');
    await later.app.stop();
  },

  async 'should start a board with the cards of the original, and move them with the menu and with a drag'() {
    const now = await withNew('Board');
    const { page, folder } = now;
    assert.deepEqual(page.board(), ['No Status', 'To Do: Card 1: Card 2: Card 3', 'Doing', 'Done']);
    page.press('Remove, rename, and more...: Card 2');
    await page.until(() => page.dialog(), 'the menu of the card');
    // The title of the group is a button too.
    page.press('Doing', -1);
    await page.until(() => page.board()[2] === 'Doing: Card 2', 'the card in its new group');
    const card = (name) => page.all((node) => node.getAttribute('class') === 'card' && node.textContent.includes(name))[0];
    card('Card 3').dispatch('dragstart');
    card('Card 2').dispatch('dragenter');
    await page.until(() => page.board()[2] === 'Doing: Card 3: Card 2', 'the card where it goes');
    card('Card 2').dispatch('drop');
    await page.until(() => page.all('.going').length === 0, 'the end of the drag');
    await page.until(() => page.board()[2] === 'Doing: Card 3: Card 2', 'the dragged card before the other one');
    // A drag that ends outside of the board changes nothing.
    card('Card 3').dispatch('dragstart');
    page.all('.group')[0].dispatch('dragenter');
    await page.until(() => page.board()[0] === 'No Status: Card 3', 'the card in the first group');
    page.all('.dragged')[0].dispatch('dragend');
    await page.until(() => page.board().join() === 'No Status,To Do: Card 1,Doing: Card 3: Card 2,Done', 'the cards as before');
    page.fill('New group', 'Later').parentNode.dispatch('submit');
    await page.until(() => page.board()[4] === 'Later', 'a new group');
    page.press('Group', 0);
    await page.until(() => page.dialog(), 'the menu of the group');
    page.press('Hide');
    await page.until(() => page.has('Hidden Groups') && page.board()[0].startsWith('To Do'), 'the hidden group');
    const board = page.board();
    const later = await again(now, folder);
    await later.page.until(() => later.page.board().length > 0, 'the board again');
    assert.deepEqual(later.page.board(), board);
    await later.app.stop();
  },

  async 'should show each visible field on a card, but not the one that groups the board'() {
    const { page, app } = await withNew('Board');
    const seen = () => page.all('.card')[0].querySelectorAll('.card-field').map((field) => field.textContent);
    // The window of the row has all of them.
    const inWindow = async (act = async () => {}) => {
      page.all('.card')[0].dispatch('click');
      await page.until(() => page.all('.row-window').length === 1, 'the window of the row');
      const names = page.all('.property').map((node) => node.childNodes[0].textContent);
      await act();
      page.press('Back to Board');
      await page.until(() => page.all('.row-window').length === 0, 'the board');
      return names;
    };
    assert.deepEqual(seen(), []);
    await inWindow(async () => {
      page.press('Add a new field');
      await page.until(() => page.dialog(), 'the kinds of field');
      page.press('Checkbox');
      await page.until(() => page.all('.property').length === 2, 'the box of the row');
    });
    assert.deepEqual(seen(), ['Checkbox']);
    // Hiding and showing the field that groups changes nothing on the cards.
    for (const name of ['Hide property: Status', 'Show property: Status']) {
      await page.inPanel('Properties', async () => {
        page.press(name);
        await page.until(() => !page.offers(name), 'the other state of the field');
      });
      assert.deepEqual(seen(), ['Checkbox']);
    }
    assert.deepEqual(await inWindow(), ['Status', 'Checkbox']);
    // With another grouping, the field from before shows again.
    await page.inPanel('Group by', async () => { page.press('Checkbox'); });
    await page.until(() => seen().join() === 'To Do', 'the option in the place of the box');
    assert.deepEqual(await inWindow(), ['Status', 'Checkbox']);
    await app.stop();
  },

  async 'should delete a group with its cards, and bring both back at once'() {
    const { page, app } = await withNew('Board');
    const before = page.board();
    // The group of the cards without an option stays.
    page.press('Group', 0);
    await page.until(() => page.dialog(), 'the menu of the first group');
    assert(!page.offers('Delete'));
    page.press('Close');
    await page.until(() => !page.dialog(), 'no menu');
    page.press('Group', 1);
    await page.until(() => page.dialog()?.textContent.includes('To Do'), 'the menu of the group');
    page.press('Delete');
    await page.until(() => page.has('This will delete this group and all the cards in it.'), 'the question');
    assert.deepEqual(page.board(), before);
    page.press('Delete');
    await page.until(() => page.board().join() === 'No Status,Doing,Done', 'no group and no cards');
    page.press('Undo');
    await page.until(() => page.board().join() === before.join(), 'the group with its cards');
    await app.stop();
  },

  async 'should open the menus with the right click, and leave a field to the browser'() {
    const { page, app } = await withNew('Grid');
    const title = () => page.dialog()?.getAttribute('aria-label');
    const rightClick = async (node, name) => {
      assert(node.dispatch('contextmenu').defaultPrevented);
      await page.until(() => title() === name, `the menu ${name}`);
      page.press('Close');
      await page.until(() => !page.dialog(), 'no menu');
    };
    await rightClick(page.cell(0, 'Name').querySelector('button'), 'Row actions');
    await rightClick(page.all('.field-name')[1], 'Type');
    await rightClick(page.all('.view')[0], 'Edit View');
    await rightClick(page.all('.row').find((node) => node.textContent.includes('Getting started')), 'Getting started');
    // The menu of another view opens the view too.
    page.press('New view');
    await page.until(() => page.dialog(), 'the kinds of view');
    page.press('Board');
    await page.until(() => page.board().length > 0, 'the board');
    page.all('.view')[0].dispatch('contextmenu');
    await page.until(() => page.grid && page.field('View name')?.value === 'Grid', 'the menu of the grid');
    page.press('Close');
    await page.until(() => !page.dialog(), 'no menu');
    page.cell(0, 'Name').querySelector('button').dispatch('click');
    await page.until(() => page.cell(0, 'Name').querySelector('.cell-input'), 'the field');
    assert(!page.cell(0, 'Name').querySelector('.cell-input').dispatch('contextmenu').defaultPrevented);
    await app.stop();
  },

  async 'should show one database in several views'() {
    const { page, app } = await withNew('Grid');
    await write(page, 0, 'Name', 'One');
    await option(page, 0, 'Type', 'Tool');
    page.press('New view');
    await page.until(() => page.dialog(), 'the kinds of view');
    page.press('Board');
    await page.until(() => page.board().length > 0, 'the board');
    assert.deepEqual(page.board(), ['No Type: Untitled: Untitled', 'Tool: One']);
    page.press('Grid');
    await page.until(() => page.grid, 'the grid');
    await write(page, 1, 'Name', 'Two');
    page.press('Board');
    await page.until(() => page.board()[0] === 'No Type: Two: Untitled', 'the text in the other view');
    page.press('Board');
    await page.until(() => page.field('View name'), 'the menu of the view');
    page.fill('View name', 'By type');
    await page.until(() => page.has('By type'), 'the name of the view');
    page.press('Delete view');
    await page.until(() => page.has('Are you sure you want to delete this view?'), 'the question');
    page.press('Delete view');
    await page.until(() => page.grid && !page.has('By type'), 'only the grid');
    await app.stop();
  },

  async 'should show the other views of a database in the tree, and open them there'() {
    const { folder, ...now } = await withNew('Grid');
    let { page, app } = now;
    page.fill('Page name', 'Tasks');
    for (const [kind, isThere] of [['Board', () => page.board().length > 0], ['Calendar', () => page.all('.calendar').length > 0]]) {
      page.press('New view');
      await page.until(() => page.dialog(), 'the kinds of view');
      page.press(kind);
      await page.until(isThere, `the ${kind}`);
    }
    const tree = () => page.tree().join();
    const chosen = () => page.all((node) => node.getAttribute('class')?.startsWith('row') && node.getAttribute('class').includes('chosen')).map((row) => row.querySelector('.page-text').textContent).join();
    // The page stands for all of them while they do not show.
    assert.equal(chosen(), 'Tasks');
    page.press('Show the pages inside: Tasks');
    await page.until(() => tree() === 'Tasks, Board, Calendar,Getting started', 'the views in the tree');
    assert.equal(chosen(), 'Calendar');
    page.press('Getting started');
    await page.until(() => page.outline().includes('Welcome'), 'the other page');
    page.press('Board');
    await page.until(() => page.board().length > 0 && chosen() === 'Board', 'the page at the board');
    // The view that is open has a menu, where a person names it.
    page.press('Board', -1);
    await page.until(() => page.field('View name'), 'the menu of the view');
    page.fill('View name', 'By type');
    await page.until(() => tree() === 'Tasks, By type, Calendar,Getting started', 'the new name in the tree');
    page.press('Tasks');
    await page.until(() => page.grid && chosen() === 'Tasks', 'the first view');
    ({ page, app } = await again({ page, app }, folder));
    await page.until(() => tree() === 'Tasks, By type, Calendar,Getting started', 'the views after a new start');
    page.press('By type');
    await page.until(() => page.board().length > 0, 'the board again');
    // The menu in the tree opens the page at the view from any other page, and the right click does too.
    page.press('Getting started');
    await page.until(() => page.outline().includes('Welcome'), 'the other page');
    page.press('Remove, rename, and more...: Calendar');
    await page.until(() => page.all('.calendar').length > 0 && page.field('View name')?.value === 'Calendar', 'the calendar with its menu');
    page.fill('View name', 'Days');
    await page.until(() => tree() === 'Tasks, By type, Days,Getting started', 'the other name in the tree');
    page.press('Close');
    await page.until(() => !page.dialog(), 'no menu');
    page.all('.row').find((row) => row.textContent.includes('By type')).dispatch('contextmenu');
    await page.until(() => page.board().length > 0 && page.field('View name')?.value === 'By type', 'the board with its menu');
    page.press('Delete view');
    await page.until(() => page.has('Are you sure you want to delete this view?'), 'the question');
    page.press('Delete view');
    await page.until(() => tree() === 'Tasks, Days,Getting started', 'one view less');
    await app.stop();
  },

  async 'should give a row an icon and a cover, which its title and its card show'() {
    const now = await withNew('Board');
    let { page, app } = now;
    const { folder } = now;
    page.all('.card-open')[0].dispatch('click');
    await page.until(() => page.field('Description'), 'the page of the card');
    page.fill('Description', 'Trip');
    // The page behind the window has the same buttons.
    page.press('Add icon', -1);
    await page.until(() => page.all('.emoji').length > 0, 'the icons');
    page.fill('Search emoji', 'pin');
    const pin = () => page.all('.emoji').find((node) => node.textContent === '📌');
    await page.until(pin, 'the pin');
    pin().click();
    await page.until(() => page.all('.title-icon').some((node) => node.textContent === '📌'), 'the icon over the title');
    page.press('Add Cover', -1);
    await page.until(() => page.field('Choose an image'), 'the covers');
    const field = page.field('Choose an image');
    field.files = [new File([Buffer.from('GIF89a and more')], 'a.gif')];
    field.dispatch('change');
    await page.until(() => page.all('.cover')[0]?.querySelector('img') && !page.dialog(), 'the image');
    page.press('Back to Board');
    const card = () => page.all('.card').find((node) => node.querySelector('.card-title')?.textContent === '📌Trip');
    await page.until(card, 'the card with its icon');
    await page.until(() => card().querySelector('.card-cover')?.querySelector('img'), 'the image on the card');
    // The file of the cover is still there after a new start, which deletes the ones that nothing names.
    ({ page, app } = await again({ page, app }, folder));
    await page.until(() => card()?.querySelector('.card-cover')?.querySelector('img'), 'the card after a new start');
    card().querySelector('.card-open').dispatch('click');
    await page.until(() => page.offers('Change Cover'), 'the page of the card');
    page.press('Change Cover', -1);
    await page.until(() => page.offers('Remove cover'), 'the covers');
    page.press('Remove cover');
    await page.until(() => !page.offers('Change Cover'), 'no cover');
    page.press('Back to Board');
    await page.until(() => card() && !card().querySelector('.card-cover'), 'the card without a cover');
    page.close();
    await app.stop();
  },

  async 'should show the page of a row in a window over the grid, or in the whole page'() {
    const { page, app } = await withNew('Grid');
    const inWindow = () => page.all('.row-window').length === 1;
    page.press('Open as a page', 1);
    await page.until(() => inWindow() && page.writer.editor && page.field('Name'), 'the window');
    // The grid stays behind it, without a field for what the person writes in the window.
    page.fill('Name', 'Second');
    page.writer.put(0, 0);
    page.writer.type('Notes');
    await page.until(() => page.outline() === 'p Notes|', 'the letters');
    assert.equal(page.all('.cell-input').length, 0);
    page.field('Name').dispatch('focusout');
    await page.until(() => page.rows().join() === '||☐,Second🗒||☐,||☐', 'the title in the grid');
    page.press('Open as full page');
    await page.until(() => !page.grid && !inWindow() && page.outline().startsWith('p Notes'), 'the whole page');
    page.press('Back to Grid');
    await page.until(() => page.grid && !page.offers('Back to Grid'), 'the grid');
    // A press beside the window or Escape closes it, as the browser says.
    page.press('Open as a page', 0);
    await page.until(inWindow, 'the window of the first row');
    page.all('.row-window')[0].dispatch('close');
    await page.until(() => !inWindow() && page.grid, 'only the grid');
    // A panel of the window is over it.
    page.press('Open as a page', 1);
    await page.until(() => inWindow() && page.outline().startsWith('p Notes'), 'the window again');
    page.press('Row actions', 3);
    await page.until(() => page.dialog(), 'the menu of the row');
    page.press('Close');
    await page.until(() => !page.dialog() && inWindow(), 'no menu');
    page.close();
    await app.stop();
  },

  async 'should open the page of a row with a document, which goes with the row'() {
    const now = await withNew('Grid');
    let { page, app } = now;
    const { folder } = now;
    page.press('Open as a page', 1);
    await page.until(() => page.writer.editor && page.field('Name'), 'the page of the row');
    assert.deepEqual(await rowFiles(folder), []);
    page.fill('Name', 'Second');
    page.writer.put(0, 0);
    page.writer.type('# Notes');
    await page.until(() => page.outline().startsWith('h1 Notes'), 'the heading');
    page.press('Back to Grid');
    await page.until(() => page.grid && !page.offers('Back to Grid'), 'the grid');
    assert.deepEqual(page.rows(), ['||☐', 'Second🗒||☐', '||☐']);
    assert.equal((await rowFiles(folder)).length, 1);
    // A copy of the page has its own documents.
    page.press('Remove, rename, and more...: Untitled');
    await page.until(() => page.dialog(), 'the menu of the page');
    page.press('Duplicate');
    await page.until(() => page.has('Untitled (copy)') && page.grid, 'the copy');
    assert.equal((await rowFiles(folder)).length, 2);
    ({ page, app } = await again({ page, app }, folder));
    await page.until(() => page.grid, 'the copy again');
    page.press('Open as a page', 1);
    await page.until(() => page.outline().startsWith('h1 Notes'), 'the document of the copy');
    page.press('Row actions', -1);
    await page.until(() => page.dialog(), 'the menu of the row');
    page.press('Delete');
    await page.until(() => page.has('Are you sure you want to delete this row?'), 'the question');
    page.press('Delete');
    await page.until(() => page.grid && page.rows().length === 2, 'two rows');
    // Undo can still bring the row back with its document.
    assert.equal((await rowFiles(folder)).length, 2);
    page.press('Undo');
    await page.until(() => page.rows().length === 3, 'the row again');
    page.press('Redo');
    await page.until(() => page.rows().length === 2, 'two rows again');
    page.press('Untitled');
    await page.until(() => page.rows()[1] === 'Second🗒||☐', 'the other database with its row');
    assert.equal((await rowFiles(folder)).length, 1);
    // The files of a page that goes away for good go with it.
    page.press('Remove, rename, and more...: Untitled');
    await page.until(() => page.dialog(), 'the menu of the page');
    page.press('Delete');
    await page.until(() => page.offers('Delete permanently'), 'the page in the trash');
    page.press('Trash');
    await page.until(() => page.has('Delete All'), 'the trash');
    page.press('Delete All');
    await page.until(() => page.dialog(), 'the question');
    page.press('Delete All', -1);
    await page.until(() => !page.has('Restore All'), 'an empty trash');
    assert.deepEqual(await rowFiles(folder), []);
    await app.stop();
  },

  async 'should not open or change a damaged document of a row'() {
    const now = await withNew('Grid');
    const { folder } = now;
    now.page.press('Open as a page', 0);
    await now.page.until(() => now.page.writer.editor, 'the page of the row');
    now.page.writer.put(0, 0);
    now.page.writer.type('important');
    await now.page.until(() => now.page.outline().startsWith('p important'), 'the text');
    await now.page.leave();
    await now.app.stop();
    const [name] = await rowFiles(folder);
    const damaged = (await readFile(join(folder, 'rows', name), 'utf8')).replace(/\n(.)/, (all, first) => `\n${first === '0' ? '1' : '0'}`);
    await writeFile(join(folder, 'rows', name), damaged);
    const { page, app } = await open(folder);
    await page.until(() => page.grid, 'the grid');
    page.press('Open as a page', 0);
    await page.until(() => page.has('The document of this row cannot be opened.'), 'the message');
    page.fill('Name', 'Still works');
    await page.leave();
    assert.equal(await readFile(join(folder, 'rows', name), 'utf8'), damaged);
    await app.stop();
  },

  async 'should import and export CSV, without formulas for a spreadsheet'() {
    const { page, app } = await open(await newFolder());
    const lines = ['Name,Sum', '"Two\nlines, and ""quotes""",=1+1', ...Array.from({ length: 6000 }, (_, place) => `Row ${place} with a long text to fill the message,${place}`)];
    await importFile(page, new File([`\ufeff${lines.join('\n')}`], 'Money.2026.csv'));
    await page.until(() => page.grid, 'the grid of the file');
    assert.deepEqual(page.fields(), ['Name', 'Sum']);
    assert.equal(page.rows()[0], 'Two\nlines, and "quotes"|=1+1');
    assert.equal(page.tree()[0], 'Money.2026');
    page.press('Edit View');
    await page.until(() => page.dialog(), 'the menu of the view');
    page.press('Export as CSV');
    await page.until(() => page.has('Save the file'), 'the button for the file');
    let saved;
    const { createObjectURL } = URL;
    URL.createObjectURL = (blob) => { saved = blob; return 'blob:file'; };
    page.press('Save the file');
    URL.createObjectURL = createObjectURL;
    const written = (await saved.text()).split('\r\n');
    assert.equal(written[1], '"Two\nlines, and ""quotes""",\'=1+1');
    assert.equal(written.length, 6003);
    page.press('Close');
    await page.until(() => !page.dialog(), 'no panel');
    // A file that is no CSV makes no page.
    await importFile(page, new File(['a,"b'], 'Broken.csv'));
    await page.until(() => page.has('The file is not a CSV file that the app can read.'), 'the notice');
    assert.equal(page.tree().length, 2);
    await app.stop();
  },

  async 'should only have the rows around the ones in sight'() {
    const { page, app } = await open(await newFolder());
    await importFile(page, new File([['Name', ...Array.from({ length: 5000 }, (_, place) => `Row ${place}`)].join('\n')], 'Long.csv'));
    await page.until(() => page.grid, 'the grid');
    assert(page.rows().length <= 60, `The page has ${page.rows().length} rows.`);
    page.grid.scrollTop = 36 * 3000;
    page.grid.dispatch('scroll', { bubbles: false });
    await page.until(() => page.rows().includes('Row 3000') && page.rows().includes('Row 3013'), 'the rows in the middle');
    assert(page.rows().length <= 60, `The page has ${page.rows().length} rows.`);
    const heights = page.all((node) => node.getAttribute('class') === 'grid-space').map((space) => Number(/\* (\d+)\)/.exec(space.style.height)[1]));
    assert.equal(heights[0] + page.rows().length + heights[1], 5000);
    // A new row at the end comes into sight.
    page.press('New row', -1);
    await page.until(() => page.all((node) => node.getAttribute('class') === 'cell-input').length === 1, 'the field of the new row');
    assert(page.grid.scrollTop > 36 * 4900);
    await app.stop();
  },

  async 'should show long texts whole, or in one line when the person wants that'() {
    const { page, app } = await open(await newFolder());
    const tall = (place) => place % 10 === 0;
    const rows = Array.from({ length: 1000 }, (_, place) => (tall(place) ? `"Row ${place}\nand\nmore"` : `Row ${place}`));
    await importFile(page, new File([['Name', ...rows].join('\n')], 'Tall.csv'));
    await page.until(() => page.grid, 'the grid');
    const nodes = () => page.all((node) => node.getAttribute('class') === 'grid-row');
    const seen = () => nodes().filter((row) => { const { top, height } = row.getBoundingClientRect(); return top + height > 36 && top < page.grid.clientHeight - 36; }).map((row) => row.textContent);
    // Down by some rows at a time, the rows go on where they were, whatever the other ones measure.
    let last = seen()[0];
    for (let turn = 0; turn < 40; turn += 1) {
      const target = nodes().find((row) => row.textContent === last);
      const { top } = target.getBoundingClientRect();
      page.grid.scrollTop += 200;
      page.grid.dispatch('scroll', { bubbles: false });
      await page.settled();
      // Less than a pixel is only rounding.
      if (target.parentNode) assert(Math.abs(target.getBoundingClientRect().top - (top - 200)) < 1, `${last} moved.`);
      assert(seen().length >= 5, `Nothing is in sight after ${last}.`);
      last = seen()[0];
    }
    // Back at the start, the first row is right under the head.
    page.grid.scrollTop = 0;
    page.grid.dispatch('scroll', { bubbles: false });
    await page.until(() => page.rows()[0].startsWith('Row 0'), 'the first rows');
    assert(Math.abs(nodes()[0].getBoundingClientRect().top - 36) < 1);
    assert.equal(nodes()[0].getBoundingClientRect().height, 76);
    await page.inPanel('Name', async () => { page.press('Wrap text'); await page.until(() => page.button('Wrap text').getAttribute('aria-checked') === 'false', 'the other setting'); });
    assert.equal(nodes()[0].getBoundingClientRect().height, 36);
    await app.stop();
  },

  async 'should give a field an icon of the set, and the one of its type again'() {
    const { page, app, folder } = await withNew('Grid');
    // What stands for the field in the head of the grid: the drawing of the set, or the sign of its type.
    const icon = () => {
      const node = page.all('.grid-field')[0].querySelector('.field-sign');
      return node.querySelector('use')?.getAttribute('href') ?? node.querySelector('.sign').getAttribute('data-sign');
    };
    const sign = icon();
    page.press('Name');
    await page.until(() => page.offers('Change icon'), 'the panel of the field');
    page.press('Change icon');
    await page.until(() => page.field('Search icons'), 'the icons');
    page.fill('Search icons', 'trash');
    await page.until(() => page.offers('recycle bin 2') && !page.offers('star 1'), 'the icons for the word');
    page.press('recycle bin 2');
    await page.until(() => icon() === '/icons.svg#interface_essential/recycle-bin-2', 'the icon in the head');
    assert(page.field('Property name'), 'The panel of the field is there again.');
    page.press('Close');
    await page.settled();
    const { app: next, page: other } = await again({ page, app }, folder);
    await other.until(() => other.grid, 'the grid again');
    const shown = other.all('.grid-field')[0].querySelector('use');
    assert.equal(shown.getAttribute('href'), '/icons.svg#interface_essential/recycle-bin-2');
    other.press('Name');
    await other.until(() => other.offers('Change icon'), 'the panel of the field');
    other.press('Change icon');
    await other.until(() => other.offers('Remove icon'), 'the icons');
    other.press('Remove icon');
    await other.until(() => other.all('.grid-field')[0].querySelector('.sign')?.getAttribute('data-sign') === sign, 'the sign of the type');
    await next.stop();
  },

  // On a slow computer the field of the cell arrives after some more letters.
  async 'should keep every letter that a person writes on a chosen cell'() {
    const { page, app } = await withNew('Grid', { delay: 30 });
    page.grid.focus();
    page.key('ArrowDown');
    await page.settled();
    for (const key of 'one two') page.key(key);
    await page.until(() => page.all('.cell-input')[0]?.value === 'one two', 'every letter in the field');
    page.key('Enter');
    await page.until(() => page.all('.cell-input').length === 0, 'no field');
    page.key('ArrowDown');
    await page.settled();
    // Enter comes before the field.
    for (const key of ['a', 'b', 'Enter']) page.key(key);
    await page.settled();
    assert.deepEqual(page.rows().map((row) => row.split('|')[0]).slice(0, 2), ['one two', 'ab']);
    // Enter and the space open the cell with the text that it has.
    for (const key of ['Enter', 'c', 'd']) page.key(key);
    await page.until(() => page.all('.cell-input')[0]?.value === 'abcd', 'the letters after the ones of the cell');
    await app.stop();
  },

  async 'should have low rows and narrow groups in compact mode'() {
    const { page, app, folder } = await withNew('Grid');
    page.all((node) => node.getAttribute('class')?.startsWith('view chosen'))[0].dispatch('click');
    await page.until(() => page.offers('Compact mode'), 'the menu of the view');
    page.press('Compact mode');
    await page.until(() => page.grid.getAttribute('class') === 'grid compact', 'low rows');
    const { app: next, page: other } = await again({ page, app }, folder);
    await other.until(() => other.all('.grid').length === 1, 'the grid again');
    assert.equal(other.all('.grid')[0].getAttribute('class'), 'grid compact');
    await next.stop();
  },

  async 'should work with a keyboard on a screen'() {
    const { page, app } = await withNew('Grid', { hasKeys: false });
    // On a small screen this button is the one for new rows (`ui/table.css`). The row opens its page.
    page.all((node) => node.getAttribute('class')?.includes('new-record'))[0].dispatch('click');
    await page.until(() => page.field('Name') && page.writer.editor, 'the page of the new row');
    page.fill('Name', 'From a phone');
    page.key('Enter');
    page.writer.put(0, 0);
    page.writer.type('hi');
    await page.until(() => page.outline().startsWith('p hi'), 'the document');
    page.press('Back to Grid');
    await page.until(() => page.rows().at(-1) === 'From a phone🗒||☐', 'the row in the grid');
    await app.stop();
  },
};

process.exit(await runTests(tests) ? 0 : 1);
