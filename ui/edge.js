// The edges that a person drags to change a width, or moves with the arrows: the one beside the tree, which is the widget of this file
// (`backend/tree_view.espuki`), the ones of the columns of a page and of a table and the sides of an image (`ui/editor.js`), and the
// ones of the columns of a grid (`ui/grid.js`). `ui/app.css` draws all of them.
// @contract tree-edge

import { wayOf } from './direction.js';

// How far an arrow moves an edge.
const STEP = 16;

export const between = (least, most, value) => Math.min(most, Math.max(least, value));

// A new edge, with its name for a person who does not see it and the widths that it can give.
export function newEdge(name, [least, most], more = '') {
  const edge = document.createElement('span');
  const attributes = { class: `edge ${more}`.trim(), role: 'separator', tabindex: '0', title: name, 'aria-orientation': 'vertical', 'aria-label': name, 'aria-valuemin': least, 'aria-valuemax': most };
  for (const [attribute, value] of Object.entries(attributes)) edge.setAttribute(attribute, String(value));
  return edge;
}

// Lets a person move the edges inside an element. `take` says what one of them changes, or gives `null` for the edge of something else:
//   way    how many pixels the width gains for each one that the edge goes to the right: less than 0 when it gets smaller
//   show   draws the width with some more pixels, and gives the number that says it. With 0 it is as it was
//   keep   tells the program the last width, so a whole drag is one change
export function moveEdges(element, take, signal = undefined) {
  const { documentElement } = document;
  let held = null;
  const hear = (name, answer, capture = false) => element.addEventListener(name, answer, { signal, capture });
  const edgeAt = ({ target }) => target.closest?.('.edge') ?? null;

  function show(edge, { show: draw }, moved) {
    const width = draw(moved);
    edge.setAttribute('aria-valuenow', String(width));
    return width;
  }

  // Ends a drag. The program only hears about another width.
  function drop(isKept) {
    if (held === null) return;
    const { edge, taken, before, width } = held;
    held = null;
    edge.removeAttribute('data-held');
    documentElement.removeAttribute('data-holds-edge');
    if (isKept && width !== before) taken.keep(width);
    else show(edge, taken, 0);
  }

  hear('pointerdown', (event) => {
    const edge = edgeAt(event);
    const taken = edge && event.button === 0 ? take(edge) : null;
    if (!taken) return;
    drop(false);
    const width = show(edge, taken, 0);
    held = { edge, taken, from: event.clientX, before: width, width };
    edge.setPointerCapture(event.pointerId);
    edge.setAttribute('data-held', '');
    // The pointer keeps its look over everything that it passes.
    documentElement.setAttribute('data-holds-edge', '');
    event.preventDefault();
  });
  hear('pointermove', ({ clientX }) => {
    if (held) held.width = show(held.edge, held.taken, held.taken.way * (clientX - held.from));
  });
  hear('pointerup', () => drop(true));
  // The browser takes the finger to scroll, for example.
  hear('pointercancel', () => drop(false));
  // The focus and the caret stay where they are.
  hear('mousedown', (event) => { if (edgeAt(event)) event.preventDefault(); });
  // What is around an edge can move with a drag too, such as the head of a column.
  hear('dragstart', (event) => { if (held) event.preventDefault(); });
  // A person who does not see the edge hears how wide it is now.
  hear('focusin', (event) => {
    const edge = edgeAt(event);
    const taken = edge && take(edge);
    if (taken) show(edge, taken, 0);
  });
  hear('keydown', (event) => {
    const { key, altKey, ctrlKey, metaKey } = event;
    const edge = edgeAt(event);
    const taken = edge && !(altKey || ctrlKey || metaKey) ? take(edge) : null;
    if (!taken) return;
    // The other keys are not for what is around the edge, such as the text that had the caret.
    event.stopPropagation();
    if (key !== 'ArrowLeft' && key !== 'ArrowRight') return;
    event.preventDefault();
    const before = show(edge, taken, 0);
    const width = show(edge, taken, taken.way * (key === 'ArrowRight' ? STEP : -STEP));
    if (width !== before) taken.keep(width);
  }, true);
}

export default function draw(element, first, send) {
  const { style } = document.documentElement;
  const edge = newEdge(first.name, [first.least, first.most], 'of-tree');
  let { width } = first;

  function show(next) {
    width = next;
    style.setProperty('--tree-width', `${width}px`);
    edge.setAttribute('aria-valuenow', String(width));
    return width;
  }

  // Another version of the program can have kept a width that this one does not give.
  const allowed = (next) => between(first.least, first.most, Math.round(next));

  function update({ name, width: next }) {
    for (const attribute of ['aria-label', 'title']) edge.setAttribute(attribute, name);
    if (!edge.hasAttribute('data-held')) show(allowed(next));
  }

  moveEdges(element, () => {
    const from = width;
    return { way: wayOf(element), show: (moved) => show(allowed(from + moved)), keep: send };
  });
  update(first);
  element.insertBefore(edge, null);
  return { update, remove() { style.removeProperty('--tree-width'); } };
}
