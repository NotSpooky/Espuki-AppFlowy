// What goes to the clipboard and what comes from it. The HTML of another program is only read here, in a document that
// runs nothing and loads nothing. `backend/pasted_pages.espuki` says what its elements mean.
// @contract editor-messages

// The attribute that names a copy of this app, so that a paste gives back the same blocks (`$copy` of the editor).
const COPY = 'data-espuki-copy';

// The elements whose content is not for people.
const HIDDEN = new Set(['head', 'link', 'meta', 'noscript', 'object', 'script', 'style', 'svg', 'template', 'title']);

const escaped = (text) => text.replace(/[&<>"]/g, (sign) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[sign]);

// The selected parts of some blocks for other programs: the text of each block in a line, as the original does, and HTML.
export function copied(pieces, name) {
  const tags = { heading: 'h', quote: 'blockquote', code: 'pre', bulleted: 'li', numbered: 'li', todo: 'li' };
  const html = pieces.map(({ kind, value, text }) => {
    if (kind === 'divider') return '<hr>';
    const tag = kind === 'heading' ? `h${value}` : tags[kind] ?? 'p';
    const item = `<${tag}>${escaped(text).replace(/\n/g, kind === 'code' ? '\n' : '<br>')}</${tag}>`;
    if (tag !== 'li') return item;
    return kind === 'numbered' ? `<ol>${item}</ol>` : `<ul>${item}</ul>`;
  });
  return { text: pieces.map(({ text }) => text).join('\n'), html: `<div ${COPY}="${name}">${html.join('')}</div>` };
}

function part(node) {
  if (node.nodeType === 3) return [{ text: node.data }];
  if (node.nodeType !== 1 || HIDDEN.has(node.localName)) return [];
  const { style = {} } = node;
  const line = `${style.textDecoration ?? ''} ${style.textDecorationLine ?? ''}`;
  const element = {
    tag: node.localName,
    isBold: style.fontWeight === 'bold' || Number(style.fontWeight) >= 600,
    isItalic: style.fontStyle === 'italic',
    isUnderlined: line.includes('underline'),
    isStruck: line.includes('line-through'),
    isBox: node.localName === 'input' && node.getAttribute('type') === 'checkbox',
    isDone: node.getAttribute('checked') !== null,
    parts: [...node.childNodes].flatMap(part),
  };
  const link = node.localName === 'a' ? node.getAttribute('href') : null;
  if (link !== null) element.link = link;
  if (node.localName === 'img') element.source = node.getAttribute('src') ?? '';
  // What the app wrote in a page that it exported (`backend/own_pages.espuki`).
  const marks = (node.getAttribute('class') ?? '').split(' ').filter((name) => name.startsWith('af-')).map((name) => name.slice(3));
  if (marks.length > 0) element.marks = marks;
  const language = ['pre', 'code'].includes(node.localName) ? node.getAttribute('class') : null;
  if (language !== null) element.language = language;
  return [{ element }];
}

// The name of the copy of this app that some HTML has, and its parts.
export function pasted(html) {
  if (html === '') return { page: [] };
  const { body } = new globalThis.DOMParser().parseFromString(html, 'text/html');
  const copy = /data-espuki-copy="([^"]*)"/.exec(html)?.[1];
  return { ...copy !== undefined && { copy }, page: [...body.childNodes].flatMap(part) };
}
