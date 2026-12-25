// A person imports a ZIP file, such as the ones that Notion exports, and also damaged ones and ones that somebody made to do
// harm, over the real server:
//
//   node tests/archives.mjs <program built from backend/browser.espuki> [part of the name of a test]

import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { newFolder, openPage, runTests, start } from './tools/app.mjs';
import { zip } from './tools/zip.mjs';
import { readArchive, TOO_LARGE } from '../ui/archive.js';

// WebKit has this since its version 27 only, and the page has to work without it.
delete ReadableStream.prototype[Symbol.asyncIterator];

const program = process.argv[2];
assert(program, 'Write the path of the program.');

const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

// Opens the app, imports a file and gives what the app says about it.
async function imported(folder, name, bytes) {
  const app = await start(program, folder);
  const page = await openPage(app.line.replace('Open ', ''));
  await page.until(() => page.outline().startsWith('h1 Welcome'), 'the first page');
  page.press('Add a new page');
  const field = () => page.all((node) => node.getAttribute('type') === 'file')[0];
  await page.until(field, 'the field for a file');
  field().files = [new File([bytes], name)];
  field().dispatch('change');
  const said = () => page.all('.banner').map((node) => node.textContent.replace(/Close$/, '')).join(' ');
  await page.until(() => said() !== '', 'the end of the import');
  await page.settled();
  return { app, page, said: said() };
}

const opened = async (page, name) => {
  page.press(name);
  await page.until(() => page.field('Page name')?.value === name, `the page ${name}`);
  await page.settled();
};

// Everything in the tree, with the pages inside the others.
async function wholeTree(page) {
  for (let turn = 0; turn < 20; turn += 1) {
    const closed = page.all((node) => node.getAttribute('aria-expanded') === 'false');
    if (closed.length === 0) break;
    for (const node of closed) node.dispatch('click');
    await page.settled();
  }
  return page.tree();
}

const ID = (digit) => digit.repeat(32);
const [PLANS, TRIP, TASKS, WRITE] = ['a', 'b', 'c', 'd'].map(ID);
const notion = [
  { path: `Plans ${PLANS}.md`, data: [
    '# Plans', `See [Trip](Plans%20${PLANS}/Trip%20${TRIP}.md) and [the web](https://example.org).`, `[Trip](Plans%20${PLANS}/Trip%20${TRIP}.md)`,
    `![A view](Plans%20${PLANS}/view.png)`, `[Tasks](Plans%20${PLANS}/Tasks%20${TASKS}.csv)`, '[Lost](Lost%20page.md)',
    'The area is $A = \\pi r^2$, for $5.', '$$\nE = mc^2\n$$',
  ].join('\n\n') },
  { path: `Plans ${PLANS}/Trip ${TRIP}.md`, data: `# Trip\n\nInside [Plans](../Plans%20${PLANS}.md).` },
  { path: `Plans ${PLANS}/view.png`, data: pixel },
  { path: `Plans ${PLANS}/nobody names it.png`, data: pixel },
  { path: `Plans ${PLANS}/Tasks ${TASKS}_all.csv`, data: 'Name,Status,Due,Done,Files\nWrite,Doing,2024/06/22,Yes,view.png\nRead,Done,2024/06/23,No,\nSend,Doing,,No,\n' },
  { path: `Plans ${PLANS}/Tasks ${TASKS}.csv`, data: 'Name,Status\nWrite,Doing\n' },
  { path: `Plans ${PLANS}/Tasks ${TASKS}/Write ${WRITE}.md`, data: '# Write\n\nStatus: Doing\nDone: Yes\n\nThe first draft.' },
  { path: 'index.html', data: '<p>Plans</p>' },
  { path: '__MACOSX/Plans.md', data: '# Plans' },
  { path: '.hidden.md', data: '# Hidden' },
];
const wrapped = (files) => files.map((file) => ({ ...file, path: `Export-1234/${file.path}` }));

