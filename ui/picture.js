// An image of the person, such as the cover of a page (`PictureWidget` in `backend/cell_view.espuki`).
// @contract picture-widget

import { load } from './media.js';

export default function draw(element, first) {
  let shown = null;
  async function show({ file, missing }) {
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
    element.insertBefore(image, null);
  }
  show(first);
  return { update: show, remove: () => element.replaceChildren() };
}
