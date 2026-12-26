// Presses of a person who does anything in any order, which a seed repeats.

import { createHash } from 'node:crypto';
import { Clipboard } from './dom.mjs';

export function randomFrom(seed) {
  // Seeds that follow each other start far from each other.
  let now = Number.parseInt(createHash('sha256').update(`${seed}`).digest('hex').slice(0, 7), 16);
  return (limit) => {
    now = (now * 1103515245 + 12345) % 2147483648;
    return Math.floor(now / 65536) % limit;
  };
}

const isPressed = (node) => node.localName === 'button' || node.getAttribute?.('role') === 'checkbox';

// Everything in a part of the page that a person can press, write in or drag.
export function parts(node, found = []) {
  for (const child of node.childNodes) {
    if (isPressed(child) || ['input', 'select', 'textarea'].includes(child.localName) || child.getAttribute?.('draggable') === 'true') found.push(child);
    if (child.localName !== undefined) parts(child, found);
  }
  return found;
}

// What a person can use in a page: what is open over it, or the page alone.
export const inFront = (page) => parts(page.dialog() ?? page.all('.row-window')[0] ?? page.all((node) => node.localName === 'article')[0] ?? page.root);

const formOf = (node) => (node === null || node.localName === 'form' ? node : formOf(node.parentNode));

export function use(random, node, others) {
  if (isPressed(node)) {
    node.dispatch('click');
    if (node.getAttribute('type') === 'submit') formOf(node).dispatch('submit');
  } else if (node.localName === 'select') {
    node.value = node.childNodes[random(node.childNodes.length)].getAttribute('value');
    node.dispatch('change');
  } else if (['input', 'textarea'].includes(node.localName)) {
    const texts = { date: ['2026-02-11', '2027-01-01', '', '10:35', '6 pm', 'soon'], color: ['#a34afd', '#102030', 'red'] };
    const type = node.parentNode.getAttribute('class') === 'date-field' ? 'date' : node.getAttribute('type');
    const choices = texts[type] ?? ['a', '12.5', 'Done', '', 'x, y', '-3'];
    node.value = choices[random(choices.length)];
    // A person can also close the window of the system without a file.
    if (type === 'file') node.files = [];
    node.dispatch('input');
    // The browser says it when the person leaves the field or presses Enter. The ones that a person does not write in always do.
    if (type in texts || type === 'number' || random(2) === 0) node.dispatch('change');
    if (random(2) === 0) node.dispatch('focusout');
    if (random(3) === 0) formOf(node)?.dispatch('submit');
  } else if (random(3) === 0) {
    node.dispatch('click');
  } else {
    node.dispatch('dragstart', { dataTransfer: new Clipboard() });
    const target = others[random(others.length)];
    target.dispatch('dragenter');
    target.dispatch('drop');
  }
}

const words = ['a', 'Some words ', '- ', '# ', '> ', '[] ', '1. ', '**b** ', '`c` ', '/', '--', 'é😀', '" ', ' ', '```'];

// Writes something in a document, or moves the caret, which is the first thing when it is somewhere else.
export function write(random, writer) {
  const { texts } = writer;
  const { focusNode } = globalThis.document.getSelection();
  const kind = texts.some((text) => text.contains(focusNode)) ? random(20) : 17;
  if (kind < 9) writer.type(words[random(words.length)]);
  else if (kind < 11) writer.press('Enter', { shiftKey: random(5) === 0 });
  else if (kind === 11) writer.press('Backspace');
  else if (kind === 12) writer.press('Delete');
  else if (kind === 13) writer.press('Tab', { shiftKey: random(3) === 0 });
  else if (kind === 14) writer.press('z', { ctrlKey: true, shiftKey: random(3) === 0 });
  else if (kind === 15) writer.compose(['x', 'xy', 'z']);
  else if (kind === 16) writer.press('b', { ctrlKey: true });
  else if (texts.length > 0) {
    const place = random(texts.length);
    const other = kind === 19 ? random(texts.length) : place;
    // A caret is never inside a character.
    const spot = (text) => [...text].slice(0, random([...text].length + 1)).join('').length;
    writer.put(place, spot(texts[place].textContent), other, spot(texts[other].textContent));
  }
}
