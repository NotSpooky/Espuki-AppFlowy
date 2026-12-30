// The program of the window with the page of the window (`ui/main.js`). The window itself does not open: the program of `tests/window`
// has lines in its place, whose form is in `window/src/lines.rs` of espuki-tauri.
//
//   node tests/window.mjs <program of tests/window> [part of the name of a test]

import assert from 'node:assert/strict';
import { createInterface } from 'node:readline';
import { newFolder, outline, page as pageIn, run, runTests } from './tools/app.mjs';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Clipboard, Writer, find, findAll, openDocument } from './tools/dom.mjs';
import { friendly, remind, soon } from './tools/reminders.mjs';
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
  // What the desktop shows for the app: the titles of the window, the dialogs for a folder and the messages.
  const [titles, folders, messages] = [[], [], []];
  const hear = (name, payload) => { for (const listener of listeners) if (listener.name === name) listener.receive({ payload }); };
  let last = 0;
  createInterface({ input: child.stdout }).on('line', (line) => {
    const parts = line.split('\t');
    const content = JSON.parse(parts.at(-1));
    const [kind, target] = parts;
    if (kind === 'event') hear(target, content);
    else if (kind === 'end') hear('espuki-ended', content);
    else if (kind === 'title') titles.push([target, content]);
    else if (kind === 'folder') folders.push([target, ...content]);
    else if (kind === 'message') messages.push(content);
    else {
      assert(kind === 'answer' || kind === 'refusal', line);
      const { resolve, reject } = waiting.get(target);
      waiting.delete(target);
      (kind === 'answer' ? resolve : reject)(content);
    }
  });
  const root = openDocument();
  root.setAttribute('id', 'page');
  current = {
    invoke: (name, { command, value }) => new Promise((resolve, reject) => {
      // Nothing of a window runs after somebody closed it.
      if (child.stdin.writableEnded) return;
      last += 1;
      waiting.set(String(last), { resolve, reject });
      child.stdin.write(`${last}\t${command}\t${value}\n`);
    }),
    listen: async (name, receive) => { listeners.push({ name, receive }); },
  };
  // Each window runs the module again.
  await import(`../ui/main.js?${performance.now()}`);
  return {
    root,
    titles,
    folders,
    messages,
    page: pageIn(root, [], { told: { sent: 0, answered: 0, requests: 0 }, options: {} }),
    // The person chooses a folder in a dialog, or closes it.
    choose: (number, path = null) => { child.stdin.write(`folder\t${number}\t${JSON.stringify(path)}\n`); },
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

  async 'should give the window the name of the open page as its title'() {
    const window = await openWindow(await newFolder());
    await window.until(() => window.titles.length === 1, 'the first title');
    findAll(window.root, (node) => node.localName === 'button' && node.textContent.endsWith('New page'))[0].dispatch('click');
    await window.until(() => window.titles.length === 2, 'the title of the new page');
    assert.deepEqual(window.titles, [['main', 'Getting started - AppFlowy'], ['main', 'Untitled - AppFlowy']]);
    assert.equal(await window.close(), 0);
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

  async 'should take a folder from a dialog over the window'() {
    const PATH = 'Whole path of the folder, such as /home/me/AppFlowy';
    const window = await openWindow(await newFolder());
    const { page } = window;
    await page.until(() => page.outline().startsWith('h1 Welcome'), 'the first page');
    page.press('AppFlowy');
    await page.until(() => page.offers('Move the data to another folder'), 'the workspaces');
    page.press('Move the data to another folder');
    await page.until(() => page.offers('Choose a folder'), 'the question');
    const ask = async (count) => {
      page.press('Choose a folder');
      await page.until(() => window.folders.length === count, 'the dialog');
      await page.until(() => page.button('Choose a folder').hasAttribute('disabled'), 'the wait for the person');
    };
    const isOver = () => !page.button('Choose a folder').hasAttribute('disabled');
    await ask(1);
    window.choose(0);
    await page.until(isOver, 'the end of the dialog');
    assert.equal(page.field(PATH).value, '');
    await ask(2);
    window.choose(1, '/home/Zoë/My notes');
    await page.until(() => isOver() && page.field(PATH).value === '/home/Zoë/My notes', 'the folder of the dialog');
    await ask(3);
    assert.deepEqual(window.folders, ['0', '1', '2'].map((number) => [number, 'main', 'Move the data to another folder']));
    // The window closes with a dialog that is still open.
    assert.equal(await window.close(), 0);
  },

  async 'should show a reminder as a message of the desktop while the person does something else'() {
    const { day, time } = soon();
    const window = await openWindow(await newFolder());
    const { page } = window;
    await page.until(() => page.outline().startsWith('h1 Welcome'), 'the first page');
    await page.addEmpty();
    page.writer.type('<b>1 & 2 ');
    globalThis.document.hasFocus = () => false;
    await remind(page, day, time);
    await page.until(() => window.messages.length > 0, 'the message', { time: 180_000 });
    assert.deepEqual(window.messages, [['Reminder', `<b>1 & 2 @${friendly(day)} ${time}`]]);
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
