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

// Runs a program of the app, and gives the first line that it prints, or what it says when it ends before that.
export async function start(program, folder) {
  const child = spawn(program, [], {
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

let connect;

// Opens a page of a program that runs.
export async function openPage(address, options = {}) {
  const site = new URL(address);
  const cookies = new Map();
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
  globalThis.innerHeight = 800;
  globalThis.location = Object.assign(new URL(site.origin), { assign() {}, reload() {} });
  globalThis.history = { pushState() {} };
  ({ connect } = connect ? { connect } : await import('../../ui/client.js'));
  connect(root);
  return page(root, streams, options);
}

// What a test does in a page.
function page(root, streams, options) {
  const all = (check) => findAll(root, (node) => node.localName !== undefined && check(node));
  const named = (name) => all((node) => node.localName === 'button' && (node.getAttribute('aria-label') === name || node.textContent.trim() === name));
  return {
    root,
    all,
    writer: new Writer(root, options),
    has: (text) => root.textContent.includes(text),
    button(name, place = 0) {
      const found = named(name).at(place);
      assert(found, `There is no button "${name}". The page: ${root.textContent.slice(0, 2000)}`);
      return found;
    },
    press(name, place) { this.button(name, place).dispatch('click'); },
    field: (label) => all((node) => node.localName === 'input' && node.getAttribute('aria-label') === label)[0],
    fill(label, text) {
      const field = this.field(label);
      field.value = text;
      field.dispatch('input');
      return field;
    },
    // The names in the tree, with a space for each page around them.
    tree() {
      const nav = all((node) => node.getAttribute('class')?.startsWith('tree'))[0];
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
      const shown = caret === null || caret > data.length ? data : `${data.slice(0, caret)}|${data.slice(caret)}`;
      const style = [...classes.map((name) => signs[name] ?? name), ...run.localName === 'a' ? [`l ${run.getAttribute('href')}`] : []].join(' ');
      return style ? `<${style}:${shown}>` : shown;
    }).join('').replace(/\n/g, '/');
    const isEmptyCaret = text !== undefined && selection.focusNode === text;
    const word = kind === 'todo' && block.hasAttribute('data-done') ? 'x' : words[kind] + (block.getAttribute('data-level') ?? '') + (block.hasAttribute('data-closed') ? '-' : '');
    lines.push(`${margin}${[word, isEmptyCaret ? '|' : letters].filter(Boolean).join(' ')}`);
    const inner = outline(inside, `${margin}  `);
    if (inner) lines.push(inner);
  }
  return lines.join('\n');
}

// Runs the tests of an object one after another, and gives whether all of them passed.
export async function runTests(tests) {
  const wanted = process.argv[3];
  let failed = 0;
  for (const [name, test] of Object.entries(tests)) {
    if (wanted && !name.includes(wanted)) continue;
    try {
      await test();
      console.log(`passed ${name}`);
    } catch (problem) {
      failed += 1;
      console.log(`failed ${name}\n${problem.stack}`);
    }
  }
  return failed === 0;
}
