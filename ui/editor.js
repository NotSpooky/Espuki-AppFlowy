// The part of the page where a person writes. The program has the document and every rule (`backend/editor.espuki`). This
// file only does what needs the browser: it draws the blocks, and says what the person typed, selected, pasted or dragged.
//
// The browser writes inside a text by itself, so typing never waits, and input methods and keyboards on a screen work.
// This file then finds what changed. Every other action goes to the program, which answers with revisions: steps that
// change some blocks. They wait while the program has not answered everything or while a person composes a letter, so the
// page never changes a text under somebody who writes in it.
//
// The types of the messages are in `backend/editor.espuki` and `backend/editor_view.espuki`, and the form of their JSON in
// `backend/json_values.espuki`: a member that is not there means nothing, `false` or no items.
// @contract editor-messages

import { copied, pasted } from './clipboard.js';
import { use } from './fonts.js';
import { linesInSight, painterOfCode } from './code.js';
import { dayWriter, timeWriter } from './days.js';
import { fromStart, wayOf } from './direction.js';
import { between, moveEdges, newEdge } from './edge.js';
import { drawIcon } from './icons.js';
import { combinationOf } from './keys.js';
import { count, unitsAfter } from './letters.js';
import { isKnown, load, release, save, upload } from './media.js';
import { showPlayer } from './player.js';
import { familyOf } from './preferences.js';
import { view } from './viewer.js';

// What changed from one text to another, when the caret is at a position of the new one: the change ends at the caret, so
// a letter that repeats the one before it is found where the person wrote it.
export function difference(before, after, caret) {
  const old = [...before];
  const next = [...after];
  const most = Math.min(old.length, next.length);
  let end = 0;
  while (end < Math.min(most, next.length - caret) && old[old.length - 1 - end] === next[next.length - 1 - end]) end += 1;
  let start = 0;
  while (start < most - end && old[start] === next[start]) start += 1;
  return { at: start, removed: old.length - start - end, added: next.slice(start, next.length - end).join('') };
}

const create = (tag, className, parts = []) => {
  const node = document.createElement(tag);
  if (className) node.setAttribute('class', className);
  for (const part of parts) node.insertBefore(part, null);
  return node;
};

// A sign of the app, which `ui/signs.css` draws.
// @contract signs
const sign = (name) => {
  const node = create('span', 'sign');
  node.setAttribute('data-sign', name);
  node.setAttribute('aria-hidden', 'true');
  return node;
};

// A button with a sign or a text.
const button = (className, label, content, tag = 'button') => {
  const node = create(tag, className, [typeof content === 'string' ? document.createTextNode(content) : content]);
  if (tag === 'button') node.setAttribute('type', 'button');
  node.setAttribute('aria-label', label);
  node.setAttribute('title', label);
  // The caret stays in the text.
  node.setAttribute('tabindex', '-1');
  node.setAttribute('data-keeps-caret', 'true');
  return node;
};

// The name of a kind and its value, as `['heading', 2]`.
const partsOf = (variant) => (typeof variant === 'string' ? [variant, null] : Object.entries(variant)[0]);

// The same for the content of a block. A block with a text is its kind of text, and one view of a database is a database too.
const kindOf = (content) => {
  const [name, value] = partsOf(content);
  if (name === 'written') return partsOf(value.kind);
  return [name === 'linked' ? 'database' : name, value];
};

// The character that stands for a mention in a text (`mention sign` in `backend/rich_text.espuki`).
const MENTION = '\ufffc';

// The parts of a table and of columns. A person writes in the blocks inside them.
const HOLDERS = new Set(['table', 'row', 'cell', 'columns', 'column']);

const styleKey = (style = {}) => JSON.stringify(style);

// The runs of a text as pairs of a style and its letters, to compare what the page shows with what the program has.
const runsOf = (text = []) => text.map(({ text: letters, style }) => [styleKey(style), letters]);

// Some keyboards write an emoji as two halves, and the program only takes whole characters. The second half makes the
// letter that is there whole.
const wellFormed = (value) => JSON.parse(JSON.stringify(value, (_, each) => (typeof each === 'string' ? each.toWellFormed() : each)));

// What comes near the window counts as in sight, also inside of the part of the page that scrolls.
const NEAR = { rootMargin: '600px', scrollMargin: '600px' };

const isSame = (first, second) => JSON.stringify(first) === JSON.stringify(second);

