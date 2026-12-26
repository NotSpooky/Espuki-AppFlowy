// A button that gives the person a copy of one of their files (`SaveWidget` in `backend/cell_view.espuki`).
// @contract save-widget

import { make } from './elements.js';
import { saveWith } from './media.js';

export default function draw(element, { file, name, label, missing }) {
  const button = make('button', { type: 'button' }, [label]);
  saveWith(button, { file, name, label, missing });
  element.insertBefore(button, null);
  return { remove: () => element.replaceChildren() };
}
