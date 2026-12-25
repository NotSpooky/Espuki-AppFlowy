// What the grid of a database needs from the browser: which rows are in sight, the keys, the clipboard, and dragging the
// edge of a column. The rows and everything else are parts of `backend/grid_view.espuki`, which draws this one, empty, in
// the element of the grid. `backend/table_editor.espuki` says what each message does (`@contract grid-messages`).

import { wayOf } from './direction.js';

const DIRECTIONS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };

function sidesOf(node) {
  const { top, height } = node.getBoundingClientRect();
  return { top, bottom: top + height };
}

export default function draw(element, first, send) {
  const grid = element.parentNode;
  const open = new AbortController();
  let shown = first;
  let isWaiting = false;
  // The edge that a person drags.
  let dragged = null;
  // The first row in sight, with its number, and how far it was from the head.
  let top = null;
  // How many rows were measured, and how high they are together.
  let measured = { count: 0, height: 0 };
  // The letters that a person writes after the first one, or after Enter, while the page does not have the field for them yet.
  let early = null;
  // Whether the chosen row is on its way into sight, because the page did not have it yet.
  let isFollowing = false;

  const heightOf = (selector) => grid.querySelector(selector)?.getBoundingClientRect().height ?? 0;

  // Where the rows of the page are, and the part of the grid between its head and its feet. A row is as high as its content.
  function places() {
    const nodes = [...grid.querySelectorAll('.grid-row')];
    if (nodes.length === 0) return null;
    const rows = nodes.map((node) => ({ node, ...sidesOf(node) }));
    const { top: start } = sidesOf(grid);
    return {
      rows,
      average: Math.max(1, (rows.at(-1).bottom - rows[0].top) / rows.length),
      start: start + heightOf('.grid-head'),
      end: start + grid.clientHeight - heightOf('.grid-feet'),
    };
  }

  // The number of the row at a height. The ones that the page does not have are as high as the others on average.
  function rowAt({ rows, average }, height) {
    const place = rows.findIndex(({ bottom }) => bottom > height);
    let number = shown.first + place;
    if (height < rows[0].top) number = shown.first - Math.ceil((rows[0].top - height) / average);
    else if (place < 0) number = shown.end + Math.floor((height - rows.at(-1).bottom) / average);
    return Math.min(Math.max(0, number), Math.max(0, shown.count - 1));
  }

  // The space of the rows that are not there follows from the ones that the page had, all together while a person scrolls.
  function measure(isSame) {
    const now = places();
    if (now === null) return;
    const height = now.rows.at(-1).bottom - now.rows[0].top;
    measured = isSame ? { count: 0, height: 0 } : measured;
    measured = { count: measured.count + now.rows.length, height: measured.height + height };
    grid.style.setProperty('--average', `${(measured.height / measured.count).toFixed(2)}px`);
  }

  function remember() {
    const now = places();
    if (now === null) { top = null; return; }
    const place = now.rows.findIndex(({ bottom }) => bottom > now.start);
    top = place < 0 ? null : { node: now.rows[place].node, number: shown.first + place, from: now.rows[place].top - now.start, scrolled: grid.scrollTop };
  }

  // The row that was the first in sight stays where it was, when it is still the same one.
  function stay() {
    if (top === null) return;
    const now = places();
    const place = now?.rows.findIndex(({ node }) => node === top.node) ?? -1;
    if (place < 0 || shown.first + place !== top.number) return;
    // The person can have scrolled since then.
    const from = top.from - (grid.scrollTop - top.scrolled);
    const moved = now.rows[place].top - now.start - from;
    if (Math.abs(moved) >= 1) grid.scrollTop += moved;
  }

  // Asks for the rows around the ones in sight, once the program answered what the page asked before.
  function look() {
    remember();
    const now = places();
    if (now === null || isWaiting) return;
    const start = rowAt(now, now.start);
    const count = rowAt(now, now.end) - start + 1;
    const margin = Math.floor(count / 2);
    const hasStart = shown.first === 0 || shown.first <= start - margin;
    const hasEnd = shown.end >= Math.min(shown.count, start + count + margin);
    if ((hasStart && hasEnd) || (shown.window.first === start && shown.window.count === count)) return;
    isWaiting = true;
    send({ seen: { first: start, count } });
  }

  // Shows the chosen cell when it is out of sight. The page may not have its row yet, and then it looks again after the answer.
  function follow() {
    const now = places();
    isFollowing = false;
    if (shown.row === undefined || now === null) return;
    const { rows, average } = now;
    const row = rows[shown.row - shown.first];
    isFollowing = row === undefined;
    const above = shown.row < shown.first ? rows[0].top - (shown.first - shown.row) * average : rows.at(-1).bottom + (shown.row - shown.end) * average;
    const { top: start, bottom: end } = row ?? { top: above, bottom: above + average };
    if (start < now.start) grid.scrollTop -= now.start - start;
    else if (end > now.end) grid.scrollTop += Math.min(end - now.end, start - now.start);
    grid.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  const isInput = (node) => ['input', 'textarea'].includes(node.localName);
  // Whether a key is for the chosen cell and not for a button of the grid.
  const isForCell = (node) => node === grid || node.closest('.cell') !== null;

  function say(event, message) {
    event.preventDefault();
    send(message);
  }

  // Gives the early letters to the field that arrived, or to the program when no field came.
  function hand(field) {
    const letters = early;
    early = null;
    if (!letters) return;
    if (field) {
      field.value += letters;
      field.dispatchEvent(new Event('input', { bubbles: true }));
    } else {
      send({ wrote: letters });
    }
  }

  function press(event) {
    const { key, target } = event;
    if (event.isComposing || !(isInput(target) || isForCell(target))) return;
    const isCommand = event.ctrlKey || event.metaKey;
    const isLetter = !isCommand && !event.altKey && [...key].length === 1;
    if (early !== null && isLetter && !isInput(target)) {
      event.preventDefault();
      early += key;
      return;
    }
    hand();
    if (key === 'Escape') {
      say(event, 'escaped');
    } else if (key === 'Tab' && shown.row !== undefined) {
      say(event, { moved: event.shiftKey ? 'previous' : 'next' });
    } else if (key === 'Enter' && target.localName === 'textarea' && !event.shiftKey) {
      say(event, 'entered');
    } else if (isInput(target)) {
      // The other keys write in the field, and Shift with Enter gives a new line.
    } else if (isCommand && key.toLowerCase() === 'z') {
      say(event, event.shiftKey ? 'redo' : 'undo');
    } else if (isCommand && key.toLowerCase() === 'y') {
      say(event, 'redo');
    } else if (isCommand || event.altKey) {
      // The browser has its own shortcuts.
    } else if (key in DIRECTIONS) {
      const isSide = key === 'ArrowLeft' || key === 'ArrowRight';
      // The program calls the cell before another one `left`.
      say(event, { moved: isSide && wayOf(grid) === -1 ? { ArrowLeft: 'right', ArrowRight: 'left' }[key] : DIRECTIONS[key] });
    } else if (key === 'Enter' || (key === ' ' && target === grid)) {
      say(event, 'entered');
      early = '';
    } else if (key === 'Backspace' || key === 'Delete') {
      say(event, 'cleared');
    } else if (isLetter && key !== ' ') {
      say(event, { wrote: key });
      early = '';
    }
  }

  function copy(event) {
    if (isInput(event.target) || shown.row === undefined) return;
    event.clipboardData.setData('text/plain', shown.text ?? '');
    event.preventDefault();
    if (event.type === 'cut') send('cleared');
  }

  function paste(event) {
    if (isInput(event.target) || shown.row === undefined) return;
    say(event, { pasted: event.clipboardData.getData('text/plain').toWellFormed() });
  }

  // The width follows the pointer, and the program learns it at the end.
  function grab(event) {
    hand();
    const edge = event.target.closest('.edge');
    if (edge === null) return;
    const fields = [...grid.querySelectorAll('.grid-field')];
    const field = edge.parentNode;
    dragged = {
      field: edge.getAttribute('data-field'),
      place: fields.indexOf(field) + 1,
      from: event.clientX,
      width: field.getBoundingClientRect().width,
      columns: grid.style.getPropertyValue('--columns').split(' '),
    };
    dragged.next = dragged.width;
    edge.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  function pull(event) {
    if (dragged === null) return;
    dragged.next = Math.round(Math.min(1200, Math.max(60, dragged.width + wayOf(grid) * (event.clientX - dragged.from))));
    const { columns, place, next } = dragged;
    grid.style.setProperty('--columns', columns.map((column, at) => (at === place ? `${next}px` : column)).join(' '));
  }

  function release() {
    if (dragged === null) return;
    const { field, width, next } = dragged;
    dragged = null;
    if (next !== width) send({ widened: { field, width: next } });
  }

  const listen = (name, hear) => grid.addEventListener(name, hear, { signal: open.signal });
  listen('scroll', look);
  listen('keydown', press);
  listen('copy', copy);
  listen('cut', copy);
  listen('paste', paste);
  listen('pointerdown', grab);
  listen('pointermove', pull);
  listen('pointerup', release);
  listen('pointercancel', release);
  // The head of a column moves with a drag, but not from its edge.
  listen('dragstart', (event) => { if (dragged !== null) event.preventDefault(); });
  const sizes = globalThis.ResizeObserver && new ResizeObserver(look);
  sizes?.observe(grid);
  measure(true);
  look();
  follow();

  return {
    update(value) {
      const before = shown;
      shown = value;
      isWaiting = false;
      if (value.isWriting) hand(grid.querySelector('.cell-input'));
      measure(value.window.first === before.window.first);
      stay();
      if (value.row !== before.row || isFollowing) follow();
      // The field that had the focus went away, so the keys are for the grid again.
      if (before.isWriting && !value.isWriting && document.activeElement === document.body) grid.focus({ preventScroll: true });
      look();
    },
    remove() {
      open.abort();
      sizes?.disconnect();
    },
  };
}
