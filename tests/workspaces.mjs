// A person has several workspaces and takes the data of one to another folder, over the real server:
//
//   node tests/workspaces.mjs <program built from backend/browser.espuki> [part of the name of a test]

import assert from 'node:assert/strict';
import { access, chmod, mkdir, readdir, readFile, readlink, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { newFolder, openPage, programFolder, runTests, start } from './tools/app.mjs';
import { Clipboard } from './tools/dom.mjs';
import { eventually } from './tools/waiting.mjs';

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
  async 'should find its workspaces after somebody moves the folder of the app'() {
    const place = await newFolder();
    const [before, after] = [join(place, 'before'), join(place, 'after')];
    await mkdir(before);
    let { app, page } = await open(before);
    await page.until(() => page.outline().startsWith('h1 Welcome'), 'the first page');
    page.fill('Page name', 'At home');
    await page.until(() => page.tree().join() === 'At home', 'its name');
    await list(page);
    page.press('Create workspace');
    await page.until(() => page.tree().join() === 'Getting started' && !page.dialog(), 'the second workspace');
    page.fill('Page name', 'At work');
    await page.until(() => page.tree().join() === 'At work', 'its name');
    await page.leave();
    await app.stop();
    await rename(before, after);
    // The one of the last time opens, and the other one too.
    ({ app, page } = await open(after));
    await page.until(() => page.tree().join() === 'At work', 'the second workspace in its new place');
    assert(!page.has('are not in their folder'));
    await list(page);
    page.all('.option-row')[0].querySelector('button').dispatch('click');
    await page.until(() => page.tree().join() === 'At home', 'the first one in its new place');
    assert(!await isThere(before));
    await page.leave();
    await app.stop();
    // The list names the new place from now on.
    assert(!(await readFile(join(after, 'workspaces.txt'), 'utf8')).includes(before));
  },

  async 'should open another workspace or another folder when the files of all the known ones are gone'() {
    const place = await newFolder();
    const [home, disk, found] = [join(place, 'home'), join(place, 'disk'), join(place, 'found')];
    let { app, page } = await open(home);
    await page.until(() => page.outline().startsWith('h1 Welcome'), 'the first page');
    await list(page);
    page.press('Create workspace');
    await page.until(() => page.tree().join() === 'Getting started' && !page.dialog(), 'the second workspace');
    page.fill('Page name', 'The second');
    await page.until(() => page.tree().join() === 'The second', 'its name');
    await list(page);
    page.all('.option-row')[0].querySelector('button').dispatch('click');
    await page.until(() => page.tree().join() === 'Getting started', 'the first workspace');
    page.fill('Page name', 'The first');
    await page.until(() => page.tree().join() === 'The first', 'its name');
    await give(page, 'Move the data to another folder', disk);
    await page.until(() => !page.dialog() && page.tree().join() === 'The first', 'the data on a disk');
    await page.leave();
    await app.stop();
    // The app only deletes the old files of a move after a person does it.
    await rm(join(home, 'workspace.txt'));
    await rename(disk, found);
    ({ app, page } = await open(home));
    await page.until(() => page.has('The files of this workspace are not in their folder'), 'the notice');
    assert(page.has(disk));
    page.press('Try again');
    await page.settled();
    assert(page.has('The files of this workspace are not in their folder'));
    const say = (text) => { const field = page.field(PATH); field.value = text; field.dispatch('change'); };
    say('notes');
    await page.until(() => page.has('Write the whole path, which starts with /.'), 'the hint');
    say(await newFolder());
    await page.until(() => page.has('There is no workspace in this folder'), 'the refusal');
    say(found);
    await page.until(() => page.tree().join() === 'The first', 'the workspace in its folder');
    await page.leave();
    await app.stop();
    // The next start opens it too.
    ({ app, page } = await open(home));
    await page.until(() => page.tree().join() === 'The first', 'the same workspace');
    await page.leave();
    await app.stop();
    await rm(found, { recursive: true });
    // The second one of the list is still there.
    ({ app, page } = await open(home));
    await page.until(() => page.offers('Open: AppFlowy'), 'the other workspaces');
    page.press('Open: AppFlowy');
    await page.until(() => page.tree().join() === 'The second', 'the second workspace');
    page.close();
    await app.stop();
  },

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

  async 'should delete a workspace with its files, also the open one, and leave what is not of the app'() {
    const folder = await newFolder();
    let { app, page } = await open(folder);
    await page.until(() => page.outline().startsWith('h1 Welcome'), 'the first page');
    const add = async (now, title) => {
      await list(page, now);
      page.press('Create workspace');
      await page.until(() => page.outline().startsWith('h1 Welcome') && !page.dialog(), 'a new workspace');
      await list(page);
      page.press('Rename workspace');
      await page.until(() => page.field('Rename workspace'), 'its name');
      page.fill('Rename workspace', title);
      page.field('Rename workspace').parentNode.dispatch('submit');
      await page.until(() => page.offers(title), 'the new name');
    };
    // The only workspace stays.
    await list(page);
    assert(!page.offers('Delete workspace: AppFlowy'));
    page.press('Close');
    await page.until(() => !page.dialog(), 'no list');
    const letter = () => page.all('.workspace-row')[0].querySelector('.workspace-sign');
    // The numbers of the letters add up to 818 and to 593, and the original has eight pairs of colors.
    assert.deepEqual([letter().textContent, letter().getAttribute('class')], ['A', 'workspace-sign pair-2']);
    await add('AppFlowy', 'Garden');
    assert.deepEqual([letter().textContent, letter().getAttribute('class')], ['G', 'workspace-sign pair-1']);
    await page.add('Grid');
    await page.until(() => page.all('.grid-row').length === 3, 'a grid');
    await add('Garden', 'House');
    const names = async () => (await readdir(join(folder, 'workspaces'))).sort();
    const both = await names();
    assert.equal(both.length, 2);
    const remove = async (now, name) => {
      await list(page, now);
      page.press(`Delete workspace: ${name}`);
      await page.until(() => page.offers('Delete'), 'the question');
    };
    // First a person thinks again. The question says what goes: the first page, the grid and no file.
    await remove('House', 'Garden');
    const garden = (await Promise.all(both.map(async (name) => [name, (await readdir(join(folder, 'workspaces', name, 'pages'))).length]))).find(([, count]) => count === 2)[0];
    assert(page.has('Garden') && page.has(join(folder, 'workspaces', garden)));
    assert(page.has('Pages: 2. Files: 0'));
    page.press('Keep the workspace');
    await page.until(() => !page.dialog(), 'no question');
    assert.deepEqual(await names(), both);
    await remove('House', 'Garden');
    page.press('Delete');
    await page.until(() => page.has('Workspace deleted successfully'), 'the notice');
    assert.equal((await names()).length, 1);
    page.press('Close');
    // A file of somebody else stays in the folder of the open one, and so do links, also with a name of the app or of its folder.
    const [house] = await names();
    const [place, outside] = [join(folder, 'workspaces', house), await newFolder()];
    const linked = ['a1b2c3d4e5f60718-1.png', 'a1b2c3d4e5f60718-2.txt'];
    for (const name of linked) await writeFile(join(outside, name), 'theirs');
    await writeFile(join(place, 'pages', 'notes.txt'), 'mine');
    await symlink(join(outside, linked[1]), join(place, 'pages', linked[1]));
    await rm(join(place, 'files'), { recursive: true });
    await symlink(outside, join(place, 'files'));
    await remove('House', 'House');
    assert(page.has('Pages: 1. Files: 0'));
    page.press('Delete');
    await page.until(() => page.has('Its folder stays, because it has files or links that the app did not make'), 'the notice');
    assert.equal(page.has('House'), false);
    assert.deepEqual((await readdir(place)).sort(), ['files', 'pages']);
    assert.deepEqual((await readdir(join(place, 'pages'))).sort(), [linked[1], 'notes.txt']);
    assert.equal(await readlink(join(place, 'files')), outside);
    assert.deepEqual((await readdir(outside)).sort(), linked);
    page.press('Close');
    // The first one goes too, when there is another one, and the preferences stay.
    await add('AppFlowy', 'Office');
    await remove('Office', 'AppFlowy');
    page.press('Delete');
    await page.until(() => page.has('Workspace deleted successfully'), 'the notice about the first one');
    const left = Object.keys(await contents(folder)).filter((name) => !name.startsWith('workspaces/'));
    assert.deepEqual(left, ['workspaces.txt']);
    await page.leave();
    await app.stop();
    ({ app, page } = await open(folder));
    await page.until(() => page.offers('Office'), 'the only one that is left');
    await list(page, 'Office');
    assert(!page.has('Garden') && !page.has('House'));
    page.close();
    await app.stop();
  },

  async 'should delete the files later when another window has the workspace open'() {
    const folder = await newFolder();
    let { app, page } = await open(folder);
    await page.until(() => page.outline().startsWith('h1 Welcome'), 'the first page');
    await list(page);
    page.press('Create workspace');
    await page.until(() => page.outline().startsWith('h1 Welcome') && !page.dialog(), 'the new workspace');
    const [name] = await readdir(join(folder, 'workspaces'));
    const path = join(folder, 'workspaces', name);
    await list(page);
    page.all('.option-row')[0].querySelector('button').dispatch('click');
    await page.until(() => !page.dialog(), 'the first workspace');
    await page.leave();
    await app.stop();
    // Another program uses the folder as its own.
    const other = await start(program, path);
    const its = await openPage(other.line.replace('Open ', ''));
    await its.until(() => its.outline().startsWith('h1 Welcome'), 'the same workspace in another program');
    ({ app, page } = await open(folder));
    await list(page);
    page.all('.option-row')[1].querySelectorAll('button').at(-1).dispatch('click');
    await page.until(() => page.offers('Delete'), 'the question');
    page.press('Delete');
    await page.until(() => page.has('Another window has the workspace open.'), 'the notice');
    assert(await isThere(join(path, 'workspace.txt')));
    await list(page);
    assert.equal(page.all('.option-row').length, 1);
    await page.leave();
    await app.stop();
    its.close();
    await other.stop();
    // The next start of the app goes on with it.
    ({ app, page } = await open(folder));
    await page.until(() => page.has('The workspace is gone. Its folder stays'), 'the end of the files');
    const kept = Object.keys(await contents(path).catch(() => ({})));
    // The other program wrote its own list of workspaces there.
    assert.deepEqual(kept.filter((file) => /^(pages|rows|files)|^workspace.txt/.test(file)), []);
    page.close();
    await app.stop();
  },

  async 'should take a folder from the dialog of the system'() {
    const folder = await newFolder();
    const chosen = join(await newFolder(), 'My notes');
    // The dialog gives what the test wrote for it, after it noted what the app asked.
    const programs = await programFolder({ zenity: `for each in "$@"; do echo "$each" >> "$ASKED"; done\n[ -s "$ANSWER" ] && /bin/cat "$ANSWER"` });
    const [asked, answer] = [join(folder, 'asked'), join(folder, 'answer')];
    await writeFile(answer, '');
    const app = await start(program, folder, { PATH: programs, ASKED: asked, ANSWER: answer });
    const page = await openPage(app.line.replace('Open ', ''));
    await page.until(() => page.outline().startsWith('h1 Welcome'), 'the first page');
    await list(page);
    page.press('Move the data to another folder');
    await page.until(() => page.offers('Choose a folder'), 'the question');
    const press = async () => {
      page.press('Choose a folder');
      await eventually(() => isThere(asked));
      await page.settled();
      await page.until(() => !page.button('Choose a folder').hasAttribute('disabled'), 'the end of the dialog');
    };
    // A person who closes the dialog keeps what they wrote.
    page.fill(PATH, '/somewhere');
    await page.settled();
    await press();
    assert.equal(page.field(PATH).value, '/somewhere');
    assert.deepEqual((await readFile(asked, 'utf8')).split('\n'), ['--file-selection', '--directory', '--title=Move the data to another folder', '']);
    await writeFile(answer, `${chosen}\n`);
    page.press('Choose a folder');
    await page.until(() => page.field(PATH).value === chosen, 'the folder of the dialog');
    page.field(PATH).parentNode.dispatch('submit');
    await page.until(() => page.has('The workspace is in the new folder now.'), 'the notice');
    assert(await isThere(join(chosen, 'workspace.txt')));
    page.close();
    await app.stop();
  },

  async 'should ask for the path when the computer has no dialog'() {
    const { app, page } = await open(await newFolder());
    await list(page);
    page.press('Open a folder with a workspace');
    await page.until(() => page.offers('Choose a folder'), 'the question');
    page.press('Choose a folder');
    await page.until(() => page.has('This computer has no dialog to choose a folder. Write its path.'), 'why there is none');
    page.close();
    await app.stop();
  },

  async 'should say when the folder of a deleted workspace is not there'() {
    const folder = await newFolder();
    const { app, page } = await open(folder);
    await page.until(() => page.outline().startsWith('h1 Welcome'), 'the first page');
    await list(page);
    page.press('Create workspace');
    await page.until(() => page.outline().startsWith('h1 Welcome') && !page.dialog(), 'the new workspace');
    await list(page);
    page.all('.option-row')[0].querySelector('button').dispatch('click');
    await page.until(() => !page.dialog(), 'the first workspace');
    await rm(join(folder, 'workspaces'), { recursive: true });
    await list(page);
    page.all('.option-row')[1].querySelectorAll('button').at(-1).dispatch('click');
    await page.until(() => page.offers('Delete'), 'the question');
    assert(page.has('Its folder is not there now, so the app can only take the workspace out of the list.'));
    page.press('Delete');
    await page.until(() => page.has('Its folder is not there now, so its files were not deleted'), 'the notice');
    assert(!(await isThere(join(folder, 'workspaces'))));
    page.close();
    await app.stop();
  },
};

process.exit(await runTests(tests) ? 0 : 1);
