// Measures the app with a document of 10,000 blocks and a tree of 1,000 pages: opening, typing a letter, a new line and
// saving. It gives the same numbers for a small document, since typing must not depend on the size.
//
//   node tests/tools/measure.mjs <program built from backend/browser.espuki> <program built from tests/tools/large.espuki>
//
// The times are from the event of the browser to its last change of the page, over the real server and with the DOM of
// `dom.mjs`. A real browser also has to lay out and paint the page, which nothing here measures.

import { spawnSync } from 'node:child_process';
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { newFolder, openPage, start } from './app.mjs';

const [program, large] = process.argv.slice(2);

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

async function measure(name, folder, isLarge) {
  const app = await start(program, folder);
  const before = performance.now();
  const page = await openPage(app.line.replace('Open ', ''));
  await until(() => page.writer.editor && page.writer.texts.length > (isLarge ? 9999 : 0));
  console.log(`${name}\n  open: ${shown(performance.now() - before)}`);
  const { writer } = page;
  await new Promise((resolve) => { setTimeout(resolve, 500); });
  const place = isLarge ? 5000 : 3;
  // The program has seen a letter when it answers, which a mark of the editor shows.
  const isWaiting = () => writer.editor.parentNode.getAttribute('data-waiting') !== null;
  const settled = () => !isWaiting();
  writer.put(place, 5);
  await until(isWaiting);
  await until(settled);
  console.log(`  a letter, until the program has saved it and answered: ${await repeated(100, async () => { writer.type('a'); await until(settled); })}`);
  console.log(`  a new line: ${await repeated(20, async () => { writer.press('Enter'); await until(settled); })}`);
  console.log(`  another place for the caret: ${await repeated(20, async (turn) => { writer.put(place + turn, 0); await until(isWaiting); await until(settled); })}`);
  page.close();
  await app.stop();
  const files = await readdir(join(folder, 'pages'));
  const sizes = await Promise.all(files.map(async (file) => (await stat(join(folder, 'pages', file))).size));
  console.log(`  file of the page: ${(Math.max(...sizes) / 1024).toFixed(0)} KiB`);
}

await measure('A small document and one page', await newFolder(), false);
const folder = await newFolder();
const made = spawnSync(large, { env: { ...process.env, ESPUKI_APPFLOWY_FOLDER: folder }, encoding: 'utf8' });
if (made.status !== 0) throw new Error(made.stderr);
await measure('10,000 blocks and 1,000 pages', folder, true);
process.exit(0);
