// A button that reads both files of a color theme as texts (`ThemePicker` in `backend/color_themes.espuki`, which takes the
// colors from them). A file can come from anybody, so a large one stays unread.
// @contract theme-files

import { make, putFileButton } from './elements.js';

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
  const button = make('button', { type: 'button', class: 'wide main' }, [pick]);
  putFileButton(element, button, { name: pick, accept: '.json', multiple: '' }, async (files, field) => {
    const [text] = button.childNodes;
    text.data = busy;
    send(await read(files, largest));
    // The same files again are another change, after a person corrected them.
    field.value = '';
    text.data = pick;
  });
  return { remove: () => element.replaceChildren() };
}
