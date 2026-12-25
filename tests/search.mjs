// A person searches over all the pages, and goes through them with tabs and with the ways back and forward, over the real
// server:
//
//   node tests/search.mjs <program built from backend/browser.espuki> [part of the name of a test]

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { inNewPage, runTests } from './tools/app.mjs';

const program = process.argv[2];
assert(program, 'Write the path of the program.');

const inPage = (act, options) => inNewPage(program, act, options);

const HINT = 'Search the pages and their contents';
const openSearch = async (page) => {
  page.key('p', { ctrlKey: true });
  await page.until(() => page.field(HINT), 'the search');
};
const found = (page) => page.dialog().querySelectorAll('.found').map((item) => item.querySelector('.found-words').textContent);
const chosen = (page) => page.dialog().querySelectorAll('.found').findIndex((item) => item.getAttribute('aria-selected') === 'true');
const press = (page, key) => page.field(HINT).dispatch('keydown', { key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false });
const title = (page) => page.field('Page name')?.value;
const named = async (page, name) => {
  await page.until(() => title(page) === '', 'the new page');
  page.fill('Page name', name);
  await page.until(() => page.tree().includes(name), `the page ${name}`);
};

// The searching programs of a workspace that run now.
const searching = (folder) => readdirSync('/proc').filter((name) => /^\d+$/.test(name)).filter((name) => {
  try { return readFileSync(`/proc/${name}/cmdline`, 'utf8').endsWith(`\0find\0${folder}\0`); } catch { return false; }
});

