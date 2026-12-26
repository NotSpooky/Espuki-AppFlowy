// The icons that a person chose, in the document. The rest of the page draws the same ones in Espuki (`backend/signs.espuki`,
// `backend/icons.espuki`): an emoji as its text, an icon of the set (`ui/icons.svg`) or an image of the person.
// @contract editor-messages

import { make } from './elements.js';
import { load } from './media.js';

export function drawIcon(icon) {
  if (typeof icon === 'string') return make('span', { 'aria-hidden': 'true' }, [icon]);
  if (icon.drawn) {
    const drawing = make('svg', { class: 'set-icon', viewBox: '0 0 14 14', 'aria-hidden': 'true' }, [make('use', { href: `/icons.svg#${icon.drawn.name}` })]);
    const node = make('span', {}, [drawing]);
    if (icon.drawn.color) node.style.setProperty('color', icon.drawn.color);
    return node;
  }
  const node = make('span', { class: 'icon-image' });
  load(icon.file).then((address) => { if (address !== null) node.insertBefore(make('img', { alt: '', src: address }), null); });
  return node;
}
