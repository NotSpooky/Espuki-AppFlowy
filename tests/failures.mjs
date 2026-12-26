// What the report of a failure shows when the program has a secret of the person:
//
//   node tests/failures.mjs <program built from tools/failing_with_key.espuki> [part of a name]

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { text } from 'node:stream/consumers';
import { newFolder, run, runTests } from './tools/app.mjs';

const program = process.argv[2];
assert(program, 'Write the path of the program.');

const KEY = 'aRealLookingKey_of-the-tests-12345';

// Runs the program until it fails, and gives its report.
async function failure(folder, variables = {}) {
  const child = run(program, { env: { ...process.env, ESPUKI_APPFLOWY_FOLDER: folder, ...variables }, stdio: ['ignore', 'ignore', 'pipe'] });
  return text(child.stderr);
}

// No part of the key that says something about it is in a text.
function assertNoKey(report) {
  for (let start = 0; start + 8 <= KEY.length; start += 1) assert(!report.includes(KEY.slice(start, start + 8)), `The report has a part of the key: ${report}`);
}

const tests = {
  async 'should keep the key out of the report when the program fails after a page gave it'() {
    const folder = await newFolder();
    const report = await failure(folder, { GIVEN_KEY: KEY });
    assert.match(report, /The program fails after a page gave the key\./);
    assert.match(report, /\$gavePhotoKey "\[hidden\]"/);
    assertNoKey(report);
    assert.equal(await readFile(join(folder, 'unsplash.txt'), 'utf8'), `Client-ID ${KEY}`);
  },

  async 'should keep a key with more around it out of the report when the program fails after a page gave it'() {
    const report = await failure(await newFolder(), { GIVEN_KEY: `Access Key: ${KEY}\n` });
    assert.match(report, /\$gavePhotoKey "\[hidden\]"/);
    assertNoKey(report);
  },

  async 'should keep the key out of the report when the program fails after it read the key from its file'() {
    const folder = await newFolder();
    await failure(folder, { GIVEN_KEY: KEY });
    const report = await failure(folder);
    assert.match(report, /The program fails before it asks for photos\./);
    assert.match(report, /\$secret \$some "Client-ID \[hidden\]"/);
    assertNoKey(report);
  },
};

process.exit(await runTests(tests) ? 0 : 1);
