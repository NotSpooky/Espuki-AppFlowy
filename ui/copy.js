// A button that copies a text, such as an address (`CopyWidget` in `backend/menu_parts.espuki`).
// @contract copy-widget

export default function draw(element, { text, name, done }) {
  let copied = text;
  const button = document.createElement('button');
  button.setAttribute('type', 'button');
  button.setAttribute('class', 'wide');
  button.setAttribute('data-keeps-caret', 'true');
  const icon = document.createElement('span');
  icon.setAttribute('class', 'action-icon');
  const sign = document.createElement('span');
  for (const [key, value] of [['class', 'sign'], ['data-sign', '🔗'], ['aria-hidden', 'true']]) sign.setAttribute(key, value);
  icon.insertBefore(sign, null);
  const said = document.createTextNode(name);
  button.insertBefore(icon, null);
  button.insertBefore(said, null);
  button.addEventListener('click', async () => {
    await globalThis.navigator.clipboard.writeText(copied);
    said.data = done;
  });
  element.insertBefore(button, null);
  return { update(next) { copied = next.text; }, remove() { element.replaceChildren(); } };
}
