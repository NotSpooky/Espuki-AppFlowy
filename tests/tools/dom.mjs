// A small copy of the parts of a browser that `ui/client.js`, `ui/editor.js` and `ui/clipboard.js` use, for tests without
// one. It comes from `tests/tools/dom.mjs` of espuki-html, with a selection, places on the screen, a parser of HTML and a
// person who writes. `Writer` does what the specifications say that a browser does for each key (Input Events, UI Events).
// It is no proof that a real browser does the same.

import assert from 'node:assert/strict';

const HTML = 'http://www.w3.org/1999/xhtml';
const NAMESPACES = { svg: 'http://www.w3.org/2000/svg', math: 'http://www.w3.org/1998/Math/MathML' };
const WITHOUT_END = new Set(['area', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const SIGNS = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: '\u00a0' };
const decoded = (text) => text.replace(/&(#?\w+);/g, (all, name) => (name[0] === '#' ? String.fromCodePoint(Number(name.slice(1))) : SIGNS[name] ?? all));
const encoded = (text) => text.replace(/[&<>"]/g, (letter) => `&${Object.keys(SIGNS).find((name) => SIGNS[name] === letter)};`);

function setAttributes(node, attributes) {
  for (const [, name, value = ''] of attributes.matchAll(/([\w-]+)(?:="([^"]*)")?/g)) node.setAttribute(name, decoded(value));
}

// Puts what some HTML describes in a node: the one of the server, or the one that a test pastes, whose tags are all closed.
function parse(html, root) {
  let at = root;
  for (const [, comment, close, open, attributes, text] of html.matchAll(/(<!--.*?-->|<!doctype.*?>)|<\/([\w-]+)>|<([\w-]+)((?:\s+[\w-]+(?:="[^"]*")?)*)\s*\/?>|([^<]+)/gis)) {
    if (comment) continue;
    if (text !== undefined) {
      // A browser leaves out the first line break after these starts.
      const isFirst = ['pre', 'textarea'].includes(at.localName) && at.childNodes.length === 0;
      const data = decoded(isFirst ? text.replace(/^\n/, '') : text);
      if (data !== '') at.insertBefore(new Text(data), null);
    } else if (['html', 'body'].includes(close ?? open)) {
      continue;
    } else if (close !== undefined) {
      while (at.localName !== close) at = at.parentNode;
      at = at.parentNode;
    } else {
      const name = open.toLowerCase();
      const node = new Element(name, NAMESPACES[name] ?? (at.localName === 'foreignObject' ? HTML : at.namespaceURI));
      setAttributes(node, attributes);
      at.insertBefore(node, null);
      if (!WITHOUT_END.has(name)) at = node;
    }
  }
  assert.equal(at, root);
}

// The place of each line on the page, until something in the page moves.
let lines = null;

class Node {
  static TEXT_NODE = 3;

  parentNode = null;

  childNodes = [];

  get isConnected() { return this === globalThis.document.documentElement || this.parentNode?.isConnected === true; }

  get firstChild() { return this.childNodes[0] ?? null; }

  get nextSibling() { return this.parentNode?.childNodes[this.parentNode.childNodes.indexOf(this) + 1] ?? null; }

  get textContent() { return this.childNodes.map((child) => child.textContent).join(''); }

  set textContent(data) {
    this.replaceChildren();
    if (data !== '') this.insertBefore(new Text(data), null);
  }

  contains(node) { return node === this || (node?.parentNode ? this.contains(node.parentNode) : false); }

  remove() {
    if (this.parentNode === null) return;
    const { document } = globalThis;
    if (this.contains(document.activeElement)) document.activeElement = document.body;
    // The ends of the selection inside this node stay where the node was.
    for (const end of ['anchor', 'focus']) {
      if (this.contains(document.selection[`${end}Node`])) {
        Object.assign(document.selection, { [`${end}Node`]: this.parentNode, [`${end}Offset`]: this.parentNode.childNodes.indexOf(this) });
      }
    }
    this.parentNode.childNodes.splice(this.parentNode.childNodes.indexOf(this), 1);
    this.parentNode = null;
    if (this.localName !== undefined) lines = null;
  }

  insertBefore(node, place) {
    if (place !== null && place.parentNode !== this) throw new Error('The place is not a child of the node.');
    if (node === place) return;
    node.remove();
    this.childNodes.splice(place === null ? this.childNodes.length : this.childNodes.indexOf(place), 0, node);
    node.parentNode = this;
    if (node.localName !== undefined) lines = null;
  }

  replaceChildren() { for (const child of [...this.childNodes]) child.remove(); }
}

class Text extends Node {
  nodeType = Node.TEXT_NODE;

  constructor(data) { super(); this.data = data; }

  get textContent() { return this.data; }

  get outerHTML() { return encoded(this.data); }

  splitText(place) {
    const rest = new Text(this.data.slice(place));
    this.data = this.data.slice(0, place);
    this.parentNode.insertBefore(rest, this.nextSibling);
    return rest;
  }
}

class Heard {
  heard = [];

  addEventListener(name, hear, { capture = false, signal } = {}) {
    const listener = [name, hear, capture];
    this.heard.push(listener);
    signal?.addEventListener('abort', () => { this.heard.splice(this.heard.indexOf(listener), 1); });
  }

  hear(event, isGoingDown) { for (const [name, hear, capture] of [...this.heard]) if (name === event.type && capture === isGoingDown) hear(event); }
}

const camelCase = (name) => name.replace(/-(\w)/g, (_, letter) => letter.toUpperCase());

class Style {
  #element;

  constructor(element) { this.#element = element; }

  get cssText() { return this.#element.getAttribute('style') ?? ''; }

  set cssText(text) {
    this.#element.attributes.set('style', text);
    for (const name of Object.keys(this)) delete this[name];
    for (const rule of text.split(';')) {
      const [property, setting] = rule.split(':').map((part) => part.trim());
      if (setting) this.setProperty(property, setting);
    }
  }

  setProperty(name, value) {
    this[name] = value;
    if (!name.startsWith('--')) this[camelCase(name)] = value;
  }

  getPropertyValue(name) { return this[name] ?? ''; }

  removeProperty(name) { delete this[name]; }
}

// The selectors that the scripts of the app have: `tag`, `.class`, `[name]`, `[name="value"]`, and several of them together.
function matches(node, selector) {
  const parts = selector.match(/[\w-]+|\.[\w-]+|\[[\w-]+(?:="[^"]*")?\]/g);
  if (parts?.join('') !== selector) throw new Error(`The tests do not know the selector ${selector}.`);
  return parts.every((part) => {
    if (part[0] === '.') return (node.getAttribute('class') ?? '').split(' ').includes(part.slice(1));
    if (part[0] !== '[') return node.localName === part;
    const [, name, value] = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(part);
    return node.hasAttribute(name) && (value === undefined || node.getAttribute(name) === value);
  });
}

class Element extends Node {
  nodeType = 1;

  attributes = new Map();

  #heard = new Heard();

  // What the person or a script gave to a field, which hides what its HTML says.
  #given = {};

  constructor(localName, namespaceURI, isContent = false) {
    super();
    Object.assign(this, { localName, namespaceURI });
    this.style = new Style(this);
    this.scrollTop = 0;
    const field = (name, standard) => Object.defineProperty(this, name, {
      enumerable: true, get: () => this.#given[name] ?? standard(), set: (value) => { this.#given[name] = value; },
    });
    if (localName === 'input') {
      field('value', () => this.getAttribute('value') ?? '');
      field('checked', () => this.hasAttribute('checked'));
      field('type', () => this.getAttribute('type') ?? 'text');
    }
    if (localName === 'textarea') field('value', () => this.textContent);
    if (localName === 'select') field('value', () => (this.options.find((option) => option.hasAttribute('selected')) ?? this.options[0])?.value ?? '');
    if (localName === 'option') {
      field('value', () => this.getAttribute('value') ?? this.textContent);
      field('selected', () => this.closest('select')?.value === this.value);
    }
    if (localName === 'template' && !isContent) this.content = new Element(localName, HTML, true);
    if (localName === 'dialog') this.open = false;
  }

  get options() { return this.querySelectorAll('option'); }

  get innerHTML() { return this.childNodes.map((child) => child.outerHTML).join(''); }

  set innerHTML(html) {
    const root = this.content ?? this;
    root.replaceChildren();
    parse(html, root);
  }

  // Without what the person or a script gave to a field, as in a browser.
  get outerHTML() {
    const attributes = [...this.attributes].map(([name, value]) => ` ${name}="${encoded(value)}"`).join('');
    return `<${this.localName}${attributes}>${WITHOUT_END.has(this.localName) ? '' : `${this.innerHTML}</${this.localName}>`}`;
  }

  append(node) { this.insertBefore(node, null); }

  setAttribute(name, value) {
    if (typeof value !== 'string') throw new Error(`The attribute ${name} is not a text.`);
    this.attributes.set(name, value);
    if (name === 'style') this.style.cssText = value;
  }

  removeAttribute(name) { this.attributes.delete(name); }

  hasAttribute(name) { return this.attributes.has(name); }

  getAttributeNames() { return [...this.attributes.keys()]; }

  getAttribute(name) { return this.attributes.get(name) ?? null; }

  get href() { return new URL(this.getAttribute('href'), globalThis.location.href).href; }

  get target() { return this.getAttribute('target') ?? ''; }

  closest(selector) { return matches(this, selector) ? this : this.parentNode?.closest?.(selector) ?? null; }

  querySelector(selector) { return find(this, (node) => node !== this && node.localName !== undefined && matches(node, selector)); }

  querySelectorAll(selector) { return findAll(this, (node) => node !== this && node.localName !== undefined && matches(node, selector)); }

  // How high the part of a grid is that a person sees.
  get clientHeight() { return globalThis.innerHeight - 300; }

  setPointerCapture() {}

  click() { this.dispatch('click'); }

  addEventListener(...given) { this.#heard.addEventListener(...given); }

  showModal() { this.open = true; }

  close() { this.open = false; this.dispatch('close'); }

  focus() {
    const { document } = globalThis;
    if (document.activeElement === this) return;
    const before = document.activeElement;
    document.activeElement = this;
    if (before !== document.body) before.dispatch('focusout');
    this.dispatch('focus', { bubbles: false });
  }

  // The letters that a field has when the page selects them.
  select() { this.selected = this.value; }

  scrollIntoView() {}

  // Every line of a document is 20 pixels high, one below the other. The parts of a grid are one below the other too.
  getBoundingClientRect() {
    const [name] = this.getAttribute('class')?.split(' ') ?? [];
    if (name === 'grid') return { left: 0, top: 0, height: this.clientHeight, width: 1000 };
    if (name === 'grid-field') return { left: 0, top: 0, height: 36, width: 150 };
    if (['grid-head', 'grid-feet'].includes(name)) return { left: 0, top: 0, height: 36, width: 1000 };
    if (name === 'grid-row') {
      const { childNodes } = this.parentNode;
      const over = childNodes.slice(0, childNodes.indexOf(this)).reduce((sum, node) => sum + heightInGrid(node), 0);
      return { left: 0, top: over - this.parentNode.scrollTop, height: heightInGrid(this), width: 1000 };
    }
    lines ??= new Map(findAll(globalThis.document.body, (node) => node.getAttribute?.('class') === 'line').map((line, place) => [line, place]));
    // The cells of a table are 160 pixels wide, and as high as the lines of the highest one in their row.
    if (this.getAttribute('data-kind') === 'cell') {
      const row = this.parentNode;
      const within = (cell) => findAll(cell, (node) => lines.has(node) && node.parentNode !== cell).length;
      const place = row.childNodes.indexOf(this);
      const [first] = findAll(row, (node) => lines.has(node));
      return { left: 10 + place * 160, top: 20 + lines.get(first) * 20, height: 20 * Math.max(...row.childNodes.map(within)), width: 160 };
    }
    let line = this;
    while (line && !lines.has(line)) line = line.parentNode;
    return { left: 10, top: 20 + (lines.get(line) ?? 0) * 20, height: 20, width: 500 };
  }

  hear(event, isGoingDown) { this.#heard.hear(event, isGoingDown); }

  dispatchEvent({ type, bubbles }) { return !this.dispatch(type, { bubbles }).defaultPrevented; }

  // An event that happens here, as a browser gives it to the elements around it on its way down and then up.
  dispatch(type, details = {}) {
    const event = { type, target: this, bubbles: true, cancelable: true, defaultPrevented: false, button: 0, ...details };
    event.preventDefault = () => { if (event.cancelable) event.defaultPrevented = true; };
    let goesOn = true;
    event.stopPropagation = () => { goesOn = false; };
    const around = [];
    for (let node = this; node; node = node.parentNode) around.unshift(node);
    around.unshift(globalThis.document);
    for (const node of around) if (goesOn) node.hear?.(event, true);
    for (const node of event.bubbles ? [...around].reverse() : [this]) if (goesOn) node.hear?.(event, false);
    return event;
  }
}

// How high a part of a grid is (`ui/table.css`): the space for some rows, or a row with 20 more pixels for each new line of
// its texts.
function heightInGrid(node) {
  const [name] = node.getAttribute('class')?.split(' ') ?? [];
  if (name === 'grid-space') return Number(/\* (\d+)\)/.exec(node.style.height)[1]) * Number.parseFloat(node.parentNode.style['--average'] ?? '36');
  if (name !== 'grid-row') return 36;
  const lines = node.querySelectorAll('.cell').filter((cell) => !cell.getAttribute('class').includes('one-line')).map((cell) => cell.textContent.split('\n').length);
  return 16 + 20 * Math.max(1, ...lines);
}

class DOMParser {
  parseFromString(html) {
    const body = new Element('body', HTML);
    parse(html, body);
    return { body };
  }
}

// A document as the server gives it: the HTML in its body and in its head, and the attributes of the whole of it. It gives the
// first element of the body.
export function openDocument(content = '<div></div>', inHead = '', attributes = '') {
  const [documentElement, head, body] = ['html', 'head', 'body'].map((name) => new Element(name, HTML));
  const heard = new Heard();
  const selection = {
    anchorNode: null,
    anchorOffset: 0,
    focusNode: null,
    focusOffset: 0,
    setBaseAndExtent(anchorNode, anchorOffset, focusNode, focusOffset) {
      Object.assign(this, { anchorNode, anchorOffset, focusNode, focusOffset });
      // The browser says it after what is happening, and once for several changes.
      if (this.isChanged) return;
      this.isChanged = true;
      setImmediate(() => {
        this.isChanged = false;
        heard.hear({ type: 'selectionchange' }, false);
      });
    },
    getRangeAt() {
      const { focusNode } = this;
      const element = focusNode?.data === undefined ? focusNode : focusNode.parentNode;
      return { getBoundingClientRect: () => element?.getBoundingClientRect() ?? { left: 0, top: 0, height: 0 } };
    },
  };
  globalThis.Node = Node;
  globalThis.CSSStyleSheet = class { replaceSync() {} };
  // A font of the page, which nobody draws here.
  globalThis.FontFace = class {
    constructor(family, bytes, { weight, style }) { Object.assign(this, { family, bytes, weight, style }); }

    load() { return Promise.resolve(this); }
  };
  globalThis.document = {
    fonts: new Set(),
    adoptedStyleSheets: [],
    documentElement,
    head,
    title: '',
    baseURI: new URL('../../ui/', import.meta.url).href,
    getElementById: (id) => find(body, (node) => node.getAttribute?.('id') === id),
    body,
    activeElement: body,
    hasFocus: () => true,
    hidden: false,
    selection,
    getSelection: () => selection,
    createElement: (name) => new Element(name, HTML),
    createElementNS: (namespace, name) => new Element(name, namespace),
    createTextNode: (data) => new Text(data),
    createRange: () => new Range(),
    addEventListener: (...given) => heard.addEventListener(...given),
    hear: (event, isGoingDown) => heard.hear(event, isGoingDown),
  };
  globalThis.DOMParser = DOMParser;
  globalThis.CSS = { highlights: new Map() };
  globalThis.Highlight = class extends Set { constructor(...ranges) { super(ranges); } };
  globalThis.addEventListener ??= () => {};
  globalThis.innerHeight ??= 800;
  setAttributes(documentElement, attributes);
  documentElement.append(head);
  documentElement.append(body);
  parse(inHead, head);
  document.title = head.querySelector('title')?.textContent ?? '';
  parse(content, body);
  return body.firstChild;
}

// A part of the text for a color over it. A place that is not there is an error, as in a browser.
class Range {
  setStart(node, offset) { this.start = placeIn(node, offset); }

  setEnd(node, offset) { this.end = placeIn(node, offset); }
}

function placeIn(node, offset) {
  const { length } = node.data ?? node.childNodes;
  assert(offset >= 0 && offset <= length, `There is no place ${offset} in a node of the length ${length}.`);
  return [node, offset];
}

// The first node inside another one, or itself, for which a check gives true.
export function find(node, check) {
  if (check(node)) return node;
  for (const child of node.childNodes) {
    const found = find(child, check);
    if (found) return found;
  }
  return null;
}

export function findAll(node, check) {
  const found = [];
  find(node, (each) => { if (check(each)) found.push(each); return false; });
  return found;
}

// The texts inside a node, and the mentions, which are one letter that nobody can write in.
function partsIn(node) {
  if (node.data !== undefined) return [{ node, length: node.data.length }];
  if (node.getAttribute('data-mention') !== null) return [{ node, length: 1, isMention: true }];
  return node.childNodes.flatMap(partsIn);
}

// The place of a letter in the texts inside a node.
function letterPlace(node, offset) {
  let left = offset;
  let last = [node, 0];
  for (const { node: part, length, isMention } of partsIn(node)) {
    if (isMention) last = [part.parentNode, part.parentNode.childNodes.indexOf(part) + Math.min(left, 1)];
    else last = [part, Math.min(left, length)];
    left -= length;
    if (left <= 0) break;
  }
  return last;
}

// The clipboard, which the events of a page read and write.
export class Clipboard {
  #data = new Map();

  setData(type, value) { this.#data.set(type, value); }

  getData(type) { return this.#data.get(type) ?? ''; }

  get types() { return [...this.#data.keys(), ...this.files?.length ? ['Files'] : []]; }
}

// A person who writes in the document. `hasKeys` is false for a keyboard on a screen, which sends no useful `keydown`.
export class Writer {
  constructor(root, { hasKeys = true } = {}) {
    Object.assign(this, { root, hasKeys, clipboard: new Clipboard() });
  }

  get editor() { return find(this.root, (node) => node.getAttribute?.('class') === 'document'); }

  get texts() { return findAll(this.root, (node) => node.getAttribute?.('class') === 'text'); }

  // Puts the caret after some letters of the text at a place, or selects until another place.
  put(place, offset, untilPlace = place, untilOffset = offset) {
    this.editor.focus();
    const { selection } = globalThis.document;
    selection.setBaseAndExtent(...letterPlace(this.texts[place], offset), ...letterPlace(this.texts[untilPlace], untilOffset));
  }

  // Writes some lines, with Enter between them.
  lines(...texts) {
    for (const [place, text] of texts.entries()) {
      if (place > 0) this.press('Enter');
      this.type(text);
    }
  }

  key(key, details = {}) {
    return this.hasKeys ? this.editor.dispatch('keydown', { key, ...details }) : { defaultPrevented: false };
  }

  #ends() {
    const { anchorNode, anchorOffset, focusNode, focusOffset } = globalThis.document.selection;
    const text = this.texts.find((node) => node.contains(focusNode));
    if (text === undefined) return { start: 0, end: 0 };
    const sum = (parts) => parts.reduce((whole, { length }) => whole + length, 0);
    const before = (node, offset) => {
      if (node.data === undefined) return node === text ? sum(node.childNodes.slice(0, offset).flatMap(partsIn)) : 0;
      const all = partsIn(text);
      return sum(all.slice(0, all.findIndex((part) => part.node === node))) + offset;
    };
    const ends = [before(anchorNode, anchorOffset), before(focusNode, focusOffset)].sort((first, second) => first - second);
    return { text, start: ends[0], end: ends[1] };
  }

  // Changes the letters of the text with the selection, as the browser does by itself.
  #change(letters, start, end, text) {
    if (text === undefined) return;
    const { focusNode, focusOffset } = globalThis.document.selection;
    if (partsIn(text).length === 0) {
      // The browser takes away the line break of an empty text.
      text.replaceChildren();
      text.insertBefore(globalThis.document.createTextNode(''), null);
    } else if (focusNode === text && letters !== '') {
      // Beside a mention, the browser starts another text.
      text.insertBefore(globalThis.document.createTextNode(''), text.childNodes[focusOffset] ?? null);
    }
    let from = 0;
    let isWritten = false;
    for (const { node: part, length, isMention } of partsIn(text)) {
      if (isMention) {
        if (start <= from && end > from) part.remove();
        from += 1;
        continue;
      }
      const first = Math.max(0, start - from);
      const last = Math.min(length, end - from);
      if (first <= length && last >= 0 && (last > first || (!isWritten && letters !== '' && first <= length))) {
        part.data = part.data.slice(0, first) + (isWritten ? '' : letters) + part.data.slice(Math.max(first, last));
        isWritten = true;
      }
      from += length;
    }
    globalThis.document.selection.setBaseAndExtent(...letterPlace(text, start + letters.length), ...letterPlace(text, start + letters.length));
  }

  // One action of the browser: `beforeinput`, the change if nothing stops it, and `input`.
  act(inputType, data = null, change = () => {}, details = {}) {
    const event = this.editor.dispatch('beforeinput', { inputType, data, ...details });
    if (event.defaultPrevented) return false;
    change();
    this.editor.dispatch('input', { inputType, data, ...details });
    return true;
  }

  type(letters) {
    for (const letter of letters) {
      if (this.key(letter).defaultPrevented) continue;
      this.act('insertText', letter, () => {
        const { text, start, end } = this.#ends();
        this.#change(letter, start, end, text);
      });
    }
  }

  press(key, details = {}) {
    if (this.key(key, details).defaultPrevented) return;
    if (key === 'Enter') this.act(details.shiftKey ? 'insertLineBreak' : 'insertParagraph');
    if (key === 'Backspace' || key === 'Delete') {
      this.act(key === 'Backspace' ? 'deleteContentBackward' : 'deleteContentForward', null, () => {
        const { text, start, end } = this.#ends();
        if (start !== end) this.#change('', start, end, text);
        // The browser takes a whole character, which can have two units of UTF-16.
        else {
          // Letters of the text as the browser counts them.
          const all = partsIn(text).map(({ node, isMention }) => (isMention ? '\ufffc' : node.data)).join('');
          if (key === 'Backspace') this.#change('', start - [...all.slice(0, start)].at(-1).length, start, text);
          else this.#change('', start, start + [...all.slice(start)][0].length, text);
        }
      });
    }
  }

  // Letters that an input method shows while the person chooses them. Each one takes the place of the one before.
  compose(steps, { end = true } = {}) {
    this.editor.dispatch('compositionstart');
    let { start, end: until, text } = this.#ends();
    for (const letters of steps) {
      this.act('insertCompositionText', letters, () => this.#change(letters, start, until, text), { isComposing: true, cancelable: false });
      until = start + letters.length;
    }
    if (end) this.editor.dispatch('compositionend', { data: steps.at(-1) });
  }

  copy() { this.editor.dispatch('copy', { clipboardData: this.clipboard }); }

  cut() { this.editor.dispatch('cut', { clipboardData: this.clipboard }); }

  paste(clipboard = this.clipboard) { this.editor.dispatch('paste', { clipboardData: clipboard }); }
}
