// The icons that a person chose, in the document. The rest of the page draws the same ones in Espuki (`backend/signs.espuki`,
// `backend/icons.espuki`): an emoji as its text, an icon of the set (`ui/icons.svg`) or an image of the person.
// @contract editor-messages

import { load } from './media.js';

const SVG = 'http://www.w3.org/2000/svg';

function element(tag, attributes, parts = []) {
  const node = ['svg', 'use'].includes(tag) ? document.createElementNS(SVG, tag) : document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  for (const part of parts) node.insertBefore(part, null);
  return node;
}

export function drawIcon(icon) {
  if (typeof icon === 'string') return element('span', { 'aria-hidden': 'true' }, [document.createTextNode(icon)]);
  if (icon.drawn) {
    const drawing = element('svg', { class: 'set-icon', viewBox: '0 0 14 14', 'aria-hidden': 'true' }, [element('use', { href: `/icons.svg#${icon.drawn.name}` })]);
    const node = element('span', {}, [drawing]);
    if (icon.drawn.color) node.style.setProperty('color', icon.drawn.color);
    return node;
  }
  const node = element('span', { class: 'icon-image' });
  load(icon.file).then((address) => { if (address !== null) node.insertBefore(element('img', { alt: '', src: address }), null); });
  return node;
}
