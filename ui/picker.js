// A button that picks a file of the person and sends it to its place (`PickerWidget` in `backend/block_panels.espuki`).
// @contract picker-widget

import { make, putFileButton } from './elements.js';
import { upload } from './media.js';

export default function draw(element, { name, busy, accept, target }) {
  const button = make('button', { type: 'button', class: 'wide main' }, [name]);
  // A gallery takes several images at once.
  putFileButton(element, button, { name, ...accept && { accept }, ...target.gallery && { multiple: '' } }, (files) => {
    button.childNodes[0].data = busy;
    // The panel of a gallery stays open after its images arrived.
    Promise.all(files.map((file) => upload(file, target))).then(() => { button.childNodes[0].data = name; });
  });
  return { remove: () => element.replaceChildren() };
}
