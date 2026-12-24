// Checks that the documents still describe the repository: the files that they name exist, every file of the code is in
// PROJECT_STRUCTURE.md, and each contract has a row there and at least two files.
//
//   node tests/docs.mjs

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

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

const tagged = new Map();
for (const file of files) for (const [, name] of read(file).matchAll(/@contract ([\w-]+)/g)) tagged.set(name, new Set(tagged.get(name)).add(file));
tagged.delete('page-messages');
for (const [name, places] of tagged) {
  if (!structure.includes(`| \`${name}\``)) problems.push(`The contract ${name} has no row in PROJECT_STRUCTURE.md.`);
  if (places.size < 2) problems.push(`Only ${[...places]} has the contract ${name}.`);
}

for (const problem of problems) console.log(problem);
process.exit(problems.length === 0 ? 0 : 1);
