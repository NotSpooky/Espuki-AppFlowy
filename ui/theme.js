// A button that reads both files of a color theme as texts (`ThemePicker` in `backend/color_themes.espuki`, which takes the
// colors from them). A file can come from anybody, so a large one stays unread.
// @contract theme-files

async function read(files, largest) {
  // The program says that a theme has two files.
  if (files.length > 2) return { files: [] };
  const large = files.find((file) => file.size > largest);
  if (large) return { large: large.name.toWellFormed() };
  const texts = [];
  for (const file of files) {
    const name = file.name.toWellFormed();
    try {
      texts.push({ name, text: (await file.text()).toWellFormed() });
    } catch {
      return { unreadable: name };
    }
  }
  return { files: texts };
}

export default function draw(element, { pick, busy, largest }, send) {
  const field = document.createElement('input');
  for (const [name, value] of Object.entries({ type: 'file', accept: '.json', multiple: '', class: 'hidden', 'aria-label': pick })) field.setAttribute(name, value);
  const button = document.createElement('button');
  const text = document.createTextNode(pick);
  button.setAttribute('type', 'button');
  button.setAttribute('class', 'wide main');
  button.insertBefore(text, null);
  button.addEventListener('click', () => field.click());
  field.addEventListener('change', async () => {
    const files = [...field.files];
    if (files.length === 0) return;
    text.data = busy;
    send(await read(files, largest));
    // The same files again are another change, after a person corrected them.
    field.value = '';
    text.data = pick;
  });
  element.insertBefore(button, null);
  element.insertBefore(field, null);
  return { remove: () => element.replaceChildren() };
}
