// A color that a person makes: the picker of the browser, and beside it how much of the page shows through the color
// (`ColorWidget` in `backend/menu_parts.espuki`). It sends `#a34afd`, or `#a34afd80` for one that shows the page.
// @contract color-widget

import { make, makeSign } from './elements.js';

// Below this, nobody could read a text in the color.
const LEAST = 10;

export default function draw(element, first, send) {
  const picker = make('input', { type: 'color' });
  const swatch = make('label', { class: 'swatch own-color' }, [makeSign('+'), picker]);
  const name = document.createTextNode('');
  const slider = make('input', { type: 'range', min: LEAST, max: 100, step: 5 });
  const percent = document.createTextNode('');
  const share = make('label', { class: 'opacity' }, [make('span', {}, [name]), slider, make('output', {}, [percent])]);

  const show = () => { percent.data = `${slider.value} %`; };
  // The slider changes the color that is there. Without one, it waits for the color.
  let hasColor = false;
  const tell = () => {
    const alpha = Math.round(Number(slider.value) * 2.55).toString(16).padStart(2, '0');
    send(picker.value + (alpha === 'ff' ? '' : alpha));
  };

  function update(value) {
    const { color = null, name: title, label, opacity } = value;
    hasColor = color !== null;
    swatch.setAttribute('title', title);
    if (color === null) swatch.style.removeProperty('background');
    else swatch.style.setProperty('background', color);
    picker.setAttribute('aria-label', label);
    picker.value = color?.slice(0, 7) ?? '#a34afd';
    slider.setAttribute('aria-label', `${label}: ${opacity}`);
    slider.value = String(Math.max(LEAST, Math.round(Number.parseInt(color?.slice(7) || 'ff', 16) / 2.55)));
    name.data = opacity;
    show();
  }

  element.setAttribute('class', 'own-color-row');
  picker.addEventListener('change', tell);
  slider.addEventListener('input', show);
  slider.addEventListener('change', () => { if (hasColor) tell(); });
  element.insertBefore(swatch, null);
  element.insertBefore(share, null);
  update(first);
  return { update };
}