// What a person sees of the file above.
async function checkNotion({ app, page }, folder) {
  assert.deepEqual(await wholeTree(page), ['Plans', ' Tasks', ' Trip', 'Getting started']);
  await opened(page, 'Plans');
  assert.equal(page.outline(), [
    'p See [Trip] and <l https://example.org:the web>.', 'page Trip', 'image blob', 'database', 'p Lost', 'p The area is $A = \\pi r^2$, for $5.', 'formula E = mc^2',
  ].join('\n'));
  await opened(page, 'Trip');
  assert.equal(page.outline(), 'p Inside [Plans].');
  await opened(page, 'Tasks');
  // The types come from the cells. The sign after a name says that the row has a document.
  assert.deepEqual(page.fields(), ['Name', 'Status', 'Due', 'Done', 'Files']);
  assert.deepEqual(page.rows(), ['Write🗒|Doing|Jun 22, 2024|☑|🖼view.png', 'Read|Done|Jun 23, 2024|☐|', 'Send|Doing||☐|']);
  page.press('Open as a page');
  await page.until(() => page.offers('Back to Grid'), 'the page of the row');
  await page.until(() => page.outline() === 'p The first draft.', 'the document of the row');
  // Only what a text names comes to the folder.
  assert.equal((await readdir(join(folder, 'files'))).filter((name) => name.endsWith('.png')).length, 1);
  assert.equal(app.errors(), '');
}

const good = { path: 'Good.md', data: '# Good\n\nThis one is fine.' };

