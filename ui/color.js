// A color that a person makes: the picker of the browser, and beside it how much of the page shows through the color
// (`ColorWidget` in `backend/menu_parts.espuki`). It sends `#a34afd`, or `#a34afd80` for one that shows the page.
// @contract color-widget

// Below this, nobody could read a text in the color.
const LEAST = 10;

export default function draw(element, first, send) {
  const swatch = document.createElement('label');
  const sign = document.createElement('span');
  const picker = document.createElement('input');
  const share = document.createElement('label');
  const name = document.createTextNode('');
  const slider = document.createElement('input');
  const percent = document.createTextNode('');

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
  swatch.setAttribute('class', 'swatch own-color');
  sign.setAttribute('class', 'sign');
  sign.setAttribute('data-sign', '+');
  sign.setAttribute('aria-hidden', 'true');
  picker.setAttribute('type', 'color');
  share.setAttribute('class', 'opacity');
  for (const [key, value] of Object.entries({ type: 'range', min: LEAST, max: 100, step: 5 })) slider.setAttribute(key, String(value));
  picker.addEventListener('change', tell);
  slider.addEventListener('input', show);
  slider.addEventListener('change', () => { if (hasColor) tell(); });
  swatch.insertBefore(sign, null);
  swatch.insertBefore(picker, null);
  for (const [tag, text] of [['span', name], [null, slider], ['output', percent]]) {
    const node = tag === null ? text : document.createElement(tag);
    if (tag !== null) node.insertBefore(text, null);
    share.insertBefore(node, null);
  }
  element.insertBefore(swatch, null);
  element.insertBefore(share, null);
  update(first);
  return { update };
}
