// A button that gives the person a copy of one of their files (`SaveWidget` in `backend/cell_view.espuki`).
// @contract save-widget

import { save } from './media.js';

export default function draw(element, { file, name, label, missing }) {
  const button = document.createElement('button');
  button.setAttribute('type', 'button');
  button.insertBefore(document.createTextNode(label), null);
  button.addEventListener('click', async () => {
    const [text] = button.childNodes;
    const isSaved = await save(file, name, (percent) => { text.data = `${percent} %`; });
    text.data = isSaved ? label : missing;
  });
  element.insertBefore(button, null);
  return { remove: () => element.replaceChildren() };
}
