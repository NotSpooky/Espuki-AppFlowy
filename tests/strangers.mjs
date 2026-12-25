// What a stranger could send to the app: files of a workspace with other values in them, pages that somebody pastes or
// imports, and messages that the page never sends. The app can refuse any of them, and it never ends because of one.
//
//   node tests/strangers.mjs <program built from backend/browser.espuki> [part of the name of a test]
//
// A failure gives its seed, and the same seed does the same again, also on a computer with much to do. Only the clock
// changes something: the time of now in a cell, and the icon of the button "Random".

import assert from 'node:assert/strict';
import { cp, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { newFolder, openPage, runTests, start } from './tools/app.mjs';
import { Clipboard } from './tools/dom.mjs';
import { changeKeptFile } from './tools/kept_files.mjs';
import { parts, randomFrom, use, write } from './tools/presses.mjs';
import { zip } from './tools/zip.mjs';

const program = process.argv[2];
assert(program, 'Write the path of the program.');

const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const document = `# All

## Two
Some **bold** and [link](https://example.org) with [Other](Other.md).
- a
  - b
5. five
6. six
- [ ] to do
- [x] done
> quote
> - inside

<aside>
💡 callout
</aside>

\`\`\`js
code
\`\`\`
---
| a | b |
| - | - |
| 1 | $x^2$ |

$$
\\frac{a}{b}
$$

Of $\\pi r^2$ and $\\wrong$

![view](view.png)

[paper](paper.pdf)

[T](T.csv)
`;
const files = [
  { path: 'All.md', data: document },
  { path: 'Other.md', data: '# Other\n\nWords' },
  { path: 'view.png', data: pixel },
  { path: 'paper.pdf', data: '%PDF' },
  { path: 'T_all.csv', data: 'Name,Kind,Tags,Due,Count,Done\nWrite,a,"x,y",2026-12-24,1.5,Yes\nRead,b,"y,z",2026-12-25,2,No\nSend,a,x,,3,No\n' },
  { path: 'T/Write.md', data: '# Write\n\nKind: a\n\nThe first draft.' },
];

// A workspace with every kind of block, and a database that somebody changed at random.
async function madeWorkspace(seed) {
  const random = randomFrom(seed);
  const folder = await newFolder();
  const app = await start(program, folder);
  const page = await openPage(app.line.replace('Open ', ''));
  await page.until(() => page.outline() !== '', 'the first page');
  page.press('Add a new page');
  const field = () => page.all((node) => node.getAttribute('type') === 'file')[0];
  await page.until(field, 'the field for a file');
  field().files = [new File([zip(files)], 'All.zip')];
  field().dispatch('change');
  await page.until(() => page.has('Imported pages'), 'the import');
  await page.until(() => page.tree().includes('T'), 'the pages');
  page.press('T');
  await page.until(() => page.fields().includes('Due'), 'the database');
  await page.settled();
  for (let turn = 0; turn < 60; turn += 1) {
    const found = parts(page.dialog() ?? page.all('.row-window')[0] ?? page.all((node) => node.localName === 'article')[0]);
    use(random, found[random(found.length)], found.filter((node) => node.getAttribute('draggable') === 'true'));
    await page.apart();
  }
  await page.leave();
  await app.stop();
  return folder;
}

// Another folder with the same workspace. The list of workspaces has the path of the folder.
async function copyOf(made) {
  const folder = await newFolder();
  await cp(made, folder, { recursive: true });
  await changeKeptFile(join(folder, 'workspaces.txt'), (values) => {
    for (const [place, value] of values.entries()) values[place] = JSON.parse(JSON.stringify(value).replaceAll(made, folder));
  });
  return folder;
}

const numbers = [0, 1, -1, 2, 99, 1e9, 2 ** 53 - 1, 2 ** 53, -(2 ** 53), 1.8446744073709552e19, 1e300, 1.5];

const texts = ['', 'x', '1-1', '\u{0}', 'a'.repeat(3000), '\uFFFC'];
const isName = (value) => /^[0-9a-f]{16}(-\d+)+$/.test(value);

// Another value in the place of one of a JSON value, which may be an object, a list or a name of the same file. Most of them
// have the type of the one before, because the reader refuses the others at once.
function changed(random, value) {
  const spots = [];
  const look = (holder) => {
    for (const key of Object.keys(holder)) {
      spots.push([holder, key]);
      if (holder[key] !== null && typeof holder[key] === 'object') look(holder[key]);
    }
  };
  look(value);
  if (spots.length === 0) return;
  const [holder, key] = spots[random(spots.length)];
  const old = holder[key];
  const kindOf = (each) => (Array.isArray(each) ? 'list' : isName(each) ? 'name' : typeof each);
  const isWild = random(5) === 0;
  const others = spots.map(([each, name]) => each[name]).filter((each) => isWild || kindOf(each) === kindOf(old));
  const way = random(5);
  if (way === 0 && (Array.isArray(holder) || isWild)) { if (Array.isArray(holder)) holder.splice(Number(key), 1); else delete holder[key]; }
  else if (way === 1 && Array.isArray(holder)) holder.splice(random(holder.length + 1), 0, structuredClone(old));
  else if (typeof old === 'number' && way < 4) holder[key] = numbers[random(numbers.length)];
  else if (typeof old === 'boolean') holder[key] = !old;
  else if (kindOf(old) === 'string' && way < 4) holder[key] = texts[random(texts.length)];
  else holder[key] = structuredClone(others[random(others.length)]);
}

// Changes a file of the app at random.
async function changeFile(random, folder) {
  const names = (await readdir(folder, { recursive: true })).filter((name) => name.endsWith('.txt') && !name.startsWith('files')).sort();
  const file = join(folder, names[random(names.length)]);
  await changeKeptFile(file, (values) => {
    for (let turn = 0; turn <= random(2); turn += 1) changed(random, values[values.length === 1 ? 0 : 1 + random(values.length - 1)]);
  });
  return file;
}

// What a widget of the page says when it fails. The page goes on without it, so nobody would see it here.
const failures = [];
const { error } = console;
console.error = (...words) => { if (/^The widget/.test(words[0])) failures.push(words.map((word) => word.stack ?? word).join(' ')); else error(...words); };

// Whether the app says somewhere that a file is not one of its own.
const refuses = (page) => /could not (be )?read|cannot be (read|opened)|cannot read/i.test(page.root.textContent);

// Opens every page and presses here and there. It gives whether the app refused a file.
async function lookAround(random, app, page, seed) {
  let hasRefused = false;
  const isAlive = () => {
    assert.equal(app.errors(), '', `The program failed with the seed ${seed}.`);
    assert.deepEqual(failures, [], `The page failed with the seed ${seed}.`);
    hasRefused ||= refuses(page);
  };
  await page.until(() => page.root.textContent !== '' && !page.has('Opening...') || app.errors() !== '', 'the app');
  await page.settled();
  isAlive();
  const rows = () => page.all('.page-name');
  for (let turn = 0; turn < 6; turn += 1) {
    if (rows().length > 0) rows()[random(rows().length)].dispatch('click');
    await page.settled();
    isAlive();
    for (let press = 0; press < 5; press += 1) {
      const found = parts(page.dialog() ?? page.all('.row-window')[0] ?? page.all((node) => node.localName === 'article')[0] ?? page.root);
      if (found.length > 0) use(random, found[random(found.length)], found);
      await page.apart();
      isAlive();
    }
    if (page.dialog() && page.offers('Close')) page.press('Close');
    await page.settled();
    isAlive();
  }
  return hasRefused;
}

async function withChangedFiles(seeds) {
  const made = await madeWorkspace(seeds[0]);
  let refused = 0;
  for (const seed of seeds) {
    const random = randomFrom(seed);
    const folder = await copyOf(made);
    const file = await changeFile(random, folder);
    const app = await start(program, folder).catch((problem) => assert.fail(`The program did not start with the seed ${seed} and another ${file}. ${problem.message}`));
    const page = await openPage(app.line.replace('Open ', ''));
    try { if (await lookAround(random, app, page, seed)) refused += 1; } catch (problem) { throw new Error(`Seed ${seed}, with another ${file}. ${problem.message}`); }
    page.close();
    await app.stop();
  }
  // This says nothing when the app takes the files for damaged ones.
  if (process.env.SEEDS) console.error(`refused ${refused}`);
  assert(refused < seeds.length, `The app refused ${refused} of ${seeds.length} files.`);
}

// A page of the app, with every class that has a number or a name in it (`backend/own_pages.espuki`).
const copied = '<div class="af-document"><ol class="af-numbered" start="7"><li>seven</li></ol><p class="af-paragraph af-align-center">middle</p>'
  + '<table class="af-table"><tr><td class="af-wide-200">a</td><td class="af-wide-90 af-on-red">b</td></tr></table>'
  + '<div class="af-columns"><div class="af-column">left</div><div class="af-column">right</div></div></div>';

// Everything that a person can do in the open page, with messages in other forms than the ones of the page.
async function withChangedMessages(seeds, share) {
  const made = await madeWorkspace(seeds[0]);
  for (const seed of seeds) {
    const random = randomFrom(seed);
    const folder = await copyOf(made);
    const app = await start(program, folder);
    // The place of the element, what happened there and what the page tells about it. The number and the version stay.
    let messages = 0;
    const change = (event) => {
      const { path, name, detail } = event;
      const told = { path, name, detail };
      // The page sends its messages when the program answered others, so what a message becomes only depends on how many there were.
      // A page that starts again counts its messages from the start, and would send the same wrong one for ever.
      const twist = randomFrom(`${seed} ${messages}`);
      messages += 1;
      if (twist(100) < share) changed(twist, twist(4) > 0 && typeof detail === 'object' ? detail : told);
      Object.assign(event, told);
    };
    const page = await openPage(app.line.replace('Open ', ''), { change });
    const isAlive = () => {
      assert.equal(app.errors(), '', `The program failed with the seed ${seed}.`);
      // A page that says other things than what happened there gets answers that do not fit.
      if (share === 0) assert.deepEqual(failures, [], `The page failed with the seed ${seed}.`);
    };
    await page.until(() => page.all('.page-name').length > 0, 'the app');
    await page.settled();
    for (let turn = 0; turn < 60; turn += 1) {
      const names = page.all('.page-name');
      const found = parts(page.dialog() ?? page.all('.row-window')[0] ?? page.all((node) => node.localName === 'article')[0] ?? page.root);
      const kind = random(12);
      if (kind === 0) names[random(names.length)]?.dispatch('click');
      else if (page.dialog() || kind < 6) { if (found.length > 0) use(random, found[random(found.length)], found); }
      else if (page.writer.editor && kind < 11) write(random, page.writer);
      else if (page.writer.editor) {
        const clipboard = new Clipboard();
        clipboard.setData('text/html', copied);
        clipboard.setData('text/plain', 'words');
        page.writer.paste(clipboard);
      }
      // Between two waits everything happens at once, so no answer comes in the middle.
      if (random(3) === 0) await page.apart();
      isAlive();
    }
    await page.settled();
    isAlive();
    page.close();
    await app.stop();
  }
}

const OFFSET = Number(process.env.SEEDS ?? 0);
const seedsOf = (group, count) => Array.from({ length: count }, (_, place) => (OFFSET + group) * 1000 + place + 1);

const inParts = (count, name, act) => Object.fromEntries(Array.from({ length: count }, (_, group) => [`${name}, part ${group + 1}`, () => act(group)]));

const tests = {
  ...inParts(8, 'should go on when the files of the workspace have other values', (group) => withChangedFiles(seedsOf(group, 20))),
  ...inParts(4, 'should answer everything that a person presses and writes in a document', (group) => withChangedMessages(seedsOf(group + 10, 10), 0)),
  ...inParts(4, 'should go on when the page says what it never says', (group) => withChangedMessages(seedsOf(group + 20, 10), 20)),
};

process.exit(await runTests(tests) ? 0 : 1);
