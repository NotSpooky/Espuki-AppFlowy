// Takes the texts of the app in other languages from the translations of the original. A text of `backend/labels.espuki` gets a
// translation when the original has the same words in English, no matter their capitals or the signs at their end:
//
//   node tools/translations.mjs <frontend/resources/translations of AppFlowy>
//
// It writes `ui/translations/<code>.json`, with the names of our labels, and prints the table for `COVERAGE.md`. It leaves out
// `vi` and `ga-IE`, which have less than ten of these texts.

import assert from 'node:assert/strict';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dayWords } from '../ui/days.js';

const [folder] = process.argv.slice(2);
assert(folder, 'Write the folder with the translations of the original.');

const root = fileURLToPath(new URL('..', import.meta.url));
const target = join(root, 'ui', 'translations');

// The texts of a file by their path: `grid.menuName`.
function leaves(object, path = [], found = new Map()) {
  for (const [name, value] of Object.entries(object)) {
    if (typeof value === 'string') found.set([...path, name].join('.'), value);
    else if (value !== null && typeof value === 'object') leaves(value, [...path, name], found);
  }
  return found;
}

// The names of the days come from the browser (`ui/days.js`).
const FROM_BROWSER = new Set(Object.keys(dayWords('en-US')));
// The original has these words with another meaning: `No` is only an answer there, and here it is the group without a value.
const OTHER_MEANING = new Set(['noValue']);

const plain = (text) => text.trim().replace(/[\s.…:]+$/, '').toLowerCase();

const source = await readFile(join(root, 'backend', 'labels.espuki'), 'utf8');
const english = source.slice(source.indexOf('core {english labels} Labels {'));
const labels = [...english.matchAll(/^ {4}\$(\w+) ("(?:[^"\\]|\\.)*")/gm)].map(([, name, text]) => [name, JSON.parse(text)]).filter(([name]) => !FROM_BROWSER.has(name));

const codes = (await readdir(folder)).filter((name) => name.endsWith('.json')).map((name) => name.slice(0, -5)).filter((code) => !['en-US', 'vi', 'ga-IE'].includes(code)).sort();
const read = async (code) => leaves(JSON.parse(await readFile(join(folder, `${code}.json`), 'utf8')));
const original = await read('en-US');
const languages = new Map(await Promise.all(codes.map(async (code) => [code, await read(code)])));

const paths = new Map();
for (const [path, text] of original) paths.set(plain(text), [...paths.get(plain(text)) ?? [], path]);
// Of several texts with the same words, the one that most languages have.
const spread = (path) => [...languages.values()].filter((texts) => texts.has(path)).length;
const chosen = new Map(labels.map(([name, text]) => [name, ((!OTHER_MEANING.has(name) && paths.get(plain(text))) || []).sort((one, other) => spread(other) - spread(one))[0]]));

// The end of our text and its first letter, large or small, are the ones of the translation too.
function adapted(ours, theirs) {
  const text = theirs.trim().replace(/[\s.…:]+$/, '');
  return text + /[\s.…:]*$/.exec(ours)[0];
}

await mkdir(target, { recursive: true });
console.log('| Language | Texts | Part of ours |\n| --- | --- | --- |');
for (const [code, texts] of languages) {
  const words = Object.fromEntries(labels.flatMap(([name, text]) => {
    const theirs = texts.get(chosen.get(name));
    // A text that is still in English says nothing about the language, and one with a place for a value has no place here.
    return theirs === undefined || plain(theirs) === '' || /[{}]/.test(theirs) || (plain(theirs) === plain(text) && !code.startsWith('en')) ? [] : [[name, adapted(text, theirs)]];
  }));
  await writeFile(join(target, `${code}.json`), `${JSON.stringify(words, null, 2)}\n`);
  console.log(`| \`${code}\` | ${Object.keys(words).length} | ${Math.round((Object.keys(words).length * 100) / labels.length)} % |`);
}
