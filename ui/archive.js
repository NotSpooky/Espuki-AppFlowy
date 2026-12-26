// Unpacks a ZIP file of the person in the page, such as the ones that Notion exports. The program only gets texts and images
// with their paths, which it uses as names, so a file of a stranger cannot write anywhere. One that has more than it says is
// left out before it fills the memory, and an import that is too large as a whole stops.

import { LARGEST as LARGEST_FILE } from './media.js';

const MiB = 1024 * 1024;
// What one import can have, together with the ZIP files inside it: files, bytes after unpacking them, and letters in its texts,
// which are as many as the program takes (`archives.espuki`).
const MOST = { files: 20_000, bytes: 4096 * MiB, letters: 100_000_000 };
// The largest size of a text, and of a ZIP file inside this one, which is how Notion splits what is large.
const LARGEST_TEXT = 20 * MiB;
const LARGEST_INSIDE = 1024 * MiB;
const MOST_FOLDERS = 60;
// What is unpacked goes to the browser in pieces of this size, which can put them on the disk.
const PIECE = 8 * MiB;

// The import stops with this error, and with any other one it only leaves a file out.
export const TOO_LARGE = new Error('The ZIP file has more than the app can import.');

function spend(budget, what, amount) {
  if (amount > budget[what]) throw TOO_LARGE;
  budget[what] -= amount;
}

const [END, ENTRY, LOCAL] = [0x06054b50, 0x02014b50, 0x04034b50];

const TABLE = Uint32Array.from({ length: 256 }, (_, byte) => {
  let left = byte;
  for (let bit = 0; bit < 8; bit += 1) left = left & 1 ? (left >>> 1) ^ 0xedb88320 : left >>> 1;
  return left;
});

const view = async (blob, start, length) => new DataView(await blob.slice(start, start + length).arrayBuffer());

// The files of a ZIP file, by the list at its end.
async function listOf(blob, budget) {
  const tail = await view(blob, Math.max(0, blob.size - 65_557), 65_557);
  let end = tail.byteLength - 22;
  while (end >= 0 && tail.getUint32(end, true) !== END) end -= 1;
  if (end < 0) throw new Error('This is no ZIP file.');
  const [count, size, start] = [tail.getUint16(end + 10, true), tail.getUint32(end + 12, true), tail.getUint32(end + 16, true)];
  // A file of more than 4 GiB has another list, which nothing here reads.
  if (start + size > blob.size) throw new Error('The list of the ZIP file is damaged.');
  spend(budget, 'files', count);
  const list = await view(blob, start, size);
  const entries = [];
  for (let at = 0; at + 46 <= list.byteLength && entries.length < count;) {
    if (list.getUint32(at, true) !== ENTRY) throw new Error('The list of the ZIP file is damaged.');
    const [nameSize, extraSize, noteSize] = [28, 30, 32].map((place) => list.getUint16(at + place, true));
    entries.push({
      path: new TextDecoder().decode(new Uint8Array(list.buffer, at + 46, Math.min(nameSize, list.byteLength - at - 46))),
      isSecret: (list.getUint16(at + 8, true) & 1) === 1,
      method: list.getUint16(at + 10, true),
      code: list.getUint32(at + 16, true),
      packed: list.getUint32(at + 20, true),
      size: list.getUint32(at + 24, true),
      start: list.getUint32(at + 42, true),
    });
    at += 46 + nameSize + extraSize + noteSize;
  }
  return entries;
}

// The bytes of a file, or an error when they are not the ones that the list says.
async function unpack(blob, { isSecret, method, code, packed, size, start }, limit, budget) {
  if (isSecret || ![0, 8].includes(method) || size > limit) throw new Error('The app cannot unpack this file.');
  const head = await view(blob, start, 30);
  if (head.byteLength < 30 || head.getUint32(0, true) !== LOCAL) throw new Error('The file is damaged.');
  const from = start + 30 + head.getUint16(26, true) + head.getUint16(28, true);
  const data = blob.slice(from, from + packed).stream();
  const pieces = [];
  let parts = [];
  let [length, waiting, left] = [0, 0, 0xffffffff];
  const reader = (method === 0 ? data : data.pipeThrough(new DecompressionStream('deflate-raw'))).getReader();
  try {
    for (let { done, value } = await reader.read(); !done; { done, value } = await reader.read()) {
      length += value.length;
      if (length > size) throw new Error('The file is larger than it says.');
      spend(budget, 'bytes', value.length);
      for (const byte of value) left = (left >>> 8) ^ TABLE[(left ^ byte) & 255];
      parts.push(value);
      waiting += value.length;
      if (waiting < PIECE) continue;
      pieces.push(new Blob(parts));
      [parts, waiting] = [[], 0];
    }
  } finally {
    // Nothing unpacks the rest of a file that is left out. This fails when the file itself was the problem.
    reader.cancel().catch(() => {});
  }
  if (length !== size || ((left ^ 0xffffffff) >>> 0) !== code) throw new Error('The file is damaged.');
  return new Blob([...pieces, ...parts]);
}

const nameOf = (path) => path.split('/').at(-1);
const isText = (path) => /\.(md|markdown|csv)$/i.test(path);
// What a system adds to a ZIP file, folders, and the page of Notion with the list of the others.
const isOther = (path) => path.endsWith('/') || path.split('/').some((part) => part === '__MACOSX' || (part.startsWith('.') && part !== '..')) || nameOf(path) === 'index.html';

function plain(text) {
  return text.replace(/(?:%[0-9a-f]{2})+/gi, (part) => { try { return decodeURIComponent(part); } catch { return part; } });
}

// Gives each text of a ZIP file to `giveText`, and then each file that some of them name to `giveFile`. The answer has the
// paths of what it left out.
export async function readArchive(file, giveText, giveFile, most = MOST) {
  const budget = { ...most };
  const files = [];
  const leftOut = [];
  async function trying(path, act) {
    try {
      await act();
    } catch (problem) {
      if (problem === TOO_LARGE) throw problem;
      leftOut.push(path);
    }
  }
  async function look(blob, isInside) {
    for (const entry of await listOf(blob, budget)) {
      const path = entry.path.replaceAll('\\', '/').replace(/^(?:\.\/)+/, '');
      const parts = path.split('/');
      if (isOther(path)) continue;
      if (parts.length > MOST_FOLDERS || parts.some((part) => ['', '..'].includes(part))) leftOut.push(path);
      else if (/\.zip$/i.test(path) && parts.length === 1 && !isInside) {
        await trying(path, async () => look(await unpack(blob, entry, LARGEST_INSIDE, budget), true));
      } else files.push({ path, entry, blob });
    }
  }
  await look(file, false);
  let words = '';
  for (const { path, entry, blob } of files.filter((each) => isText(each.path))) {
    await trying(path, async () => {
      const text = (await (await unpack(blob, entry, LARGEST_TEXT, budget)).text()).toWellFormed();
      spend(budget, 'letters', text.length);
      words += plain(text);
      giveText(path.replace(/\.markdown$/i, '.md'), text);
    });
  }
  for (const { path, entry, blob } of files.filter((each) => !isText(each.path) && words.includes(nameOf(each.path)))) {
    await trying(path, async () => giveFile(path, new File([await unpack(blob, entry, LARGEST_FILE, budget)], nameOf(path))));
  }
  return leftOut;
}
