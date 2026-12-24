// The part of the page where a person writes. The program has the document and every rule (`backend/editor.espuki`). This
// file only does what needs the browser: it draws the blocks, and says what the person typed, selected, pasted or dragged.
//
// The browser writes inside a text by itself, so typing never waits, and input methods and keyboards on a screen work.
// This file then finds what changed. Every other action goes to the program, which answers with revisions: steps that
// change some blocks. They wait while the program has not answered everything or while a person composes a letter, so the
// page never changes a text under somebody who writes in it.
//
// The types of the messages are in `backend/editor.espuki` and `backend/editor_view.espuki`, and the form of their JSON in
// `backend/json_values.espuki`: a member that is not there means nothing, `false` or no items.
// @contract editor-messages

import { copied, pasted } from './clipboard.js';

// Positions count characters (code points), as the program does, and not the units of UTF-16 of the DOM.
const count = (text) => { let length = 0; for (const letter of text) length += letter ? 1 : 0; return length; };
const units = (text, characters) => {
  let index = 0;
  for (let left = characters; left > 0 && index < text.length; left -= 1) index += text.codePointAt(index) > 0xffff ? 2 : 1;
  return index;
};

// What changed from one text to another, when the caret is at a position of the new one: the change ends at the caret, so
// a letter that repeats the one before it is found where the person wrote it.
export function difference(before, after, caret) {
  const old = [...before];
  const next = [...after];
  const most = Math.min(old.length, next.length);
  let end = 0;
  while (end < Math.min(most, next.length - caret) && old[old.length - 1 - end] === next[next.length - 1 - end]) end += 1;
  let start = 0;
  while (start < most - end && old[start] === next[start]) start += 1;
  return { at: start, removed: old.length - start - end, added: next.slice(start, next.length - end).join('') };
}

const create = (tag, className, parts = []) => {
  const node = document.createElement(tag);
  if (className) node.setAttribute('class', className);
  for (const part of parts) node.insertBefore(part, null);
  return node;
};

const button = (className, label, sign) => {
  const node = create('button', className, [document.createTextNode(sign)]);
  node.setAttribute('type', 'button');
  node.setAttribute('aria-label', label);
  node.setAttribute('title', label);
  // The caret stays in the text.
  node.setAttribute('tabindex', '-1');
  return node;
};

// The name of a kind and its value, as `['heading', 2]`.
const partsOf = (variant) => (typeof variant === 'string' ? [variant, null] : Object.entries(variant)[0]);

const styleKey = (style = {}) => JSON.stringify(style);

// The runs of a text as pairs of a style and its letters, to compare what the page shows with what the program has.
const runsOf = (text = []) => text.map(({ text: letters, style }) => [styleKey(style), letters]);

// Some keyboards write an emoji as two halves, and the program only takes whole characters. The second half makes the
// letter that is there whole.
const wellFormed = (value) => JSON.parse(JSON.stringify(value, (_, each) => (typeof each === 'string' ? each.toWellFormed() : each)));

const isSame = (first, second) => JSON.stringify(first) === JSON.stringify(second);

