// Random writing at full speed, without waiting for answers: the page has to end with the document that the disk has. And
// random presses in grids and boards, which the program has to answer, whatever comes after what.
//
//   node tests/random.mjs <program built from backend/browser.espuki> [part of the name of a test]
//
// A failure gives its seed, and the same seed does the same again.

import assert from 'node:assert/strict';
import { newFolder, openPage, runTests, start } from './tools/app.mjs';
import { parts, randomFrom, use, write } from './tools/presses.mjs';

const program = process.argv[2];
assert(program, 'Write the path of the program.');

const withoutCaret = (outline) => outline.replaceAll('|', '').replace(/ $/gm, '');

async function round(seed) {
  const random = randomFrom(seed);
  const folder = await newFolder();
  const app = await start(program, folder);
  const page = await openPage(app.line.replace('Open ', ''));
  await page.until(() => page.outline() !== '', 'the first page');
  const { writer } = page;
  writer.put(0, 0);
  for (let turn = 0; turn < 150; turn += 1) {
    write(random, writer);
    // The caret of a mouse needs an answer to be in the right place, and sometimes a person waits.
    if (random(4) === 0) await new Promise((resolve) => { setTimeout(resolve, random(12)); });
  }
  await page.until(() => !writer.editor.parentNode.hasAttribute('data-waiting'), 'the last answer');
  await page.leave();
  await app.stop();
  const shown = withoutCaret(page.outline());
  const next = await start(program, folder);
  const reopened = await openPage(next.line.replace('Open ', ''));
  await reopened.until(() => reopened.outline() !== '', 'the page again');
  const kept = withoutCaret(reopened.outline());
  reopened.close();
  await next.stop();
  assert.equal(shown, kept, `The page and the disk differ with the seed ${seed}.`);
}

