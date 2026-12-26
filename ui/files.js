// A button that reads a file of the person as a text, or one that gives them a file. `backend/sheets_view.espuki` has what it
// shows and `backend/state.espuki` what it says (`@contract file-parts`).

import { readArchive, TOO_LARGE } from './archive.js';
import { pasted } from './clipboard.js';
import { make, makeMenuButton, putFileButton } from './elements.js';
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

function pick(element, { pick: name, busy, accept }, send) {
  const chooser = makeMenuButton(name, '⤒');
  putFileButton(element, chooser, { name, accept }, ([file]) => {
    chooser.childNodes[1].data = busy;
    read(file, send);
  });
}

function save(element, { name, type, text, save: label }) {
  const saver = makeMenuButton(label, '⤓');
  saver.addEventListener('click', () => {
    const address = URL.createObjectURL(new Blob([text], { type }));
    make('a', { href: address, download: name }).click();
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
