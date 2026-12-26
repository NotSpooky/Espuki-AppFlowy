// The elements that the scripts of the page make.

const SVG = 'http://www.w3.org/2000/svg';

// An element with its attributes and with what goes in it, which are other elements and texts.
export function make(tag, attributes = {}, parts = []) {
  const node = ['svg', 'use'].includes(tag) ? document.createElementNS(SVG, tag) : document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  for (const part of parts) node.insertBefore(typeof part === 'string' ? document.createTextNode(part) : part, null);
  return node;
}

// A sign of the app, which `ui/signs.css` draws.
// @contract signs
export const makeSign = (name) => make('span', { class: 'sign', 'data-sign': name, 'aria-hidden': 'true' });

// A button like the others of a menu. Its second part is its text.
export const makeMenuButton = (name, sign) => make('button', { type: 'button', class: 'wide' }, [make('span', { class: 'action-icon' }, [makeSign(sign)]), name]);

// A button that shows a sign, with its name for a screen reader and for a pointer over it.
export const makeSignButton = (name, sign) => make('button', { type: 'button', class: 'icon', 'aria-label': name, title: name }, [makeSign(sign)]);

// An image that a person does not drag by itself.
export const makeImage = (address, attributes = {}) => make('img', { alt: '', draggable: 'false', ...attributes, src: address });

// Puts a button for files in an element. The browser has its own window for them, which only a field can open. `take` gets the files
// and the field.
export function putFileButton(element, button, { name, ...attributes }, take) {
  const field = make('input', { type: 'file', class: 'hidden', 'aria-label': name, ...attributes });
  button.addEventListener('click', () => field.click());
  field.addEventListener('change', () => { if (field.files.length > 0) take([...field.files], field); });
  element.insertBefore(button, null);
  element.insertBefore(field, null);
}

// A link that opens beside the app.
export const outside = (address) => ({ href: address, target: '_blank', rel: 'noopener noreferrer' });
