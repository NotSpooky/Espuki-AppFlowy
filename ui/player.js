// The player of the browser for a video or a sound of the person, in a cell (`PlayerWidget` in `backend/cell_view.espuki`) and in
// a document (`ui/editor.js`). It plays nothing until the person starts it.
// @contract player-widget

import { LARGE, load, typeOf } from './media.js';

// Puts the player in its place, or says why there is none. A file of another type leaves the place empty. A large one waits for a
// press, because the page needs all of its bytes.
export async function showPlayer(place, { file, name, size, start, loading, missing, refused }) {
  if (size > LARGE) {
    await new Promise((resolve) => {
      const button = document.createElement('button');
      button.setAttribute('type', 'button');
      button.setAttribute('aria-label', `${start}: ${name}`);
      button.insertBefore(document.createTextNode(start), null);
      button.addEventListener('click', resolve);
      place.replaceChildren();
      place.insertBefore(button, null);
    });
  }
  const say = (words) => {
    const line = document.createElement('p');
    line.setAttribute('class', 'quiet');
    line.insertBefore(document.createTextNode(words), null);
    place.replaceChildren();
    place.insertBefore(line, null);
  };
  say(loading);
  const address = await load(file, (percent) => say(`${loading} ${percent} %`));
  if (address === null) { say(missing); return; }
  const put = (kind) => {
    const player = document.createElement(kind);
    player.setAttribute('controls', '');
    player.setAttribute('playsinline', '');
    player.setAttribute('preload', 'metadata');
    player.setAttribute('aria-label', name);
    player.addEventListener('error', () => say(refused));
    // A file for videos can have only a sound, which needs no picture.
    if (kind === 'video') player.addEventListener('loadedmetadata', () => { if (player.videoWidth === 0) put('audio'); });
    player.setAttribute('src', address);
    place.replaceChildren();
    place.insertBefore(player, null);
  };
  const [kind] = typeOf(file).split('/');
  if (kind === 'video' || kind === 'audio') put(kind);
  else place.replaceChildren();
}

export default function draw(element, first) {
  let shown = null;
  function update(value) {
    if (value.file === shown) return;
    shown = value.file;
    showPlayer(element, value);
  }
  update(first);
  return { update, remove: () => element.replaceChildren() };
}
