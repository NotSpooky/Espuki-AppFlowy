// Unpacks a ZIP file of the person in the page, such as the ones that Notion exports. The program only gets texts and images
// with their paths, which it uses as names, so a file of a stranger cannot write anywhere. Each file has a limit, and one that
// says less than it has is left out before it fills the memory.

const MiB = 1024 * 1024;
// The most files in a ZIP file, the largest size of one of them, and of a ZIP file inside this one, which is how Notion splits
// what is large.
const MOST_FILES = 20_000;
const LARGEST = 20 * MiB;
const LARGEST_INSIDE = 1024 * MiB;
const MOST_FOLDERS = 60;

const [END, ENTRY, LOCAL] = [0x06054b50, 0x02014b50, 0x04034b50];

const TABLE = Uint32Array.from({ length: 256 }, (_, byte) => {
  let left = byte;
  for (let bit = 0; bit < 8; bit += 1) left = left & 1 ? (left >>> 1) ^ 0xedb88320 : left >>> 1;
  return left;
});

const view = async (blob, start, length) => new DataView(await blob.slice(start, start + length).arrayBuffer());

// The files of a ZIP file, by the list at its end.
async function listOf(blob) {
  const tail = await view(blob, Math.max(0, blob.size - 65_557), 65_557);
  let end = tail.byteLength - 22;
  while (end >= 0 && tail.getUint32(end, true) !== END) end -= 1;
  if (end < 0) throw new Error('This is no ZIP file.');
  const [count, size, start] = [tail.getUint16(end + 10, true), tail.getUint32(end + 12, true), tail.getUint32(end + 16, true)];
  // A file of more than 4 GiB has another list, which nothing here reads.
  if (count > MOST_FILES || start + size > blob.size) throw new Error('The ZIP file has too many files, or is too large.');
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
async function unpack(blob, { isSecret, method, code, packed, size, start }, limit) {
  if (isSecret || ![0, 8].includes(method) || size > limit) throw new Error('The app cannot unpack this file.');
  const head = await view(blob, start, 30);
  if (head.byteLength < 30 || head.getUint32(0, true) !== LOCAL) throw new Error('The file is damaged.');
  const from = start + 30 + head.getUint16(26, true) + head.getUint16(28, true);
  const data = blob.slice(from, from + packed).stream();
  const parts = [];
  let [length, left] = [0, 0xffffffff];
  for await (const part of method === 0 ? data : data.pipeThrough(new DecompressionStream('deflate-raw'))) {
    length += part.length;
    if (length > size) throw new Error('The file is larger than it says.');
    for (const byte of part) left = (left >>> 8) ^ TABLE[(left ^ byte) & 255];
    parts.push(part);
  }
  if (length !== size || ((left ^ 0xffffffff) >>> 0) !== code) throw new Error('The file is damaged.');
  return new Blob(parts);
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
export async function readArchive(file, giveText, giveFile) {
  const files = [];
  const leftOut = [];
  async function look(blob, isInside) {
    for (const entry of await listOf(blob)) {
      const path = entry.path.replaceAll('\\', '/').replace(/^(?:\.\/)+/, '');
      const parts = path.split('/');
      if (isOther(path)) continue;
      if (parts.length > MOST_FOLDERS || parts.some((part) => ['', '..'].includes(part))) leftOut.push(path);
      else if (/\.zip$/i.test(path) && parts.length === 1 && !isInside) {
        try { await look(await unpack(blob, entry, LARGEST_INSIDE), true); } catch { leftOut.push(path); }
      } else files.push({ path, entry, blob });
    }
  }
  await look(file, false);
  let words = '';
  for (const { path, entry, blob } of files.filter((each) => isText(each.path))) {
    try {
      const text = (await (await unpack(blob, entry, LARGEST)).text()).toWellFormed();
      words += plain(text);
      await giveText(path.replace(/\.markdown$/i, '.md'), text);
    } catch {
      leftOut.push(path);
    }
  }
  for (const { path, entry, blob } of files.filter((each) => !isText(each.path) && words.includes(nameOf(each.path)))) {
    try {
      await giveFile(path, new File([await unpack(blob, entry, LARGEST)], nameOf(path)));
    } catch {
      leftOut.push(path);
    }
  }
  return leftOut;
}
