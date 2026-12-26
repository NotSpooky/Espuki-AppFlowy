// A button that copies a text, such as an address (`CopyWidget` in `backend/menu_parts.espuki`).
// @contract copy-widget

import { makeMenuButton } from './elements.js';

export default function draw(element, { text, name, done }) {
  let copied = text;
  const button = makeMenuButton(name, '🔗');
  button.setAttribute('data-keeps-caret', 'true');
  button.addEventListener('click', async () => {
    await globalThis.navigator.clipboard.writeText(copied);
    button.childNodes[1].data = done;
  });
  element.insertBefore(button, null);
  return { update(next) { copied = next.text; }, remove() { element.replaceChildren(); } };
}
