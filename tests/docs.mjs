// Checks that the documents still describe the repository: the files that they name exist, every file of the code is in
// PROJECT_STRUCTURE.md, each contract has a row there and at least two files, COVERAGE.md says how much each language has, each sign
// and icon of the app has a drawing, and the script of the page is the one of the library.
//
//   node tests/docs.mjs

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dayWords } from '../ui/days.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(root, path), 'utf8');
const problems = [];

const structure = read('PROJECT_STRUCTURE.md');
const files = ['backend', 'ui', 'tests', 'tests/tools', 'tests/proofs', 'tools', 'src-tauri/src']
  .flatMap((folder) => readdirSync(join(root, folder), { withFileTypes: true }).filter((entry) => entry.isFile()).map(({ name }) => `${folder}/${name}`));

const isNamed = (file) => [file, basename(file), file.replace('tests/', '')].some((name) => structure.includes(`\`${name}\``));
for (const file of files) if (!isNamed(file)) problems.push(`PROJECT_STRUCTURE.md does not name ${file}.`);

// The paths of COVERAGE.md are the ones of the original, except in its last column.
for (const document of ['README.md', 'PROJECT_STRUCTURE.md', 'COMMANDS.md', 'ESPUKI_NOTES.md']) {
  for (const [, path] of read(document).matchAll(/`((?:backend|ui|tests|tools|src-tauri)\/[\w./-]+)`/g)) {
    if (!existsSync(join(root, path)) && !path.startsWith('src-tauri/target')) problems.push(`${document} names ${path}, which is not there.`);
  }
}
for (const row of read('COVERAGE.md').split('\n').filter((line) => line.startsWith('| '))) {
  const [, , , state, check = ''] = row.split(' | ').length === 4 ? ['', ...row.split(' | ')] : [];
  const named = [...check.matchAll(/`([\w./-]+\.(?:espuki|mjs))`/g)].map(([, name]) => name);
  if (state === 'done' && named.length === 0) problems.push(`COVERAGE.md says that something is done without the check: ${row}`);
  for (const name of named) if (!existsSync(join(root, 'tests', name)) && !existsSync(join(root, 'tests/proofs', name))) problems.push(`COVERAGE.md names the test ${name}, which is not there.`);
}

// The table of the languages has what the files of the translations have.
const labels = read('backend/labels.espuki');
const isOfDay = new Set(Object.keys(dayWords('en-US')));
const names = [...labels.slice(labels.indexOf('core {english labels}')).matchAll(/^ {4}\$(\w+) "/gm)].map(([, name]) => name).filter((name) => !isOfDay.has(name));
if (!read('COVERAGE.md').includes(`The app has ${names.length} texts.`)) problems.push(`COVERAGE.md does not say that the app has ${names.length} texts.`);
for (const file of readdirSync(join(root, 'ui/translations'))) {
  const texts = Object.keys(JSON.parse(read(`ui/translations/${file}`)));
  for (const name of texts) if (!names.includes(name)) problems.push(`ui/translations/${file} has ${name}, which is no label.`);
  const row = `(\`${file.slice(0, -5)}\`) | ${texts.length} | ${Math.round((texts.length * 100) / names.length)} % |`;
  if (!read('COVERAGE.md').includes(row)) problems.push(`COVERAGE.md does not have the row ... ${row}`);
}

// Each sign that the app draws has a drawing, and the code only names those.
const drawn = [.../core \{drawn signs\}.*?\n\}\./s.exec(read('backend/signs.espuki'))[0].matchAll(/"([^"]+)"/g)].map(([, sign]) => sign);
const drawings = [...read('ui/signs.css').matchAll(/^\[data-sign="([^"]+)"\] \{/gm)].map(([, sign]) => sign);
for (const sign of drawn) if (!drawings.includes(sign)) problems.push(`ui/signs.css has no drawing for ${sign}.`);
for (const sign of drawings) if (!drawn.includes(sign)) problems.push(`backend/signs.espuki does not name ${sign}, which ui/signs.css draws.`);
for (const file of files.filter((name) => /^backend|editor\.js$/.test(name))) {
  for (const [, inEspuki, inScript] of read(file).matchAll(/(?:drawing of|shown as) "([^"]+)"|sign\('([^']+)'\)/g)) {
    const sign = inEspuki ?? inScript;
    // Letters and numbers, as `H1`, are texts.
    if (/[^\w ./▸▾]/.test(sign) && !drawn.includes(sign)) problems.push(`${file} shows ${sign}, which has no drawing.`);
  }
}

// Each icon that a person can choose has a drawing.
const icons = JSON.parse(`"${/"([^"]+)"/.exec(read('backend/icon_names.espuki').split('U8String {')[1])[1]}"`).split('\n').flatMap((line) => {
  const [group, ...entries] = line.split('|');
  return entries.map((entry) => `${group}/${entry.split(' ')[0]}`);
});
const symbols = [...read('ui/icons.svg').matchAll(/<symbol id="([^"]+)"/g)].map(([, id]) => id);
if (icons.join() !== symbols.join()) problems.push('ui/icons.svg does not have the icons of backend/icon_names.espuki. Run tools/icons.mjs.');

// The window opens the page from the files of `ui`, so the script of the library is there too.
const [, script] = /U8String \{\n {2}"(.*)"\n\}\./s.exec(read('.espuki/libraries/html/client.espuki'));
const escapes = { n: '\n', t: '\t', r: '\r' };
if (script.replace(/\\(.)/gs, (_, letter) => escapes[letter] ?? letter) !== read('ui/client.js')) problems.push('ui/client.js is not the `client script` of the library in libraries.espuki.');

// The styles have the drawings of the signs in them, and the window only shows what its policy allows.
const policy = JSON.parse(read('src-tauri/tauri.conf.json')).app.security.csp;
if (/url\("data:/.test(read('ui/signs.css')) && !/img-src[^;]* data:/.test(policy)) problems.push('The policy in src-tauri/tauri.conf.json does not let the window show the drawings of ui/signs.css.');

// The contracts of the script of the library are with its own files.
const tagged = new Map();
for (const file of files.filter((name) => name !== 'ui/client.js')) for (const [, name] of read(file).matchAll(/@contract ([\w-]+)/g)) tagged.set(name, new Set(tagged.get(name)).add(file));
for (const [name, places] of tagged) {
  if (!structure.includes(`| \`${name}\``)) problems.push(`The contract ${name} has no row in PROJECT_STRUCTURE.md.`);
  if (places.size < 2) problems.push(`Only ${[...places]} has the contract ${name}.`);
}

for (const problem of problems) console.log(problem);
process.exit(problems.length === 0 ? 0 : 1);
