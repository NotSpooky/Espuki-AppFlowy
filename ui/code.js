// The colors of code over its text. A part with a color is a range that the browser paints (`ui/code.css`), and no element, so
// nothing changes in the text where a person writes. The page tells the program which lines a person sees, or nearly, and gets the
// colors of those (`backend/code_sheets.espuki`). A browser without such ranges shows the code in one color.
// @contract editor-messages
// @contract code-kinds

import { unitsAfter } from './letters.js';

// The page asks for the lines in groups of this size, so that it does not ask again after each one.
const GROUP = 64;

// The lines of a text that are in sight or less than a screen away, or null when none is. The lines of code do not wrap, so all of
// them have the same height.
export function linesInSight(element, count) {
  const { top, height } = element.getBoundingClientRect();
  if (height === 0) return null;
  const screen = globalThis.innerHeight;
  const lineAt = (place) => Math.min(count, Math.max(0, ((place - top) * count) / height));
  const [first, last] = [lineAt(-screen), lineAt(2 * screen)];
  return first < last ? { from: Math.floor(first / GROUP) * GROUP, until: Math.ceil(last / GROUP) * GROUP } : null;
}

const textsIn = (node) => (node.data === undefined ? [...node.childNodes].flatMap(textsIn) : [node]);

// The parts with a color of some lines, each one as its kind and its range. `lines` has the sizes and the kinds of the parts, from
// the line `from` on.
function rangesIn(element, from, lines) {
  const texts = textsIn(element);
  const whole = texts.map(({ data }) => data).join('');
  const found = [];
  let start = 0;
  // Whether there is another line, whose start is then the one of what comes next.
  const goOn = () => { start = whole.indexOf('\n', start) + 1; return start > 0; };
  for (let line = 0; line < from; line += 1) if (!goOn()) return found;
  // The text with a place, which only goes forward.
  let [now, before] = [0, 0];
  const placeOf = (place) => {
    while (now < texts.length - 1 && place > before + texts[now].data.length) { before += texts[now].data.length; now += 1; }
    return [texts[now], place - before];
  };
  for (const parts of lines) {
    let place = start;
    for (const { size, kind } of parts) {
      const end = unitsAfter(whole, size, place);
      if (kind !== 'plain') {
        const range = document.createRange();
        range.setStart(...placeOf(place));
        range.setEnd(...placeOf(end));
        found.push([kind, range]);
      }
      place = end;
    }
    if (!goOn()) return found;
  }
  return found;
}

// Paints the code of one document, or gives null in a browser that cannot.
export function painterOfCode() {
  const painted = globalThis.CSS?.highlights;
  if (!painted) return null;
  const highlights = new Map();
  return {
    // Takes the element with the text of each block, and what the program said about it.
    paint(codes) {
      for (const highlight of highlights.values()) highlight.clear();
      for (const { element, from, lines } of codes) {
        for (const [kind, range] of rangesIn(element, from, lines)) {
          if (!highlights.has(kind)) {
            highlights.set(kind, new Highlight());
            painted.set(`code-${kind}`, highlights.get(kind));
          }
          highlights.get(kind).add(range);
        }
      }
    },
    // The next document can have its own ones already.
    remove() {
      for (const [kind, highlight] of highlights) if (painted.get(`code-${kind}`) === highlight) painted.delete(`code-${kind}`);
    },
  };
}