async function pressing(seed) {
  const random = randomFrom(seed);
  const folder = await newFolder();
  const app = await start(program, folder);
  const page = await openPage(app.line.replace('Open ', ''));
  await page.until(() => page.outline() !== '', 'the first page');
  const kind = ['Grid', 'Board', 'Document', 'Calendar'][seed % 4];
  await page.add(kind);
  if (kind === 'Document') {
    page.writer.put(0, 0);
    page.writer.type('/grid');
    await page.until(() => page.panel('Blocks')?.textContent.includes('Grid'), 'the menu');
    page.writer.press('Enter');
    await page.until(() => page.grid, 'the grid in the document');
    // The same database in a view of its own, below.
    page.all('.tail')[0].dispatch('click');
    await page.until(() => page.writer.texts.length === 1, 'a paragraph below');
    page.writer.put(0, 0);
    page.writer.type('/untitled');
    await page.until(() => page.panel('Blocks')?.textContent.includes('Linked Grid'), 'the databases');
    page.writer.press('Enter');
    await page.until(() => page.all('.inner-database').length === 2 && page.all('.grid-row').length === 6, 'both views');
  }
  const views = () => page.all((node) => node.getAttribute('class')?.split(' ')[0] === 'view');
  for (let turn = 0; turn < 150; turn += 1) {
    const found = parts(page.dialog() ?? page.all('.row-window')[0] ?? page.all('.inner-database')[random(2)] ?? page.all('.inner-database')[0] ?? page.all((node) => node.localName === 'article')[0]);
    use(random, found[random(found.length)], [...found.filter((node) => node.getAttribute('draggable') === 'true'), ...page.all('.day')]);
    if (page.grid && random(6) === 0) page.grid.dispatch('keydown', { key: ['ArrowDown', 'ArrowRight', 'Enter', 'Tab', 'Delete', 'q', 'Escape'][random(7)] });
    // The document of a row, in its window or in the page that shows it.
    const isRow = page.all('.row-window').length > 0 || (kind !== 'Document' && !page.grid && page.writer.editor);
    if (isRow && random(3) === 0 && page.writer.texts.length > 0) {
      page.writer.put(random(page.writer.texts.length), 0);
      page.writer.type(['a', 'Some words ', '# ', '- '][random(4)]);
    }
    const [undo, redo] = ['Undo', 'Redo'].map((name) => page.all((node) => node.getAttribute('aria-label') === name)[0]);
    if (random(8) === 0) (random(3) === 0 ? redo : undo)?.dispatch('click');
    await new Promise((resolve) => { setTimeout(resolve, random(4)); });
    assert.equal(app.errors(), '', `The program failed with the seed ${seed}.`);
  }
  // The first view, without anything open over it or a cell that the person writes in. The answer to an earlier press can
  // still open a panel, so nothing is on its way when this presses Close.
  const closed = async () => {
    await page.settled();
    // A notice has a button with this name too, before the one of the panel.
    if (page.dialog()) page.press('Close', -1);
    await page.until(() => !page.dialog(), 'no panel');
  };
  await new Promise((resolve) => { setTimeout(resolve, 200); });
  await closed();
  page.all((node) => node.localName === 'button' && (node.getAttribute('aria-label') ?? node.textContent).startsWith('Back to'))[0]?.dispatch('click');
  await page.settled();
  // A press on "Delete" and one that opens the same page can follow each other.
  if (page.offers('Restore page')) {
    page.press('Restore page');
    await page.settled();
  }
  // An undo of the document can take the block of the grid away, and then the document is what the page shows.
  const isDocument = kind === 'Document' && page.all('.inner-database').length === 0;
  if (!isDocument) {
    // The menu of a block can have made a page inside this one and opened it.
    if (kind !== 'Document' && views().length === 0) page.all('.page-name')[0].dispatch('click');
    await page.until(() => views().length > 0, 'the view');
    views()[0].dispatch('click');
  }
  await closed();
  page.grid?.querySelector('.cell-input')?.dispatch('focusout');
  // A calendar starts with the month of today.
  if (page.all('.month').length > 0) page.press('Today');
  await page.settled();
  const days = (shown) => shown.all((node) => node.getAttribute('class')?.split(' ')[0] === 'day').map((day) => day.querySelectorAll('.event').map((event) => event.textContent).join('|'));
  // The rows and the cards of each view in a document.
  const inside = (shown) => shown.all('.inner-database').flatMap((part) => ['.grid-row', '.card'].flatMap((name) => part.querySelectorAll(name).map((node) => node.textContent)));
  const seen = (shown) => (isDocument ? [withoutCaret(shown.outline())] : shown.all('.inner-database').length > 0 ? inside(shown) : shown.grid ? shown.rows() : [...shown.board(), ...days(shown)]).join('\n');
  const shown = seen(page);
  await page.leave();
  await app.stop();
  const next = await start(program, folder);
  const reopened = await openPage(next.line.replace('Open ', ''));
  await reopened.until(() => (isDocument && reopened.outline() !== '') || reopened.grid || reopened.board().length > 0 || days(reopened).length > 0 || reopened.has('No group by property') || reopened.has('Hidden Groups') || reopened.has('The calendar needs a property with dates'), 'the page again');
  assert.equal(seen(reopened), shown, `The page and the disk differ with the seed ${seed}.`);
  reopened.close();
  await next.stop();
}

const written = Object.fromEntries(Array.from({ length: 8 }, (_, group) => [
  `should have the same document in the page and on the disk after random writing, part ${group + 1}`,
  async () => { for (let turn = 0; turn < 5; turn += 1) await round(group * 100 + turn + 1); },
]));

const pressed = Object.fromEntries(Array.from({ length: 6 }, (_, group) => [
  `should answer random presses in a database and keep what the page shows, part ${group + 1}`,
  async () => { for (let turn = 0; turn < 3; turn += 1) await pressing(group * 100 + turn + 1); },
]));

const tests = { ...written, ...pressed };

process.exit(await runTests(tests) ? 0 : 1);
