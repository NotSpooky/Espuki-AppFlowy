// Takes the icon set of the original, which is the free set "Core Solid" of Streamline (https://www.streamlinehq.com), with the
// license CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/):
//
//   node tools/icons.mjs <frontend/appflowy_flutter/assets/icons/icons.json of AppFlowy>
//
// It writes the drawings in `ui/icons.svg`, one `symbol` for each icon, and the names with the words that find them in
// `backend/icon_names.espuki`. The coordinates have fewer decimals than in the original, and the drawings have no color.

import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const [file] = process.argv.slice(2);
assert(file, 'Write the path of the file `icons.json` of the original.');

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));

const CREDIT = 'Icons of the free set "Core Solid" of Streamline (https://www.streamlinehq.com), with the license CC BY 4.0\n'
  + '(https://creativecommons.org/licenses/by/4.0/). `tools/icons.mjs` made this file: the coordinates have fewer decimals\n'
  + 'and the drawings have no color.';

// The attributes of an element of the set, which only has simple ones.
const attributesOf = (text) => new Map([...text.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, name, value]) => [name, value]));

// A path with two decimals, or with three when its parts start where others end, because there the differences add up.
function rounded(path) {
  const decimals = /[a-z]/.test(path.replaceAll('z', '')) ? 3 : 2;
  assert(/^[MmLlHhVvCcSsQqTtAaZz\d\s.,e-]+$/.test(path), `This path has something else: ${path.slice(0, 80)}`);
  // A flag of an arc can stand right before the next number, so a path with arcs stays as it is.
  if (/a/i.test(path)) return path;
  return path.replaceAll(/-?\d*\.?\d+(?:e-?\d+)?/g, (number) => String(Number(Number(number).toFixed(decimals))));
}

function symbol(group, { name, content }) {
  const [, box] = /viewBox="([\d ]+)"/.exec(content);
  // The part that cuts everything at the edge of the drawing does nothing here, since a `symbol` does the same.
  const drawing = content.replace(/<defs>.*?<\/defs>/s, '');
  const paths = [...drawing.matchAll(/<(\w+)([^>]*?)\/?>/g)].filter(([, tag]) => !['svg', 'g'].includes(tag)).map(([, tag, text]) => {
    assert.equal(tag, 'path', `The icon ${name} has an element \`${tag}\`.`);
    const given = attributesOf(text);
    const has = (attribute) => (given.has(attribute) ? ` ${attribute}="${given.get(attribute)}"` : '');
    const isLine = given.has('stroke');
    assert.equal(given.get(isLine ? 'stroke' : 'fill'), 'black', `The icon ${name} has another color.`);
    const look = isLine ? ` fill="none" stroke="currentColor"${['stroke-width', 'stroke-linecap', 'stroke-linejoin'].map(has).join('')}` : `${has('fill-rule')}`;
    return `<path${look} d="${rounded(given.get('d'))}"/>`;
  });
  return `<symbol id="${group}/${name}" viewBox="${box}">${paths.join('')}</symbol>`;
}

const groups = Object.entries(JSON.parse(await readFile(file, 'utf8')));
const symbols = groups.flatMap(([group, icons]) => icons.map((icon) => symbol(group, icon)));
await writeFile(at('ui/icons.svg'), `<!--\n${CREDIT}\n-->\n<svg xmlns="http://www.w3.org/2000/svg">\n${symbols.join('\n')}\n</svg>\n`);

// The words of a name find it already. A word of a sign, such as `+`, finds nothing useful.
const wordsOf = ({ name, keywords }) => {
  const own = new Set(name.toLowerCase().split('-'));
  return [...new Set(keywords.map((word) => word.toLowerCase()))].filter((word) => /^[a-z0-9]{2,}$/.test(word) && !own.has(word));
};
const lines = groups.map(([group, icons]) => {
  for (const { name } of [{ name: group }, ...icons]) assert(/^[\w-]+$/.test(name), `The name ${name} has other signs.`);
  return `${group}|${icons.map((icon) => [icon.name, ...wordsOf(icon)].join(' ')).join('|')}`;
});
await writeFile(at('backend/icon_names.espuki'), `# The names of the icons and the words that find them. \`tools/icons.mjs\` made this file from the free set "Core Solid" of
# Streamline (https://www.streamlinehq.com), with the license CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/).

# A line for each group: its name, and its icons with their words.
core {icon lines} U8String {
  "${lines.join('\\n')}"
}.
`);
console.log(`${symbols.length} icons in ${groups.length} groups.`);
