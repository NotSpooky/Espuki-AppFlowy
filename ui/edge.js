// The edge of the tree, which a person drags to change its width, or moves with the arrows (`backend/tree_view.espuki`). The
// width follows the pointer at once, and the page sends the last one.
// @contract tree-edge

import { wayOf } from './direction.js';

const LEAST = 200;
const MOST = 560;

export default function draw(element, first, send) {
  const { style } = document.documentElement;
  const edge = document.createElement('div');
  edge.setAttribute('class', 'tree-edge');
  edge.setAttribute('role', 'separator');
  edge.setAttribute('aria-orientation', 'vertical');
  edge.setAttribute('tabindex', '0');
  let width = first.width;
  let from = null;

  function show(next) {
    width = Math.round(Math.min(MOST, Math.max(LEAST, next)));
    style.setProperty('--tree-width', `${width}px`);
    edge.setAttribute('aria-valuenow', String(width));
  }

  edge.addEventListener('pointerdown', (event) => {
    from = { x: event.clientX, width };
    edge.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  edge.addEventListener('pointermove', (event) => { if (from) show(from.width + wayOf(element) * (event.clientX - from.x)); });
  const drop = () => {
    if (from && from.width !== width) send(width);
    from = null;
  };
  edge.addEventListener('pointerup', drop);
  edge.addEventListener('pointercancel', drop);
  edge.addEventListener('keydown', ({ key }) => {
    if (key !== 'ArrowLeft' && key !== 'ArrowRight') return;
    show(width + wayOf(element) * (key === 'ArrowRight' ? 16 : -16));
    send(width);
  });

  function update(next) {
    edge.setAttribute('aria-label', next.name);
    if (from === null) show(next.width);
  }

  update(first);
  element.insertBefore(edge, null);
  return { update, remove() { style.removeProperty('--tree-width'); } };
}
