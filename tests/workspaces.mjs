// A person has several workspaces and takes the data of one to another folder, over the real server:
//
//   node tests/workspaces.mjs <program built from backend/browser.espuki> [part of the name of a test]

import assert from 'node:assert/strict';
import { access, chmod, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { newFolder, openPage, runTests, start } from './tools/app.mjs';
import { Clipboard } from './tools/dom.mjs';

const program = process.argv[2];
assert(program, 'Write the path of the program.');

async function open(folder) {
  const app = await start(program, folder);
  const page = await openPage(app.line.replace('Open ', ''));
  await page.until(() => page.root.textContent !== '' && !page.has('Opening...'), 'the app');
  return { app, page };
}

const PATH = 'Whole path of the folder, such as /home/me/AppFlowy';
const isThere = (path) => access(path).then(() => true, () => false);
const list = async (page, name = 'AppFlowy') => {
  page.press(name);
  await page.until(() => page.offers('Create workspace'), 'the workspaces');
};
// Every file of a folder with its content.
const contents = async (folder) => {
  const names = (await readdir(folder, { recursive: true, withFileTypes: true })).filter((file) => file.isFile()).map((file) => join(file.parentPath, file.name));
  return Object.fromEntries(await Promise.all(names.sort().map(async (name) => [name.slice(folder.length + 1), (await readFile(name)).toString('base64')])));
};
const give = async (page, action, path) => {
  await list(page);
  page.press(action);
  await page.until(() => page.field(PATH), 'the path');
  page.fill(PATH, path);
  page.field(PATH).parentNode.dispatch('submit');
};

const tests = {
  async 'should keep two workspaces apart'() {
    const folder = await newFolder();
    let { app, page } = await open(folder);
    await page.add();
    page.writer.put(0, 0);
    page.writer.type('In the first one');
    await page.shows('p In the first one|');
    await list(page);
    page.press('Create workspace');
    await page.until(() => page.outline().startsWith('h1 Welcome') && page.tree().length === 1, 'the new workspace');
    await list(page);
    page.press('Rename workspace');
    await page.until(() => page.field('Rename workspace'), 'its name');
    page.fill('Rename workspace', 'Garden');
    page.field('Rename workspace').parentNode.dispatch('submit');
    await page.until(() => page.offers('Garden'), 'the new name');
    await list(page, 'Garden');
    page.press('Icon of the workspace');
    await page.until(() => page.field('Search emoji'), 'the emojis');
    page.fill('Search emoji', 'tulip');
    await page.until(() => page.dialog().querySelectorAll('.emoji').length === 1, 'one emoji');
    page.press('tulip');
    await page.until(() => page.all('.space-name')[0].textContent.startsWith('🌷Garden'), 'the icon beside the name');
    page.fill('Page name', 'Plants');
    await page.until(() => page.tree().join() === 'Plants', 'the name of its page');
    page.press('Garden');
    await page.until(() => page.dialog()?.querySelectorAll('.wide').length > 2, 'the workspaces');
    page.dialog().querySelector('.wide').dispatch('click');
    await page.until(() => page.outline().startsWith('p In the first one'), 'the first workspace');
    page.press('AppFlowy');
    await page.until(() => page.dialog()?.textContent.includes('Garden'), 'the workspaces');
    page.dialog().querySelectorAll('.wide').find((item) => item.textContent.startsWith('🌷Garden')).dispatch('click');
    await page.until(() => page.tree().join() === 'Plants', 'the other workspace');
    await page.leave();
    await app.stop();
    // The app opens the last one.
    ({ app, page } = await open(folder));
    await page.until(() => page.tree().join() === 'Plants', 'the last workspace');
    page.close();
    await app.stop();
    assert.equal((await readdir(join(folder, 'workspaces'))).length, 1);
  },

  async 'should take all the data to another folder and leave the old one as it was'() {
    const folder = await newFolder();
    const other = join(await newFolder(), 'on a disk', 'notes');
    let { app, page } = await open(folder);
    await page.add();
    page.writer.put(0, 0);
    const clipboard = new Clipboard();
    clipboard.files = [new File([Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(300_000, 7)])], 'cat.png')];
    page.writer.paste(clipboard);
    await page.until(() => page.plain().includes('image blob'), 'an image');
    await page.add('Grid');
    page.press('Open as a page', 0);
    await page.until(() => page.field('Name'), 'the page of a row');
    page.writer.put(0, 0);
    page.writer.type('In a row');
    await page.shows('p In a row|');
    await page.until(() => !page.isWaiting, 'the document on the disk');
    const before = await contents(folder);
    await give(page, 'Move the data to another folder', other);
    await page.until(() => page.has('The workspace is in the new folder now.'), 'the notice');
    const old = await contents(folder);
    const moved = await contents(other);
    // The list of the workspaces is new, and the lock is of the program.
    for (const name of ['workspaces.txt', 'lock']) for (const files of [before, old, moved]) delete files[name];
    // The app remembers the open page, so the settings can be newer. When it opened the new folder, it looked at the files that
    // had changed and forgot the list of them.
    for (const files of [before, old, moved]) for (const name of ['settings.txt', 'files/changed.txt']) delete files[name];
    assert.deepEqual(old, before);
    for (const [name, content] of Object.entries(before)) assert.equal(moved[name], content, `The file ${name} is another one.`);
    assert(Object.keys(moved).some((name) => name.startsWith('rows/')) && Object.keys(moved).some((name) => name.endsWith('.png')));
    // What a person writes now goes to the new folder.
    await page.add();
    await page.until(() => page.field('Page name')?.value === '', 'a new page');
    page.fill('Page name', 'After');
    await page.until(() => page.tree().includes('After'), 'its name');
    await page.leave();
    await app.stop();
    const names = async (from) => Object.keys(await contents(join(from, 'pages')));
    assert.deepEqual(await names(folder), Object.keys(before).filter((name) => name.startsWith('pages/')).map((name) => name.slice(6)));
    assert.equal((await names(other)).length, (await names(folder)).length + 1);
    ({ app, page } = await open(folder));
    await page.until(() => page.tree().includes('After'), 'the workspace in its new folder');
    page.close();
    await app.stop();
  },

  async 'should not overwrite anything in another folder'() {
    const folder = await newFolder();
    const { app, page } = await open(folder);
    await page.until(() => page.outline().startsWith('h1 Welcome'), 'the first page');
    const [name] = await readdir(join(folder, 'pages'));
    const busy = await newFolder();
    await mkdir(join(busy, 'pages'));
    await writeFile(join(busy, 'pages', name), 'mine');
    await give(page, 'Move the data to another folder', busy);
    await page.until(() => page.has('The workspace stays where it was.'), 'the refusal');
    assert.equal(await readFile(join(busy, 'pages', name), 'utf8'), 'mine');
    assert(!await isThere(join(busy, 'workspace.txt')));
    page.press('Close');
    const taken = await newFolder();
    await writeFile(join(taken, 'workspace.txt'), 'of somebody else');
    await give(page, 'Move the data to another folder', taken);
    await page.until(() => page.has('has a workspace already'), 'the other refusal');
    assert.equal(await readFile(join(taken, 'workspace.txt'), 'utf8'), 'of somebody else');
    page.press('Close');
    await give(page, 'Move the data to another folder', 'notes');
    await page.until(() => page.has('Write the whole path, which starts with /.'), 'the hint');
    page.fill(PATH, join(folder, 'inside'));
    page.field(PATH).parentNode.dispatch('submit');
    await page.until(() => page.has('Choose a folder that is not inside the one of now.'), 'the other hint');
    page.close();
    await app.stop();
  },

  async 'should not leave a file behind that the system does not let it read'() {
    const folder = await newFolder();
    const { app, page } = await open(folder);
    await page.until(() => page.outline().startsWith('h1 Welcome'), 'the first page');
    const [name] = await readdir(join(folder, 'pages'));
    await chmod(join(folder, 'pages', name), 0o000);
    const other = join(await newFolder(), 'notes');
    await give(page, 'Move the data to another folder', other);
    await page.until(() => page.has('The workspace stays where it was.') && page.has('Permission denied'), 'the refusal');
    assert(!await isThere(join(other, 'workspace.txt')));
    page.press('Close');
    // The same for a folder to open.
    const closed = await newFolder();
    await writeFile(join(closed, 'workspace.txt'), 'of somebody else');
    await chmod(closed, 0o000);
    await give(page, 'Open a folder with a workspace', closed);
    await page.until(() => !page.dialog() && page.has('Permission denied'), 'the other refusal');
    await chmod(closed, 0o700);
    await chmod(join(folder, 'pages', name), 0o600);
    page.close();
    await app.stop();
  },

  async 'should open a workspace of a folder, and the first one when the folder is gone'() {
    const other = await newFolder();
    const there = await open(other);
    await there.page.until(() => there.page.outline().startsWith('h1 Welcome'), 'the first page');
    there.page.fill('Page name', 'From a disk');
    await there.page.until(() => there.page.tree().join() === 'From a disk', 'its name');
    await there.page.leave();
    await there.app.stop();
    const folder = await newFolder();
    let { app, page } = await open(folder);
    await page.until(() => page.outline().startsWith('h1 Welcome'), 'the first page');
    await give(page, 'Open a folder with a workspace', await newFolder());
    await page.until(() => page.has('There is no workspace in this folder'), 'the refusal');
    page.press('Close');
    await give(page, 'Open a folder with a workspace', other);
    await page.until(() => page.tree().join() === 'From a disk', 'the workspace of the folder');
    await page.leave();
    await app.stop();
    // The disk goes away.
    await rm(other, { recursive: true });
    ({ app, page } = await open(folder));
    await page.until(() => page.has('The files of this workspace are not in their folder'), 'the notice');
    assert.deepEqual(page.tree(), ['Getting started']);
    assert(!await isThere(other));
    page.close();
    await app.stop();
  },
};

process.exit(await runTests(tests) ? 0 : 1);
