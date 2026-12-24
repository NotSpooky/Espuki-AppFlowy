// A button that copies a text, such as an address (`CopyWidget` in `backend/editor_view.espuki`).
// @contract copy-widget

export default function draw(element, { text, name, done }) {
  let copied = text;
  const button = document.createElement('button');
  button.setAttribute('type', 'button');
  button.setAttribute('class', 'wide');
  button.setAttribute('data-keeps-caret', 'true');
  button.insertBefore(document.createTextNode(name), null);
  button.addEventListener('click', async () => {
    await globalThis.navigator.clipboard.writeText(copied);
    button.childNodes[0].data = done;
  });
  element.insertBefore(button, null);
  return { update(next) { copied = next.text; }, remove() { element.replaceChildren(); } };
}
