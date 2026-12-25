// A button that picks a file of the person and sends it to its place (`PickerWidget` in `backend/block_panels.espuki`).
// @contract picker-widget

import { upload } from './media.js';

export default function draw(element, { name, busy, accept, target }) {
  const field = document.createElement('input');
  field.setAttribute('type', 'file');
  if (accept) field.setAttribute('accept', accept);
  // A gallery takes several images at once.
  if (target.gallery) field.setAttribute('multiple', '');
  field.setAttribute('class', 'hidden');
  field.setAttribute('aria-label', name);
  const button = document.createElement('button');
  button.setAttribute('type', 'button');
  button.setAttribute('class', 'wide main');
  button.insertBefore(document.createTextNode(name), null);
  button.addEventListener('click', () => field.click());
  field.addEventListener('change', () => {
    const files = [...field.files];
    if (files.length === 0) return;
    button.childNodes[0].data = busy;
    // The panel of a gallery stays open after its images arrived.
    Promise.all(files.map((file) => upload(file, target))).then(() => { button.childNodes[0].data = name; });
  });
  element.insertBefore(button, null);
  element.insertBefore(field, null);
  return { remove: () => element.replaceChildren() };
}
