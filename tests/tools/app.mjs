// The app over its real server, for tests in Node: a folder for the workspace, the program, and pages of a browser that is
// `dom.mjs`. It comes from `tests/tools/browser.mjs` of espuki-html.

import assert from 'node:assert/strict';
import http from 'node:http';
import { createInterface } from 'node:readline';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, rmSync } from 'node:fs';
import { mkdtemp, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect } from '../../ui/client.js';
import { Clipboard, find, findAll, openDocument, Writer } from './dom.mjs';
import { eventually } from './waiting.mjs';

// The program that the tests of a file use, the first argument after its name.
export const program = process.argv[2];
assert(program, 'Write the path of the program.');

// The folders of a test go away when it ends, also the ones that it made read-only.
const folders = new Set();

export async function newFolder() {
  const folder = await mkdtemp(join(tmpdir(), 'espuki-appflowy-'));
  folders.add(folder);
  return folder;
}

function forget(folder) {
  for (const name of ['pages', 'rows', 'files', '.']) if (existsSync(join(folder, name))) chmodSync(join(folder, name), 0o700);
  rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
}

// No program of a test stays when the test ends, however it does.
const running = new Set();
process.on('exit', () => {
  for (const child of running) child.kill('SIGKILL');
  for (const folder of folders) forget(folder);
});
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(1));

export function run(program, options) {
  const child = spawn(program, [], options);
  running.add(child);
  child.once('exit', () => running.delete(child));
  return child;
}

// The folders of `PATH` with programs of the desktop have others too, so the tests get a folder with the ones that the app needs.
let ownPath = null;
async function withoutDesktop() {
  ownPath ??= programFolder({});
  return ownPath;
}

// A folder for `PATH` with `ls` and with some programs as scripts of a shell, by their names.
export async function programFolder(scripts) {
  const folder = await newFolder();
  await symlink('/bin/ls', join(folder, 'ls'));
  for (const [name, script] of Object.entries(scripts)) await writeFile(join(folder, name), `#!/bin/sh\n${script}\n`, { mode: 0o755 });
  return folder;
}

