// The app over its real server, for tests in Node: a folder for the workspace, the program, and pages of a browser that is
// `dom.mjs`. It comes from `tests/tools/browser.mjs` of espuki-html.

import assert from 'node:assert/strict';
import http from 'node:http';
import { createInterface } from 'node:readline';
import { spawn } from 'node:child_process';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { find, findAll, openDocument, Writer } from './dom.mjs';

export const newFolder = () => mkdtemp(join(tmpdir(), 'espuki-appflowy-'));

// No program of a test stays when the test ends, however it does.
const running = new Set();
process.on('exit', () => { for (const child of running) child.kill('SIGKILL'); });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(1));

export function run(program, options) {
  const child = spawn(program, [], options);
  running.add(child);
  child.once('exit', () => running.delete(child));
  return child;
}

// Runs a program of the app, and gives the first line that it prints, or what it says when it ends before that.
export async function start(program, folder) {
  const child = run(program, {
    cwd: fileURLToPath(new URL('../..', import.meta.url)),
    env: { ...process.env, ESPUKI_APPFLOWY_FOLDER: folder },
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
  return { line, errors: () => errors, pid: child.pid, stop(signal = 'SIGKILL') { child.kill(signal); return ended; } };
}

// The pages of the tests are of one browser, which has the cookies of each site.
const jars = new Map();

let connect;

// Opens a page of a program that runs.
export async function openPage(address, options = {}) {
  const site = new URL(address);
  const cookies = jars.get(site.host) ?? new Map();
  jars.set(site.host, cookies);
  const ask = (path, { method = 'GET', body } = {}) => new Promise((resolve, reject) => {
    const cookie = [...cookies].map(([name, value]) => `${name}=${value}`).join('; ');
    const request = http.request({ host: site.hostname, port: site.port, path, method, headers: { ...cookie && { cookie }, origin: site.origin }, agent: false });
    request.on('response', (answer) => {
      for (const line of answer.headers['set-cookie'] ?? []) cookies.set(...line.split(';')[0].split('='));
      let text = '';
      answer.setEncoding('utf8');
      answer.on('data', (part) => { text += part; });
      answer.on('end', () => resolve({ status: answer.statusCode, text }));
      answer.on('error', reject);
    });
    request.on('error', reject);
    request.end(body);
  });
  await ask(site.pathname + site.search);
  await ask('/');
  const streams = [];
  const root = openDocument();
  globalThis.EventSource = class {
    #heard = {};

    constructor(path) {
      streams.push(this);
      const cookie = [...cookies].map(([name, value]) => `${name}=${value}`).join('; ');
      const fail = () => { if (!this.isClosed) this.#heard.error(); };
      this.request = http.get({ host: site.hostname, port: site.port, path, headers: { cookie }, agent: false }, (answer) => {
        if (answer.statusCode !== 200) { fail(); return; }
        let rest = '';
        answer.setEncoding('utf8');
        answer.on('data', (part) => {
          const events = (rest + part).split('\n\n');
          rest = events.pop();
          for (const event of events) {
            if (event.startsWith(':')) continue;
            const fields = Object.fromEntries(event.split('\n').map((line) => /^(\w+): (.*)$/s.exec(line).slice(1)));
            this.#heard[fields.event ?? 'message']({ data: fields.data });
          }
        });
        answer.on('close', fail);
      });
      this.request.on('error', fail);
    }

    addEventListener(name, hear) { this.#heard[name] = hear; }

    close() { this.isClosed = true; this.request.destroy(); }
  };
  globalThis.fetch = (path, { method, body }) => ask(path, { method, body });
  globalThis.addEventListener = () => {};
  globalThis.scrollTo = () => {};
  globalThis.location = Object.assign(new URL(site.origin), { assign() {}, reload() {} });
  globalThis.history = { pushState() {} };
  ({ connect } = connect ? { connect } : await import('../../ui/client.js'));
  connect(root);
  const { document, EventSource, fetch, location } = globalThis;
  return page(root, streams, options, () => Object.assign(globalThis, { document, EventSource, fetch, location }));
}

// What a test does in a page. `show` puts it in front again after the test opened another one.
function page(root, streams, options, show) {
  const all = (check) => findAll(root, (node) => node.localName !== undefined && check(node));
  // The words of a button without its icon.
  const words = (node) => node.childNodes.map((child) => (child.getAttribute?.('aria-hidden') === 'true' ? '' : child.textContent)).join('').trim();
  const named = (name) => all((node) => node.localName === 'button' && (node.getAttribute('aria-label') ?? words(node)) === name);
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
    press(name, place) { this.button(name, place).dispatch('click'); },
    // A new page of a kind, inside another one if there is one.
    async add(kind = 'Document', around) {
      this.press(around ? `Quickly add a page inside: ${around}` : 'Add a new page');
      await this.until(() => all((node) => node.localName === 'dialog').length === 1, 'the kinds of page');
      this.press(kind);
      await this.until(() => all((node) => node.localName === 'dialog').length === 0, 'the new page');
    },
    field: (label) => all((node) => ['input', 'textarea'].includes(node.localName) && node.getAttribute('aria-label') === label)[0],
    fill(label, text) {
      const field = this.field(label);
      field.value = text;
      field.dispatch('input');
      return field;
    },
    // The names in the tree, with a space for each page around them.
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
    async until(isTrue, what) {
      for (let turn = 0; turn < 1000; turn += 1) {
        if (isTrue()) return;
        await new Promise((resolve) => { setTimeout(resolve, 5); });
      }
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
    get grid() { return all((node) => node.getAttribute('class') === 'grid')[0]; },
    fields: () => all((node) => node.getAttribute('class') === 'grid-field').map((field) => field.querySelector('.field-text').textContent),
    rows: () => all((node) => node.getAttribute('class') === 'grid-row').map((row) => row.querySelectorAll('.cell').map((cell) => cell.querySelector('.cell-input')?.value ?? cell.textContent).join('|')),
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
    dialog: () => all((node) => node.localName === 'dialog')[0],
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
    // The last messages reach the program before the person leaves.
    async leave() {
      await new Promise((resolve) => { setTimeout(resolve, 100); });
      this.close();
    },
    close() { for (const stream of streams) stream.close(); },
  };
}

const words = { paragraph: 'p', heading: 'h', bulleted: 'b', numbered: 'n', todo: 't', toggle: 'g', quote: 'q', callout: 'c', code: 'code', divider: '---' };
const signs = { bold: 'b', italic: 'i', underline: 'u', strikethrough: 's', code: 'm' };

// The document that the page shows, as `outline.espuki` writes the one of the program.
export function outline(node, margin = '') {
  if (!node) return '';
  const { selection } = globalThis.document;
  const lines = [];
  for (const block of node.childNodes) {
    const [line, inside] = block.childNodes;
    const kind = block.getAttribute('data-kind');
    const text = findAll(line, (each) => each.getAttribute?.('class') === 'text')[0];
    const letters = (text?.childNodes ?? []).map((run) => {
      const classes = (run.getAttribute?.('class') ?? '').split(' ').slice(1);
      const caret = selection.focusNode !== null && run.contains(selection.focusNode) ? selection.focusOffset : null;
      const data = run.textContent;
      // The browser leaves an empty element where it took the letters away.
      if (data === '' && caret === null) return '';
      const shown = caret === null || caret > data.length ? data : `${data.slice(0, caret)}|${data.slice(caret)}`;
      const style = [...classes.map((name) => signs[name] ?? name), ...run.localName === 'a' ? [`l ${run.getAttribute('href')}`] : []].join(' ');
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
export async function runTests(tests) {
  const { argv, execPath } = process;
  const chosen = argv[3];
  if (chosen in tests) {
    await tests[chosen]();
    return true;
  }
  const left = Object.keys(tests).filter((name) => name.includes(chosen ?? ''));
  const failed = [];
  const work = async () => {
    for (let name = left.shift(); name !== undefined; name = left.shift()) {
      const child = spawn(execPath, [argv[1], argv[2], name], { stdio: ['ignore', 'pipe', 'pipe'] });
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
