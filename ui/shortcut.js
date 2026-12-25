// The keys of a shortcut in the settings (`backend/settings_view.espuki`). After a press, the button waits for the new keys and
// sends their names. Escape leaves the ones that were there.
// @contract shortcut-recorder

import { combinationOf } from './keys.js';

export default function draw(element, first, send) {
  const button = document.createElement('button');
  const words = document.createTextNode('');
  let shown = first;
  let isWaiting = false;

  function show() {
    words.data = isWaiting ? shown.asking : shown.keys;
    button.setAttribute('aria-label', isWaiting ? shown.asking : `${shown.label}, ${shown.keys}`);
    // `ui/keys.js` leaves the keys to this button.
    if (isWaiting) button.setAttribute('data-records-keys', '');
    else button.removeAttribute('data-records-keys');
  }

  function wait(next) {
    isWaiting = next;
    show();
  }

  button.setAttribute('type', 'button');
  button.setAttribute('class', 'shortcut-keys');
  button.insertBefore(words, null);
  button.addEventListener('click', () => wait(true));
  button.addEventListener('blur', () => wait(false));
  button.addEventListener('keydown', (event) => {
    if (!isWaiting) return;
    const name = combinationOf(event);
    if (name === 'Tab') return;
    event.preventDefault();
    event.stopPropagation();
    if (name === null) return;
    wait(false);
    if (name !== 'Escape') send(name);
  });
  show();
  element.insertBefore(button, null);
  return {
    update(next) {
      shown = next;
      show();
    },
  };
}
