// The images and files of the person on their way between the page and the program, in parts of base64 through the messages
// (`backend/transfers.espuki`). The page keeps what it has as addresses of its own memory (`blob:`), which are gone with it,
// and gives each one the type that the program says, so nothing runs as a page or as code. A large file is never in the memory
// as a whole: each part goes to the browser, which puts them on the disk, and the page waits for the program.
// @contract media-messages

import { make } from './elements.js';

// The largest file, the size of one that is large, and how many bytes go in each part: the same as in `backend/transfers.espuki`.
export const LARGEST = 2 * 1024 * 1024 * 1024;
export const LARGE = 20 * 1024 * 1024;
const PART = 360_000;
// How many parts can be on their way to the program.
const AHEAD = 4;

// What the page knows of each file by its name: its parts so far, and a promise of its address.
const files = new Map();
const asked = new Set();
let send = null;
let uploads = Promise.resolve();
let lastUpload = 0;
// What the program has of the file that the page gives it, the last one that it does not want, and who waits for news of that.
let taken = null;
let stopped = null;
let wake = null;

function ask() {
  if (send === null || asked.size === 0) return;
  const names = [...asked];
  asked.clear();
  send({ wanted: names });
}

// The address of a file in the memory of the page, or nothing when the program does not have it. `tell` hears how much of it is
// there, from 0 to 100.
export function load(name, tell = null) {
  const known = files.get(name);
  if (known) {
    if (tell) known.listeners.add(tell);
    return known.promise;
  }
  const file = { parts: [], size: 0, listeners: new Set(tell ? [tell] : []) };
  file.promise = new Promise((resolve) => { file.resolve = resolve; });
  files.set(name, file);
  asked.add(name);
  // Several images of a page go in one message.
  if (asked.size === 1) queueMicrotask(ask);
  return file.promise;
}

// The bytes of a file, for what takes no address. The page does not keep them after that.
export async function bytesOfFile(name) {
  const address = await load(name);
  if (address === null) return null;
  const { blob } = files.get(name);
  const bytes = await blob.arrayBuffer();
  URL.revokeObjectURL(address);
  files.delete(name);
  return bytes;
}

// Frees the files that nothing shows any more.
export function release(isShown) {
  for (const [name, file] of files) {
    if (!file.address || name.endsWith('.font') || isShown(name)) continue;
    URL.revokeObjectURL(file.address);
    files.delete(name);
  }
}

// What the program calls the type of a file that the page has.
export const typeOf = (name) => files.get(name)?.type ?? '';

// Whether the app knows what a file is. The name of any other one ends in `file`.
export const isKnown = (name) => !name.endsWith('.file');

const bytesOf = (data) => (Uint8Array.fromBase64 ? Uint8Array.fromBase64(data) : Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0)));

function receive({ part = null, taken: nowTaken = null, stopped: nowStopped = null }) {
  taken = nowTaken;
  stopped = nowStopped;
  wake?.();
  if (part === null) return;
  const { file: name, type, size, place, isLast = false, isMissing = false, data } = part;
  const file = files.get(name);
  if (!file || file.address || place < file.parts.length) return;
  // The page before this one had the first parts.
  if (place > file.parts.length) {
    file.parts = [];
    asked.add(name);
    ask();
    return;
  }
  if (isMissing) {
    files.delete(name);
    file.resolve(null);
  } else {
    file.parts.push(new Blob([bytesOf(data)]));
    if (size > 0) for (const tell of file.listeners) tell(Math.floor((Math.min((place + 1) * PART, size) * 100) / size));
    if (isLast) {
      file.blob = new Blob(file.parts, { type });
      file.address = URL.createObjectURL(file.blob);
      file.type = type;
      file.parts = [];
      file.resolve(file.address);
    }
  }
  send({ got: { file: name, place } });
}

function base64(bytes) {
  if (bytes.toBase64) return bytes.toBase64();
  let letters = '';
  // A call takes only some thousands of values.
  for (let start = 0; start < bytes.length; start += 8192) letters += String.fromCharCode(...bytes.subarray(start, start + 8192));
  return btoa(letters);
}

// Waits until the program has all but some parts of a file. The answer is whether it still wants the rest.
async function room(upload, sent) {
  const has = () => (taken?.upload === upload ? taken.parts : 0);
  while (stopped !== upload && sent - has() >= AHEAD) await new Promise((resolve) => { wake = resolve; });
  return stopped !== upload;
}

async function give(file, target) {
  if (file.size > LARGEST) {
    send('large');
    return;
  }
  lastUpload += 1;
  const upload = lastUpload;
  for (let place = 0; place === 0 || place * PART < file.size; place += 1) {
    const start = place * PART;
    let bytes;
    try {
      bytes = new Uint8Array(await file.slice(start, start + PART).arrayBuffer());
    } catch {
      send('unreadable');
      return;
    }
    const isLast = start + PART >= file.size;
    send({ part: { target, name: file.name || 'image', upload, size: file.size, place, data: base64(bytes), isLast } });
    if (isLast || !(await room(upload, place + 1))) return;
    // The letters that the person writes go between the parts.
    await new Promise((resolve) => { setTimeout(resolve, 0); });
  }
}

// Sends a file to its place in the document or in a database, after the ones before it.
export function upload(file, target) {
  uploads = uploads.then(() => give(file, target));
  return uploads;
}

// Gives the person a copy of a file with the name that it had. The browser only saves it.
export async function save(name, title, tell = null) {
  const address = await load(name, tell);
  if (address === null) return false;
  make('a', { href: address, download: title }).click();
  return true;
}

// Lets a button save a file. It says how much of the file is there, and then its own name again or that there is no file.
export function saveWith(button, { file, name, label, missing }) {
  button.addEventListener('click', async () => {
    const [text] = button.childNodes;
    const isSaved = await save(file, name, (percent) => { text.data = `${percent} %`; });
    text.data = isSaved ? label : missing;
  });
}

export default function draw(element, value, tell) {
  send = tell;
  // A new page of the same app asks again for what it was waiting for.
  lastUpload = Math.max(lastUpload, value.stopped ?? 0, value.taken?.upload ?? 0);
  for (const [name, file] of files) if (!file.address) { file.parts = []; asked.add(name); }
  ask();
  receive(value);
  return { update: receive, remove() { if (send === tell) send = null; } };
}
