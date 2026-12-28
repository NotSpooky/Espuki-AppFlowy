// The program of the window with the page of the window (`ui/main.js`), and the messages between them that
// `src-tauri/src/main.rs` passes on. The window itself does not open:
//
//   node tests/window.mjs <program built from backend/window.espuki> [part of the name of a test]

import assert from 'node:assert/strict';
import { createInterface } from 'node:readline';
import { newFolder, outline, run, runTests } from './tools/app.mjs';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Clipboard, Writer, find, findAll, openDocument } from './tools/dom.mjs';
import { eventually } from './tools/waiting.mjs';

const program = process.argv[2];
assert(program, 'Write the path of the program.');

// What Tauri gives to the page. `ui/espuki.js` loads once, so it asks for the window that is open now.
let current;
globalThis.window = {
  __TAURI__: {
    core: { invoke: (...given) => current.invoke(...given) },
    event: { listen: (...given) => current.listen(...given) },
  },
};

async function openWindow(folder) {
  const child = run(program, { env: { ...process.env, ESPUKI_APPFLOWY_FOLDER: folder }, stdio: ['pipe', 'pipe', 'inherit'] });
  const waiting = new Map();
  const listeners = [];
  let last = 0;
  createInterface({ input: child.stdout }).on('line', (line) => {
    const [kind, target, ...content] = line.split('\t');
    if (kind === 'event') {
      for (const { name, receive } of listeners) if (name === target) receive({ payload: content.join('\t') });
    } else {
      waiting.get(target)([kind, content.join('\t')]);
      waiting.delete(target);
    }
  });
  const root = openDocument();
  root.setAttribute('id', 'page');
  current = {
    invoke: (name, { command, value }) => new Promise((resolve) => {
      // Nothing of a window runs after somebody closed it.
      if (child.stdin.writableEnded) return;
      last += 1;
      waiting.set(String(last), resolve);
      child.stdin.write(`${last}\t${command}\t${value}\n`);
    }),
    listen: async (name, receive) => { listeners.push({ name, receive }); },
  };
  // Each window runs the module again.
  await import(`../ui/main.js?${performance.now()}`);
  return {
    root,
    pid: child.pid,
    writer: new Writer(root),
    outline: () => outline(find(root, (node) => node.getAttribute?.('class') === 'document')),
    async until(isTrue, what) {
      assert(await eventually(isTrue), `This did not happen: ${what}. The page: ${root.textContent.slice(0, 500)}`);
    },
    // The window closes, and the program has time to end by itself.
    close: () => new Promise((resolve) => {
      child.once('exit', resolve);
      child.stdin.end();
    }),
  };
}

const tests = {
  async 'should show, change and keep a page in the window'() {
    const folder = await newFolder();
    const first = await openWindow(folder);
    await first.until(() => first.outline().startsWith('h1 Welcome'), 'the first page');
    first.writer.put(0, 0);
    first.writer.type('Hello. ');
    first.writer.press('Enter');
    await first.until(() => first.outline().startsWith('p Hello. \nh1 |Welcome') || first.outline().startsWith('h1 Hello. \np |Welcome'), 'two lines');
    await first.until(() => !first.writer.editor.parentNode.hasAttribute('data-waiting'), 'the answer');
    assert.equal(await first.close(), 0);
    const second = await openWindow(folder);
    await second.until(() => second.outline().startsWith('h1 Hello. \np Welcome'), 'the text again');
    assert.equal(await second.close(), 0);
  },

  async 'should never say that a connection is lost, however long the program works'() {
    const window = await openWindow(await newFolder());
    await window.until(() => window.outline().startsWith('h1 Welcome'), 'the first page');
    const states = () => ['data-disconnected', 'data-unanswered'].filter((name) => globalThis.document.documentElement.hasAttribute(name));
    process.kill(window.pid, 'SIGSTOP');
    window.writer.put(0, 0);
    window.writer.type('Hello. ');
    // A page of a server notices a silence after 13 seconds at most (`ui/client.js`).
    await new Promise((resolve) => { setTimeout(resolve, 16_000); });
    assert.deepEqual(states(), []);
    process.kill(window.pid, 'SIGCONT');
    await window.until(() => window.outline().startsWith('h1 Hello. |Welcome') && !window.writer.editor.parentNode.hasAttribute('data-waiting'), 'the letters');
    assert.deepEqual(states(), []);
    assert.equal(await window.close(), 0);
  },

  async 'should keep a pasted image in the window'() {
    const folder = await newFolder();
    const window = await openWindow(folder);
    await window.until(() => window.outline().startsWith('h1 Welcome'), 'the first page');
    const bytes = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(400_000, 7)]);
    const clipboard = new Clipboard();
    clipboard.files = [new File([bytes], 'cat.png')];
    window.writer.put(0, 0);
    window.writer.paste(clipboard);
    await window.until(() => findAll(window.root, (node) => node.localName === 'img' && node.getAttribute('src')?.startsWith('blob:')).length === 1, 'the image');
    const [name] = (await readdir(join(folder, 'files'))).filter((file) => file.endsWith('.png'));
    assert.deepEqual(await readFile(join(folder, 'files', name)), bytes);
    assert.equal(await window.close(), 0);
  },

  async 'should show a grid in the window'() {
    const window = await openWindow(await newFolder());
    const buttons = (name) => findAll(window.root, (node) => node.localName === 'button' && (node.getAttribute('aria-label') ?? node.textContent).endsWith(name));
    const cells = () => findAll(window.root, (node) => node.getAttribute?.('class') === 'cell checkbox');
    await window.until(() => buttons('Add a new page').length === 1, 'the tree');
    buttons('Add a new page')[0].dispatch('click');
    await window.until(() => buttons('Grid').length === 1, 'the kinds of page');
    buttons('Grid')[0].dispatch('click');
    await window.until(() => cells().length === 3, 'the grid');
    cells()[1].childNodes[0].dispatch('click');
    await window.until(() => findAll(window.root, (node) => node.getAttribute?.('class') === 'box done').length > 0, 'the checked box');
    assert.equal(await window.close(), 0);
  },
};

process.exit(await runTests(tests) ? 0 : 1);
