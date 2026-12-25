// Positions in a text count characters (code points), as the program does, and not the units of UTF-16 of the DOM.

export const count = (text) => { let length = 0; for (const letter of text) length += letter ? 1 : 0; return length; };

// Where some characters end, in units of UTF-16, from a place in the same units.
export const unitsAfter = (text, characters, start = 0) => {
  let index = start;
  for (let left = characters; left > 0 && index < text.length; left -= 1) index += text.codePointAt(index) > 0xffff ? 2 : 1;
  return index;
};
