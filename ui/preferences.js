// What a person prefers that the styles need (`ui/app.css`), and the texts of their language: the program knows the English
// ones, and the page brings the other ones from `ui/translations` with the names of the days that the browser has.
// @contract language-words

import { dayWords } from './days.js';

// The name of a family can have spaces, but `system-ui` is no name.
export const familyOf = (font) => (/^[a-z-]+$/i.test(font) ? font : `"${font}"`);

export default function draw(element, first, send) {
  const { style } = document.documentElement;
  let language = null;

  async function bring(code) {
    let answer;
    try {
      const file = await fetch(new URL(`translations/${code}.json`, import.meta.url));
      if (!file.ok) throw new Error(`${file.status} ${file.statusText}`);
      answer = { words: { code, words: { ...await file.json(), ...dayWords(code) } } };
    } catch (error) {
      answer = { problem: `${code}.json: ${error.message}` };
    }
    // The person can have chosen another language in the meantime.
    if (code === language) send(answer);
  }

  const chosen = (name, value) => { if (value === null) style.removeProperty(name); else style.setProperty(name, value); };

  function update({ language: wanted = null, font = null, textSize, pageWidth, caretColor = null, selectionColor = null }) {
    chosen('--text-font', font === null ? null : familyOf(font));
    chosen('--caret-color', caretColor);
    chosen('--selection-color', selectionColor);
    style.setProperty('--text-size', `${textSize}px`);
    style.setProperty('--page-width', `${pageWidth}px`);
    if (wanted === language) return;
    language = wanted;
    if (language !== null) bring(language);
  }

  update(first);
  return {
    update,
    remove() {
      language = null;
      for (const name of ['--text-font', '--text-size', '--page-width', '--caret-color', '--selection-color']) style.removeProperty(name);
    },
  };
}
