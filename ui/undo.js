// The keys that take back and repeat the changes of a database, the same ones in a grid, a board and a calendar. The value has the
// combinations of each one, such as `Ctrl+Z`, and the page sends whether to take back (`backend/page_view.espuki`).
// @contract undo-keys

import { combinationOf } from './keys.js';

// The fields without letters, which have no undo of their own.
const TEXTLESS = ['button', 'checkbox', 'color', 'file', 'radio', 'range', 'reset', 'submit'];

const hasText = (node) => node.isContentEditable || node.localName === 'textarea'
  || (node.localName === 'input' && !TEXTLESS.includes(node.getAttribute('type')));

export default function draw(element, first, send) {
  const open = new AbortController();
  const view = element.closest('.database');
  let shown = first;
  // Whether the person was in this view last. What had the focus can be gone, such as a card that went back to its group, and then
  // the keys come from nowhere. A page with only a database gets them from the start.
  let isHere = view.closest('.document') === null;
  const listen = (name, hear, capture = false) => document.addEventListener(name, hear, { capture, signal: open.signal });
  for (const name of ['focusin', 'pointerdown']) listen(name, ({ target }) => { isHere = view.contains(target); }, true);
  listen('keydown', (event) => {
    const { target } = event;
    if (event.defaultPrevented || event.isComposing || !(target === document.body ? isHere : view.contains(target)) || hasText(target)) return;
    // What is open over the view has the keys.
    if ([...document.body.querySelectorAll('dialog')].some((dialog) => dialog.open && !dialog.contains(view))) return;
    const combination = combinationOf(event);
    const isUndo = shown.undo.includes(combination);
    if (!isUndo && !shown.redo.includes(combination)) return;
    event.preventDefault();
    send(isUndo);
  });
  return { update(next) { shown = next; }, remove() { open.abort(); } };
}
