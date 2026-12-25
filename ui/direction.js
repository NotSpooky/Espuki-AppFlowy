// The side where a line starts: the left one, or the right one in a language that people write from right to left.

// 1 when a line goes to the right, and -1 when it goes to the left.
export const wayOf = (element) => (element.closest('[dir="rtl"]') ? -1 : 1);

// How far a place is from the start of a box, along the line.
export const fromStart = ({ left, width }, place, way) => (way === 1 ? place - left : left + width - place);
