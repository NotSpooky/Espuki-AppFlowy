// A person works with pages in the app over its real server, and the app stops at bad moments:
//
//   node tests/workspace.mjs <program built from backend/browser.espuki> [part of the name of a test]
//
// The rules of the tree have their own tests with the results of the original (`workspace.espuki`).

import assert from 'node:assert/strict';
import { appendFile, chmod, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { again, inMenu, leave, newFolder, openApp, openNew, openPage, runTests, start } from './tools/app.mjs';

// A new page with a name, inside another one if there is one.
async function add(page, name, around) {
  await page.add('Document', around);
  await page.until(() => page.field('Page name')?.value === '' && page.writer.editor, 'an empty page');
  page.fill('Page name', name);
  await page.until(() => page.tree().some((line) => line.trim() === name), `the page ${name}`);
}

const pageFiles = async (folder) => (await readdir(join(folder, 'pages'))).sort();

const tests = {
  async 'should keep the tree and the open page after the app starts again'() {
    let now = await openNew();
    assert.deepEqual(now.page.tree(), ['Getting started']);
    await add(now.page, 'One');
    await add(now.page, 'Two', 'One');
    await add(now.page, 'Three', 'Two');
    assert.deepEqual(now.page.tree(), ['One', ' Two', '  Three', 'Getting started']);
    now = await again(now);
    assert.deepEqual(now.page.tree(), ['One', ' Two', '  Three', 'Getting started']);
    assert.equal(now.page.field('Page name').value, 'Three');
    await now.app.stop();
  },

  async 'should rename, mark, give icons and move with the menu of a page'() {
    let now = await openNew();
    const { page } = now;
    await add(page, 'One');
    await add(page, 'Two');
    assert.deepEqual(page.tree(), ['Two', 'One', 'Getting started']);
    await inMenu(page, 'One', 'Rename');
    const field = await page.until(() => page.all((node) => node.localName === 'dialog').length === 1, 'the name') ?? page.all((node) => node.localName === 'dialog')[0];
    const input = field.querySelector('input');
    input.value = 'First';
    input.dispatch('input');
    input.parentNode.dispatch('submit');
    await page.until(() => page.tree().includes('First'), 'the new name');
    await inMenu(page, 'First', 'Change icon');
    page.fill('Search emoji', 'rocket');
    await page.until(() => page.all('.emojis')[0].childNodes.length === 1, 'one emoji');
    page.press('rocket');
    await page.until(() => page.has('🚀'), 'the icon');
    await inMenu(page, 'First', 'Add to Favorites');
    await page.until(() => page.has('Favorites') && page.tree()[0] === 'First', 'the favorite');
    await inMenu(page, 'First', 'Move up');
    await page.until(() => page.tree().join() === 'First,First,Two,Getting started', 'the page above');
    await inMenu(page, 'First', 'Move to');
    await page.until(() => page.has('Move page to'), 'the places');
    page.press('Two', -1);
    await page.until(() => !page.has('Move page to'), 'no places');
    await page.until(() => page.tree().join() === 'First,Two, First,Getting started', 'the page inside the other one');
    now = await again(now);
    assert.deepEqual(now.page.tree(), ['First', 'Two', ' First', 'Getting started']);
    assert(now.page.has('🚀'));
    await now.app.stop();
  },

  async 'should give a page an icon of the set in a color, and offer the last ones again'() {
    let now = await openNew();
    let { page } = now;
    await add(page, 'One');
    // What the tree shows of an icon of the set: its name and its color.
    const drawn = () => page.all('.row').flatMap((node) => node.querySelectorAll('use').map((use) => [use.getAttribute('href'), use.parentNode.parentNode.style.color ?? '']));
    await inMenu(page, 'One', 'Change icon');
    page.press('Icons');
    await page.until(() => page.field('Search icons'), 'the icons');
    page.press('Pink');
    page.fill('Search icons', 'recycle bin 2');
    await page.until(() => page.has('No icons found'), 'nothing for a name with spaces');
    page.fill('Search icons', 'trash');
    await page.until(() => page.offers('recycle bin 2') && !page.offers('star 1'), 'the icons for the word');
    page.press('recycle bin 2');
    await page.until(() => drawn().length === 1, 'the icon in the tree');
    assert.deepEqual(drawn(), [['/icons.svg#interface_essential/recycle-bin-2', '#fb006d']]);
    now = await again(now);
    ({ page } = now);
    assert.deepEqual(drawn(), [['/icons.svg#interface_essential/recycle-bin-2', '#fb006d']]);
    await add(page, 'Two');
    await inMenu(page, 'Two', 'Change icon');
    page.press('Icons');
    await page.until(() => page.has('Recent'), 'the last icons');
    page.press('interface_essential/recycle-bin-2');
    await page.until(() => drawn().length === 2, 'the same icon for the other page');
    // Any emoji, as often as the person asks, and none again.
    await inMenu(page, 'Two', 'Change icon');
    page.press('Random');
    await page.until(() => drawn().length === 1, 'another icon');
    assert(page.dialog());
    page.press('Remove icon');
    await page.until(() => !page.dialog(), 'no picker');
    await inMenu(page, 'Two', 'Change icon');
    assert(!page.offers('Remove icon'));
    page.press('Close');
    await page.settled();
    await now.app.stop();
  },

  async 'should drag a page into another one and before another one'() {
    const now = await openNew();
    const { page } = now;
    await add(page, 'One');
    await add(page, 'Two');
    const row = (name) => page.all((node) => node.getAttribute('class')?.split(' ')[0] === 'row').find((node) => node.textContent.includes(name));
    row('Two').dispatch('dragstart');
    await page.until(() => page.all((node) => node.getAttribute('class') === 'gap').length === 3, 'the places between pages');
    row('Getting started').dispatch('drop', { dataTransfer: { files: [] } });
    await page.until(() => page.tree().join() === 'One,Getting started, Two', 'the page inside the one that opens');
    row('Two').dispatch('dragstart');
    await page.until(() => page.all((node) => node.getAttribute('class') === 'gap').length === 3, 'the places between pages');
    page.all((node) => node.getAttribute('class') === 'gap')[0].dispatch('drop');
    await page.until(() => page.tree().join() === 'Two,One,Getting started', 'the page before the others');
    await now.app.stop();
  },

  async 'should duplicate a page with its text and the pages inside it'() {
    let now = await openNew();
    const { page } = now;
    await add(page, 'One');
    page.writer.put(0, 0);
    page.writer.type('- text');
    await page.shows('b text|');
    await add(page, 'Two', 'One');
    page.writer.put(0, 0);
    page.writer.type('inside');
    await page.shows('p inside|');
    await inMenu(page, 'One', 'Duplicate');
    await page.until(() => page.tree().includes('One (copy)') && page.outline() === 'b text', 'the copy');
    page.writer.put(0, 4);
    page.writer.type(' of the copy');
    await page.shows('b text of the copy|');
    page.press('Show the pages inside: One (copy)');
    await page.until(() => page.tree().join() === 'One, Two,One (copy), Two,Getting started', 'the pages inside the copy');
    now = await again(now);
    assert.equal(now.page.outline(), 'b text of the copy');
    now.page.press('One');
    await now.page.until(() => now.page.outline() === 'b text', 'the first page as it was');
    await now.app.stop();
  },

  async 'should take a page to the trash, restore it and delete it for good'() {
    let now = await openNew();
    const { folder } = now.app;
    const { page } = now;
    await add(page, 'One');
    page.writer.put(0, 0);
    page.writer.type('precious');
    await page.shows('p precious|');
    await inMenu(page, 'One', 'Delete');
    await page.until(() => page.has('This page is in Trash'), 'the banner');
    page.press('Restore page');
    await page.until(() => page.tree().join() === 'One,Getting started', 'the page in the tree');
    await page.until(() => page.outline().startsWith('p precious'), 'its text');
    await inMenu(page, 'One', 'Delete');
    await page.until(() => page.has('This page is in Trash'), 'the banner');
    now = await again(now);
    assert.deepEqual(now.page.tree(), ['Getting started']);
    assert.equal((await pageFiles(folder)).length, 2);
    now.page.press('Trash');
    await now.page.until(() => now.page.offers('Delete permanently'), 'the trash');
    now.page.press('Delete permanently');
    await now.page.until(() => now.page.has('This is irreversible'), 'the question');
    now.page.press('Delete permanently', -1);
    await now.page.until(() => now.page.has('No pages or spaces in Trash'), 'an empty trash');
    assert.equal((await pageFiles(folder)).length, 1);
    await now.app.stop();
  },

  async 'should change the width of the tree and the order of the favorites, and keep both'() {
    let now = await openNew();
    const { page } = now;
    for (const name of ['One', 'Two']) {
      await add(page, name);
      await inMenu(page, name, 'Add to Favorites');
    }
    const favorites = (shown) => shown.all((node) => node.localName === 'section' && node.getAttribute('aria-label') === 'Favorites')[0]?.querySelectorAll('.page-text').map((name) => name.textContent).join();
    await page.until(() => favorites(page) === 'One,Two', 'the favorites');
    const rows = page.all((node) => node.localName === 'section' && node.getAttribute('aria-label') === 'Favorites')[0].querySelectorAll('.row');
    rows[1].dispatch('dragstart');
    rows[0].dispatch('drop');
    await page.until(() => favorites(page) === 'Two,One', 'the other order');
    // The same without a pointer.
    page.press('Order of the favorites');
    await page.until(() => page.offers('Move down: Two'), 'the list of the favorites');
    page.press('Move down: Two');
    await page.until(() => favorites(page) === 'One,Two', 'the first order');
    page.press('Close');
    const [edge] = page.all('.of-tree');
    edge.dispatch('pointerdown', { clientX: 268, pointerId: 1 });
    edge.dispatch('pointermove', { clientX: 330, pointerId: 1 });
    edge.dispatch('pointerup', { clientX: 330, pointerId: 1 });
    edge.dispatch('keydown', { key: 'ArrowLeft', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false });
    now = await again(now);
    await now.page.until(() => now.page.all('.of-tree').length === 1, 'the edge');
    assert.equal(now.page.all('.of-tree')[0].getAttribute('aria-valuenow'), '314');
    assert.equal(favorites(now.page), 'One,Two');
    await now.app.stop();
  },

  async 'should keep pages in spaces'() {
    let now = await openNew();
    const { folder } = now.app;
    const { page } = now;
    await add(page, 'One');
    page.press('Workspace');
    await page.until(() => page.offers('Create a new space'), 'the spaces');
    page.press('Create a new space');
    // Nothing is there until the person says so.
    await page.until(() => page.field('Space name'), 'the name of the space');
    page.fill('Space name', 'Play');
    page.press('Cancel');
    await page.until(() => page.dialog() === undefined, 'the page');
    page.press('Workspace');
    await page.until(() => page.offers('Create a new space'), 'the spaces again');
    assert(!page.has('Play'));
    page.press('Create a new space');
    await page.until(() => page.field('Space name')?.value === '', 'another space');
    page.fill('Space name', 'Work');
    page.press('Change icon');
    await page.until(() => page.field('Search icons'), 'the icons');
    page.press('Orange');
    page.fill('Search icons', 'trash');
    await page.until(() => page.offers('recycle bin 2'), 'the icons for the word');
    page.press('recycle bin 2');
    await page.until(() => !page.offers('recycle bin 2'), 'the chosen icon');
    page.dialog().querySelector('form').dispatch('submit');
    await page.until(() => page.offers('Work') && page.tree().length === 0, 'the empty space');
    const tile = (one) => one.all('.space-sign').map((node) => [node.style.background, node.querySelector('use').getAttribute('href')])[0];
    assert.deepEqual(tile(page), ['#ff8933', '/icons.svg#interface_essential/recycle-bin-2']);
    await page.add();
    await page.until(() => page.field('Page name').value === '', 'the new page');
    page.fill('Page name', 'Plan');
    await page.until(() => page.tree().join() === 'Plan', 'the page of the space');
    // The button of the sidebar gives a document in the open space, without a question.
    page.press('New page');
    await page.until(() => page.tree().join() === 'Untitled,Plan', 'a document in the space');
    assert.equal(page.dialog(), undefined);
    page.fill('Page name', 'Draft');
    await page.until(() => page.tree().join() === 'Draft,Plan', 'its name');
    await inMenu(page, 'Draft', 'Delete');
    await page.until(() => page.tree().join() === 'Plan', 'one page again');
    // The other pages are where they were, and a page opens its space.
    page.press('Work');
    await page.until(() => page.offers('Pages without a space'), 'the spaces');
    page.press('Pages without a space');
    await page.until(() => page.tree().join() === 'One,Getting started', 'the pages without a space');
    // The keys go to the next space, and then to the pages without one again.
    page.key('o', { ctrlKey: true });
    await page.until(() => page.tree().join() === 'Plan', 'the next space');
    page.key('o', { ctrlKey: true });
    await page.until(() => page.tree().join() === 'One,Getting started', 'the pages without a space again');
    await inMenu(page, 'One', 'Move to');
    await page.until(() => page.dialog()?.textContent.includes('Work'), 'the places');
    page.dialog().querySelectorAll('button').find((button) => button.textContent.endsWith('Work')).dispatch('click');
    await page.until(() => page.tree().join() === 'Getting started', 'the page in the space');
    page.key('[', { ctrlKey: true });
    page.key('p', { ctrlKey: true });
    await page.until(() => page.dialog()?.textContent.includes('Plan'), 'the last pages');
    page.dialog().querySelectorAll('.found').find((item) => item.textContent.includes('Plan')).dispatch('click');
    await page.until(() => page.tree().join() === 'Plan,One', 'the space of the page');
    now = await again(now);
    assert.deepEqual(now.page.tree(), ['Plan', 'One']);
    assert.deepEqual(tile(now.page), ['#ff8933', '/icons.svg#interface_essential/recycle-bin-2']);
    // A copy has the pages of the space, and a space goes to the trash with them.
    now.page.press('Manage Space');
    await now.page.until(() => now.page.dialog(), 'the menu of the space');
    now.page.dialog().querySelectorAll('button').find((button) => button.textContent.endsWith('Duplicate Space')).dispatch('click');
    await now.page.until(() => now.page.offers('Work (copy)'), 'the copy');
    assert.deepEqual(now.page.tree(), ['Plan', 'One']);
    now.page.press('Manage Space');
    await now.page.until(() => now.page.dialog(), 'the menu of the copy');
    now.page.dialog().querySelectorAll('button').find((button) => button.textContent.endsWith('Delete Space')).dispatch('click');
    await now.page.until(() => now.page.has('All the pages of this space go to the trash.'), 'the question');
    now.page.press('Delete Space');
    await now.page.until(() => now.page.offers('Workspace'), 'no space');
    assert.equal((await pageFiles(folder)).length, 6);
    await now.app.stop();
  },

  async 'should restore and delete all the pages of the trash'() {
    const { app, page } = await openNew();
    const { folder } = app;
    const throwAway = async () => {
      for (const name of ['One', 'Two']) {
        await inMenu(page, name, 'Delete');
        await page.until(() => !page.tree().includes(name), `the page ${name} in the trash`);
      }
      page.press('Trash');
      await page.until(() => page.has('Delete All'), 'the trash');
      const days = page.all('.trashed').map((row) => row.querySelector('.quiet').textContent);
      assert(days.length === 2 && days.every((words) => /^\w{3} \d\d, \d{4} \d\d:\d\d$/.test(words)), days.join());
    };
    await add(page, 'One');
    await add(page, 'Two');
    await throwAway();
    page.press('Restore All');
    await page.until(() => page.has('All the pages go back'), 'the question');
    page.press('Restore All', -1);
    await page.until(() => page.tree().join() === 'Two,One,Getting started', 'the pages in the tree');
    await throwAway();
    await page.emptyTrash();
    assert.equal((await pageFiles(folder)).length, 1);
    await app.stop();
  },

  async 'should go to a page around the open one, and close all the pages inside one'() {
    const { app, page } = await openNew();
    await add(page, 'One');
    await add(page, 'Two', 'One');
    await add(page, 'Three', 'Two');
    const way = () => page.all((node) => node.getAttribute('class') === 'way')[0].childNodes;
    assert.deepEqual(way().map((node) => node.textContent), ['One', 'Two', 'Three']);
    way()[0].dispatch('click');
    await page.until(() => page.field('Page name').value === 'One', 'the first page');
    await inMenu(page, 'One', 'Collapse all subpages');
    await page.until(() => page.tree().join() === 'One,Getting started', 'a closed tree');
    page.press('Show the pages inside: One');
    await page.until(() => page.tree().join() === 'One, Two,Getting started', 'the page inside, closed too');
    await app.stop();
  },

  async 'should keep every letter when the app stops at any moment'() {
    let now = await openNew();
    const { folder } = now.app;
    await add(now.page, 'One');
    now.page.writer.put(0, 0);
    // Each time the app stops while more letters are on their way. What the page saw saved has to be there.
    let safe = '';
    for (let turn = 0; turn < 4; turn += 1) {
      const { page } = now;
      const { writer } = page;
      const element = writer.editor.parentNode;
      writer.put(0, safe.length);
      for (let letter = 0; letter < 20; letter += 1) {
        writer.type(String.fromCharCode(97 + letter));
        if (letter % 5 === 4) await page.until(() => !element.hasAttribute('data-waiting'), 'an answer');
        if (letter === 14) safe = writer.texts[0].textContent;
      }
      page.close();
      await now.app.stop();
      now = await openApp(folder);
      await now.page.until(() => now.page.outline() !== '', 'the document');
      const found = now.page.writer.texts[0].textContent;
      assert(found.startsWith(safe), `${found} does not start with ${safe}`);
      safe = found;
    }
    await now.app.stop();
  },

  async 'should go on after a line that the disk only has in part'() {
    let now = await openNew();
    const { folder } = now.app;
    await add(now.page, 'One');
    now.page.writer.put(0, 0);
    now.page.writer.type('text');
    await now.page.shows('p text|');
    await leave(now);
    const files = await pageFiles(folder);
    for (const file of [...files.map((name) => join('pages', name)), 'workspace.txt']) await appendFile(join(folder, file), 'a1b2c3d4e5f60718 [{"edi');
    now = await openApp(folder);
    assert.deepEqual(now.page.tree(), ['One', 'Getting started']);
    await now.page.until(() => now.page.outline() === 'p text', 'the text without the part');
    now.page.writer.put(0, 4);
    now.page.writer.type(' and more');
    now.page.fill('Page name', 'New name');
    await now.page.until(() => now.page.tree()[0] === 'New name', 'the new name');
    now = await again(now);
    assert.equal(now.page.outline(), 'p text and more');
    assert.deepEqual(now.page.tree(), ['New name', 'Getting started']);
    await now.app.stop();
  },

  async 'should leave a damaged page as it is and say so'() {
    let now = await openNew();
    const { folder } = now.app;
    await leave(now);
    const [name] = await pageFiles(folder);
    const file = join(folder, 'pages', name);
    const damaged = (await readFile(file, 'utf8')).replace('Welcome', 'Wellcome');
    await writeFile(file, damaged);
    now = await openApp(folder);
    await now.page.until(() => now.page.has('This page cannot be opened. Its file stays as it is.'), 'the problem');
    assert(now.page.has('Line 2 is not what the app wrote.'));
    await add(now.page, 'Another one');
    await leave(now);
    assert.equal(await readFile(file, 'utf8'), damaged);
  },

  async 'should not open a damaged workspace, nor change it'() {
    let now = await openNew();
    const { folder } = now.app;
    await leave(now);
    const file = join(folder, 'workspace.txt');
    const damaged = (await readFile(file, 'utf8')).replace('Getting', 'Setting');
    await writeFile(file, damaged);
    now = await openApp(folder);
    assert(now.page.has('The workspace cannot be opened. Its files stay as they are.'));
    now.page.press('Try again');
    await leave(now);
    assert.equal(await readFile(file, 'utf8'), damaged);
  },

  async 'should say why its folder does not open, and open it once somebody corrects that'() {
    const folder = await newFolder();
    await chmod(folder, 0o000);
    const { app, page } = await openApp(folder);
    assert(page.has('The workspace cannot be opened.') && page.has('Permission denied'));
    // Another page waits for nobody.
    const second = await openPage(app.address);
    await second.until(() => second.has('Permission denied'), 'the same answer');
    await chmod(folder, 0o700);
    second.press('Try again');
    await second.until(() => second.outline().startsWith('h1 Welcome'), 'the first page');
    await app.stop();
  },

  async 'should say that a save failed, keep the text and save it later'() {
    let now = await openNew();
    const { folder } = now.app;
    const { page } = now;
    await add(page, 'One');
    page.writer.put(0, 0);
    page.writer.type('before');
    await page.shows('p before|');
    await page.until(() => !page.writer.editor.parentNode.hasAttribute('data-waiting'), 'an answer');
    const files = (await pageFiles(folder)).map((name) => join(folder, 'pages', name));
    for (const file of files) await chmod(file, 0o400);
    await chmod(join(folder, 'pages'), 0o500);
    page.writer.type(' and after');
    await page.until(() => page.has('The last changes are not saved.'), 'the problem');
    page.press('Getting started');
    await new Promise((resolve) => { setTimeout(resolve, 100); });
    assert.equal(page.outline(), 'p before and after|', 'The page stays open while it is not saved.');
    await chmod(join(folder, 'pages'), 0o700);
    page.press('Try again');
    await page.until(() => !page.has('The last changes are not saved.'), 'the save');
    now = await again(now);
    assert.equal(now.page.outline(), 'p before and after');
    await now.app.stop();
  },

  async 'should not give the workspace away while a page could not save its changes'() {
    const { app, page } = await openNew();
    const { folder } = app;
    await add(page, 'One');
    page.writer.put(0, 0);
    page.writer.type('before');
    await page.until(() => !page.writer.editor.parentNode.hasAttribute('data-waiting'), 'an answer');
    for (const name of await pageFiles(folder)) await chmod(join(folder, 'pages', name), 0o400);
    await chmod(join(folder, 'pages'), 0o500);
    page.writer.type(' and after');
    await page.until(() => page.has('The last changes are not saved.'), 'the problem');
    const second = await openPage(app.address);
    await second.until(() => second.has('Another window has changes that it could not save.'), 'the question');
    second.press('Try again');
    await new Promise((resolve) => { setTimeout(resolve, 100); });
    assert(second.has('Open without them'));
    await chmod(join(folder, 'pages'), 0o700);
    page.show();
    page.press('Try again');
    await page.until(() => !page.has('The last changes are not saved.'), 'the save');
    second.show();
    second.press('Try again');
    await second.until(() => second.outline() === 'p before and after', 'the text in the second page');
    // The other way: the person leaves the changes.
    await chmod(join(folder, 'pages'), 0o500);
    for (const name of await pageFiles(folder)) await chmod(join(folder, 'pages', name), 0o400);
    second.writer.put(0, 0);
    second.writer.type('lost ');
    await second.until(() => second.has('The last changes are not saved.'), 'the problem');
    page.show();
    page.press('Add a new page');
    await page.until(() => page.has('This workspace is open in another window.'), 'the message in the first page');
    page.press('Use it here');
    await page.until(() => page.has('Open without them'), 'the question');
    page.press('Open without them');
    await page.until(() => page.outline() === 'p before and after', 'the text without the changes');
    await chmod(join(folder, 'pages'), 0o700);
    await app.stop();
  },

  async 'should keep damaged settings under another name and say so'() {
    let now = await openNew();
    const { folder } = now.app;
    await leave(now);
    const damaged = (await readFile(join(folder, 'settings.txt'), 'utf8')).replace('expanded', 'expand').replace('last', 'first');
    await writeFile(join(folder, 'settings.txt'), damaged);
    now = await openApp(folder);
    assert(now.page.has('The settings could not be read'));
    const [name] = (await readdir(folder)).filter((file) => file.startsWith('settings-damaged-'));
    assert(now.page.has(name));
    assert.equal(await readFile(join(folder, name), 'utf8'), damaged);
    now.page.press('Close');
    await now.page.until(() => !now.page.has('The settings could not be read'), 'no message');
    await now.app.stop();
  },

  async 'should give the workspace to another page when its browser has it, with everything that was written until then'() {
    const { app, page } = await openNew();
    await add(page, 'One');
    page.writer.put(0, 0);
    page.writer.type('before');
    await page.settled();
    const second = await openPage(app.address, {
      // As somebody who types and then loads the page again: the last letters are still on their way.
      async meanwhile() {
        page.writer.type(' and after');
        await page.settled();
        assert.equal(page.outline(), 'p before and after|');
      },
    });
    await second.until(() => second.outline() === 'p before and after', 'every letter in the second page');
    second.close();
    page.show();
    page.press('Add a new page');
    await page.until(() => page.has('This workspace is open in another window.'), 'the message in the first page');
    page.close();
    await app.stop();
  },

  async 'should notice that the program is silent, and give it each letter once when it is back'() {
    const { app, page } = await openNew();
    await add(page, 'One');
    page.writer.put(0, 0);
    page.writer.type('before');
    await page.settled();
    const isLost = () => globalThis.document.documentElement.hasAttribute('data-disconnected');
    // The connections stay open, and nothing answers.
    process.kill(app.pid, 'SIGSTOP');
    page.writer.type(' and after');
    await page.until(isLost, 'the page without an answer');
    page.writer.type(' it');
    process.kill(app.pid, 'SIGCONT');
    await page.until(() => !isLost(), 'the connection');
    await page.settled();
    assert.equal(page.outline(), 'p before and after it|');
    const now = await again({ app, page });
    assert.equal(now.page.outline().replace('|', ''), 'p before and after it');
    await leave(now);
  },

  async 'should let one program and one page at a time change the workspace'() {
    const { app, page } = await openNew();
    const { folder } = app;
    const other = await start(folder);
    // The pages of a test share one `fetch`, so nothing of a page is on its way when another one takes it.
    await page.settled();
    const stopped = await openPage(other.address);
    await stopped.until(() => stopped.has('Another program of AppFlowy has this workspace.'), 'the message of the second program');
    // A page without its program would look for another one.
    stopped.close();
    await other.stop();
    page.show();
    await add(page, 'One');
    await page.settled();
    const second = await openPage(app.address);
    await second.until(() => second.tree().join() === 'One,Getting started', 'the workspace in the second page');
    await add(second, 'Two');
    await second.settled();
    page.show();
    page.press('Add a new page');
    await page.until(() => page.has('This workspace is open in another window.'), 'the message in the first page');
    page.press('Use it here');
    await page.until(() => page.has('Two'), 'the workspace again');
    await app.stop();
  },

  async 'should give the pages names that no other run gives'() {
    const names = new Set();
    for (let turn = 0; turn < 3; turn += 1) {
      const { app, page } = await openNew();
      const { folder } = app;
      await leave({ app, page });
      for (const name of await pageFiles(folder)) names.add(name);
      await rm(folder, { recursive: true });
    }
    assert.equal(names.size, 3);
  },
};

process.exit(await runTests(tests) ? 0 : 1);