// Runs the app over the files of a folder, and gives its address, or what it says when it ends before that.
export async function start(folder, variables = {}) {
  const child = run(program, {
    cwd: fileURLToPath(new URL('../..', import.meta.url)),
    // The tests show no message and no dialog on the desktop of who runs them.
    env: { ...process.env, PATH: await withoutDesktop(), ESPUKI_APPFLOWY_FOLDER: folder, ...variables },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let errors = '';
  child.stderr.on('data', (part) => { errors += part; });
  const line = await new Promise((resolve, reject) => {
    createInterface({ input: child.stdout }).once('line', resolve);
    child.once('exit', (status) => reject(new Error(`The program ended with ${status}. ${errors}`)));
  });
  const ended = new Promise((resolve) => { child.once('exit', resolve); });
  child.once('exit', (status, signal) => { if (signal === null) console.error(`The program ended with ${status}. ${errors}`); });
  return { address: line.replace('Open ', ''), folder, variables, errors: () => errors, pid: child.pid, stop(signal = 'SIGKILL') { child.kill(signal); return ended; } };
}

// The pages of the tests are of one browser, which has the cookies of each site.
const jars = new Map();

// The page of each name that a server gave: how it asks its server, what it told, and whether somebody closed it. All the pages share
// one process here, with the `fetch` and the `EventSource` of the last one, and each page asks its server by itself whether it is there.
// A browser runs nothing more of a page that somebody closed, so its requests never get an answer.
const pageOf = new Map();

// Opens a page of a program that runs. With `delay`, what the page says takes so many milliseconds to reach the program, as on
// a computer with much to do. `change` changes an event before the program gets it. `meanwhile` is what happens between the
// answer of the program and the script of the page.
export async function openPage(address, options = {}) {
  const site = new URL(address);
  const cookies = jars.get(site.host) ?? new Map();
  jars.set(site.host, cookies);
  const request = (path, options) => {
    const cookie = [...cookies].map(([name, value]) => `${name}=${value}`).join('; ');
    return http.request({ host: site.hostname, port: site.port, path, headers: { ...cookie && { cookie }, origin: site.origin }, agent: false, ...options });
  };
  const ask = (path, { method = 'GET', body, signal } = {}) => new Promise((resolve, reject) => {
    // The page says why it does not wait any more.
    const fail = (problem) => reject(signal?.aborted ? signal.reason : problem);
    const asked = request(path, { method, signal });
    asked.on('response', (answer) => {
      for (const line of answer.headers['set-cookie'] ?? []) cookies.set(...line.split(';')[0].split('='));
      let text = '';
      answer.setEncoding('utf8');
      answer.on('data', (part) => { text += part; });
      answer.on('end', () => resolve({ status: answer.statusCode, text }));
      answer.on('error', fail);
    });
    asked.on('error', fail);
    asked.end(body);
  });
  await ask(site.pathname + site.search);
  const [, attributes, inHead, content] = /<html([^>]*)><head>(.*)<\/head><body>(.*)<\/body>/s.exec((await ask('/')).text);
  await options.meanwhile?.();
  const streams = [];
  // The last event that the page told, the last one that the program answered, and the requests on their way.
  const told = { sent: 0, answered: 0, requests: 0 };
  const own = { request, ask, streams, told, options, isClosed: false };
  const root = openDocument(content, inHead, attributes);
  globalThis.EventSource = class {
    #heard = {};

    constructor(path) {
      const from = pageOf.get(new URL(path, site).searchParams.get('session')) ?? own;
      if (from.isClosed) return;
      from.streams.push(this);
      const fail = () => { if (!this.isClosed) this.#heard.error(); };
      this.request = from.request(path);
      this.request.on('response', (answer) => {
        if (answer.statusCode !== 200) { fail(); return; }
        let rest = '';
        answer.setEncoding('utf8');
        answer.on('data', (part) => {
          const events = (rest + part).split('\n\n');
          rest = events.pop();
          for (const event of events) {
            if (event.startsWith(':')) continue;
            const fields = Object.fromEntries(event.split('\n').map((line) => /^(\w+): (.*)$/s.exec(line).slice(1)));
            if (fields.event === 'session') pageOf.set(fields.data, from);
            if (fields.event === undefined) from.told.answered = Math.max(from.told.answered, JSON.parse(fields.data).answered ?? 0);
            this.#heard[fields.event ?? 'message']({ data: fields.data });
          }
        });
        answer.on('close', fail);
      });
      this.request.on('error', fail);
      this.request.end();
    }

    addEventListener(name, hear) { this.#heard[name] = hear; }

    close() { this.isClosed = true; this.request?.destroy(); }
  };
  globalThis.fetch = async (path, { method, body: written, signal } = {}) => {
    // A module asks for a file beside it, which here is on the disk, and in a browser on the server.
    const isFile = path instanceof URL && path.protocol === 'file:';
    const name = isFile ? undefined : /^\/(?:events|files|visitor)\/(\w+)/.exec(path)?.[1];
    const { ask, told, options, isClosed } = pageOf.get(name) ?? own;
    if (isClosed) return new Promise(() => {});
    let body = written;
    // Without messages, a request only asks whether the page is there.
    if (String(path).startsWith('/events/') && body !== '') {
      const messages = body.split('\n').map((line) => JSON.parse(line));
      for (const { event } of messages) {
        if (!event) continue;
        told.sent = Math.max(told.sent, event.number);
        options.change?.(event);
      }
      body = messages.map((message) => JSON.stringify(message)).join('\n');
    }
    told.requests += 1;
    try {
      if (options.delay && !isFile) await new Promise((resolve) => { setTimeout(resolve, options.delay); });
      const answer = await ask(isFile ? path.href.slice(new URL('../../ui', import.meta.url).href.length) : path, { method, body, signal });
      if (pageOf.get(name)?.isClosed) return new Promise(() => {});
      // The page starts again after a message that the program refuses, and counts from the start.
      if (answer.status >= 400) Object.assign(told, { sent: 0, answered: 0 });
      return { ...answer, ok: answer.status === 200, statusText: '', json: async () => JSON.parse(answer.text) };
    } finally {
      told.requests -= 1;
    }
  };
  globalThis.addEventListener = () => {};
  globalThis.scrollTo = () => {};
  globalThis.location = Object.assign(new URL(site.origin), { assign() {}, reload() {} });
  globalThis.history = { pushState() {} };
  connect(root);
  const { document, EventSource, fetch, location } = globalThis;
  assert(await eventually(() => root.hasAttribute('data-joined')), `The page did not start: ${root.textContent}`);
  return page(root, streams, own, () => Object.assign(globalThis, { document, EventSource, fetch, location }));
}

// What a page gives to the clipboard outside of a copy event.
const clipboard = { text: '', async writeText(text) { this.text = text; } };
Object.defineProperty(globalThis, 'navigator', { value: { clipboard }, configurable: true });

const withoutCaret = (text) => text.replaceAll('|', '').replace(/ $/gm, '');

// Presses something in the menu that a page has in the tree.
export async function inMenu(page, name, action) {
  page.press(`Remove, rename, and more...: ${name}`);
  await page.until(() => page.has('Collapse all subpages'), 'the menu of the page');
  page.press(action);
  await page.until(() => !page.has('Collapse all subpages'), 'no menu');
}

// The app over the files of a folder, with a page that shows it. The options are the ones of `openPage`.
export async function openApp(folder, { variables, ...options } = {}) {
  const app = await start(folder, variables);
  return { app, page: await openPage(app.address, options) };
}

// The app of a person who never used it.
export async function openNew(options) {
  const now = await openApp(await newFolder(), options);
  await now.page.until(() => now.page.outline().startsWith('h1 Welcome'), 'the first page');
  return now;
}

// The person leaves the page, and then the app stops.
export async function leave({ app, page }) {
  await page.leave();
  await app.stop();
}

// The same, and then the app starts again with the same files.
export async function again(now, options) {
  await leave(now);
  return openApp(now.app.folder, { variables: now.app.variables, ...options });
}

// Opens the app with a new empty page, does something there, and checks that a new page of the browser gets from the disk
// what this one shows.
export async function inNewPage(act, { reopen = async () => {}, ...options } = {}) {
  const { app, page } = await openNew(options);
  await page.addEmpty();
  try {
    await act(page, page.writer, app.folder);
    await leave({ app, page });
    const before = withoutCaret(page.outline());
    const next = await openApp(app.folder, { variables: app.variables });
    await next.page.until(() => next.page.outline() !== '', 'the page after the app started again');
    // The program draws the parts of the document in a second answer.
    await next.page.settled();
    assert.equal(withoutCaret(next.page.outline()), before);
    await reopen(next.page);
    next.page.close();
    await next.app.stop();
  } finally {
    page.close();
    await app.stop();
  }
}

// The text of an element, with the signs that the styles draw.
const textOf = (node) => node.data ?? node.getAttribute?.('data-sign') ?? node.childNodes.map(textOf).join('');

function choose(field, files) {
  field.files = files;
  field.dispatch('change');
}

// What a test does in a page. `show` puts it in front again after the test opened another one.
export function page(root, streams, own, show) {
  const { told, options } = own;
  // The elements for which a check gives true, or that have a class, as `.block`.
  const all = (check) => (typeof check === 'string' ? root.querySelectorAll(check) : findAll(root, (node) => node.localName !== undefined && check(node)));
  // The words of a button without its signs.
  const said = (node) => node.data ?? (node.getAttribute?.('aria-hidden') === 'true' ? '' : node.childNodes.map(said).join(''));
  const words = (node) => said(node).trim();
  const named = (name) => all((node) => (node.localName === 'button' || node.getAttribute('role') === 'button') && (node.getAttribute('aria-label') ?? words(node)) === name);
  return {
    root,
    show,
    all,
    writer: new Writer(root, options),
    has: (text) => root.textContent.includes(text),
    button(name, place = 0) {
      const found = named(name).at(place);
      assert(found, `There is no button "${name}". The page: ${root.textContent.slice(0, 2000)}`);
      return found;
    },
    offers: (name) => named(name).length > 0,
    press(name, place) { this.button(name, place).dispatch('click'); },
    // A new page of a kind, inside another one if there is one.
    async add(kind = 'Document', around) {
      this.press(around ? `Quickly add a page inside: ${around}` : 'Add a new page');
      await this.until(() => all((node) => node.localName === 'dialog').length === 1, 'the kinds of page');
      // The page under the dialog can have a button with the same name, such as the view of a grid.
      this.press(kind, -1);
      await this.until(() => all((node) => node.localName === 'dialog').length === 0, 'the new page');
    },
    // A new grid with a name, which has three empty rows.
    async addGrid(name) {
      await this.add('Grid');
      await this.until(() => this.grid && this.rows().length === 3, 'the grid');
      this.fill('Page name', name);
      await this.until(() => this.tree().includes(name), 'its name');
    },
    // A new document with the caret in its empty line.
    async addEmpty() {
      await this.add();
      await this.shows('p');
      this.writer.put(0, 0);
    },
    // Writes a `/` and some letters where the caret is, and takes the first block that the menu offers for them.
    async insert(letters, name) {
      this.writer.type(`/${letters}`);
      await this.until(() => this.panel('Blocks')?.textContent.includes(name), 'the menu');
      this.writer.press('Enter');
    },
    // The menu of the block with something, which the button beside it opens.
    async openBlockMenu(node) {
      node.dispatch('pointermove', { pointerType: 'mouse' });
      this.press('Click to open menu. Drag to move');
      await this.until(() => this.panel('Actions of the block'), 'the menu of the block');
    },
    // Moves the block beside the pointer before the first one, with the button beside it.
    dragToTop() {
      const grip = this.button('Click to open menu. Drag to move');
      const [first] = all((node) => node.getAttribute('class') === 'line');
      grip.dispatch('dragstart', { dataTransfer: new Clipboard() });
      first.dispatch('dragover', { clientY: 21, clientX: 20 });
      first.dispatch('drop');
      grip.dispatch('dragend');
    },
    // Deletes what is in the trash, which the page shows.
    async emptyTrash() {
      this.press('Delete All');
      await this.until(() => this.has('This action cannot be undone'), 'the question');
      this.press('Delete All', -1);
      await this.until(() => this.has('No pages or spaces in Trash'), 'an empty trash');
    },
    // From the page of a row to the view where it was.
    goBack() { all((node) => node.localName === 'button' && (node.getAttribute('aria-label') ?? node.textContent).startsWith('Back to'))[0].dispatch('click'); },
    // Gives some files to the app, as a person who chooses them for a new page.
    async importFiles(...files) {
      this.press('Add a new page');
      const field = () => all((node) => node.getAttribute('type') === 'file')[0];
      await this.until(field, 'the field for a file');
      choose(field(), files);
    },
    // Chooses some files in the field with a label, as a person does in the dialog of the browser.
    give(label, ...files) { choose(this.field(label), files); },
    // Writes in a cell as a person with a keyboard: a press, the letters and Enter.
    async writeInCell(row, name, text) {
      const field = () => this.cell(row, name).querySelector('.cell-input');
      this.cell(row, name).querySelector('button').dispatch('click');
      await this.until(field, `the field of ${name}`);
      field().value = text;
      field().dispatch('input');
      field().parentNode.dispatch('submit');
      await this.until(() => !field(), `the text in ${name}`);
    },
    field: (label) => all((node) => ['input', 'textarea'].includes(node.localName) && node.getAttribute('aria-label') === label)[0],
    fill(label, text) {
      const field = this.field(label);
      field.value = text;
      field.dispatch('input');
      return field;
    },
    // Presses Enter in a field, after writing a text there when one comes.
    send(label, text) { (text === undefined ? this.field(label) : this.fill(label, text)).parentNode.dispatch('submit'); },
    // The names in the tree, with a space for each page around them.
    // The settings, and one of their pages.
    async openSettings(name) {
      this.press('Settings');
      await this.until(() => this.has('Appearance'), 'the settings');
      if (name === undefined) return;
      const item = () => this.dialog()?.querySelector('.settings-pages')?.querySelectorAll('button').find((one) => one.textContent === name);
      await this.until(() => item() !== undefined, 'the settings');
      item().dispatch('click');
      await this.until(() => item()?.getAttribute('aria-current') === 'page', `the page ${name}`);
    },
    tree() {
      const [nav] = all((node) => node.getAttribute('class')?.startsWith('tree'));
      if (!nav) return [];
      return findAll(nav, (node) => node.getAttribute?.('class') === 'page-text').map((node) => {
        let depth = -1;
        for (let at = node; at !== nav; at = at.parentNode) if (at.localName === 'ul') depth += 1;
        return ' '.repeat(depth) + node.textContent;
      });
    },
    outline: () => outline(find(root, (node) => node.getAttribute?.('class') === 'document')),
    // The same without the caret.
    plain() { return withoutCaret(this.outline()); },
    async until(isTrue, what, options) {
      if (await eventually(isTrue, options)) return;
      assert.fail(`This did not happen: ${what}. The page: ${this.outline()}\n${root.textContent.slice(0, 1000)}`);
    },
    async shows(expected) {
      try {
        await this.until(() => this.outline() === expected, 'the document');
      } catch {
        assert.equal(this.outline(), expected);
      }
    },
    // The grid of a database: the names of its fields, and the texts of the rows that the page has.
    get grid() { return all('.grid')[0]; },
    fields: () => all((node) => node.getAttribute('class') === 'grid-field').map((field) => field.querySelector('.field-text').textContent),
    rows: () => all((node) => node.getAttribute('class') === 'grid-row').map((row) => row.querySelectorAll('.cell').map((cell) => {
      const box = cell.querySelector('.box');
      if (box) return box.getAttribute('class').includes('done') ? '☑' : '☐';
      return cell.querySelector('.cell-input')?.value ?? textOf(cell);
    }).join('|')),
    cell(row, name) {
      const cells = all((node) => node.getAttribute('class') === 'grid-row')[row].querySelectorAll('.cell');
      return cells[this.fields().indexOf(name)];
    },
    // A key where the focus is.
    key(key, details = {}) {
      return globalThis.document.activeElement.dispatch('keydown', { key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...details });
    },
    // The columns of a board: the name of each one and its cards.
    board: () => all((node) => node.getAttribute('class') === 'group').map((group) => [
      group.querySelector('.group-name').textContent, ...group.querySelectorAll('.card-title').map((title) => title.textContent),
    ].join(': ')),
    // What is open over the page. The window with a row is a page of its own.
    dialog: () => all((node) => node.localName === 'dialog' && node.getAttribute('class') !== 'row-window')[0],
    // A menu of the document by its name.
    panel: (name) => all('.panel').find((node) => node.getAttribute('aria-label') === name),
    // The place of the text with the caret among all the texts of the document.
    caret: () => all('.text').findIndex((node) => node.contains(globalThis.document.selection.focusNode)),
    // Whether something is on its way to the program.
    get isWaiting() { return all('[data-waiting]').length > 0; },
    get copiedText() { return clipboard.text; },
    // Opens a panel, does something there and closes it.
    async inPanel(name, act) {
      if (typeof name === 'string') this.press(name);
      else name();
      await this.until(() => this.dialog() !== undefined, `the panel ${name}`);
      await act(this.dialog());
      if (this.dialog()) this.press('Close');
      await this.until(() => this.dialog() === undefined, 'no panel');
    },
    // Chooses an item of a field `select` by its text.
    choose(label, text) {
      const field = all((node) => node.localName === 'select' && node.getAttribute('aria-label') === label)[0];
      assert(field, `There is no field "${label}". The page: ${root.textContent.slice(0, 2000)}`);
      const option = field.childNodes.find((node) => node.textContent === text);
      assert(option, `The field "${label}" does not have "${text}".`);
      field.value = option.getAttribute('value');
      field.dispatch('change');
    },
    // Waits until the program answered everything that the person did, and the page told nothing more because of an answer.
    async settled() {
      for (let quiet = 0; quiet < 3;) {
        await this.until(() => told.requests === 0 && told.answered >= told.sent, 'the answer of the program to everything');
        quiet += 1;
        await new Promise((resolve) => { setTimeout(resolve, 5); });
        if (told.requests > 0 || told.answered < told.sent) quiet = 0;
      }
    },
    // Waits until the next change is a step of its own for undo, on a computer with much to do too. Changes that follow each
    // other within 50 milliseconds are one (`backend/history.espuki`).
    async apart() {
      await this.settled();
      await new Promise((resolve) => { setTimeout(resolve, 50); });
    },
    // The last messages reach the program before the person leaves.
    async leave() {
      await this.settled();
      await new Promise((resolve) => { setTimeout(resolve, 100); });
      this.close();
    },
    close() {
      own.isClosed = true;
      for (const stream of streams) stream.close();
    },
  };
}

// The text of a formula that has a drawing, or what the page shows in its place.
const formulaIn = (node) => (node.querySelector('annotation') ?? node).textContent;

const words = { paragraph: 'p', heading: 'h', bulleted: 'b', numbered: 'n', todo: 't', toggle: 'g', quote: 'q', callout: 'c', code: 'code' };
// The kinds without a text, as `tests/tools/block_words.espuki` writes them.
const others = {
  divider: () => '---',
  table: ({ style }) => `table ${style.getPropertyValue('--columns').replaceAll('px', '')}`,
  row: () => 'row',
  cell: (block) => ['cell', ...['data-background', 'data-align'].map((name) => block.getAttribute(name)).filter(Boolean)].join(' '),
  columns: () => 'columns',
  column: ({ style }) => `column ${style.getPropertyValue('flex').split(' ')[0]}`,
  page: (block) => `page ${block.querySelector('.page-text').textContent}`,
  database: () => 'database',
  image: (block) => ['image', block.querySelector('img')?.getAttribute('src').split(':')[0] ?? block.querySelector('.picture').textContent, block.querySelector('.picture').style.width, block.getAttribute('data-align')].filter(Boolean).join(' '),
  gallery: (block) => ['gallery', block.querySelector('.grid') && 'grid', `${block.querySelectorAll('.gallery-choice').length || block.querySelectorAll('.picture').length} images`].filter(Boolean).join(' '),
  file: (block) => `file ${block.querySelector('.file-name').textContent}`,
  formula: (block) => `formula ${formulaIn(block)}`,
  outline: (block) => ['outline', ...block.querySelectorAll('.outline-item').map((item) => item.textContent)].join(' / '),
};
const signs = { bold: 'b', italic: 'i', underline: 'u', strikethrough: 's', code: 'm' };

// The document that the page shows, as `outline.espuki` writes the one of the program.
export function outline(node, margin = '') {
  if (!node) return '';
  const { selection } = globalThis.document;
  const lines = [];
  for (const block of node.childNodes) {
    const [line, inside] = block.childNodes;
    const kind = block.getAttribute('data-kind');
    if (others[kind]) {
      lines.push(`${margin}${others[kind](block)}`);
      const parts = ['outline', 'divider', 'page', 'database', 'image', 'gallery', 'file', 'formula'].includes(kind) ? '' : outline(inside, `${margin}  `);
      if (parts) lines.push(parts);
      continue;
    }
    const text = findAll(line, (each) => each.getAttribute?.('class') === 'text')[0];
    const letters = (text?.childNodes ?? []).map((run) => {
      const classes = (run.getAttribute?.('class') ?? '').split(' ').slice(1);
      const caret = selection.focusNode !== null && run.contains(selection.focusNode) ? selection.focusOffset : null;
      const mention = run.getAttribute?.('data-mention');
      const data = ['page', 'block'].includes(mention) ? `[${run.querySelector('.page-text').textContent}]` : mention === 'formula' ? `$${formulaIn(run)}$` : textOf(run);
      // The browser leaves an empty element where it took the letters away.
      if (data === '' && caret === null) return '';
      const shown = caret === null || caret > data.length ? data : `${data.slice(0, caret)}|${data.slice(caret)}`;
      const { color, background, 'font-family': font, 'font-size': size } = run.style ?? {};
      const own = [color, background && `on ${background}`, font && `font ${font.replaceAll('"', '')}`, size && `size ${size.replace('px', '')}`].filter(Boolean);
      const style = [...classes.map((name) => signs[name] ?? name), ...own, ...run.localName === 'a' ? [`l ${run.getAttribute('href')}`] : []].join(' ');
      return style ? `<${style}:${shown}>` : shown;
    }).join('').replace(/\n/g, '/');
    const isEmptyCaret = letters === '' && text !== undefined && selection.focusNode === text;
    const word = kind === 'todo' && block.hasAttribute('data-done') ? 'x' : words[kind] + (block.getAttribute('data-level') ?? '') + (block.hasAttribute('data-closed') ? '-' : '');
    lines.push(`${margin}${[word, isEmptyCaret ? '|' : letters].filter(Boolean).join(' ')}`);
    const inner = outline(inside, `${margin}  `);
    if (inner) lines.push(inner);
  }
  return lines.join('\n');
}

// Runs the tests of an object, each one in a process of its own and some at the same time, and gives whether all of them
// passed. The process of a test gets its name after the other arguments.
export async function runTests(tests, { programs = 1 } = {}) {
  const { argv, execPath } = process;
  const chosen = argv[2 + programs];
  if (chosen in tests) {
    await tests[chosen]();
    return true;
  }
  const left = Object.keys(tests).filter((name) => name.includes(chosen ?? ''));
  const failed = [];
  const work = async () => {
    for (let name = left.shift(); name !== undefined; name = left.shift()) {
      const child = spawn(execPath, [...argv.slice(1, 2 + programs), name], { stdio: ['ignore', 'pipe', 'pipe'] });
      let output = '';
      for (const stream of [child.stdout, child.stderr]) stream.on('data', (part) => { output += part; });
      const status = await new Promise((resolve) => { child.on('close', resolve); });
      console.log(`${status === 0 ? 'passed' : 'FAILED'} ${name}${status === 0 ? '' : `\n${output}`}`);
      if (status !== 0) failed.push(name);
    }
  };
  await Promise.all(Array.from({ length: 6 }, work));
  return failed.length === 0;
}
