// The shortcuts of the whole app, wherever the caret is (`backend/page_view.espuki`). The value has the keys of each one,
// such as `Ctrl+P`, and the page sends the number of the one that a person pressed.
// It also keeps the item that the arrows chose in a menu in sight, since the focus stays where the person writes, and has the keys
// of the calendar where a person picks days (`backend/day_picker_view.espuki`).
// @contract app-keys

// A combination of keys in the form of the settings: `Ctrl+Shift+ArrowLeft`. The key of Apple is Ctrl.
export function combinationOf(event) {
  const { key, code, ctrlKey, metaKey, altKey, shiftKey } = event;
  // With AltGr a person writes a letter, and some systems say that it is Ctrl and Alt.
  if (event.getModifierState?.('AltGraph')) return null;
  if (['Control', 'Meta', 'Alt', 'Shift', 'AltGraph', 'Dead', 'Process', 'Unidentified'].includes(key)) return null;
  // With Alt or in another alphabet, the letter of the key is another one than the one that is written on it.
  const isLetter = /^Key[A-Z]$/.test(code ?? '') && (altKey || !/^[a-z]$/i.test(key));
  const letter = isLetter ? code.slice(3) : key.length === 1 ? key.toUpperCase() : key;
  return [(ctrlKey || metaKey) && 'Ctrl', altKey && 'Alt', shiftKey && 'Shift', letter === ' ' ? 'Space' : letter].filter(Boolean).join('+');
}

const DAY_STEPS = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
const MONTH_STEPS = { PageUp: '.month-before', PageDown: '.month-after' };

// The keys of the calendar where a person picks days. The arrows go from day to day, and to the month before or after from the
// first and the last days.
function openDays(signal) {
  // The day that gets the focus when the page has its month.
  let awaited = null;
  const dayButton = (number) => document.querySelector(`.picker-day[data-day="${number}"]`);
  document.addEventListener('focusin', ({ target }) => {
    if (!target.matches?.('.picker-days')) return;
    // A calendar that has just opened waits for no month.
    awaited = null;
    target.querySelector('[tabindex="0"]')?.focus();
  }, { signal });
  document.addEventListener('keydown', (event) => {
    const day = event.target?.closest?.('.picker-day');
    if (!day || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const turn = (where) => day.closest('.picker').querySelector(where).click();
    if (event.key in MONTH_STEPS) turn(MONTH_STEPS[event.key]);
    else if (event.key in DAY_STEPS) {
      const isMirrored = ['ArrowLeft', 'ArrowRight'].includes(event.key) && getComputedStyle(day).direction === 'rtl';
      const step = DAY_STEPS[event.key] * (isMirrored ? -1 : 1);
      const next = Number(day.getAttribute('data-day')) + step;
      if (dayButton(next)) dayButton(next).focus();
      else {
        awaited = next;
        turn(step < 0 ? '.month-before' : '.month-after');
      }
    } else return;
    event.preventDefault();
    event.stopPropagation();
  }, { capture: true, signal });
  return () => {
    if (awaited === null || !dayButton(awaited)) return;
    dayButton(awaited).focus();
    awaited = null;
  };
}

export default function draw(element, first, send) {
  const open = new AbortController();
  let shown = first;
  document.addEventListener('keydown', (event) => {
    if (event.isComposing || event.target?.closest?.('[data-records-keys]')) return;
    const place = shown.indexOf(combinationOf(event));
    if (place === -1) return;
    event.preventDefault();
    event.stopPropagation();
    send(place);
  }, { capture: true, signal: open.signal });
  const focusDay = openDays(open.signal);
  const choices = globalThis.MutationObserver ? new MutationObserver((changes) => {
    for (const { target } of changes) if (target.matches('.panel .chosen, .found.chosen')) target.scrollIntoView({ block: 'nearest' });
    focusDay();
  }) : null;
  choices?.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class', 'data-day'] });
  return {
    update(next) { shown = next; },
    remove() { open.abort(); choices?.disconnect(); },
  };
}
