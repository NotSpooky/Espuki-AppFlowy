// Measures the app with a document of 10,000 blocks and a tree of 1,000 pages: opening, typing a letter, a new line and
// saving. It gives the same numbers for a small document, since typing must not depend on the size. Then it measures a
// grid of 10,000 rows and 20 fields in the same tree: opening, scrolling, a letter in a cell, and a filter with a sort. The
// same rows are a calendar too, another document has 200 images of 200 KB, and the search looks in 1,000 pages.
//
//   node tools/measure.mjs <program built from backend/browser.espuki> <program built from tools/large.espuki>
//
// The times are from the event of the browser to its last change of the page, over the real server and with the DOM of
// `dom.mjs`. A real browser also has to lay out and paint the page, which nothing here measures.

import { spawnSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { newFolder, openPage, start } from '../tests/tools/app.mjs';

const [program, large, size] = process.argv.slice(2);

const median = (times) => [...times].sort((first, second) => first - second)[Math.floor(times.length / 2)];
const shown = (time) => `${time.toFixed(1)} ms`;

async function repeated(times, act) {
  const taken = [];
  for (let turn = 0; turn < times; turn += 1) {
    const before = performance.now();
    await act(turn);
    taken.push(performance.now() - before);
  }
  return `${shown(median(taken))} (the longest ${shown(Math.max(...taken))})`;
}

// Waits without a timer, so that the time is the one of the app.
async function until(isTrue) { while (!isTrue()) await new Promise((resolve) => { setImmediate(resolve); }); }

// The milliseconds of the processor that a program has used, as Linux counts them, in steps of 10.
function processorTime(pid) {
  const fields = readFileSync(`/proc/${pid}/stat`, 'utf8').split(' ');
  return (Number(fields[13]) + Number(fields[14])) * 10;
}

function memoryOf(pid) {
  const status = readFileSync(`/proc/${pid}/status`, 'utf8');
  const [most, now] = ['VmHWM', 'VmRSS'].map((name) => Number(status.match(new RegExp(`${name}:\\s+(\\d+)`))[1]) / 1024);
  return `${now.toFixed(0)} MiB, and ${most.toFixed(0)} MiB at most`;
}

async function measure(name, folder, isLarge) {
  const app = await start(program, folder);
  const before = performance.now();
  const page = await openPage(app.line.replace('Open ', ''));
  await until(() => page.writer.editor && page.writer.texts.length > (isLarge ? 9999 : 0));
  console.log(`${name}\n  open: ${shown(performance.now() - before)}`);
  const { writer } = page;
  await new Promise((resolve) => { setTimeout(resolve, 500); });
  const place = isLarge ? 5000 : 3;
  // The editor has a mark from each message until the program answers it.
  const element = writer.editor.parentNode;
  let answers = 0;
  const removeAttribute = element.removeAttribute.bind(element);
  element.removeAttribute = (name) => { answers += 1; removeAttribute(name); };
  async function answered(act) {
    const before = answers;
    act();
    await until(() => answers > before && !element.hasAttribute('data-waiting'));
  }
  await answered(() => writer.put(place, 5));
  // Looking for the text in the DOM of the tests would take longer than the app.
  const { editor, texts } = writer;
  Object.defineProperties(writer, { editor: { get: () => editor, configurable: true }, texts: { get: () => [texts[place]], configurable: true } });
  const used = processorTime(app.pid);
  console.log(`  a letter, until the program has saved it and answered: ${await repeated(300, () => answered(() => writer.type('a')))}`);
  console.log(`  a letter, processor time of the program: ${shown((processorTime(app.pid) - used) / 300)}`);
  delete writer.editor;
  delete writer.texts;
  console.log(`  a new line: ${await repeated(20, () => answered(() => writer.press('Enter')))}`);
  writer.type('b');
  console.log(`  another place for the caret: ${await repeated(20, (turn) => answered(() => writer.put(place + turn, 1)))}`);
  page.close();
  await app.stop();
  const files = await readdir(join(folder, 'pages'));
  const sizes = await Promise.all(files.map(async (file) => (await stat(join(folder, 'pages', file))).size));
  console.log(`  file of the page: ${(Math.max(...sizes) / 1024).toFixed(0)} KiB`);
}

// A grid is ready when it has some rows, and the program has answered when the page changed.
async function measureGrid(folder) {
  const app = await start(program, folder);
  const before = performance.now();
  const page = await openPage(app.line.replace('Open ', ''));
  await until(() => page.grid && page.rows().length > 0);
  console.log(`A grid of 10,000 rows and 20 fields\n  open: ${shown(performance.now() - before)}`);
  await new Promise((resolve) => { setTimeout(resolve, 500); });
  const { grid } = page;
  const first = () => grid.querySelector('.grid-row').querySelector('.cell').textContent;
  console.log(`  rows in the page: ${page.rows().length}`);
  console.log(`  scroll to other rows: ${await repeated(50, async (turn) => {
    const last = first();
    grid.scrollTop = 36 * (((turn + 1) * 3571) % 9900);
    grid.dispatch('scroll', { bubbles: false });
    await until(() => first() !== last);
  })}`);
  const used = processorTime(app.pid);
  const row = () => page.all((node) => node.getAttribute('class') === 'grid-row').at(20);
  row().querySelector('button.cell-text').dispatch('click');
  await until(() => grid.querySelector('.cell-input'));
  const field = grid.querySelector('.cell-input');
  const file = () => statSync(join(folder, 'pages', page.name)).size;
  const files = await readdir(join(folder, 'pages'));
  const sizes = await Promise.all(files.map(async (name) => [(await stat(join(folder, 'pages', name))).size, name]));
  [, page.name] = sizes.sort((one, other) => other[0] - one[0])[0];
  console.log(`  a letter in a cell, until it is in the file: ${await repeated(100, async (turn) => {
    const size = file();
    field.value = `letters ${'x'.repeat(turn)}`;
    field.dispatch('input');
    await until(() => file() !== size);
  })}`);
  console.log(`  a letter, processor time of the program: ${shown((processorTime(app.pid) - used) / 100)}`);
  field.parentNode.dispatch('submit');
  await until(() => !grid.querySelector('.cell-input'));
  const open = async (name) => { page.press(name); await until(() => page.dialog()?.getAttribute('aria-label') === name.replace(/ \(.*/, '')); };
  await open('Sort');
  await open('Add sort');
  console.log(`  a sort by a number: ${await repeated(1, async () => { const last = first(); page.press('Field 1', -1); await until(() => first() !== last); })}`);
  page.press('Close');
  await until(() => !page.dialog());
  await open('Filter');
  await open('Add filter');
  page.press('Field 0', -1);
  await until(() => page.field('Type a value...'));
  console.log(`  a letter of a filter, with the sort: ${await repeated(6, async (turn) => {
    const count = grid.getAttribute('aria-rowcount');
    page.fill('Type a value...', ['1', '12', '2', '23', '3', '34'][turn]);
    await until(() => grid.getAttribute('aria-rowcount') !== count);
  })}`);
  console.log(`  memory of the program: ${memoryOf(app.pid)}`);
  page.close();
  await app.stop();
  console.log(`  file of the page: ${(sizes[0][0] / 1024).toFixed(0)} KiB`);
}

async function measureCalendar(folder) {
  const app = await start(program, folder);
  const before = performance.now();
  const page = await openPage(app.line.replace('Open ', ''));
  const month = () => page.all('.month-name')[0]?.textContent;
  await until(month);
  console.log(`A calendar of 10,000 rows\n  open: ${shown(performance.now() - before)}`);
  await new Promise((resolve) => { setTimeout(resolve, 500); });
  console.log(`  another month: ${await repeated(20, async () => { const last = month(); page.press('Next Month'); await until(() => month() !== last); })}`);
  page.close();
  await app.stop();
}

// Every page of the workspace gets a text of 40 blocks. The first query also waits for the index of all of them.
async function measureSearch(folder) {
  const pages = await readFile(join(folder, 'workspace.txt'), 'utf8');
  const names = [...new Set(pages.match(/[0-9a-f]+-\d+/g))];
  const [first] = names;
  const model = await readFile(join(folder, 'pages', `${first}.txt`), 'utf8');
  await Promise.all(names.slice(2).map((name) => writeFile(join(folder, 'pages', `${name}.txt`), model)));
  const app = await start(program, folder);
  const page = await openPage(app.line.replace('Open ', ''));
  await until(() => page.writer.editor && page.writer.texts.length > 39);
  await new Promise((resolve) => { setTimeout(resolve, 500); });
  const { writer } = page;
  const { editor, texts } = writer;
  Object.defineProperties(writer, { editor: { get: () => editor }, texts: { get: () => texts } });
  writer.put(3, 5);
  const field = 'Search the pages and their contents';
  const excerpts = () => page.dialog().querySelectorAll('.excerpt').length;
  const before = performance.now();
  page.key('p', { ctrlKey: true });
  await until(() => page.field(field));
  console.log(`The search over ${names.length} pages with 40 blocks each, and a grid of 10,000 rows\n  open: ${shown(performance.now() - before)}`);
  page.fill(field, 'its number 39');
  console.log(`  a letter in the document while the program reads all the files: ${await repeated(100, async () => {
    writer.type('a');
    await until(() => !editor.parentNode.hasAttribute('data-waiting'));
  })}`);
  await until(() => excerpts() > 0);
  console.log(`  the first query, with the index: ${shown(performance.now() - before)}`);
  console.log(`  another query: ${await repeated(9, async (turn) => {
    page.fill(field, `number 3${turn}`);
    await until(() => page.dialog().querySelector('.excerpt')?.querySelector('mark').textContent === 'number' && page.dialog().querySelector('.excerpt').textContent.includes(`number 3${turn}`));
  })}`);
  console.log(`  a query without a result: ${await repeated(1, async () => {
    page.fill(field, 'nothing has this');
    await until(() => page.dialog().textContent.includes('Try other words'));
  })}`);
  // The program looks a second time in all the files, for close words.
  console.log(`  a query with a wrong letter: ${await repeated(9, async (turn) => {
    page.fill(field, `nubmer 3${turn}`);
    await until(() => page.dialog().querySelector('.excerpt')?.querySelector('mark').textContent === 'number' && page.dialog().querySelector('.excerpt').textContent.includes(`number 3${turn}`));
  })}`);
  page.close();
  await app.stop();
}

// The images of the document are files of the workspace, so each one goes to the page in parts.
async function measureImages(folder) {
  const pages = await Promise.all((await readdir(join(folder, 'pages'))).map((name) => readFile(join(folder, 'pages', name), 'utf8')));
  const names = pages.flatMap((text) => text.match(/[0-9a-f]+-\d+\.png/g) ?? []);
  await mkdir(join(folder, 'files'), { recursive: true });
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  await Promise.all(names.map((name) => writeFile(join(folder, 'files', name), Buffer.concat([signature, Buffer.alloc(200_000, 1)]))));
  const app = await start(program, folder);
  const before = performance.now();
  const page = await openPage(app.line.replace('Open ', ''));
  await until(() => page.writer.editor && page.writer.texts.length > 199);
  console.log(`A document with ${names.length} images of 200 KB\n  open: ${shown(performance.now() - before)}`);
  const { writer } = page;
  // As in `measure`, without the time to look for the text.
  const { editor, texts } = writer;
  Object.defineProperties(writer, { editor: { get: () => editor }, texts: { get: () => texts } });
  const letters = async () => {
    writer.put(100, 5);
    return repeated(50, async () => {
      writer.type('a');
      await until(() => !editor.parentNode.hasAttribute('data-waiting'));
    });
  };
  console.log(`  a letter while the images arrive: ${await letters()}`);
  // Without a part of the page in sight, as here, all of them load. A browser only loads the ones near what a person sees.
  await until(() => page.all('img').filter((image) => image.getAttribute('src')).length >= names.length);
  console.log(`  all the images: ${shown(performance.now() - before)}`);
  console.log(`  a letter after that: ${await letters()}`);
  console.log(`  memory of the program: ${memoryOf(app.pid)}`);
  page.close();
  await app.stop();
}

// Each size has a process of its own, so that one does not leave work for the other.
if (size === undefined) {
  for (const each of ['small', 'large', 'grid', 'calendar', 'images', 'search']) spawnSync(process.execPath, [process.argv[1], program, large, each], { stdio: 'inherit' });
} else if (size === 'small') {
  await measure('A small document and one page', await newFolder(), false);
} else {
  const folder = await newFolder();
  const made = spawnSync(large, [folder, size], { encoding: 'utf8' });
  if (made.status !== 0) throw new Error(made.stderr);
  if (size === 'grid') await measureGrid(folder);
  else if (size === 'calendar') await measureCalendar(folder);
  else if (size === 'search') await measureSearch(folder);
  else if (size === 'images') await measureImages(folder);
  else await measure('10,000 blocks and 1,000 pages', folder, true);
}
process.exit(0);
