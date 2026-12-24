// A button that gives the person a copy of one of their files (`SaveWidget` in `backend/cell_view.espuki`).
// @contract save-widget

import { save } from './media.js';

export default function draw(element, { file, name, label, missing }) {
  const button = document.createElement('button');
  button.setAttribute('type', 'button');
  button.insertBefore(document.createTextNode(label), null);
  button.addEventListener('click', async () => { if (!(await save(file, name))) button.childNodes[0].data = missing; });
  element.insertBefore(button, null);
  return { remove: () => element.replaceChildren() };
}