const tests = {
  async 'should import the pages, tables, rows and images of a ZIP file of Notion'() {
    const folder = await newFolder();
    const now = await imported(folder, 'Export.zip', zip(wrapped(notion)));
    assert.equal(now.said, 'Imported pages: 3');
    await checkNotion(now, folder);
    await now.page.leave();
    await now.app.stop();
    // Everything is on the disk too.
    const app = await start(program, folder);
    const page = await openPage(app.line.replace('Open ', ''));
    await page.until(() => page.tree().includes('Plans'), 'the tree');
    await checkNotion({ app, page }, folder);
    await app.stop();
  },

  // Notion splits a large export in some files, `Part-1.zip` and so on, inside another one.
  async 'should import the ZIP files inside a ZIP file'() {
    const folder = await newFolder();
    const [first, second] = [notion.slice(0, 4), notion.slice(4)].map((part) => zip(wrapped(part)));
    const now = await imported(folder, 'Export.zip', zip([{ path: 'Part-1.zip', data: first, isPacked: false }, { path: 'Part-2.zip', data: second }]));
    assert.equal(now.said, 'Imported pages: 3');
    await checkNotion(now, folder);
    await now.app.stop();
  },

  async 'should make a space of each folder at the top'() {
    const { app, page, said } = await imported(await newFolder(), 'Two spaces.zip', zip([
      { path: 'Two spaces/Home/Rooms.md', data: '# Rooms' },
      { path: 'Two spaces/Home/Rooms/Kitchen.md', data: '# Kitchen\n\nA table' },
      { path: 'Two spaces/Work/Notes.md', data: '# Notes' },
    ]));
    assert.equal(said, 'Imported pages: 3');
    page.all('.space-name').at(-1).dispatch('click');
    await page.until(() => page.dialog(), 'the spaces');
    for (const name of ['Home', 'Work']) assert(page.dialog().textContent.includes(name));
    page.press('Work', -1);
    await page.until(() => page.tree().includes('Notes'), 'the pages of the space');
    assert(!page.tree().includes('Rooms'));
    await app.stop();
  },

  async 'should leave out what is damaged or tries to do harm, and import the others'() {
    const folder = await newFolder();
    const before = (await readdir(dirname(folder))).length;
    const { app, page, said } = await imported(folder, 'Strange.zip', zip([
      { path: '../outside.md', data: '# Outside' },
      { path: '/tmp/absolute.md', data: '# Absolute' },
      { path: 'a\\..\\..\\windows.md', data: '# Windows' },
      { path: 'damaged.md', data: '# Damaged', code: 1 },
      { path: 'secret.md', data: '# Secret', flags: 1 },
      { path: 'other method.md', data: '# Method', method: 99 },
      // Much larger than it says, and one that says so.
      { path: 'bomb.md', data: Buffer.alloc(30 * 1024 * 1024, 97), size: 100 },
      { path: 'large.md', data: Buffer.alloc(30 * 1024 * 1024, 97) },
      { path: `${'deep/'.repeat(100)}deep.md`, data: '# Deep' },
      good,
    ]));
    assert.equal(said, 'Imported pages: 1. The app left out these files, which are damaged or too large: outside.md, absolute.md, windows.md, deep.md, damaged.md, +4');
    assert.deepEqual(await wholeTree(page), ['Good', 'Getting started']);
    assert.equal(page.outline(), 'p This one is fine.');
    // Nothing is outside of the folder, and nothing in it has a name of the file.
    assert.equal((await readdir(dirname(folder))).filter((name) => name.endsWith('.md')).length, 0);
    assert(Math.abs((await readdir(dirname(folder))).length - before) < 50);
    const names = await readdir(folder, { recursive: true });
    assert.deepEqual(names.filter((name) => /outside|absolute|windows|Good|\.md$/.test(name)), []);
    await app.stop();
  },

  async 'should count what every file has after unpacking it'() {
    const texts = (count) => Array.from({ length: count }, (_, place) => ({ path: `${place}.md`, data: 'a'.repeat(300) }));
    const read = async (files) => {
      const given = [];
      const leftOut = await readArchive(new Blob([zip(files)]), (path) => given.push(path), () => {}, { files: 10, bytes: 1000, letters: 1000 });
      return [given.length, leftOut];
    };
    assert.deepEqual(await read(texts(3)), [3, []]);
    await assert.rejects(read(texts(4)), TOO_LARGE);
    // The bytes of a ZIP file inside count, and the ones of its files too.
    assert.deepEqual(await read([{ path: 'a.zip', data: zip(texts(1)) }, { path: 'bad.zip', data: 'no' }]), [1, ['bad.zip']]);
    await assert.rejects(read([{ path: 'a.zip', data: zip(texts(3)) }]), TOO_LARGE);
  },

  // One budget is for the whole import, so many files that are each small enough do not keep the page busy for hours.
  async 'should stop when all the files together are too large'() {
    const many = zip(Array.from({ length: 12_000 }, (_, place) => ({ path: `${place}.md`, isPacked: false })));
    const large = Buffer.alloc(19 * 1024 * 1024, 97);
    for (const files of [
      [{ path: 'Part-1.zip', data: many }, { path: 'Part-2.zip', data: many }],
      Array.from({ length: 7 }, (_, place) => ({ path: `Part-${place}.zip`, data: zip([{ path: `${place}.md`, data: large }]) })),
    ]) {
      const { app, page, said } = await imported(await newFolder(), 'Large.zip', zip([...files, good]));
      assert.equal(said, 'The ZIP file has more files or more text than the app can import.');
      assert.deepEqual(page.tree(), ['Getting started']);
      assert.equal(app.errors(), '');
      // A page without its program would look for the next one.
      page.close();
      await app.stop();
    }
  },

  async 'should keep one page for each file when a path is there twice'() {
    const { app, page, said } = await imported(await newFolder(), 'Twice.zip', zip([good, { ...good, data: '# Good\n\nThe last one.' }]));
    assert.equal(said, 'Imported pages: 1');
    assert.equal(page.outline(), 'p The last one.');
    await app.stop();
  },

  // Each one took minutes when the reader looked at the rest of the line again for each sign, or filled the memory.
  async 'should not need long for lines that somebody made to be slow'() {
    const lines = ['['.repeat(200_000), '[a]('.repeat(100_000), `${'['.repeat(50_000)}a${'](x)'.repeat(50_000)}`, '**a '.repeat(50_000), '>'.repeat(200_000), '$a'.repeat(100_000), '$$a\n'.repeat(50_000)];
    const before = Date.now();
    const { app, page, said } = await imported(await newFolder(), 'Slow.zip', zip([...lines.map((data, place) => ({ path: `Slow ${place}.md`, data })), good]));
    assert.equal(said, 'Imported pages: 8');
    assert(Date.now() - before < 30_000);
    assert.equal(app.errors(), '');
    await opened(page, 'Good');
    assert.equal(page.outline(), 'p This one is fine.');
    await app.stop();
  },

  async 'should say so when a file has nothing to import or is no ZIP file'() {
    const whole = zip([good]);
    const files = [
      [Buffer.from('No ZIP file at all'), 'The file could not be read.'],
      [whole.subarray(0, whole.length - 30), 'The file could not be read.'],
      [Buffer.alloc(0), 'The file could not be read.'],
      [zip([]), 'The ZIP file has no page that the app can import.'],
      [zip([{ path: 'photo.png', data: pixel }]), 'The ZIP file has no page that the app can import.'],
    ];
    for (const [bytes, expected] of files) {
      const { app, page, said } = await imported(await newFolder(), 'Bad.zip', bytes);
      assert.equal(said, expected);
      assert.deepEqual(page.tree(), ['Getting started']);
      page.close();
      await app.stop();
    }
  },
};

process.exit(await runTests(tests) ? 0 : 1);
