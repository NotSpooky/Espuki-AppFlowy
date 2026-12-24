// Measures the app with a document of 10,000 blocks and a tree of 1,000 pages: opening, typing a letter, a new line and
// saving. It gives the same numbers for a small document, since typing must not depend on the size.
//
//   node tests/tools/measure.mjs <program built from backend/browser.espuki> <program built from tests/tools/large.espuki>
//
// The times are from the event of the browser to its last change of the page, over the real server and with the DOM of
// `dom.mjs`. A real browser also has to lay out and paint the page, which nothing here measures.

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { newFolder, openPage, start } from './app.mjs';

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

// Each size has a process of its own, because the editor of the page keeps the document of the browser that loaded it.
if (size === undefined) {
  for (const each of ['small', 'large']) spawnSync(process.execPath, [process.argv[1], program, large, each], { stdio: 'inherit' });
} else if (size === 'small') {
  await measure('A small document and one page', await newFolder(), false);
} else {
  const folder = await newFolder();
  const made = spawnSync(large, { env: { ...process.env, ESPUKI_APPFLOWY_FOLDER: folder }, encoding: 'utf8' });
  if (made.status !== 0) throw new Error(made.stderr);
  await measure('10,000 blocks and 1,000 pages', folder, true);
}
process.exit(0);