export default function draw(element, first, send) {
  const { labels } = first;
  const root = create('div', 'document');
  const tail = create('div', 'tail');
  const add = button('handle-add', labels.addBelow, '+');
  const grip = button('handle-grip', `${labels.openBlockMenu}. ${labels.dragBlock}`, '⋮⋮');
  const handle = create('div', 'handle', [add, grip]);
  const mark = create('div', 'drop-mark');
  root.setAttribute('contenteditable', 'true');
  root.setAttribute('role', 'textbox');
  root.setAttribute('aria-multiline', 'true');
  root.setAttribute('aria-label', labels.document);
  root.setAttribute('spellcheck', 'true');
  grip.setAttribute('draggable', 'true');
  handle.setAttribute('data-keeps-caret', 'true');
  for (const node of [handle, root, tail, mark]) element.insertBefore(node, null);

  // What the page knows of each block, by its name and by its node. `letters` is the text that the program knows, or will
  // know after the messages that are on their way.
  const blocks = new Map();
  const known = new WeakMap();
  const listening = new AbortController();
  let shown = first;
  let seen = 0;
  // Another page of the same document may have counted messages before.
  let sent = first.answered;
  let calls = 0;
  let composing = false;
  // An action that the program has not answered can change any block, so until then the letters go to the program too.
  let waiting = 0;
  let selected = null;
  // Whether the letters that a person composes go to the program and not to the text of the page.
  let isAside = false;
  // The blocks where the browser wrote. It can put a letter in the element of another style than the program does.
  const touched = new Set();
  let active = null;
  let dragged = null;
  let isPlainPaste = false;
  let isSettling = false;

  // --- Drawing ---

  function run({ text, style = {} }) {
    const classes = ['run'];
    for (const name of ['bold', 'italic', 'underline', 'strikethrough', 'code']) if (style[name]) classes.push(name);
    if (style.color) classes.push(`color-${style.color}`);
    if (style.background) classes.push(`background-${style.background}`);
    const node = create(style.link ? 'a' : 'span', classes.join(' '), [document.createTextNode(text)]);
    // The program only has addresses that are safe (`LinkAddress`).
    if (style.link) {
      node.setAttribute('href', style.link);
      node.setAttribute('rel', 'noopener noreferrer');
    }
    known.set(node, { style: styleKey(style) });
    return node;
  }

  function hintOf(kind, value) {
    if (kind === 'heading') return `${labels.heading} ${value}`;
    if (kind === 'toggle') return value.level ? `${labels.heading} ${value.level}` : labels.toggle;
    return { paragraph: labels.emptyBlock, todo: labels.todoHint, bulleted: labels.listHint, numbered: labels.listHint, quote: labels.quote }[kind] ?? '';
  }

  function drawText(block, text = []) {
    const parts = text.map(run);
    // A line without letters at the end needs an element to have a height.
    if (text.length === 0 || text.at(-1).text.endsWith('\n')) parts.push(create('br'));
    block.text.replaceChildren();
    for (const part of parts) block.text.insertBefore(part, null);
    block.letters = lettersOf(block);
    markEmpty(block);
  }

  function markEmpty(block) {
    if (block.letters === '') block.text.setAttribute('data-empty', '');
    else block.text.removeAttribute('data-empty');
  }

  function markerFor(kind, value) {
    if (kind === 'todo') {
      const box = button('marker box', labels.task, value ? '✓' : '');
      box.setAttribute('role', 'checkbox');
      box.setAttribute('aria-checked', String(value));
      return box;
    }
    if (kind === 'toggle') {
      const arrow = button('marker arrow', labels.openToggle, value.isClosed ? '▸' : '▾');
      arrow.setAttribute('aria-expanded', String(!value.isClosed));
      return arrow;
    }
    if (kind === 'callout') return create('span', 'marker', [document.createTextNode(value)]);
    if (kind === 'bulleted' || kind === 'numbered') return create('span', 'marker');
    return null;
  }

  // Draws what a block is. Its node and the ones inside it stay, so the page does not move.
  function drawContent(block, content) {
    const { node, line } = block;
    const isDivider = content === 'divider';
    const [kind, value] = isDivider ? ['divider', null] : partsOf(content.written.kind);
    const hasKind = isSame([block.kind, block.value], [kind, value]);
    block.content = content;
    if (!hasKind) {
      Object.assign(block, { kind, value });
      line.replaceChildren();
      node.setAttribute('data-kind', kind);
      const level = kind === 'heading' ? value : value?.level;
      if (level) node.setAttribute('data-level', String(level));
      else node.removeAttribute('data-level');
      if (value === true) node.setAttribute('data-done', '');
      else node.removeAttribute('data-done');
      if (value?.isClosed) node.setAttribute('data-closed', '');
      else node.removeAttribute('data-closed');
      if (kind === 'numbered' && value) node.style.setProperty('--start', String(value));
      else node.style.removeProperty('--start');
      const marker = isDivider ? create('hr') : markerFor(kind, value);
      if (marker) {
        marker.setAttribute('contenteditable', 'false');
        line.insertBefore(marker, null);
      }
      if (isDivider) {
        block.text = null;
        node.setAttribute('contenteditable', 'false');
      } else {
        node.removeAttribute('contenteditable');
        block.text ??= create('div');
        known.set(block.text, block);
        block.text.setAttribute('class', 'text');
        block.text.setAttribute('data-hint', hintOf(kind, value));
        if (level) {
          block.text.setAttribute('role', 'heading');
          block.text.setAttribute('aria-level', String(level));
        } else {
          block.text.removeAttribute('role');
          block.text.removeAttribute('aria-level');
        }
        if (kind === 'code') block.text.setAttribute('spellcheck', 'false');
        else block.text.removeAttribute('spellcheck');
        line.insertBefore(block.text, null);
      }
    }
    if (!isDivider && (!hasKind || !isSame(shownRuns(block), runsOf(content.written.text)))) drawText(block, content.written.text);
  }

  function make({ id, content, inside = [] }) {
    const line = create('div', 'line');
    const inner = create('div', 'inside');
    const node = create('div', 'block', [line, inner]);
    node.setAttribute('data-block', id);
    const block = { id, node, line, inside: inner, text: null, kind: null, value: null };
    known.set(node, block);
    blocks.set(id, block);
    drawContent(block, content);
    for (const child of inside) inner.insertBefore(make(child), null);
    return node;
  }

  const holderOf = (parent) => (parent ? blocks.get(parent).inside : root);

  function place(nodes, { parent, after }) {
    const holder = holderOf(parent);
    let next = after ? blocks.get(after).node.nextSibling : holder.childNodes[0] ?? null;
    for (const node of nodes) {
      holder.insertBefore(node, next);
      next = node.nextSibling;
    }
  }

  function forget(node) {
    for (const child of [...known.get(node).inside.childNodes]) forget(child);
    blocks.delete(known.get(node).id);
  }

  const steps = {
    put: ({ blocks: added, ...where }) => place(added.map(make), where),
    taken(names) {
      for (const name of names) {
        const { node } = blocks.get(name);
        forget(node);
        node.remove();
      }
    },
    moved({ blocks: names, ...where }) {
      const nodes = names.map((name) => blocks.get(name).node);
      for (const node of nodes) node.remove();
      place(nodes, where);
    },
    shown: ({ block, content }) => drawContent(blocks.get(block), content),
  };

  // --- Reading ---

  // The letters of a text, without the elements that only give an empty line its height.
  function lettersIn(node) {
    if (node.data !== undefined) return node.data;
    return [...node.childNodes].map(lettersIn).join('');
  }

  const lettersOf = (block) => (block.text === null ? '' : lettersIn(block.text));

  // What the page shows of a text. The browser writes inside the elements that are there, and sometimes beside them.
  function shownRuns(block) {
    const runs = [];
    for (const node of block.text.childNodes) {
      const letters = lettersIn(node);
      const style = known.get(node)?.style ?? '?';
      if (letters === '') continue;
      if (runs.at(-1)?.[0] === style) runs.at(-1)[1] += letters;
      else runs.push([style, letters]);
    }
    return runs;
  }

  function blockAt(node) {
    for (let at = node; at && at !== element; at = at.parentNode) {
      const found = known.get(at);
      if (found?.node) return found;
    }
    return null;
  }

  // The letters before a place of the DOM, from the start of a text.
  function lettersBefore(within, node, offset) {
    let letters = '';
    const walk = (at) => {
      if (at === node) {
        if (at.data !== undefined) letters += at.data.slice(0, offset);
        else for (const child of [...at.childNodes].slice(0, offset)) letters += lettersIn(child);
        return true;
      }
      if (at.data !== undefined) {
        letters += at.data;
        return false;
      }
      return [...at.childNodes].some(walk);
    };
    walk(within);
    return letters;
  }

  function firstBlockIn(node) {
    const found = known.get(node);
    if (found?.node === node) return found;
    for (const child of node.childNodes ?? []) {
      const inner = firstBlockIn(child);
      if (inner) return inner;
    }
    return null;
  }

  // A place of the DOM as a block and a position in its text. Browsers can also give places between the texts.
  function positionOf(node, offset) {
    const block = blockAt(node) ?? firstBlockIn(root.childNodes[Math.min(offset, root.childNodes.length - 1)] ?? root);
    if (!block) return null;
    const isInText = block.text !== null && block.text.contains(node);
    return { block: block.id, offset: isInText ? count(lettersBefore(block.text, node, offset)) : 0 };
  }

  function selectionNow() {
    const selection = document.getSelection();
    if (!selection || selection.anchorNode === null || !root.contains(selection.anchorNode) || !root.contains(selection.focusNode)) return null;
    const anchor = positionOf(selection.anchorNode, selection.anchorOffset);
    const focus = positionOf(selection.focusNode, selection.focusOffset);
    return anchor && focus ? { anchor, focus } : null;
  }

  // The place of the DOM for a position in a block.
  function placeOf({ block: name, offset }) {
    const block = blocks.get(name);
    if (!block) return null;
    if (block.text === null) return [block.line, 0];
    let left = offset ?? 0;
    let last = [block.text, 0];
    const walk = (node) => {
      if (node.data !== undefined) {
        const length = count(node.data);
        last = [node, units(node.data, Math.min(left, length))];
        if (left <= length) return true;
        left -= length;
        return false;
      }
      return [...node.childNodes].some(walk);
    };
    walk(block.text);
    return last;
  }

  function select({ anchor, focus }) {
    const from = placeOf(anchor);
    const to = placeOf(focus);
    if (from === null || to === null) return;
    document.getSelection().setBaseAndExtent(from[0], from[1], to[0], to[1]);
    const block = blocks.get(focus.block);
    block.node.scrollIntoView?.({ block: 'nearest' });
  }

  // Whether the browser has a selection, with both ends in the texts. After a step takes away the element with the caret,
  // the browser leaves it beside the text, where the next letter would be outside of every block.
  function isSelected(wanted) {
    const { anchorNode, focusNode } = document.getSelection();
    const isInText = (node) => {
      const block = blockAt(node);
      return block !== null && (block.text === null || block.text.contains(node));
    };
    return isSame(wanted, selectionNow()) && isInText(anchorNode) && isInText(focusNode);
  }

  // --- Talking with the program ---

  function tell(action, { withSelection = true } = {}) {
    sent += 1;
    const [name] = partsOf(action);
    const isTyping = name === 'typed';
    const message = { number: sent, seen, action };
    // Until the program answers, the page does not know where the caret is, so the program uses the one that it has.
    if (withSelection && !isTyping && waiting === 0 && selected) message.selection = selected;
    if (!['typed', 'looked', 'copied'].includes(name)) waiting = sent;
    // The styles can show that something is on its way to the disk.
    element.setAttribute('data-waiting', '');
    send(wellFormed(message));
  }

  // Shows what the program has once it has seen everything that the person did here.
  function settle() {
    isSettling = true;
    try {
      showNews();
    } finally {
      isSettling = false;
    }
  }

  function showNews() {
    if ((shown.answered ?? 0) < sent) return;
    element.removeAttribute('data-waiting');
    if (composing) return;
    waiting = 0;
    // The program forgets what a page has drawn, so a new page of the same document asks for all of it.
    if (seen === 0 && shown.revisions?.[0]?.number !== shown.start) {
      tell('looked');
      return;
    }
    const news = (shown.revisions ?? []).filter(({ number }) => number > seen);
    for (const { number, steps: next = [] } of news) {
      for (const step of next) for (const [name, value] of Object.entries(step)) steps[name](value);
      seen = number;
    }
    for (const block of touched) {
      if (blocks.has(block.id) && block.text !== null && !isSame(shownRuns(block), runsOf(block.content.written.text))) drawText(block, block.content.written.text);
    }
    touched.clear();
    const isCalled = (shown.calls ?? 0) > calls;
    calls = shown.calls ?? 0;
    if (isCalled) root.focus({ preventScroll: true });
    const isHere = isCalled || root.contains(document.activeElement);
    if (isHere && shown.selection && (isCalled || !isSelected(shown.selection))) select(shown.selection);
    if (shown.selection) selected = shown.selection;
    activate(blocks.get(selected?.focus.block) ?? active);
    placeMenus();
    // A long list of revisions goes with every answer until the program knows that they are here.
    if (news.some(({ steps: next = [] }) => next.some((step) => step.put)) || news.length > 20) tell('looked');
  }

  // --- Typing ---

  const isOneText = ({ anchor, focus }) => anchor.block === focus.block && blocks.get(anchor.block)?.text !== null;
  const isCaret = ({ anchor, focus }) => anchor.block === focus.block && (anchor.offset ?? 0) === (focus.offset ?? 0);

  function typed(block) {
    const after = lettersOf(block);
    const now = selectionNow();
    const caret = now?.focus.block === block.id ? now.focus.offset : count(after);
    const change = difference(block.letters, after, caret);
    block.letters = after;
    touched.add(block);
    markEmpty(block);
    if (now) selected = now;
    // The same letters again, maybe in another element.
    if (change.removed === 0 && change.added === '') {
      tell('looked');
      return;
    }
    tell({ typed: { block: block.id, ...change } });
    // The program puts the caret after the letters. Some input methods leave it in another place.
    if (now && caret !== change.at + count(change.added)) tell('looked');
  }

  const deletions = /^delete/;
  const formats = { formatBold: 'bold', formatItalic: 'italic', formatUnderline: 'underline', formatStrikeThrough: 'strikethrough' };

  function beforeInput(event) {
    const { inputType, data } = event;
    if (event.isComposing || inputType === 'insertCompositionText' || inputType === 'deleteCompositionText') return;
    const now = waiting === 0 ? selectionNow() : null;
    if (now) selected = now;
    const stop = (action) => { event.preventDefault(); if (action) tell(action); };
    if (inputType === 'insertText' || inputType === 'insertReplacementText') {
      if (now && isOneText(now)) return;
      const letters = data ?? event.dataTransfer?.getData('text/plain') ?? '';
      stop(letters && { wrote: letters });
    } else if (inputType === 'insertParagraph') {
      stop(shown.isMenuOpen ? 'menuAccepted' : 'enter');
    } else if (inputType === 'insertLineBreak') {
      stop('newLine');
    } else if (deletions.test(inputType)) {
      const isForward = /Forward$/.test(inputType);
      const action = isForward ? 'delete' : 'backspace';
      if (!now || !isOneText(now)) { stop(action); return; }
      const end = count(lettersOf(blocks.get(now.focus.block)));
      if (isCaret(now) && now.focus.offset === (isForward ? end : 0)) stop(action);
    } else if (formats[inputType]) {
      stop({ marked: formats[inputType] });
    } else if (inputType === 'historyUndo' || inputType === 'historyRedo') {
      stop(inputType === 'historyUndo' ? 'undo' : 'redo');
    } else {
      stop();
    }
  }

  // Draws the texts again as the program last said, for a browser that changed more than one text.
  function restore() {
    for (const block of blocks.values()) {
      const { content } = block;
      if (block.text === null || (lettersOf(block) === block.letters && block.line.contains(block.text))) continue;
      block.kind = null;
      drawContent(block, content);
    }
  }

  function input(event) {
    // Some keyboards on a screen do not let the page stop these.
    if (event.inputType === 'insertParagraph' || event.inputType === 'insertLineBreak') {
      restore();
      tell(event.inputType === 'insertParagraph' ? (shown.isMenuOpen ? 'menuAccepted' : 'enter') : 'newLine');
      return;
    }
    if (isAside) return;
    const block = blockAt(document.getSelection().focusNode) ?? blocks.get(selected?.focus.block);
    if (block?.text) typed(block);
  }

  // Nothing can stop the browser from writing the letters that a person composes. When their place is not one text of the
  // page, because several blocks are selected or an answer is on its way, the program puts them in when they are ready.
  function composeStart() {
    composing = true;
    const now = waiting === 0 ? selectionNow() : null;
    if (now) selected = now;
    isAside = now === null || !isOneText(now);
  }

  function composeEnd(event) {
    composing = false;
    if (!isAside) {
      settle();
      return;
    }
    isAside = false;
    restore();
    if (event.data) tell({ wrote: event.data });
  }

  // --- Keys ---

  const marks = { b: 'bold', i: 'italic', u: 'underline', e: 'code' };

  function isAtTop(key) {
    if (!selected || !isCaret(selected)) return false;
    const block = blocks.get(selected.focus.block);
    if (block?.node !== root.childNodes[0]) return false;
    if (key === 'ArrowLeft') return (selected.focus.offset ?? 0) === 0;
    const caret = document.getSelection().getRangeAt?.(0).getBoundingClientRect();
    const box = block.text?.getBoundingClientRect();
    // An empty text has a caret without a size.
    return !caret || !box || caret.height === 0 || caret.top - box.top < caret.height;
  }

  // The keys that do not write. Nothing here is the only way to do something: the toolbar and the menus have it too.
  function keyDown(event) {
    if (event.isComposing) return;
    const { key } = event;
    const isCommand = event.ctrlKey || event.metaKey;
    const stop = (action) => { event.preventDefault(); tell(action); };
    if (shown.isMenuOpen && !isCommand) {
      const action = { ArrowUp: 'menuUp', ArrowDown: 'menuDown', Enter: 'menuAccepted', Tab: 'menuAccepted', Escape: 'menuClosed' }[key];
      if (action) { stop(action); return; }
    }
    if (key === 'Tab') {
      stop(event.shiftKey ? 'backTab' : 'tab');
    } else if ((key === 'ArrowUp' || key === 'ArrowLeft') && !isCommand && !event.shiftKey && !event.altKey && isAtTop(key)) {
      stop('leftUp');
    } else if (isCommand && !event.altKey) {
      const letter = key.toLowerCase();
      isPlainPaste = event.shiftKey && letter === 'v';
      if (letter === 'z') stop(event.shiftKey ? 'redo' : 'undo');
      else if (letter === 'y') stop('redo');
      else if (letter === 's' && event.shiftKey) stop({ marked: 'strikethrough' });
      else if (marks[letter] && !event.shiftKey) stop({ marked: marks[letter] });
      else if (key === 'Enter' && selected && ['toggle', 'todo'].includes(blocks.get(selected.focus.block)?.kind)) stop({ switched: selected.focus.block });
    }
  }

  // A person moved the caret. Drawing and giving the focus move it too, and then `settle` puts it where the program says.
  function selectionChange() {
    if (composing || waiting > 0 || isSettling || !root.contains(document.activeElement)) return;
    const now = selectionNow();
    if (now === null) return;
    activate(blocks.get(now.focus.block));
    if (isSame(now, selected)) return;
    selected = now;
    tell('looked');
  }

  // --- The clipboard ---

  function copy(event, action) {
    const now = selectionNow();
    if (!now) return;
    selected = now;
    const name = `${Date.now()}-${Math.random()}`;
    const { text, html } = copied(pieces(now), name);
    event.preventDefault();
    event.clipboardData.setData('text/plain', text);
    event.clipboardData.setData('text/html', html);
    tell({ [action]: name });
  }

  // The selected parts of the blocks, in the order of the page. With a caret it is the whole block.
  function pieces({ anchor, focus }) {
    const all = [...blocksIn(root)];
    const places = [anchor, focus].map(({ block, offset = 0 }) => ({ index: all.findIndex(({ id }) => id === block), offset }));
    places.sort((from, to) => from.index - to.index || from.offset - to.offset);
    const [start, end] = places;
    const isWhole = isCaret({ anchor, focus });
    return all.slice(start.index, end.index + 1).map((block, place, { length }) => {
      const letters = [...lettersOf(block)];
      const from = place === 0 && !isWhole ? start.offset : 0;
      const until = place === length - 1 && !isWhole ? end.offset : letters.length;
      return { kind: block.kind, value: block.value, text: letters.slice(from, until).join('') };
    });
  }

  function* blocksIn(node) {
    for (const child of node.childNodes) {
      const block = known.get(child);
      if (!block?.node) continue;
      yield block;
      yield* blocksIn(block.inside);
    }
  }

  function paste(event) {
    event.preventDefault();
    const now = selectionNow();
    if (now) selected = now;
    const html = event.clipboardData.getData('text/html');
    const text = event.clipboardData.getData('text/plain');
    tell({ pasted: { ...pasted(isPlainPaste ? '' : html), text, isPlain: isPlainPaste } });
    isPlainPaste = false;
  }

  // --- Buttons, dragging and menus ---

  function click(event) {
    const block = blockAt(event.target);
    const marker = block && [...block.line.childNodes].find((node) => node !== block.text && node.contains(event.target));
    if (marker && ['todo', 'toggle'].includes(block.kind)) {
      tell({ switched: block.id });
    } else if (block?.kind === 'divider') {
      selected = { anchor: { block: block.id, offset: 0 }, focus: { block: block.id, offset: 0 } };
      tell('looked');
    } else if (event.ctrlKey || event.metaKey) {
      for (let node = event.target; node && node !== root; node = node.parentNode) {
        if (node.localName === 'a') globalThis.open(node.getAttribute('href'), '_blank', 'noopener');
      }
    }
  }

  // The block that has the buttons beside it.
  function activate(block) {
    if (!block || !blocks.has(block.id)) return;
    active = block;
    const box = block.line.getBoundingClientRect();
    handle.style.setProperty('top', `${box.top - element.getBoundingClientRect().top}px`);
    handle.setAttribute('data-kind', block.kind);
  }

  function dragOver(event) {
    if (!dragged) return;
    const block = blockAt(event.target);
    if (!block) return;
    event.preventDefault();
    const box = block.line.getBoundingClientRect();
    const around = element.getBoundingClientRect();
    const isBefore = event.clientY < box.top + box.height / 2;
    // To the right of where the text starts, a block goes inside the other one.
    const isInside = !isBefore && event.clientX > box.left + 64 && !['heading', 'code', 'divider'].includes(block.kind);
    dragged.target = { side: isBefore ? 'before' : isInside ? 'inside' : 'after', target: block.id };
    mark.setAttribute('data-shown', '');
    mark.style.setProperty('top', `${(isBefore ? box.top : box.top + box.height) - around.top}px`);
    mark.style.setProperty('left', `${box.left - around.left + (isInside ? 24 : 0)}px`);
  }

  function dragEnd() {
    mark.removeAttribute('data-shown');
    dragged = null;
  }

  function drop(event) {
    event.preventDefault();
    if (dragged?.target) tell({ dropped: { block: dragged.block, ...dragged.target } }, { withSelection: false });
    dragEnd();
  }

  // Tells the styles where the selection and the block with the buttons are, for the menus that the program draws, and how
  // much of the page the keyboard on the screen covers (`ui/app.css`).
  function placeMenus() {
    const { style } = document.documentElement;
    const selection = document.getSelection();
    const range = selection && root.contains(selection.focusNode) ? selection.getRangeAt?.(0) : null;
    const line = blocks.get(selected?.focus.block)?.line.getBoundingClientRect();
    const box = range?.getBoundingClientRect();
    const spot = box && box.height > 0 ? box : line;
    if (spot) {
      style.setProperty('--selection-left', `${spot.left}px`);
      style.setProperty('--selection-top', `${spot.top}px`);
      style.setProperty('--selection-bottom', `${spot.top + (spot.height ?? 0)}px`);
    }
    const block = active?.line.getBoundingClientRect();
    if (block) {
      style.setProperty('--block-left', `${block.left}px`);
      style.setProperty('--block-top', `${block.top}px`);
    }
    const view = globalThis.visualViewport;
    if (view) style.setProperty('--keyboard', `${Math.max(0, globalThis.innerHeight - view.height - view.offsetTop)}px`);
  }

  // A press on a menu keeps the caret in the text.
  function keepCaret(event) {
    for (let node = event.target; node && node.getAttribute; node = node.parentNode) {
      if (node.getAttribute('data-keeps-caret') !== null) { event.preventDefault(); return; }
    }
  }

  const { signal } = listening;
  const hear = (node, name, answer, options = {}) => node.addEventListener(name, answer, { signal, ...options });
  hear(root, 'beforeinput', beforeInput);
  hear(root, 'input', input);
  hear(root, 'compositionstart', composeStart);
  hear(root, 'compositionend', composeEnd);
  hear(root, 'keydown', keyDown);
  hear(root, 'copy', (event) => copy(event, 'copied'));
  hear(root, 'cut', (event) => copy(event, 'cut'));
  hear(root, 'paste', paste);
  hear(root, 'click', click);
  hear(root, 'focus', selectionChange);
  hear(root, 'dragstart', (event) => event.preventDefault());
  hear(root, 'pointermove', (event) => { if (event.pointerType !== 'touch') activate(blockAt(event.target)); });
  hear(element, 'dragover', dragOver);
  hear(element, 'drop', drop);
  hear(grip, 'dragstart', (event) => {
    dragged = { block: active.id };
    event.dataTransfer.setData('text/plain', '');
  });
  hear(grip, 'dragend', dragEnd);
  hear(add, 'click', () => {
    activate(active ?? blocks.get(selected?.focus.block));
    if (active) tell({ added: active.id });
  });
  hear(grip, 'click', () => {
    if (!active) return;
    placeMenus();
    tell({ opened: active.id });
  });
  hear(tail, 'click', () => tell('below', { withSelection: false }));
  hear(document, 'selectionchange', selectionChange);
  hear(document, 'mousedown', keepCaret);
  if (globalThis.visualViewport) hear(globalThis.visualViewport, 'resize', placeMenus);
  hear(globalThis, 'scroll', placeMenus, { capture: true, passive: true });

  settle();
  return {
    update(next) {
      shown = next;
      settle();
    },
    remove() {
      listening.abort();
    },
  };
}
