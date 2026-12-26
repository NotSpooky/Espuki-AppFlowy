// The images and files of the person on their way between the page and the program, in parts of base64 through the messages
// (`backend/transfers.espuki`). The page keeps what it has as addresses of its own memory (`blob:`), which are gone with it,
// and gives each one the type that the program says, so nothing runs as a page or as code.
// @contract media-messages

// The largest file, and how many bytes go in each part: the same as in `backend/transfers.espuki`.
const LARGEST = 20 * 1024 * 1024;
const PART = 120_000;

// What the page knows of each file by its name: its parts so far, and a promise of its address.
const files = new Map();
const asked = new Set();
let send = null;
let uploads = Promise.resolve();

function ask() {
  if (send === null || asked.size === 0) return;
  const names = [...asked];
  asked.clear();
  send({ wanted: names });
}

// The address of a file in the memory of the page, or nothing when the program does not have it.
export function load(name) {
  const known = files.get(name);
  if (known) return known.promise;
  const file = { parts: [] };
  file.promise = new Promise((resolve) => { file.resolve = resolve; });
  files.set(name, file);
  asked.add(name);
  // Several images of a page go in one message.
  if (asked.size === 1) queueMicrotask(ask);
  return file.promise;
}

// Frees the files that nothing shows any more.
export function release(isShown) {
  for (const [name, file] of files) {
    if (!file.address || isShown(name)) continue;
    URL.revokeObjectURL(file.address);
    files.delete(name);
  }
}

// What the program calls the type of a file that the page has.
export const typeOf = (name) => files.get(name)?.type ?? '';

// Whether the app knows what a file is. The name of any other one ends in `file`.
export const isKnown = (name) => !name.endsWith('.file');

function receive(part) {
  if (!part) return;
  const { file: name, type, place, isLast = false, isMissing = false, data } = part;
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
    file.parts.push(Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0)));
    if (isLast) {
      file.address = URL.createObjectURL(new Blob(file.parts, { type }));
      file.type = type;
      file.parts = [];
      file.resolve(file.address);
    }
  }
  send({ got: { file: name, place } });
}

function base64(bytes) {
  let letters = '';
  // A call takes only some thousands of values.
  for (let start = 0; start < bytes.length; start += 8192) letters += String.fromCharCode(...bytes.subarray(start, start + 8192));
  return btoa(letters);
}

async function give(file, target) {
  if (file.size > LARGEST) {
    send('large');
    return;
  }
  let bytes;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    send('unreadable');
    return;
  }
  for (let start = 0; start === 0 || start < bytes.length; start += PART) {
    const isLast = start + PART >= bytes.length;
    send({ part: { target, name: file.name || 'image', data: base64(bytes.subarray(start, start + PART)), isFirst: start === 0, isLast } });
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
export async function save(name, title) {
  const address = await load(name);
  if (address === null) return false;
  const link = document.createElement('a');
  link.setAttribute('href', address);
  link.setAttribute('download', title);
  link.click();
  return true;
}

export default function draw(element, value, tell) {
  send = tell;
  // A new page of the same app asks again for what it was waiting for.
  for (const [name, file] of files) if (!file.address) { file.parts = []; asked.add(name); }
  ask();
  receive(value);
  return { update: receive, remove() { if (send === tell) send = null; } };
}
