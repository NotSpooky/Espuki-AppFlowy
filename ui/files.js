// A button that reads a file of the person as a text, or one that gives them a file. `backend/sheets_view.espuki` has what it
// shows and `backend/state.espuki` what it says (`@contract file-parts`).

import { readArchive, TOO_LARGE } from './archive.js';
import { pasted } from './clipboard.js';
import { upload } from './media.js';

// The largest file, and how many letters go in one message, since the program takes at most 1 MiB in each one.
const LARGEST = 20 * 1024 * 1024;
const PART = 150_000;

// The parts of a text, each one with the name of its file.
function partsOf(name, text) {
  const parts = [];
  for (let start = 0, end = 0; end < text.length || start === 0; start = end) {
    end = Math.min(start + PART, text.length);
    // Both halves of a character go in the same part.
    if (/[\ud800-\udbff]/.test(text[end - 1] ?? '')) end += 1;
    const isLast = end >= text.length;
    parts.push({ name, text: text.slice(start, end), isLast });
    if (isLast) break;
  }
  return parts;
}

async function unpack(file, send) {
  send({ archive: 'started' });
  // Many files are small, so one message has as many as fit.
  let texts = [];
  let size = 0;
  const tell = () => {
    if (texts.length > 0) send({ archive: { texts } });
    texts = [];
    size = 0;
  };
  let leftOut;
  try {
    leftOut = await readArchive(
      file,
      (path, text) => {
        for (const part of partsOf(path, text)) {
          const added = part.name.length + part.text.length;
          if (size + added > PART) tell();
          texts.push(part);
          size += added;
        }
      },
      (path, each) => upload(each, { archive: path }),
    );
    tell();
  } catch (problem) {
    send(problem === TOO_LARGE ? { archive: 'large' } : 'unreadable');
    return;
  }
  send({ archive: { ended: { name: file.name, leftOut: leftOut.slice(0, 100) } } });
}

async function read(file, send) {
  if (/\.zip$/i.test(file.name)) {
    await unpack(file, send);
    return;
  }
  if (file.size > LARGEST) {
    send('large');
    return;
  }
  let text;
  try {
    text = (await file.text()).toWellFormed();
    // The browser reads the elements of a page here, in a document that runs nothing.
    if (/\.html?$/i.test(file.name)) text = JSON.stringify(pasted(text).page).toWellFormed();
  } catch {
    send('unreadable');
    return;
  }
  for (const part of partsOf(file.name, text)) send({ part });
}

// A button like the others of a menu, with a sign that `ui/signs.css` draws.
function button(name, sign) {
  const made = document.createElement('button');
  made.setAttribute('type', 'button');
  made.setAttribute('class', 'wide');
  const [place, drawing] = [document.createElement('span'), document.createElement('span')];
  place.setAttribute('class', 'action-icon');
  drawing.setAttribute('class', 'sign');
  drawing.setAttribute('data-sign', sign);
  drawing.setAttribute('aria-hidden', 'true');
  place.insertBefore(drawing, null);
  made.insertBefore(place, null);
  made.insertBefore(document.createTextNode(name), null);
  return made;
}

function pick(element, { pick: name, busy, accept }, send) {
  const field = document.createElement('input');
  field.setAttribute('type', 'file');
  field.setAttribute('accept', accept);
  field.setAttribute('class', 'hidden');
  field.setAttribute('aria-label', name);
  const chooser = button(name, '⤒');
  chooser.addEventListener('click', () => field.click());
  field.addEventListener('change', () => {
    const [file] = field.files;
    if (file === undefined) return;
    chooser.childNodes[1].data = busy;
    read(file, send);
  });
  element.insertBefore(chooser, null);
  element.insertBefore(field, null);
}

function save(element, { name, type, text, save: label }) {
  const saver = button(label, '⤓');
  saver.addEventListener('click', () => {
    const link = document.createElement('a');
    const address = URL.createObjectURL(new Blob([text], { type }));
    link.setAttribute('href', address);
    link.setAttribute('download', name);
    link.click();
    // The browser reads the address after this.
    setTimeout(() => URL.revokeObjectURL(address), 60_000);
  });
  element.insertBefore(saver, null);
}

export default function draw(element, value, send) {
  if (value.picker) pick(element, value.picker, send);
  else save(element, value.file);
  return { remove: () => element.replaceChildren() };
}
