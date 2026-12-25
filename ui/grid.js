// What the grid of a database needs from the browser: which rows are in sight, the keys, the clipboard, and dragging the
// edge of a column. The rows and everything else are parts of `backend/grid_view.espuki`, which draws this one, empty, in
// the element of the grid. `backend/table_editor.espuki` says what each message does (`@contract grid-messages`).

import { wayOf } from './direction.js';

const DIRECTIONS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };

export default function draw(element, first, send) {
  const grid = element.parentNode;
  const open = new AbortController();
  let shown = first;
  let isWaiting = false;
  // The edge that a person drags.
  let dragged = null;

  const heightOf = (selector) => grid.querySelector(selector)?.getBoundingClientRect().height ?? 0;

  // Asks for the rows around the ones in sight, once the program answered what the page asked before.
  function look() {
    const height = heightOf('.grid-row');
    if (height === 0 || isWaiting) return;
    const start = Math.min(Math.floor(grid.scrollTop / height), Math.max(0, shown.count - 1));
    const count = Math.ceil(grid.clientHeight / height) + 1;
    const margin = Math.floor(count / 2);
    const hasStart = shown.first === 0 || shown.first <= start - margin;
    const hasEnd = shown.end >= Math.min(shown.count, start + count + margin);
    if ((hasStart && hasEnd) || (shown.window.first === start && shown.window.count === count)) return;
    isWaiting = true;
    send({ seen: { first: start, count } });
  }

  // Shows the chosen cell when it is out of sight.
  function follow() {
    const height = heightOf('.grid-row');
    if (shown.row === undefined || height === 0) return;
    const top = shown.row * height;
    const space = grid.clientHeight - heightOf('.grid-head') - heightOf('.grid-feet');
    if (top < grid.scrollTop) grid.scrollTop = top;
    else if (top + height > grid.scrollTop + space) grid.scrollTop = top + height - space;
    grid.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  const isInput = (node) => ['input', 'textarea'].includes(node.localName);
  // Whether a key is for the chosen cell and not for a button of the grid.
  const isForCell = (node) => node === grid || node.closest('.cell') !== null;

  function say(event, message) {
    event.preventDefault();
    send(message);
  }

  function press(event) {
    const { key, target } = event;
    if (event.isComposing || !(isInput(target) || isForCell(target))) return;
    const isCommand = event.ctrlKey || event.metaKey;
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
    } else if (key === 'Backspace' || key === 'Delete') {
      say(event, 'cleared');
    } else if ([...key].length === 1 && key !== ' ') {
      say(event, { wrote: key });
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
  look();
  follow();

  return {
    update(value) {
      const before = shown;
      shown = value;
      isWaiting = false;
      if (value.row !== before.row) follow();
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
