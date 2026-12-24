// Random writing at full speed, without waiting for answers: the page has to end with the document that the disk has.
//
//   node tests/random.mjs <program built from backend/browser.espuki> [part of the name of a test]
//
// A failure gives its seed, and the same seed does the same again.

import assert from 'node:assert/strict';
import { newFolder, openPage, runTests, start } from './tools/app.mjs';

const program = process.argv[2];
assert(program, 'Write the path of the program.');

const words = ['a', 'Some words ', '- ', '# ', '> ', '[] ', '1. ', '**b** ', '`c` ', '/', '--', 'é😀', '" ', ' ', '```'];

function randomFrom(seed) {
  let now = seed;
  return (limit) => {
    now = (now * 1103515245 + 12345) % 2147483648;
    return Math.floor(now / 65536) % limit;
  };
}

const withoutCaret = (outline) => outline.replaceAll('|', '').replace(/ $/gm, '');

function act(random, page, writer) {
  const { texts } = writer;
  const kind = random(20);
  if (kind < 9) writer.type(words[random(words.length)]);
  else if (kind < 11) writer.press('Enter', { shiftKey: random(5) === 0 });
  else if (kind === 11) writer.press('Backspace');
  else if (kind === 12) writer.press('Delete');
  else if (kind === 13) writer.press('Tab', { shiftKey: random(3) === 0 });
  else if (kind === 14) writer.press('z', { ctrlKey: true, shiftKey: random(3) === 0 });
  else if (kind === 15) writer.compose(['x', 'xy', 'z']);
  else if (kind === 16) writer.press('b', { ctrlKey: true });
  else if (texts.length > 0) {
    const place = random(texts.length);
    const other = kind === 19 ? random(texts.length) : place;
    // A caret is never inside a character.
    const spot = (text) => [...text].slice(0, random([...text].length + 1)).join('').length;
    writer.put(place, spot(texts[place].textContent), other, spot(texts[other].textContent));
  }
}

async function round(seed) {
  const random = randomFrom(seed);
  const folder = await newFolder();
  const app = await start(program, folder);
  const page = await openPage(app.line.replace('Open ', ''));
  await page.until(() => page.outline() !== '', 'the first page');
  const { writer } = page;
  writer.put(0, 0);
  for (let turn = 0; turn < 150; turn += 1) {
    act(random, page, writer);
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

const tests = Object.fromEntries(Array.from({ length: 8 }, (_, group) => [
  `should have the same document in the page and on the disk after random writing, part ${group + 1}`,
  async () => { for (let turn = 0; turn < 5; turn += 1) await round(group * 100 + turn + 1); },
]));

process.exit(await runTests(tests) ? 0 : 1);
