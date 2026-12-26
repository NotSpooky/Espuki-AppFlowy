// An image of the person, such as the cover of a page (`PictureWidget` in `backend/cell_view.espuki`).
// @contract picture-widget

import { load } from './media.js';
import { view } from './viewer.js';

export default function draw(element, first) {
  let shown = null;
  async function show({ file, missing, opening, viewer }) {
    if (file === shown) return;
    shown = file;
    const address = await load(file);
    if (file !== shown) return;
    element.replaceChildren();
    if (address === null) {
      element.insertBefore(document.createTextNode(missing), null);
      return;
    }
    const image = document.createElement('img');
    image.setAttribute('alt', '');
    image.setAttribute('src', address);
    if (!viewer) { element.insertBefore(image, null); return; }
    const button = document.createElement('button');
    for (const [name, value] of Object.entries({ type: 'button', class: 'open-image', 'aria-label': opening, title: opening })) button.setAttribute(name, value);
    button.addEventListener('click', () => view([{ file }], 0, viewer));
    button.insertBefore(image, null);
    element.insertBefore(button, null);
  }
  show(first);
  return { update: show, remove: () => element.replaceChildren() };
}
