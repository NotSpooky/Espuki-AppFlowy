// Images over the whole screen, larger and smaller: one of a document or of a cell, or the ones of a gallery one after the other.
// It only shows what the page can show already, so the program does not know of it.
// @contract viewer-words

import { load, save } from './media.js';

// The limits of the original (`interactive_image_viewer.dart`), and how much a press changes.
const [LEAST, MOST, STEP] = [0.5, 5, 0.25];

function buttonOf(label, sign, act) {
  const button = document.createElement('button');
  const drawing = document.createElement('span');
  drawing.setAttribute('class', 'sign');
  drawing.setAttribute('data-sign', sign);
  drawing.setAttribute('aria-hidden', 'true');
  button.insertBefore(drawing, null);
  for (const [name, value] of Object.entries({ type: 'button', class: 'icon', 'aria-label': label, title: label })) button.setAttribute(name, value);
  button.addEventListener('click', act);
  return button;
}

// Each image is a file of the workspace, or an address whose image the person asked for.
export function view(images, first, words) {
  const box = document.createElement('dialog');
  const room = document.createElement('div');
  const image = document.createElement('img');
  const bar = document.createElement('div');
  const [count, share] = [document.createTextNode(''), document.createTextNode('')];
  let place = first;
  let zoom = 1;

  // The image fits in its room at 100 %, and is never larger than it is.
  function resize(next) {
    zoom = Math.min(MOST, Math.max(LEAST, next));
    share.data = `${Math.round(zoom * 100)} %`;
    const { naturalWidth: width, naturalHeight: height } = image;
    if (!width) return;
    const fitted = Math.min(width, room.clientWidth, (room.clientHeight * width) / height);
    image.style.setProperty('width', `${Math.round(fitted * zoom)}px`);
  }

  async function show(next) {
    place = next;
    count.data = `${place + 1} / ${images.length}`;
    // A button that is disabled would lose the focus, and the keys with it.
    before.setAttribute('aria-disabled', String(place === 0));
    after.setAttribute('aria-disabled', String(place === images.length - 1));
    const { file, address } = images[place];
    keep.hidden = !file;
    image.setAttribute('alt', `${words.imageNumber} ${place + 1}`);
    const source = file ? await load(file) : address;
    if (next !== place) return;
    if (source === null) image.removeAttribute('src');
    else image.setAttribute('src', source);
    resize(1);
  }

  const move = (by) => { if (images[place + by]) show(place + by); };
  const before = buttonOf(words.previousImage, '‹', () => move(-1));
  const after = buttonOf(words.nextImage, '›', () => move(1));
  const keep = buttonOf(words.saveImage, '⤓', () => save(images[place].file, images[place].file));
  const labelled = (text) => { const node = document.createElement('span'); node.insertBefore(text, null); return node; };
  const parts = [
    ...images.length > 1 ? [before, labelled(count), after] : [],
    buttonOf(words.zoomOut, '−', () => resize(zoom - STEP)),
    labelled(share),
    buttonOf(words.zoomIn, '+', () => resize(zoom + STEP)),
    keep,
    buttonOf(words.close, '✕', () => box.close()),
  ];
  for (const part of parts) bar.insertBefore(part, null);
  box.setAttribute('class', 'viewer');
  box.setAttribute('aria-label', words.image);
  room.setAttribute('class', 'viewer-room');
  bar.setAttribute('class', 'viewer-bar');
  image.setAttribute('draggable', 'false');
  image.setAttribute('referrerpolicy', 'no-referrer');
  image.addEventListener('load', () => resize(zoom));
  room.insertBefore(image, null);
  box.insertBefore(room, null);
  box.insertBefore(bar, null);

  box.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const act = { ArrowLeft: () => move(-1), ArrowRight: () => move(1), '+': () => resize(zoom + STEP), '=': () => resize(zoom + STEP), '-': () => resize(zoom - STEP), 0: () => resize(1) }[event.key];
    if (!act) return;
    event.preventDefault();
    act();
  });
  // A mouse moves a large image. A finger does that by itself.
  let start = null;
  room.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'touch') return;
    start = { x: event.clientX, y: event.clientY, left: room.scrollLeft, top: room.scrollTop };
    room.setPointerCapture(event.pointerId);
  });
  room.addEventListener('pointermove', (event) => {
    if (!start) return;
    room.scrollLeft = start.left - (event.clientX - start.x);
    room.scrollTop = start.top - (event.clientY - start.y);
  });
  room.addEventListener('pointerup', () => { start = null; });
  room.addEventListener('pointercancel', () => { start = null; });
  box.addEventListener('close', () => box.remove());
  document.body.insertBefore(box, null);
  box.showModal();
  return show(place);
}
