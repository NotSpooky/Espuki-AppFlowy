// Changes a file of the app as somebody who knows its form (`backend/kept.espuki`): the codes of the lines are right again.
// @contract kept-files

import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const codeOf = (content, before) => createHash('sha256').update(before + content).digest('hex').slice(0, 16);

// Gives the values of the lines to `change`, which changes them in their place.
export async function changeKeptFile(file, change) {
  const lines = (await readFile(file, 'utf8')).split('\n').slice(0, -1);
  const values = lines.map((line, place) => JSON.parse(place === 0 ? line : line.slice(17)));
  change(values);
  // The first line has no code, and the one of the second line comes from its text.
  const [heading, ...contents] = values.map((value) => JSON.stringify(value));
  let code = heading;
  await writeFile(file, [heading, ...contents.map((content) => { code = codeOf(content, code); return `${code} ${content}`; }), ''].join('\n'));
}
