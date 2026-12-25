// The shortcuts of the whole app, wherever the caret is (`backend/page_view.espuki`). The value has the keys of each one,
// such as `Ctrl+P`, and the page sends the number of the one that a person pressed.
// @contract app-keys

// A combination of keys in the form of the settings: `Ctrl+Shift+ArrowLeft`. The key of Apple is Ctrl.
export function nameOf({ key, code, ctrlKey, metaKey, altKey, shiftKey }) {
  if (['Control', 'Meta', 'Alt', 'Shift', 'AltGraph', 'Dead', 'Process', 'Unidentified'].includes(key)) return null;
  // With Alt or in another alphabet, the letter of the key is another one than the one that is written on it.
  const isLetter = /^Key[A-Z]$/.test(code ?? '') && (altKey || !/^[a-z]$/i.test(key));
  const letter = isLetter ? code.slice(3) : key.length === 1 ? key.toUpperCase() : key;
  return [(ctrlKey || metaKey) && 'Ctrl', altKey && 'Alt', shiftKey && 'Shift', letter === ' ' ? 'Space' : letter].filter(Boolean).join('+');
}

export default function draw(element, first, send) {
  const open = new AbortController();
  let shown = first;
  document.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    const place = shown.indexOf(nameOf(event));
    if (place === -1) return;
    event.preventDefault();
    event.stopPropagation();
    send(place);
  }, { capture: true, signal: open.signal });
  return {
    update(next) { shown = next; },
    remove() { open.abort(); },
  };
}