export default function draw(element, first, send, placePart) {
  const { labels } = first;
  const written = dayWriter(first.dates, labels);
  const writtenTime = timeWriter(first.times);
  const root = create('div', 'document');
  const tail = create('div', 'tail');
  const add = button('handle-add', labels.addBelow, sign('+'));
  const grip = button('handle-grip', `${labels.openBlockMenu}. ${labels.dragBlock}`, sign('⋮⋮'), 'div');
  const handle = create('div', 'handle', [add, grip]);
  const mark = create('div', 'drop-mark');
  // The menu of the row and the column with the caret, and the buttons of a table, are parts of the page and no text.
  const still = (node) => { node.setAttribute('contenteditable', 'false'); return node; };
  root.setAttribute('contenteditable', 'true');
  root.setAttribute('role', 'textbox');
  root.setAttribute('aria-multiline', 'true');
  root.setAttribute('aria-label', labels.document);
  root.setAttribute('spellcheck', 'true');
  // Firefox does not drag a `button`.
  grip.setAttribute('class', 'handle-grip as-button');
  grip.setAttribute('role', 'button');
  grip.setAttribute('draggable', 'true');
  handle.setAttribute('data-keeps-caret', 'true');
  for (const node of [handle, root, tail, mark]) element.insertBefore(node, null);

  // What the page knows of each block, by its name and by its node. `letters` is the text that the program knows, or will
  // know after the messages that are on their way.
  const blocks = new Map();
  const known = new WeakMap();
  const listening = new AbortController();
  let shown = first;
  let seen = 0;
  // Another page of the same document may have counted messages before.
  let sent = first.answered;
  let calls = 0;
  let composing = false;
  // An action that the program has not answered can change any block, so until then the letters go to the program too.
  let waiting = 0;
  let selected = null;
  // Whether the letters that a person composes go to the program and not to the text of the page.
  let isAside = false;
  // The blocks where the browser wrote. It can put a letter in the element of another style than the program does.
  const touched = new Set();
  let active = null;
  let activeCell = null;
  let caretBlock = null;
  let lastCaret;
  let dragged = null;
  let isPlainPaste = false;
  let isSettling = false;
  // What to draw again after the steps: the tables whose cells or looks changed, and the outlines.
  const tables = new Set();
  const outlines = new Set();
  let hasNewHeadings = false;
  let shownMatch;
  // The names of the pages and of the blocks that the document names, which come with the blocks that need them.
  let names = new Map();
  // The blocks with a database, or with formulas near the window, and the ones that the program knows about. It draws a part of
  // the page for each database and each formula.
  const withParts = new Set();
  let placed = [];
  // The blocks with code, and the lines of them that the program knows a person sees.
  const codes = new Set();
  const painter = painterOfCode();
  let sights = [];
  let usualDirection;
  // Whether the person turned everything of other sites off.
  let isAlone = false;
  // The images of the internet that the person asked for, by their address.
  const allowed = new Set();
  // Images load when they come near the part of the page that the person sees.
  const inSight = new Map();
  const observer = globalThis.IntersectionObserver ? new IntersectionObserver((entries) => {
    for (const { isIntersecting, target } of entries) if (isIntersecting) seeNow(target);
  }, NEAR) : null;
  // The drawings of formulas cost time with each change of the document, so only the blocks near the window have them. One that
  // leaves keeps its height, and nothing moves.
  const formulasNear = globalThis.IntersectionObserver ? new IntersectionObserver((entries) => {
    for (const { isIntersecting, target } of entries) {
      const block = blockAt(target);
      if (isIntersecting && block) {
        withParts.add(block);
      } else if (block && withParts.has(block)) {
        target.style.setProperty('min-height', `${target.getBoundingClientRect().height}px`);
        withParts.delete(block);
      }
    }
    placeParts();
  }, NEAR) : null;
  // The edges of the columns and of the images, and what each one changes.
  const edges = new WeakMap();
  // The edges of the column of a table that has the pointer on one of them.
  let lit = [];

  // --- Drawing ---

  // A page has one key, and each of its rows and blocks another one.
  const keyOf = ({ page, row = '', block = '' }) => `${page}/${row}#${block}`;

  function nameOf(key) {
    if (!names.has(key)) throw new Error(`The program sent a block that names ${key}, and not its name.`);
    return names.get(key);
  }

  const isGone = ({ state }) => state === 'trashed' || state === 'gone';

  function drawPageName(node, key) {
    const { name, icon, state } = nameOf(key);
    node.setAttribute('data-page', key);
    node.replaceChildren();
    node.insertBefore(create('span', 'page-icon', [icon.sign ? sign(icon.sign) : drawIcon(icon.chosen)]), null);
    node.insertBefore(create('span', 'page-text', [document.createTextNode(state === 'trashed' ? `${name} (${labels.trashHint})` : name)]), null);
    if (isGone({ state })) node.setAttribute('data-gone', '');
    else node.removeAttribute('data-gone');
  }

  // Goes to the page of an element that has its name, or to the block.
  function openPlace(node) {
    const { page, row, block } = nameOf(node.getAttribute('data-page'));
    tell({ openedPage: { page, row, block } }, { withSelection: false });
  }

  // A mention is one letter of the text, which shows as the name of a page, the letters of a block, a day or a formula.
  function mention(style) {
    const [kind, value] = partsOf(style.mention);
    const node = still(create('span', 'mention'));
    node.setAttribute('data-mention', kind);
    if (kind === 'page') {
      drawPageName(node, keyOf({ page: value }));
    } else if (kind === 'block') {
      drawPageName(node, keyOf(value));
    } else if (kind === 'formula') {
      // The program draws it. For another program it is its text.
      dress(node, style);
      known.set(node, { style: styleKey(style), sign: MENTION, copied: `$${value}$` });
      return node;
    } else {
      const { day, time, reminder } = kind === 'day' ? { day: value } : value;
      const words = [`@${written(day)}`, ...(time === undefined ? [] : [writtenTime(time)])];
      node.insertBefore(document.createTextNode(words.join(' ')), null);
      if (reminder) node.insertBefore(sign('⏰'), null);
    }
    known.set(node, { style: styleKey(style), sign: MENTION });
    return node;
  }

  // Puts the colors, the letters and the size of a style on an element. The colors with a name have a class, and the ones of the
  // person are in the element.
  function dress(node, style) {
    const classes = ['color', 'background'].filter((name) => typeof style[name] === 'string').map((name) => `${name}-${style[name]}`);
    if (classes.length > 0) node.setAttribute('class', [node.getAttribute('class'), ...classes].join(' '));
    if (style.color?.own) node.style.setProperty('color', style.color.own);
    if (style.background?.own) node.style.setProperty('background', style.background.own);
    if (style.font) {
      use(style.font);
      node.style.setProperty('font-family', familyOf(style.font));
    }
    if (style.size) node.style.setProperty('font-size', `${style.size}px`);
  }

  function run({ text, style = {} }) {
    if (style.mention) return [...text].map(() => mention(style));
    const classes = ['run', ...['bold', 'italic', 'underline', 'strikethrough', 'code'].filter((name) => style[name])];
    const node = create(style.link ? 'a' : 'span', classes.join(' '), [document.createTextNode(text)]);
    dress(node, style);
    // The program only has addresses that are safe (`LinkAddress`).
    if (style.link) {
      // A page of the workspace has no address for the browser.
      if (!style.link.startsWith('page:')) node.setAttribute('href', style.link);
      node.setAttribute('rel', 'noopener noreferrer');
    }
    known.set(node, { style: styleKey(style) });
    return [node];
  }

  function hintOf(kind, value) {
    if (kind === 'heading') return `${labels.heading} ${value}`;
    if (kind === 'toggle') return value.level ? `${labels.heading} ${value.level}` : labels.toggle;
    return { paragraph: labels.emptyBlock, todo: labels.todoHint, bulleted: labels.listHint, numbered: labels.listHint, quote: labels.quote }[kind] ?? '';
  }

  function markEmpty(block) {
    if (block.letters === '') block.text.setAttribute('data-empty', '');
    else block.text.removeAttribute('data-empty');
  }

  function markerFor(kind, value) {
    if (kind === 'todo') {
      const box = button('marker box', labels.task, value ? sign('✓') : '');
      box.setAttribute('role', 'checkbox');
      box.setAttribute('aria-checked', String(value));
      return box;
    }
    if (kind === 'toggle') {
      const arrow = button('marker arrow', labels.openToggle, sign(value.isClosed ? '▸' : '▾'));
      arrow.setAttribute('aria-expanded', String(!value.isClosed));
      return arrow;
    }
    if (kind === 'callout') return button('marker callout-icon', labels.changeIcon, drawIcon(value));
    if (kind === 'bulleted' || kind === 'numbered') return create('span', 'marker');
    return null;
  }

  // The direction of a block, or else the one that the person prefers for all of them.
  const directionOf = (own) => ({ leftToRight: 'ltr', rightToLeft: 'rtl' }[own ?? shown.direction] ?? 'auto');

  // The background, the alignment and the direction of a block, for the styles. A cell has no line with a text.
  function drawLook(node, line, { background, alignment, direction } = {}) {
    if (background) {
      node.setAttribute('data-background', background.own ?? background);
      node.style.setProperty('--back', background.own ?? `var(--back-${background})`);
    } else {
      node.removeAttribute('data-background');
      node.style.removeProperty('--back');
    }
    if (alignment) node.setAttribute('data-align', alignment);
    else node.removeAttribute('data-align');
    line?.setAttribute('dir', directionOf(direction));
  }

  // --- Images and files ---

  function seeNow(node) {
    observer?.unobserve(node);
    inSight.get(node)?.();
    inSight.delete(node);
  }

  function whenInSight(node, act) {
    inSight.set(node, act);
    if (observer) observer.observe(node);
    else queueMicrotask(() => seeNow(node));
  }

  const say = (text) => create('p', 'quiet', [document.createTextNode(text)]);

  // Opens an image over the whole screen, with the others of its gallery that the page can show.
  function openImage(sources, source) {
    const able = sources.map(partsOf).filter(([kind, value]) => kind === 'file' || allowed.has(value));
    const place = able.findIndex(([, value]) => value === partsOf(source)[1]);
    if (place !== -1) view(able.map((parts) => Object.fromEntries([parts])), place, labels.viewer);
  }

  // A button on an image that opens it, which a double press does too.
  function withOpening(frame, open) {
    const larger = button('picture-open', labels.openFullScreen, sign('⤢'));
    larger.addEventListener('click', open);
    frame.addEventListener('dblclick', open);
    frame.insertBefore(larger, null);
    return frame;
  }

  function drawImage(block, { source, width }) {
    const frame = pictureOf(source, (picture) => {
      withOpening(picture, () => openImage([source], source));
      for (const edge of imageEdges(block, picture)) picture.insertBefore(edge, null);
    });
    frame.style.setProperty('width', widthOf(width));
    return frame;
  }

  // Without a width of the person, an image is as wide as it is.
  const widthOf = (width) => (width ? `${width}%` : '');

  // An image where it goes. `finish` runs each time that the image is there.
  function pictureOf(source, finish = () => {}) {
    const [kind, value] = partsOf(source);
    const frame = create('div', 'picture');
    const show = (address) => {
      frame.replaceChildren();
      const image = create('img');
      image.setAttribute('alt', '');
      image.setAttribute('draggable', 'false');
      // A server that has an image does not learn from which page the person comes.
      image.setAttribute('referrerpolicy', 'no-referrer');
      image.addEventListener('error', () => { frame.replaceChildren(); frame.insertBefore(say(labels.noImageShown), null); });
      image.setAttribute('src', address);
      frame.insertBefore(image, null);
      finish(frame);
    };
    if (kind === 'file') {
      frame.insertBefore(say(labels.loadingImage), null);
      whenInSight(frame, async () => {
        const address = await load(value);
        if (address === null) { frame.replaceChildren(); frame.insertBefore(say(labels.noImageShown), null); } else show(address);
      });
    } else if (allowed.has(value)) {
      show(value);
    } else {
      // An image of the internet tells its server that somebody opened the page, so the person decides.
      const ask = button('load-image', labels.loadImage, labels.loadImage);
      whenAllowed(ask, frame, () => { allowed.add(value); show(value); });
      frame.insertBefore(create('p', 'address', [document.createTextNode(value)]), null);
      frame.insertBefore(ask, null);
    }
    return frame;
  }

  // A button that gets something of another site. When the person turned those off, it says so and gets nothing.
  function whenAllowed(node, frame, act) {
    node.addEventListener('click', () => {
      if (!isAlone) { act(); return; }
      node.remove();
      frame.insertBefore(say(labels.sitesAreOff), null);
    });
  }

  const hostOf = (address) => { try { return new URL(address).host; } catch { return address; } };

  // The page of another site, as the program read it once: a line with a small image, or a large image over the words. Nothing here
  // comes from the site: the image is a file of the workspace.
  function drawBookmark(block, { address, isLarge = false, title = null, description = null, siteName = null, file = null }) {
    const words = create('span', 'bookmark-words', [create('span', 'bookmark-title', [document.createTextNode(title ?? address)])]);
    if (description) words.insertBefore(create('span', 'bookmark-text', [document.createTextNode(description)]), null);
    words.insertBefore(create('span', 'bookmark-address', [document.createTextNode(siteName ? `${siteName} · ${address}` : address)]), null);
    const card = create('a', isLarge ? 'bookmark large' : 'bookmark');
    for (const [name, value] of Object.entries({ href: address, target: '_blank', rel: 'noopener noreferrer', draggable: 'false', title: labels.openLink })) card.setAttribute(name, value);
    if (file) {
      const picture = create('span', 'bookmark-image');
      card.insertBefore(picture, null);
      whenInSight(picture, async () => {
        const source = await load(file);
        if (source === null) { picture.remove(); return; }
        const image = create('img');
        image.setAttribute('alt', '');
        image.setAttribute('draggable', 'false');
        image.setAttribute('src', source);
        picture.insertBefore(image, null);
      });
    }
    card.insertBefore(words, null);
    return [still(card)];
  }

  // A video of another site, which hears of it when the person plays it.
  function drawVideo(address) {
    const frame = still(create('div', 'site-video'));
    const start = button('play-video', `${labels.playVideo}: ${hostOf(address)}`, sign('▶'));
    whenAllowed(start, frame, () => {
      const player = create('video');
      for (const [name, value] of Object.entries({ controls: '', autoplay: '', playsinline: '', src: address, 'aria-label': address })) player.setAttribute(name, value);
      player.addEventListener('error', () => { frame.replaceChildren(); frame.insertBefore(say(labels.noVideo), null); frame.insertBefore(linkTo(address), null); });
      frame.replaceChildren();
      frame.insertBefore(player, null);
    });
    frame.insertBefore(start, null);
    frame.insertBefore(linkTo(address), null);
    return [frame];
  }

  function linkTo(address) {
    const link = create('a', 'address', [document.createTextNode(address)]);
    for (const [name, value] of Object.entries({ href: address, target: '_blank', rel: 'noopener noreferrer' })) link.setAttribute(name, value);
    return link;
  }

  // A gallery: all the images in a grid, or the chosen one large with all of them below it. The button for its images is always
  // there, since a phone has no pointer over it.
  function drawGallery(block, { images = [], isGrid = false }) {
    const frame = create('div', isGrid ? 'gallery grid' : 'gallery');
    const edit = button('gallery-edit', labels.editGallery, sign('🎞'));
    edit.addEventListener('click', () => { activate(block); placeMenus(); tell({ openedGallery: block.id }); });
    if (images.length === 0) {
      frame.insertBefore(say(labels.emptyGallery), null);
    } else if (isGrid) {
      for (const source of images) frame.insertBefore(pictureOf(source, (picture) => withOpening(picture, () => openImage(images, source))), null);
    } else {
      const large = create('div', 'gallery-large');
      const small = create('div', 'gallery-small');
      const choose = (place) => {
        large.replaceChildren();
        large.insertBefore(pictureOf(images[place], (picture) => withOpening(picture, () => openImage(images, images[place]))), null);
        for (const [index, node] of small.childNodes.entries()) node.setAttribute('aria-pressed', String(index === place));
      };
      for (const [place, source] of images.entries()) {
        const picture = create('button', 'gallery-choice', [pictureOf(source)]);
        picture.setAttribute('type', 'button');
        picture.setAttribute('aria-label', `${labels.viewer.imageNumber} ${place + 1}`);
        picture.addEventListener('click', () => choose(place));
        small.insertBefore(picture, null);
      }
      choose(0);
      frame.insertBefore(large, null);
      if (images.length > 1) frame.insertBefore(small, null);
    }
    frame.insertBefore(edit, null);
    return frame;
  }

  // An edge that a person drags. `take` says what it changes (`moveEdges`).
  function edgeFor(limits, take, more) {
    const edge = newEdge(labels.columnEdge, limits, more);
    edges.set(edge, take);
    return edge;
  }

  // The sides of an image, which change how wide it is. In the middle of the page, both of them move at once, as in the original.
  // The menu of the block has some widths too.
  const imageEdges = (block, frame) => ['of-left', 'of-right'].map((side) => edgeFor([10, 100], () => {
    const whole = block.line.getBoundingClientRect().width;
    const { width } = frame.getBoundingClientRect();
    return {
      way: (side === 'of-left' ? -1 : 1) * (block.value.alignment === 'center' ? 2 : 1),
      show(moved) {
        const next = between(whole / 10, whole, width + moved);
        frame.style.setProperty('width', moved === 0 ? widthOf(block.value.width) : `${next}px`);
        return Math.round((next * 100) / whole);
      },
      keep: (share) => tell({ sized: { block: block.id, width: share } }, { withSelection: false }),
    };
  }, side));

  const sizes = [[1024 ** 3, 'GB'], [1024 ** 2, 'MB'], [1024, 'KB'], [1, 'B']];

  function drawFile(block, { file, name, size }) {
    const [unit, unitName] = sizes.find(([least]) => size >= least) ?? sizes.at(-1);
    const keep = button('save-file', labels.saveFile, labels.saveFile);
    keep.addEventListener('click', async () => {
      const [text] = keep.childNodes;
      const isSaved = await save(file, name, (percent) => { text.data = `${percent} %`; });
      text.data = isSaved ? labels.saveFile : labels.noFile;
    });
    const row = create('div', 'attachment', [
      create('span', 'page-icon', [sign('📎')]),
      create('span', 'file-name', [document.createTextNode(name)]),
      create('span', 'quiet', [document.createTextNode(`${Math.round((size / unit) * 10) / 10} ${unitName}`)]),
      keep,
    ]);
    if (!isKnown(file)) return [row];
    const player = create('div', 'player');
    whenInSight(player, () => showPlayer(player, { file, name, size, start: labels.loadFile, loading: labels.loadingFile, missing: labels.noFile, refused: labels.noPlayer }));
    return [player, row];
  }

  // Images of a person that they paste or drop go after a block, and other files too.
  function uploadTo(files, block) {
    for (const file of files) upload(file, { block: { block, isImage: false } });
  }

  // What the line of a block without a text shows.
  const lines = {
    divider: () => [create('hr')],
    outline: () => {
      const list = create('nav', 'outline');
      list.setAttribute('aria-label', labels.tableOfContents);
      return [list];
    },
    table: (block) => {
      const row = button('grow grow-row', labels.addTableRow, sign('+'));
      const column = button('grow grow-column', labels.addTableColumn, sign('+'));
      row.addEventListener('click', () => tell({ tableGrown: { table: block.id, isRow: true } }));
      column.addEventListener('click', () => tell({ tableGrown: { table: block.id, isRow: false } }));
      return [row, column, tableGrip(block, true), tableGrip(block, false)];
    },
    image: (block, picture) => [drawImage(block, picture)],
    gallery: (block, gallery) => [drawGallery(block, gallery)],
    file: (block, file) => drawFile(block, file),
    bookmark: (block, bookmark) => drawBookmark(block, bookmark),
    video: (block, address) => drawVideo(address),
    page: (block, page) => {
      const link = button('page-link', labels.openPage, '');
      drawPageName(link, keyOf({ page }));
      link.addEventListener('click', () => openPlace(link));
      return [link];
    },
    // The program draws the database in a part of the page with the name of the block. Nobody writes in it as in a text.
    // @contract database-parts
    database: (block) => {
      withParts.add(block);
      const box = create('div', 'database-place');
      box.setAttribute('contenteditable', 'false');
      return [box];
    },
    formula: () => {
      const box = still(create('div', 'formula-place'));
      box.setAttribute('role', 'button');
      box.setAttribute('aria-label', labels.editFormula);
      return [box];
    },
    row: () => [],
    cell: (block) => {
      const menu = button('cell-menu', labels.cellMenu, sign('⋯'));
      menu.addEventListener('click', () => { activate(block); placeMenus(); tell({ openedTable: block.id }); });
      return [menu, cellEdge(block)];
    },
    columns: () => [],
    column: (block) => [columnEdge(block)],
  };

  function drawText(block, text = []) {
    const parts = text.flatMap(run);
    // A line without letters at the end needs an element to have a height, and the caret one after a mention.
    if (text.length === 0 || /[\n\ufffc]$/.test(text.at(-1).text)) parts.push(create('br'));
    block.text.replaceChildren();
    for (const part of parts) block.text.insertBefore(part, null);
    block.letters = lettersOf(block);
    markEmpty(block);
  }

  // The node of a block that shows its text: its marker and the letters.
  function drawWritten(block, kind, value) {
    const { node, line } = block;
    const level = kind === 'heading' ? value : value?.level;
    if (level) node.setAttribute('data-level', String(level));
    if (value === true) node.setAttribute('data-done', '');
    if (value?.isClosed) node.setAttribute('data-closed', '');
    if (kind === 'numbered' && value) node.style.setProperty('--start', String(value));
    const marker = markerFor(kind, value);
    if (marker) line.insertBefore(still(marker), null);
    block.text ??= create('div');
    known.set(block.text, block);
    block.text.setAttribute('class', 'text');
    block.text.setAttribute('data-hint', hintOf(kind, value));
    if (level) {
      block.text.setAttribute('role', 'heading');
      block.text.setAttribute('aria-level', String(level));
    } else {
      block.text.removeAttribute('role');
      block.text.removeAttribute('aria-level');
    }
    if (kind === 'code') codes.add(block);
    if (kind === 'code') block.text.setAttribute('spellcheck', 'false');
    else block.text.removeAttribute('spellcheck');
    line.insertBefore(block.text, null);
    if (kind === 'code') line.insertBefore(codeTools(block, value), null);
  }

  // The language of some code, and a button that copies it.
  function codeTools(block, value) {
    const language = button('code-language', `${labels.language}: ${value ?? labels.autoLanguage}`, value ?? labels.autoLanguage);
    const copy = button('code-copy', labels.copyCode, sign('⧉'));
    language.addEventListener('click', () => { activate(block); placeMenus(); tell({ openedLanguages: block.id }); });
    copy.addEventListener('click', async () => {
      await globalThis.navigator.clipboard.writeText(lettersOf(block));
      copy.childNodes[0].setAttribute('data-sign', '✓');
      copy.setAttribute('aria-label', labels.copiedCode);
      setTimeout(() => { copy.childNodes[0].setAttribute('data-sign', '⧉'); copy.setAttribute('aria-label', labels.copyCode); }, 2000);
    });
    return still(create('div', 'code-tools', [language, copy]));
  }

  // Draws a block that only has another width or another alignment, and says whether that is all. An image does not load again then,
  // and an edge keeps the focus of the person who moves it with the arrows.
  function resize(block, kind, value) {
    if (block.kind !== kind || !(kind === 'column' || (kind === 'image' && isSame(block.value.source, value.source)))) return false;
    block.value = value;
    if (kind === 'image') block.line.childNodes[0].style.setProperty('width', widthOf(value.width));
    else shareOf(block, value);
    return true;
  }

  // Draws what a block is. Its node and the ones inside it stay, so the page does not move.
  function drawContent(block, content) {
    const { node, line } = block;
    const [kind, value] = kindOf(content);
    const { written } = content;
    const hasKind = isSame([block.kind, block.value], [kind, value]) || resize(block, kind, value);
    if (block.kind === 'heading' || kind === 'heading' || value?.level) hasNewHeadings = true;
    block.content = content;
    if (!hasKind) {
      Object.assign(block, { kind, value });
      line.replaceChildren();
      node.setAttribute('data-kind', kind);
      for (const name of ['data-level', 'data-done', 'data-closed']) node.removeAttribute(name);
      node.style.removeProperty('--start');
      if (written) {
        node.removeAttribute('contenteditable');
        line.removeAttribute('contenteditable');
        drawWritten(block, kind, value);
      } else {
        block.text = null;
        still(HOLDERS.has(kind) ? line : node);
        for (const part of lines[kind](block, value)) line.insertBefore(part, null);
      }
      if (kind === 'table') tables.add(block);
      if (kind === 'row') tables.add(parentOf(block));
      if (kind === 'column') shareOf(block, value);
      if (kind === 'outline') { outlines.add(block); hasNewHeadings = true; }
    }
    if (written) drawLook(node, line, written.style);
    else if (kind === 'outline' || kind === 'table' || kind === 'image') drawLook(node, line, value);
    if (written && (!hasKind || !isSame(shownRuns(block), runsOf(written.text)))) drawText(block, written.text);
    awaitFormulas(block);
  }

  // --- Tables and columns ---

  // The block around another one.
  const parentOf = (block) => known.get(block?.node.parentNode?.parentNode) ?? null;

  const insideOf = (block) => [...block.inside.childNodes].map((node) => known.get(node));

  function around(block, kind) {
    let at = block;
    while (at && at.kind !== kind) at = parentOf(at);
    return at ?? null;
  }

  // The look of a cell comes from its row, or from its column when the row has none, as in the original.
  function paintTable(table) {
    if (!blocks.has(table?.id)) return;
    const { columns = [], hasHeaderRow, hasHeaderColumn } = table.value;
    table.node.style.setProperty('--columns', columns.map(({ width }) => `${width}px`).join(' '));
    for (const [rowPlace, row] of insideOf(table).entries()) {
      for (const [place, cell] of insideOf(row).entries()) {
        const look = columns[place]?.look ?? {};
        drawLook(cell.node, null, { background: row.value?.background ?? look.background, alignment: row.value?.alignment ?? look.alignment });
        // One edge of each column is enough for the keys.
        cell.line.querySelector('.edge').setAttribute('tabindex', rowPlace === 0 ? '0' : '-1');
        const isHeader = (hasHeaderRow && rowPlace === 0) || (hasHeaderColumn && place === 0);
        if (isHeader) cell.node.setAttribute('data-header', '');
        else cell.node.removeAttribute('data-header');
      }
    }
  }

  const childrenOf = (block) => insideOf(parentOf(block));

  // The edge at the end of a column of a table.
  const cellEdge = (block) => edgeFor([36, 2000], () => {
    const table = around(block, 'table');
    const place = childrenOf(block).indexOf(block);
    const { width } = block.node.getBoundingClientRect();
    return {
      way: wayOf(element),
      show(moved) {
        const next = between(36, 2000, Math.round(width + moved));
        table.node.style.setProperty('--columns', table.value.columns.map((column, index) => `${index === place ? next : column.width}px`).join(' '));
        return next;
      },
      keep: (next) => tell({ widened: { cell: block.id, width: next } }, { withSelection: false }),
    };
  });

  // How much of the page a column has beside the other ones.
  const shareOf = ({ node }, share) => node.style.setProperty('flex', `${share} 1 0`);

  // The edge between two columns of the page. What one of them gets, the next one gives, and none has less than a tenth of the page,
  // as in the original.
  const columnEdge = (block) => edgeFor([10, 90], () => {
    const siblings = childrenOf(block);
    const place = siblings.indexOf(block);
    const widths = siblings.map(({ node }) => node.getBoundingClientRect().width);
    const whole = widths.reduce((sum, width) => sum + width, 0);
    const [own, next] = [widths[place], widths[place + 1]];
    const least = Math.min(whole / 10, own, next);
    let parts = widths;
    const share = (all) => siblings.forEach((column, index) => shareOf(column, all[index]));
    return {
      way: wayOf(element),
      show(moved) {
        const given = between(least - own, next - least, moved);
        parts = widths.map((width, index) => width + ({ [place]: given, [place + 1]: -given }[index] ?? 0));
        share(moved === 0 ? siblings.map(({ value }) => value) : parts);
        return Math.round((parts[place] * 1000) / whole) / 10;
      },
      // The widest one has 100, so that the whole numbers are as near as they can. The program only answers with the ones that are new.
      keep() {
        const shares = parts.map((part) => Math.max(1, Math.round((part * 100) / Math.max(...parts))));
        share(shares);
        tell({ shared: siblings.map(({ id }, index) => ({ column: id, width: shares[index] })) }, { withSelection: false });
      },
    };
  });

  // The whole column of a table shows its line, and not only the cell with the pointer, as in the original.
  function light(target) {
    const edge = target?.closest?.('.edge');
    const cell = edge && edges.has(edge) ? blockAt(edge) : null;
    for (const each of lit) each.removeAttribute('data-lit');
    lit = cell?.kind === 'cell' ? edgesOf(around(cell, 'table'), childrenOf(cell).indexOf(cell)) : [];
    for (const each of lit) each.setAttribute('data-lit', '');
  }

  const edgesOf = (table, place) => insideOf(table).map((row) => insideOf(row)[place]?.line.querySelector('.edge')).filter(Boolean);

  // The button beside the row or above the column with the caret. A person drags it to another place, and a press opens the menu
  // of the cell, which moves them too.
  function tableGrip(block, isRow) {
    const grip = button(isRow ? 'table-grip row' : 'table-grip column', isRow ? labels.dragRow : labels.dragColumn, sign(isRow ? '⋮' : '⋯'));
    grip.setAttribute('data-keeps-caret', 'true');
    let drag = null;
    grip.addEventListener('pointerdown', (event) => {
      if (!activeCell || around(activeCell, 'table') !== block) return;
      event.preventDefault();
      grip.setPointerCapture?.(event.pointerId);
      const from = isRow ? insideOf(block).indexOf(parentOf(activeCell)) : insideOf(parentOf(activeCell)).indexOf(activeCell);
      drag = { cell: activeCell, from, to: from, hasMoved: false };
    });
    grip.addEventListener('pointermove', (event) => {
      if (!drag) return;
      const way = wayOf(element);
      const frame = element.getBoundingClientRect();
      const cells = isRow ? insideOf(block).map((row) => insideOf(row)[0]) : insideOf(insideOf(block)[0]);
      const boxes = cells.map(({ node }) => node.getBoundingClientRect());
      // How far the end of each one is from the start of the first one.
      const ends = boxes.map((box) => (isRow ? box.top + box.height : fromStart(frame, way === 1 ? box.left + box.width : box.left, way)));
      const at = isRow ? event.clientY : fromStart(frame, event.clientX, way);
      const found = ends.findIndex((end) => at < end);
      drag.to = found === -1 ? cells.length - 1 : found;
      drag.hasMoved = true;
      if (drag.to === drag.from) { mark.removeAttribute('data-shown'); return; }
      // The line goes where the row or the column would be: after the one there when it comes from before it.
      mark.setAttribute('data-shown', isRow ? 'line' : 'left');
      const box = boxes[drag.to];
      const isAfter = drag.to > drag.from;
      mark.style.setProperty('top', `${(isRow && isAfter ? box.top + box.height : box.top) - frame.top}px`);
      mark.style.setProperty('inset-inline-start', isRow ? '' : `${fromStart(frame, way === 1 ? box.left : box.left + box.width, way) + (isAfter ? box.width : 0)}px`);
      mark.style.setProperty('height', isRow ? '' : `${block.node.getBoundingClientRect().height}px`);
    });
    grip.addEventListener('pointerup', () => {
      if (!drag) return;
      const { cell, from, to, hasMoved } = drag;
      drag = null;
      mark.removeAttribute('data-shown');
      if (to !== from) tell({ tableMoved: { cell: cell.id, isRow, to } });
      else if (!hasMoved) { placeMenus(); tell({ openedTable: cell.id }); }
    });
    grip.addEventListener('pointercancel', () => { drag = null; mark.removeAttribute('data-shown'); });
    return grip;
  }

  // Puts the buttons of a table beside the row and the column of its cell with the caret.
  function placeGrips(cell) {
    const table = around(cell, 'table');
    const [frame, box] = [table.node, cell.node].map((node) => node.getBoundingClientRect());
    const way = wayOf(element);
    const { style } = table.node;
    style.setProperty('--cell-top', `${box.top - frame.top}px`);
    style.setProperty('--cell-height', `${box.height}px`);
    style.setProperty('--cell-start', `${fromStart(frame, way === 1 ? box.left : box.left + box.width, way)}px`);
    style.setProperty('--cell-width', `${box.width}px`);
  }

  // --- The outline ---

  function drawOutline(block) {
    const { depth = 6 } = block.value ?? {};
    const headings = [...blocksIn(root)].filter(({ kind, value, text }) => text && (kind === 'heading' || value?.level) && text.textContent !== '');
    const chosen = headings.filter(({ kind, value }) => (kind === 'heading' ? value : value.level) <= depth);
    const list = block.line.childNodes[0];
    list.replaceChildren();
    list.insertBefore(create('strong', '', [document.createTextNode(labels.tableOfContents)]), null);
    if (chosen.length === 0) {
      const hint = headings.length === 0 ? labels.noHeadings : labels.noMatchingHeadings;
      list.insertBefore(create('p', 'quiet', [document.createTextNode(hint)]), null);
    }
    for (const heading of chosen) {
      const item = button('outline-item', heading.text.textContent, heading.text.textContent);
      const level = heading.kind === 'heading' ? heading.value : heading.value.level;
      item.style.setProperty('--level', String(level - 1));
      item.addEventListener('click', () => goTo(heading));
      list.insertBefore(item, null);
    }
  }

  // The caret goes to the end of a block, as when a person presses a heading of the outline in the original.
  function goTo(block) {
    const offset = count(lettersOf(block));
    const place = { block: block.id, offset };
    root.focus({ preventScroll: true });
    selected = { anchor: place, focus: place };
    select(selected);
    block.node.scrollIntoView?.({ block: 'center' });
    tell('looked');
  }

  // Takes the names of the pages, and shows them again in the blocks that are there when one of them changed.
  function showNames() {
    const next = new Map((shown.pages ?? []).map((place) => [keyOf(place), place]));
    if (isSame([...next], [...names])) return;
    names = next;
    for (const node of root.querySelectorAll('[data-page]')) drawPageName(node, node.getAttribute('data-page'));
  }

  // The matches of a search are colors over the text, so they change nothing in it. A browser without them selects the match
  // where the person is.
  function showMatches() {
    const { matches = [], match } = shown;
    const colors = globalThis.CSS?.highlights;
    const ranges = matches.map(({ block, from = 0, until }) => {
      const start = placeOf({ block, offset: from });
      const end = placeOf({ block, offset: until });
      return start && end && document.createRange ? (() => {
        const range = document.createRange();
        range.setStart(...start);
        range.setEnd(...end);
        return range;
      })() : null;
    }).filter(Boolean);
    if (colors) {
      colors.delete('found');
      colors.delete('found-now');
      // They go over the colors of code.
      const paint = (name, ...found) => colors.set(name, Object.assign(new Highlight(...found), { priority: 1 }));
      if (ranges.length > 0) paint('found', ...ranges);
      if (ranges[match]) paint('found-now', ranges[match]);
    }
    const now = matches[match];
    if (!isSame(now, shownMatch) && now) blocks.get(now.block)?.node.scrollIntoView?.({ block: 'center' });
    shownMatch = now;
  }

  // --- The colors of code ---

  function linesOf(block) {
    if (block.counted?.letters !== block.letters) block.counted = { letters: block.letters, lines: block.letters.split('\n').length };
    return block.counted.lines;
  }

  // Tells the program which lines of code a person sees now, when they are others than before.
  function seeCode() {
    if (painter === null) return;
    for (const block of codes) if (blocks.get(block.id) !== block || block.kind !== 'code') codes.delete(block);
    const now = [...codes].flatMap((block) => {
      const lines = linesInSight(block.text, linesOf(block));
      return lines ? [{ block: block.id, ...lines }] : [];
    });
    if (isSame(now, sights)) return;
    sights = now;
    tell({ sawCode: now }, { withSelection: false });
  }

  // Many scrolls can come before the browser draws the page again, and one look is enough for all of them.
  let isLooking = false;
  function seeCodeSoon() {
    if (isLooking || codes.size === 0) return;
    isLooking = true;
    requestAnimationFrame(() => { isLooking = false; if (!listening.signal.aborted) seeCode(); });
  }

  function paintCode() {
    const known = (shown.code ?? []).filter(({ block }) => blocks.get(block)?.kind === 'code');
    painter?.paint(known.map(({ block, from, lines = [] }) => ({ element: blocks.get(block).text, from, lines })));
  }

  // Draws what depends on several blocks, after the steps of some revisions.
  function drawDependents() {
    for (const table of tables) paintTable(table);
    tables.clear();
    if (hasNewHeadings) for (const block of outlines) if (blocks.has(block.id)) drawOutline(block);
    hasNewHeadings = false;
  }

  function make({ id, content, inside = [] }) {
    const line = create('div', 'line');
    const inner = create('div', 'inside');
    const node = create('div', 'block', [line, inner]);
    node.setAttribute('data-block', id);
    const block = { id, node, line, inside: inner, text: null, kind: null, value: null };
    known.set(node, block);
    blocks.set(id, block);
    drawContent(block, content);
    for (const child of inside) inner.insertBefore(make(child), null);
    return node;
  }

  const holderOf = (parent) => (parent ? blocks.get(parent).inside : root);

  // A row or a cell that comes or goes changes the looks of the cells beside it.
  function noteTable(parent) {
    const table = parent ? around(blocks.get(parent), 'table') : null;
    if (table) tables.add(table);
  }

  function place(nodes, { parent, after }) {
    const holder = holderOf(parent);
    noteTable(parent);
    let next = after ? blocks.get(after).node.nextSibling : holder.childNodes[0] ?? null;
    for (const node of nodes) {
      holder.insertBefore(node, next);
      next = node.nextSibling;
    }
  }

  function forget(node) {
    const block = known.get(node);
    for (const child of [...block.inside.childNodes]) forget(child);
    blocks.delete(block.id);
    outlines.delete(block);
    if (block.kind === 'heading' || block.value?.level) hasNewHeadings = true;
  }

  const steps = {
    put: ({ blocks: added, ...where }) => place(added.map(make), where),
    taken(names) {
      for (const name of names) {
        const { node } = blocks.get(name);
        noteTable(parentOf(blocks.get(name))?.id);
        forget(node);
        node.remove();
      }
    },
    moved({ blocks: names, ...where }) {
      const nodes = names.map((name) => blocks.get(name).node);
      noteTable(parentOf(blocks.get(names[0]))?.id);
      if (outlines.size > 0) hasNewHeadings = true;
      for (const node of nodes) node.remove();
      place(nodes, where);
    },
    shown: ({ block, content }) => drawContent(blocks.get(block), content),
  };

  // --- Reading ---

  // The letters of a text, without the elements that only give an empty line its height.
  function lettersIn(node) {
    if (node.data !== undefined) return node.data;
    const sign = known.get(node)?.sign;
    return sign ?? [...node.childNodes].map(lettersIn).join('');
  }

  const lettersOf = (block) => (block.text === null ? '' : lettersIn(block.text));

  // --- The parts that the program draws ---

  // The places in a block for the parts of the program, with the names of these (`parts of _ in _` in `backend/page_view.espuki`).
  // @contract database-parts
  function placesIn({ id, kind, line, text }) {
    if (kind === 'database') return [[id, line.querySelector('.database-place')]];
    if (kind === 'formula') return [[id, line.querySelector('.formula-place')]];
    if (text === null) return [];
    return [...text.childNodes].filter((node) => node.getAttribute?.('data-mention') === 'formula').map((node, place) => [`${id}/${place}`, node]);
  }

  // Tells the program which blocks need parts, when they are others than before, and puts the parts that are there in their places.
  function placeParts() {
    const gone = [...withParts].filter((block) => blocks.get(block.id) !== block || placesIn(block).length === 0);
    for (const block of gone) withParts.delete(block);
    const now = [...withParts].map(({ id }) => id);
    if (!isSame(now, placed)) {
      placed = now;
      tell({ placed }, { withSelection: false });
    }
    for (const block of withParts) {
      const areThere = placesIn(block).map(([name, node]) => placePart(name, node));
      if (areThere.every(Boolean)) block.line.style.removeProperty('min-height');
    }
  }

  function awaitFormulas(block) {
    if (block.kind === 'database') return;
    if (placesIn(block).length === 0) {
      formulasNear?.unobserve(block.line);
    } else if (formulasNear) {
      formulasNear.observe(block.line);
    } else if (!withParts.has(block)) {
      withParts.add(block);
      queueMicrotask(placeParts);
    }
  }

  // What the page shows of a text. The browser writes inside the elements that are there, and sometimes beside them.
  function shownRuns(block) {
    const runs = [];
    for (const node of block.text.childNodes) {
      const letters = lettersIn(node);
      const style = known.get(node)?.style ?? '?';
      if (letters === '') continue;
      if (runs.at(-1)?.[0] === style) runs.at(-1)[1] += letters;
      else runs.push([style, letters]);
    }
    return runs;
  }

  // Whether something is in a database inside the document, or in a player. The keys, the pastes and the selections there are not
  // for the text.
  function isInPart(node) {
    for (let at = node; at && at !== root; at = at.parentNode) if (['database-place', 'player'].includes(at.getAttribute?.('class'))) return true;
    return false;
  }

  // Whether the keys go to the text.
  const hasFocus = () => root.contains(document.activeElement) && !isInPart(document.activeElement);

  function blockAt(node) {
    for (let at = node; at && at !== element; at = at.parentNode) {
      const found = known.get(at);
      if (found?.node) return found;
    }
    return null;
  }

  // The letters before a place of the DOM, from the start of a text.
  function lettersBefore(within, node, offset) {
    let letters = '';
    const walk = (at) => {
      if (at === node) {
        if (at.data !== undefined) letters += at.data.slice(0, offset);
        else for (const child of [...at.childNodes].slice(0, offset)) letters += lettersIn(child);
        return true;
      }
      if (at.data !== undefined) {
        letters += at.data;
        return false;
      }
      const sign = known.get(at)?.sign;
      if (sign) {
        if (at.contains(node)) return true;
        letters += sign;
        return false;
      }
      return [...at.childNodes].some(walk);
    };
    walk(within);
    return letters;
  }

  function firstBlockIn(node) {
    const found = known.get(node);
    if (found?.node === node) return found;
    for (const child of node.childNodes ?? []) {
      const inner = firstBlockIn(child);
      if (inner) return inner;
    }
    return null;
  }

  // A place of the DOM as a block and a position in its text. Browsers can also give places between the texts.
  function positionOf(node, offset) {
    const block = blockAt(node) ?? firstBlockIn(root.childNodes[Math.min(offset, root.childNodes.length - 1)] ?? root);
    if (!block) return null;
    const isInText = block.text !== null && block.text.contains(node);
    return { block: block.id, offset: isInText ? count(lettersBefore(block.text, node, offset)) : 0 };
  }

  function selectionNow() {
    const selection = document.getSelection();
    if (!selection || selection.anchorNode === null || !root.contains(selection.anchorNode) || !root.contains(selection.focusNode)) return null;
    const anchor = positionOf(selection.anchorNode, selection.anchorOffset);
    const focus = positionOf(selection.focusNode, selection.focusOffset);
    return anchor && focus ? { anchor, focus } : null;
  }

  // The place of the DOM for a position in a block.
  function placeOf({ block: name, offset }) {
    const block = blocks.get(name);
    if (!block) return null;
    if (block.text === null) return [block.line, 0];
    let left = offset ?? 0;
    let last = [block.text, 0];
    const walk = (node) => {
      if (node.data !== undefined) {
        const length = count(node.data);
        last = [node, unitsAfter(node.data, Math.min(left, length))];
        if (left <= length) return true;
        left -= length;
        return false;
      }
      if (known.get(node)?.sign) {
        last = [node.parentNode, [...node.parentNode.childNodes].indexOf(node) + Math.min(left, 1)];
        if (left <= 1) return true;
        left -= 1;
        return false;
      }
      return [...node.childNodes].some(walk);
    };
    walk(block.text);
    return last;
  }

  function select({ anchor, focus }) {
    const from = placeOf(anchor);
    const to = placeOf(focus);
    if (from === null || to === null) return;
    document.getSelection().setBaseAndExtent(from[0], from[1], to[0], to[1]);
    const block = blocks.get(focus.block);
    block.node.scrollIntoView?.({ block: 'nearest' });
  }

  // Whether the browser has a selection, with both ends in the texts. After a step takes away the element with the caret,
  // the browser leaves it beside the text, where the next letter would be outside of every block.
  function isSelected(wanted) {
    const { anchorNode, focusNode } = document.getSelection();
    const isInText = (node) => {
      const block = blockAt(node);
      return block !== null && (block.text === null || block.text.contains(node));
    };
    return isSame(wanted, selectionNow()) && isInText(anchorNode) && isInText(focusNode);
  }

  // --- Talking with the program ---

  function tell(action, { withSelection = true } = {}) {
    sent += 1;
    const [name] = partsOf(action);
    const isTyping = name === 'typed';
    const message = { number: sent, seen, action };
    // Until the program answers, the page does not know where the caret is, so the program uses the one that it has.
    if (withSelection && !isTyping && waiting === 0 && selected) message.selection = selected;
    if (!['typed', 'looked', 'copied', 'placed', 'sawCode'].includes(name)) waiting = sent;
    // The styles can show that something is on its way to the disk.
    element.setAttribute('data-waiting', '');
    send(wellFormed(message));
  }

  // Whether the person moved the caret and the browser did not say it yet.
  function hasMoved() {
    if (composing || waiting > 0 || !selected || !hasFocus()) return false;
    const now = selectionNow();
    return now !== null && !isSame(now, selected);
  }

  // Shows what the program has once it has seen everything that the person did here.
  function settle() {
    const isAhead = hasMoved();
    isSettling = true;
    try {
      showNews(isAhead);
    } finally {
      isSettling = false;
    }
    if (isAhead) selectionChange();
  }

  function showNews(isAhead) {
    if ((shown.answered ?? 0) < sent) return;
    element.removeAttribute('data-waiting');
    if (composing) return;
    waiting = 0;
    // The program forgets what a page has drawn, so a new page of the same document asks for all of it.
    if (seen === 0 && shown.revisions?.[0]?.number !== shown.start) {
      tell('looked');
      return;
    }
    showNames();
    if (usualDirection !== shown.direction) {
      usualDirection = shown.direction;
      for (const { line, content } of blocks.values()) if (content?.written) line.setAttribute('dir', directionOf(content.written.style?.direction));
    }
    const news = (shown.revisions ?? []).filter(({ number }) => number > seen);
    for (const { number, steps: next = [] } of news) {
      for (const step of next) for (const [name, value] of Object.entries(step)) steps[name](value);
      seen = number;
    }
    for (const block of touched) {
      if (blocks.has(block.id) && block.text !== null && !isSame(shownRuns(block), runsOf(block.content.written.text))) drawText(block, block.content.written.text);
    }
    touched.clear();
    drawDependents();
    paintCode();
    showMatches();
    isAlone = shown.isAlone === true;
    const isLocked = shown.isLocked === true;
    root.setAttribute('contenteditable', String(!isLocked));
    if (isLocked) element.setAttribute('data-locked', '');
    else element.removeAttribute('data-locked');
    const isCalled = (shown.calls ?? 0) > calls;
    calls = shown.calls ?? 0;
    if (isCalled) root.focus({ preventScroll: true });
    const isHere = isCalled || hasFocus();
    const isKept = isAhead && !isCalled;
    if (isHere && !isKept && shown.selection && (isCalled || !isSelected(shown.selection))) select(shown.selection);
    if (shown.selection && !isKept) selected = shown.selection;
    // The buttons go with the caret when it moves, and else stay beside the block of the pointer or of the open menu.
    const caret = selected?.focus.block;
    if (caret !== lastCaret || blocks.get(active?.id) !== active) activate(blocks.get(caret) ?? active);
    lastCaret = caret;
    placeMenus();
    placeParts();
    seeCode();
    // A long list of revisions goes with every answer until the program knows that they are here.
    if (news.some(({ steps: next = [] }) => next.some((step) => step.put)) || news.length > 20) tell('looked');
  }

  // --- Typing ---

  const isOneText = ({ anchor, focus }) => anchor.block === focus.block && blocks.get(anchor.block)?.text !== null;
  const isCaret = ({ anchor, focus }) => anchor.block === focus.block && (anchor.offset ?? 0) === (focus.offset ?? 0);

  function typed(block) {
    const after = lettersOf(block);
    const now = selectionNow();
    const caret = now?.focus.block === block.id ? now.focus.offset : count(after);
    const change = difference(block.letters, after, caret);
    block.letters = after;
    touched.add(block);
    markEmpty(block);
    if (outlines.size > 0 && (block.kind === 'heading' || block.value?.level)) hasNewHeadings = true;
    if (now) selected = now;
    // The same letters again, maybe in another element.
    if (change.removed === 0 && change.added === '') {
      tell('looked');
      return;
    }
    tell({ typed: { block: block.id, ...change } });
    // The program puts the caret after the letters. Some input methods leave it in another place.
    if (now && caret !== change.at + count(change.added)) tell('looked');
  }

  const deletions = /^delete/;
  const formats = { formatBold: 'bold', formatItalic: 'italic', formatUnderline: 'underline', formatStrikeThrough: 'strikethrough' };

  function beforeInput(event) {
    const { inputType, data } = event;
    if (event.isComposing || inputType === 'insertCompositionText' || inputType === 'deleteCompositionText') return;
    const now = waiting === 0 ? selectionNow() : null;
    if (now) selected = now;
    const stop = (action) => { event.preventDefault(); if (action) tell(action); };
    if (inputType === 'insertText' || inputType === 'insertReplacementText') {
      if (now && isOneText(now)) return;
      const letters = data ?? event.dataTransfer?.getData('text/plain') ?? '';
      stop(letters && { wrote: letters });
    } else if (inputType === 'insertParagraph') {
      stop(shown.isMenuOpen ? 'menuAccepted' : 'enter');
    } else if (inputType === 'insertLineBreak') {
      stop('newLine');
    } else if (deletions.test(inputType)) {
      const isForward = /Forward$/.test(inputType);
      const action = isForward ? 'delete' : 'backspace';
      if (!now || !isOneText(now)) { stop(action); return; }
      const end = count(lettersOf(blocks.get(now.focus.block)));
      if (isCaret(now) && now.focus.offset === (isForward ? end : 0)) stop(action);
    } else if (formats[inputType]) {
      stop({ marked: formats[inputType] });
    } else if (inputType === 'historyUndo' || inputType === 'historyRedo') {
      stop(inputType === 'historyUndo' ? 'undo' : 'redo');
    } else {
      stop();
    }
  }

  // Draws the texts again as the program last said, for a browser that changed more than one text.
  function restore() {
    for (const block of blocks.values()) {
      const { content } = block;
      if (block.text === null || (lettersOf(block) === block.letters && block.line.contains(block.text))) continue;
      block.kind = null;
      drawContent(block, content);
    }
  }

  function input(event) {
    // Some keyboards on a screen do not let the page stop these.
    if (event.inputType === 'insertParagraph' || event.inputType === 'insertLineBreak') {
      restore();
      tell(event.inputType === 'insertParagraph' ? (shown.isMenuOpen ? 'menuAccepted' : 'enter') : 'newLine');
      return;
    }
    if (isAside) return;
    const block = blockAt(document.getSelection().focusNode) ?? blocks.get(selected?.focus.block);
    if (block?.text) typed(block);
  }

  // Nothing can stop the browser from writing the letters that a person composes. When their place is not one text of the
  // page, because several blocks are selected or an answer is on its way, the program puts them in when they are ready.
  function composeStart() {
    composing = true;
    const now = waiting === 0 ? selectionNow() : null;
    if (now) selected = now;
    isAside = now === null || !isOneText(now);
  }

  function composeEnd(event) {
    composing = false;
    if (!isAside) {
      settle();
      return;
    }
    isAside = false;
    restore();
    if (event.data) tell({ wrote: event.data });
  }

  // --- Keys ---

  // What the shortcuts of the person do. The names are the ones of `backend/preferences.espuki`.
  // What the browser itself does with some keys, also when they are the shortcut of nothing.
  const OF_THE_BROWSER = new Set(['Ctrl+B', 'Ctrl+I', 'Ctrl+U', 'Ctrl+Z', 'Ctrl+Shift+Z', 'Ctrl+Y']);

  function isAtTop(key) {
    if (!selected || !isCaret(selected)) return false;
    const block = blocks.get(selected.focus.block);
    if (block?.node !== root.childNodes[0]) return false;
    if (key !== 'ArrowUp') return (selected.focus.offset ?? 0) === 0;
    return isAtEdgeLine(block, true);
  }

  // Whether the caret is in the first line of a text, or in the last one.
  function isAtEdgeLine(block, isFirst) {
    const caret = document.getSelection().getRangeAt?.(0).getBoundingClientRect();
    const box = block.text?.getBoundingClientRect();
    // An empty text has a caret without a size.
    if (!caret || !box || caret.height === 0) return true;
    return isFirst ? caret.top - box.top < caret.height : box.top + box.height - (caret.top + caret.height) < caret.height;
  }

  const writtenIn = (block) => [block, ...blocksIn(block.inside)].filter(({ text }) => text !== null);

  // Up and down go to the cell above or below, as in the original. From the first or the last row they leave the table.
  function crossesRows(key) {
    const now = waiting === 0 ? selectionNow() : null;
    if (!now || !isCaret(now)) return false;
    const block = blocks.get(now.focus.block);
    const cell = around(block, 'cell');
    if (!cell) return false;
    const isUp = key === 'ArrowUp';
    const texts = writtenIn(cell);
    if (block !== (isUp ? texts[0] : texts.at(-1)) || !isAtEdgeLine(block, isUp)) return false;
    const row = parentOf(cell);
    const rows = insideOf(parentOf(row));
    const next = rows[rows.indexOf(row) + (isUp ? -1 : 1)];
    let target;
    if (next) {
      const others = writtenIn(insideOf(next)[insideOf(row).indexOf(cell)]);
      target = isUp ? others.at(-1) : others[0];
    } else {
      const all = [...blocksIn(root)].filter(({ text }) => text !== null);
      const own = writtenIn(parentOf(row));
      target = isUp ? all[all.indexOf(own[0]) - 1] : all[all.indexOf(own.at(-1)) + 1];
    }
    if (!target) return false;
    const place = { block: target.id, offset: Math.min(now.focus.offset, count(lettersOf(target))) };
    select({ anchor: place, focus: place });
    return true;
  }

  // The first Ctrl+A in a cell takes only the cell.
  function selectsCell() {
    const now = waiting === 0 ? selectionNow() : null;
    const cell = now && around(blocks.get(now.focus.block), 'cell');
    if (!cell || !cell.node.contains(blocks.get(now.anchor.block)?.node)) return false;
    const texts = writtenIn(cell);
    const last = texts.at(-1);
    const whole = { anchor: { block: texts[0].id, offset: 0 }, focus: { block: last.id, offset: count(lettersOf(last)) } };
    if (isSame(whole, now)) return false;
    select(whole);
    return true;
  }

  // The keys that do not write. Nothing here is the only way to do something: the toolbar and the menus have it too.
  function keyDown(event) {
    if (event.isComposing) return;
    const { key } = event;
    const isCommand = event.ctrlKey || event.metaKey;
    const stop = (action) => { event.preventDefault(); tell(action); };
    if (shown.isMenuOpen && !isCommand) {
      const action = { ArrowUp: 'menuUp', ArrowDown: 'menuDown', Enter: 'menuAccepted', Tab: 'menuAccepted', Escape: 'menuClosed' }[key];
      if (action) { stop(action); return; }
    }
    if (shown.hasPanel && key === 'Escape') { stop('menuClosed'); return; }
    const combination = combinationOf(event);
    const bound = (shown.keys ?? []).find(({ keys }) => keys === combination);
    if (bound) {
      stop({ pressed: bound.name });
    } else if (key === 'Tab') {
      stop(event.shiftKey ? 'backTab' : 'tab');
    } else if ((key === 'ArrowUp' || key === (wayOf(element) === 1 ? 'ArrowLeft' : 'ArrowRight')) && !isCommand && !event.shiftKey && !event.altKey && isAtTop(key)) {
      stop('leftUp');
    } else if ((key === 'ArrowUp' || key === 'ArrowDown') && !isCommand && !event.shiftKey && !event.altKey && crossesRows(key)) {
      event.preventDefault();
    } else if (isCommand && !event.altKey) {
      const letter = key.toLowerCase();
      if (letter === 'a' && selectsCell()) event.preventDefault();
      isPlainPaste = event.shiftKey && letter === 'v';
      if (OF_THE_BROWSER.has(combination)) event.preventDefault();
      else if (key === 'Enter' && selected && ['toggle', 'todo'].includes(blocks.get(selected.focus.block)?.kind)) stop({ switched: selected.focus.block });
    }
  }

  // A person moved the caret. Drawing and giving the focus move it too, and then `settle` puts it where the program says.
  // Marks the block with the caret, whose empty text says what a person can do there.
  function markCaret() {
    const node = document.getSelection()?.focusNode;
    const block = node && root.contains(node) && !isInPart(node) ? blockAt(node) : null;
    if (block === caretBlock) return;
    caretBlock?.node.removeAttribute('data-caret');
    block?.node.setAttribute('data-caret', '');
    caretBlock = block;
  }

  function selectionChange() {
    markCaret();
    if (composing || waiting > 0 || isSettling || !hasFocus()) return;
    const now = selectionNow();
    if (now === null) return;
    if (isSame(now, selected)) return;
    activate(blocks.get(now.focus.block));
    selected = now;
    tell('looked');
  }

  // --- The clipboard ---

  function copy(event, action) {
    const now = selectionNow();
    if (!now) return;
    selected = now;
    const name = `${Date.now()}-${Math.random()}`;
    const { text, html } = copied(pieces(now), name);
    event.preventDefault();
    event.clipboardData.setData('text/plain', text);
    event.clipboardData.setData('text/html', html);
    tell({ [action]: name });
  }

  // The letters of a text for another program, which gets the name of a page or a day for each mention.
  function lettersToCopy(block) {
    if (block.kind === 'formula') return [`$$${block.value}$$`];
    if (block.text === null) return [];
    const lettersOfNode = (node) => {
      if (node.data !== undefined) return [...node.data];
      if (known.get(node)?.sign) return [known.get(node).copied ?? node.textContent];
      return [...node.childNodes].flatMap(lettersOfNode);
    };
    return lettersOfNode(block.text);
  }

  // The selected parts of the blocks, in the order of the page. With a caret it is the whole block.
  function pieces({ anchor, focus }) {
    const all = [...blocksIn(root)];
    const places = [anchor, focus].map(({ block, offset = 0 }) => ({ index: all.findIndex(({ id }) => id === block), offset }));
    places.sort((from, to) => from.index - to.index || from.offset - to.offset);
    const [start, end] = places;
    const isWhole = isCaret({ anchor, focus });
    return all.slice(start.index, end.index + 1).filter(({ kind }) => !HOLDERS.has(kind)).map((block, place, { length }) => {
      const letters = lettersToCopy(block);
      const from = place === 0 && !isWhole ? start.offset : 0;
      const until = place === length - 1 && !isWhole ? end.offset : letters.length;
      return { kind: block.kind, value: block.value, text: letters.slice(from, until).join('') };
    });
  }

  function* blocksIn(node) {
    for (const child of node.childNodes) {
      const block = known.get(child);
      if (!block?.node) continue;
      yield block;
      yield* blocksIn(block.inside);
    }
  }

  function paste(event) {
    event.preventDefault();
    const now = selectionNow();
    if (now) selected = now;
    const html = event.clipboardData.getData('text/html');
    const text = event.clipboardData.getData('text/plain');
    const files = [...event.clipboardData.files ?? []];
    if (files.length > 0 && text === '' && selected) {
      uploadTo(files, selected.focus.block);
      return;
    }
    tell({ pasted: { ...pasted(isPlainPaste ? '' : html), text, isPlain: isPlainPaste } });
    isPlainPaste = false;
  }

  // --- Buttons, dragging and menus ---

  function isInButton(target, end) {
    for (let node = target; node && node !== end; node = node.parentNode) if (node.localName === 'button') return true;
    return false;
  }

  function click(event) {
    const block = blockAt(event.target);
    const marker = block && [...block.line.childNodes].find((node) => node !== block.text && node.contains(event.target));
    if (marker && ['todo', 'toggle'].includes(block.kind)) {
      tell({ switched: block.id });
    } else if (marker && block.kind === 'callout') {
      activate(block);
      placeMenus();
      tell({ openedIcon: block.id });
    } else if (block?.kind === 'formula') {
      activate(block);
      placeMenus();
      tell({ openedFormula: block.id });
    } else if (block && block.text === null && !HOLDERS.has(block.kind) && !isInButton(event.target, block.line)) {
      selected = { anchor: { block: block.id, offset: 0 }, focus: { block: block.id, offset: 0 } };
      tell('looked');
    } else if (block) {
      pressText(event, block);
    }
  }

  // A press on a mention opens its page or its block, or the choice of another day, and one on a link its menu, or the address with Ctrl.
  function pressText(event, block) {
    for (let node = event.target; node && node !== block.text && node !== root; node = node.parentNode) {
      const { sign } = known.get(node) ?? {};
      if (sign && node.getAttribute('data-page') !== null) {
        openPlace(node);
        return;
      }
      if (!sign && node.localName !== 'a') continue;
      const at = count(lettersBefore(block.text, node, 0));
      const address = node.getAttribute('href');
      if (address !== null && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        globalThis.open(address, '_blank', 'noopener');
      } else {
        event.preventDefault();
        placeMenus();
        tell({ openedLink: { block: block.id, at } });
      }
      return;
    }
  }

  // The block that has the buttons beside it.
  function activate(block) {
    if (!block || !blocks.has(block.id)) return;
    // The buttons beside a line are for blocks that a person can move: a cell or a column has none of its own.
    if (HOLDERS.has(block.kind) && block.kind !== 'table') return;
    const cell = around(block, 'cell');
    if (cell !== activeCell) {
      if (activeCell) {
        activeCell.node.removeAttribute('data-active');
        around(activeCell, 'table')?.node.removeAttribute('data-has-active');
      }
      cell?.node.setAttribute('data-active', '');
      if (cell) around(cell, 'table').node.setAttribute('data-has-active', '');
      activeCell = cell;
    }
    if (cell) placeGrips(cell);
    active = block;
    const box = (block.kind === 'table' ? block.node : block.line).getBoundingClientRect();
    handle.style.setProperty('top', `${box.top - element.getBoundingClientRect().top}px`);
    // They are as high as the first line of the block.
    const level = block.node.getAttribute('data-level');
    if (level) handle.setAttribute('data-level', level);
    else handle.removeAttribute('data-level');
    handle.setAttribute('data-kind', block.kind);
    if (cell) handle.setAttribute('data-in-table', '');
    else handle.removeAttribute('data-in-table');
    // In a column, the buttons are beside its blocks and not beside the page.
    const way = wayOf(element);
    handle.style.setProperty('inset-inline-start', around(block, 'column') ? `calc(${fromStart(element.getBoundingClientRect(), way === 1 ? box.left : box.left + box.width, way)}px - var(--handles))` : '');
  }

  function dragOver(event) {
    if (!dragged) {
      if ([...event.dataTransfer?.types ?? []].includes('Files')) event.preventDefault();
      return;
    }
    const block = blockAt(event.target);
    if (!block || (HOLDERS.has(block.kind) && block.kind !== 'table')) return;
    event.preventDefault();
    const box = block.line.getBoundingClientRect();
    const frame = element.getBoundingClientRect();
    const isBefore = event.clientY < box.top + box.height / 2;
    // At the sides of another block, a block goes to a column beside it, unless they are in a table.
    const reach = Math.min(120, box.width / 4);
    // The program calls the start of a line `left`, also in a language that people write from right to left.
    const way = wayOf(element);
    const at = fromStart(box, event.clientX, way);
    const side = around(block, 'cell') ? null : at < 0 ? 'left' : at > box.width - reach ? 'right' : null;
    // After where the text starts, a block goes inside the other one.
    const isInside = !isBefore && at > 64 && block.text !== null && !['heading', 'code'].includes(block.kind);
    dragged.target = { side: side ?? (isBefore ? 'before' : isInside ? 'inside' : 'after'), target: block.id };
    mark.setAttribute('data-shown', side ?? 'line');
    const isTop = side !== null || isBefore;
    mark.style.setProperty('top', `${(isTop ? box.top : box.top + box.height) - frame.top}px`);
    const edgeOfBox = fromStart(frame, way === 1 ? box.left : box.left + box.width, way);
    mark.style.setProperty('inset-inline-start', `${edgeOfBox + (side === 'right' ? box.width : side === null && isInside ? 24 : 0)}px`);
    mark.style.setProperty('height', side ? `${box.height}px` : '');
  }

  function dragEnd() {
    mark.removeAttribute('data-shown');
    dragged = null;
  }

  function drop(event) {
    event.preventDefault();
    const files = [...event.dataTransfer?.files ?? []];
    const at = blockAt(event.target) ?? blocks.get(selected?.focus.block);
    if (!dragged && files.length > 0 && at && !HOLDERS.has(at.kind)) uploadTo(files, at.id);
    if (dragged?.target) tell({ dropped: { block: dragged.block, ...dragged.target } }, { withSelection: false });
    dragEnd();
  }

  // Tells the styles where the selection and the block with the buttons are, for the menus that the program draws, whether the
  // menus go over them, and how much of the page the keyboard on the screen covers (`ui/app.css`).
  function placeMenus() {
    const { style } = document.documentElement;
    const selection = document.getSelection();
    const range = selection && root.contains(selection.focusNode) && !isInPart(selection.focusNode) ? selection.getRangeAt?.(0) : null;
    const line = blocks.get(selected?.focus.block)?.line.getBoundingClientRect();
    const box = range?.getBoundingClientRect();
    const spot = box && box.height > 0 ? box : line;
    if (spot) {
      style.setProperty('--selection-left', `${spot.left}px`);
      style.setProperty('--selection-top', `${spot.top}px`);
      style.setProperty('--selection-bottom', `${spot.top + (spot.height ?? 0)}px`);
    }
    const block = (blocks.get(shown.panelBlock) ?? active)?.line.getBoundingClientRect();
    if (block) {
      style.setProperty('--block-left', `${block.left}px`);
      style.setProperty('--block-top', `${block.top}px`);
    }
    // A menu goes where there is more room when 360 pixels of it do not fit below.
    const isOver = (top, bottom) => globalThis.innerHeight - bottom < 374 && top > globalThis.innerHeight - bottom;
    document.documentElement.setAttribute('data-menus', [
      ...(spot && isOver(spot.top, spot.top + (spot.height ?? 0)) ? ['over-selection'] : []),
      ...(block && isOver(block.top, block.top + 28) ? ['over-block'] : []),
    ].join(' '));
    if (activeCell && blocks.has(activeCell.id)) placeGrips(activeCell);
    const view = globalThis.visualViewport;
    if (view) style.setProperty('--keyboard', `${Math.max(0, globalThis.innerHeight - view.height - view.offsetTop)}px`);
  }

  // A press on a menu keeps the caret in the text, but a field of it needs the caret to write in it. The button that a person
  // drags needs its press, or the browser starts no drag, so it gives the focus back when the press or the drag ends.
  function keepCaret(event) {
    if (grip.contains(event.target) || (event.target.localName === 'input' && event.target.getAttribute('type') !== 'color')) return;
    for (let node = event.target; node && node.getAttribute; node = node.parentNode) {
      if (node.getAttribute('data-keeps-caret') !== null) { event.preventDefault(); return; }
    }
  }

  const { signal } = listening;
  const hear = (node, name, answer, options = {}) => node.addEventListener(name, answer, { signal, ...options });
  const hearText = (name, answer) => hear(root, name, (event) => { if (!isInPart(event.target)) answer(event); });
  hearText('beforeinput', beforeInput);
  hearText('input', input);
  hearText('compositionstart', composeStart);
  hearText('compositionend', composeEnd);
  hearText('keydown', keyDown);
  hearText('copy', (event) => copy(event, 'copied'));
  hearText('cut', (event) => copy(event, 'cut'));
  hearText('paste', paste);
  hearText('click', click);
  hearText('focus', selectionChange);
  hearText('dragstart', (event) => event.preventDefault());
  // The buttons beside a database are there while a person uses it.
  // On a block without a text, the menu of the right click is the one of the block. A text keeps the one of the browser, which
  // cuts, copies, pastes and corrects the spelling.
  hearText('contextmenu', (event) => {
    const block = blockAt(event.target);
    if (!block || block.text !== null || (HOLDERS.has(block.kind) && block.kind !== 'table')) return;
    event.preventDefault();
    activate(block);
    placeMenus();
    tell({ opened: block.id });
  });
  hear(root, 'focusin', (event) => { if (isInPart(event.target)) activate(blockAt(event.target)); });
  hear(root, 'pointermove', (event) => {
    // The buttons of a row or a column are for the cell with the caret, which stays the active one while the pointer is there.
    if (event.pointerType !== 'touch' && !event.target.closest('.table-grip')) activate(blockAt(event.target));
  });
  moveEdges(element, (edge) => edges.get(edge)?.() ?? null, signal);
  hear(root, 'pointerover', ({ target }) => light(target));
  hear(root, 'pointerleave', () => light(null));
  hear(element, 'dragover', dragOver);
  hear(element, 'drop', drop);
  hear(grip, 'dragstart', (event) => {
    if (!active) { event.preventDefault(); return; }
    dragged = { block: active.id };
    event.dataTransfer.setData('text/plain', active.letters ?? '');
    event.dataTransfer.effectAllowed = 'move';
  });
  hear(grip, 'dragend', () => { dragEnd(); root.focus({ preventScroll: true }); });
  hear(add, 'click', () => {
    activate(active ?? blocks.get(selected?.focus.block));
    if (active) tell({ added: active.id });
  });
  hear(grip, 'click', () => {
    if (!active) return;
    const block = active;
    root.focus({ preventScroll: true });
    activate(block);
    placeMenus();
    tell({ opened: block.id });
  });
  hear(tail, 'click', () => tell('below', { withSelection: false }));
  hear(document, 'selectionchange', selectionChange);
  hear(document, 'mousedown', keepCaret);
  if (globalThis.visualViewport) hear(globalThis.visualViewport, 'resize', placeMenus);
  hear(globalThis, 'scroll', placeMenus, { capture: true, passive: true });
  hear(globalThis, 'scroll', seeCodeSoon, { capture: true, passive: true });
  hear(globalThis, 'resize', seeCodeSoon);

  // An image or a database that arrives moves the blocks below it, and the buttons go with their block.
  const heights = globalThis.ResizeObserver ? new ResizeObserver(() => { activate(active); placeMenus(); seeCodeSoon(); }) : null;
  heights?.observe(root);

  settle();
  return {
    update(next) {
      shown = next;
      settle();
    },
    remove() {
      listening.abort();
      observer?.disconnect();
      formulasNear?.disconnect();
      heights?.disconnect();
      painter?.remove();
      release(() => false);
    },
  };
}