const tests = {
  async 'should find pages by their names and by their words, and go to the block'() {
    await inPage(async (page, writer, folder) => {
      page.fill('Page name', 'Shopping');
      writer.type('Milk');
      writer.press('Enter');
      writer.type('Green shoes for the party');
      await page.shows('p Milk\np Green shoes for the party|');
      await page.add();
      await named(page, 'Shoes');
      await openSearch(page);
      // Without words, the search shows the last pages.
      await page.until(() => found(page).length === 3, 'the last pages');
      assert.deepEqual(found(page), ['Shoes', 'Shopping', 'Getting started']);
      page.fill(HINT, 'shoes');
      await page.until(() => found(page).length === 2, 'what has the word');
      assert.deepEqual(found(page), ['Shoes', 'ShoppingGreen shoes for the party']);
      assert.equal(chosen(page), 0);
      press(page, 'ArrowDown');
      await page.until(() => chosen(page) === 1, 'the second item');
      press(page, 'ArrowDown');
      await page.until(() => chosen(page) === 0, 'the first item after the last one');
      press(page, 'ArrowUp');
      await page.until(() => chosen(page) === 1, 'the last item before the first one');
      page.field(HINT).parentNode.parentNode.dispatch('submit');
      await page.until(() => title(page) === 'Shopping' && !page.dialog(), 'the page');
      // The caret is in the block that has the words.
      await page.shows('p Milk\np |Green shoes for the party');
      // The search reads a page again after it changes.
      writer.type('New ');
      await page.until(() => !page.isWaiting, 'the change on the disk');
      await openSearch(page);
      page.fill(HINT, 'new green');
      await page.until(() => found(page).length === 1, 'the changed words');
      page.fill(HINT, 'nothing has this');
      await page.until(() => page.dialog().textContent.includes('Try other words'), 'no result');
      press(page, 'Escape');
      await page.until(() => !page.dialog(), 'no search');
      assert.equal(searching(folder).length, 1);
    });
  },

  async 'should find a row and its document in a database'() {
    await inPage(async (page) => {
      await page.add('Grid');
      await named(page, 'Tasks');
      page.press('Open as a page', 0);
      await page.until(() => page.field('Name'), 'the page of the row');
      page.fill('Name', 'Buy shoes');
      page.writer.put(0, 0);
      page.writer.type('In the new shop');
      await page.shows('p In the new shop|');
      await page.until(() => !page.isWaiting, 'the document on the disk');
      page.press('Untitled');
      await page.until(() => title(page) === '', 'another page');
      await openSearch(page);
      page.fill(HINT, 'new shop');
      await page.until(() => found(page).length === 1, 'the document of the row');
      assert.deepEqual(found(page), ['Tasks › Buy shoesIn the new shop']);
      page.fill(HINT, 'buy');
      await page.until(() => found(page)[0]?.includes('Buy shoesBuy shoes'), 'the row');
      page.dialog().querySelector('.found').dispatch('click');
      await page.until(() => page.field('Name')?.value === 'Buy shoes' && page.outline().includes('In the new shop'), 'the page of the row');
      page.press('Untitled');
      await page.until(() => title(page) === '', 'the first page');
    });
  },

  async 'should start the search again after its program stops'() {
    await inPage(async (page, writer, folder) => {
      writer.type('Green shoes');
      await openSearch(page);
      page.fill(HINT, 'shoes');
      await page.until(() => found(page).length === 1, 'the word');
      process.kill(Number(searching(folder)[0]), 'SIGKILL');
      await page.until(() => page.dialog().textContent.includes('The search ended'), 'the end of the search');
      page.fill(HINT, 'green');
      await page.until(() => found(page).length === 1, 'the other word');
      page.press('Close');
      await page.until(() => !page.dialog(), 'no search');
    });
  },

  async 'should go on when the program stops while the person goes on typing'() {
    await inPage(async (page, writer, folder) => {
      writer.type('Green shoes');
      await openSearch(page);
      // The program ends at another moment of the typing in each round.
      for (let round = 0; round < 18; round += 1) {
        page.fill(HINT, `shoes ${round}`);
        await page.until(() => searching(folder).length === 1, 'the program');
        process.kill(Number(searching(folder)[0]), 'SIGKILL');
        for (let letter = 0; letter < 6; letter += 1) {
          page.fill(HINT, `shoes ${round}${letter}`);
          await new Promise((resolve) => { setTimeout(resolve, round % 3); });
        }
        await page.settled();
      }
      await page.until(() => searching(folder).length === 0 || found(page).length === 0, 'no words');
      page.fill(HINT, 'green');
      await page.settled();
      page.fill(HINT, 'gree');
      await page.until(() => found(page).length === 1, 'the word');
      page.press('Close');
      await page.until(() => !page.dialog(), 'no search');
    });
  },

  async 'should not leave its program behind'() {
    let left;
    await inPage(async (page, writer, folder) => {
      left = folder;
      await openSearch(page);
      await page.until(() => searching(folder).length === 1, 'the program');
      page.press('Close');
      await page.until(() => !page.dialog(), 'no search');
    });
    for (let turn = 0; turn < 200 && searching(left).length > 0; turn += 1) await new Promise((resolve) => { setTimeout(resolve, 10); });
    assert.deepEqual(searching(left), []);
  },

  async 'should go back and forward, and keep pages in tabs'() {
    await inPage(async (page) => {
      const tabs = () => page.all('.tab').map((tab) => tab.querySelector('.tab-name').textContent + (tab.getAttribute('class').includes('chosen') ? '*' : ''));
      page.fill('Page name', 'One');
      await page.add();
      await named(page, 'Two');
      page.press('Back');
      await page.until(() => title(page) === 'One', 'the page before');
      page.key(']', { ctrlKey: true });
      await page.until(() => title(page) === 'Two', 'the page after');
      assert.deepEqual(tabs(), []);
      page.press('Remove, rename, and more...');
      await page.until(() => page.offers('Open in a new tab'), 'the menu of the page');
      page.press('Open in a new tab');
      await page.until(() => tabs().length === 2, 'two tabs');
      page.press('Trash');
      await page.until(() => tabs().join() === 'Two,Trash*', 'the trash in a tab');
      // A page that a tab has opens there.
      page.press('Two', 1);
      await page.until(() => tabs().join() === 'Two*,Trash', 'the tab of the page');
      page.press('One');
      await page.until(() => tabs().join() === 'One*,Trash', 'another page in the tab');
      page.press('Close tab: Trash');
      await page.until(() => tabs().length === 0, 'one tab');
      assert.equal(title(page), 'One');
    });
  },
};

process.exit(await runTests(tests) ? 0 : 1);
