// The fonts that the app got from Google. Their files are on this computer and come through the program like the images
// (`ui/media.js`), only when something uses the font. `backend/page_view.espuki` gives the list to `ui/preferences.js`.
// @contract language-words

import { bytesOfFile } from './media.js';

// The files of each font by its name, and the ones that the page has or waits for.
let known = new Map();
const wanted = new Set();

async function bring(name) {
  for (const { file, weight, isItalic = false, range = null } of known.get(name)) {
    const bytes = await bytesOfFile(file);
    // The program does not have the file any more, or the browser cannot read it: the letters of the device stay.
    if (bytes === null) continue;
    const face = new FontFace(name, bytes, { weight: String(weight), style: isItalic ? 'italic' : 'normal', ...range && { unicodeRange: range } });
    try { document.fonts.add(await face.load()); } catch { console.warn(`The browser cannot read a file of the font ${name}.`); }
  }
}

// Something of the page has the letters of a font, which can be one of the device too.
export function use(name) {
  if (name === null || wanted.has(name)) return;
  wanted.add(name);
  if (known.has(name)) bring(name);
}

// The fonts that the app has now. One that something already uses comes at once.
export function offer(fonts) {
  const before = known;
  known = new Map(fonts.map(({ name, faces = [] }) => [name, faces]));
  for (const name of known.keys()) if (wanted.has(name) && !before.has(name)) bring(name);
}
