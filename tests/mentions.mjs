// A person names pages and days in a document, puts pages inside it, and uses links and emojis, over the real server:
//
//   node tests/mentions.mjs <program built from backend/browser.espuki> [part of the name of a test]

import assert from 'node:assert/strict';
import { inNewPage, newFolder, openPage, runTests, start } from './tools/app.mjs';

const program = process.argv[2];
assert(program, 'Write the path of the program.');

const inPage = (act, options) => inNewPage(program, act, options);

const tests = {
  async 'should name a page with @, and show its new name when it changes'() {
    await inPage(async (page, writer) => {
      writer.type('See @getting');
      await page.until(() => page.panel('Link to page')?.textContent.includes('Getting started'), 'the pages');
      writer.press('Enter');
      await page.until(() => page.outline() === 'p See [Getting started]', 'the mention');
      writer.type(' now');
      await page.shows('p See [Getting started] now|');
      page.all('[data-mention="page"]')[0].dispatch('click');
      await page.until(() => page.field('Page name')?.value === 'Getting started', 'the page');
      page.fill('Page name', 'First steps');
      await page.until(() => page.tree().includes('First steps'), 'the new name');
      page.press('Untitled');
      await page.until(() => page.plain() === 'p See [First steps] now', 'the new name in the mention');
      // Backspace takes a mention away as one letter.
      writer.put(0, 5);
      writer.press('Backspace');
      await page.until(() => page.plain() === 'p See  now', 'no mention');
    });
  },

  async 'should name a page with [[ and with +, and leave a sum alone'() {
    await inPage(async (page, writer) => {
      writer.type('See [[getting');
      await page.until(() => page.panel('Link to page')?.textContent.includes('Getting started'), 'the pages');
      // Nothing but pages.
      assert(!page.panel('Link to page').textContent.includes('Today'));
      writer.press('Enter');
      await page.until(() => page.outline() === 'p See [Getting started]', 'the mention');
      writer.type(' and +get');
      await page.until(() => page.panel('Link to page'), 'the pages again');
      writer.press('Enter');
      await page.until(() => page.plain() === 'p See [Getting started] and [Getting started]', 'the second mention');
      writer.type(', 1 + 2');
      writer.press('Enter');
      writer.type('C++');
      await page.until(() => page.plain() === 'p See [Getting started] and [Getting started], 1 + 2\np C++', 'the sum');
      assert(!page.panel('Link to page'));
    });
  },

  async 'should offer every page when some have the same name'() {
    await inPage(async (page, writer) => {
      for (const count of [1, 2]) {
        await page.add();
        await page.until(() => page.field('Page name')?.value === '', 'a new page');
        page.fill('Page name', 'Notes');
        await page.until(() => page.tree().filter((name) => name === 'Notes').length === count, 'its name');
      }
      page.press('Untitled');
      await page.until(() => page.field('Page name')?.value === '', 'the first page');
      writer.put(0, 0);
      writer.type('@notes');
      const offered = () => (page.panel('Link to page')?.querySelectorAll('button') ?? []).filter((node) => node.textContent.endsWith('Notes'));
      await page.until(() => offered().length >= 2, 'both pages');
      offered()[1].click();
      await page.until(() => page.outline() === 'p [Notes]', 'the mention');
    });
  },

  async 'should name a day, and change it'() {
    await inPage(async (page, writer) => {
      writer.type('@2026-02-03');
      await page.until(() => page.panel('Link to page')?.textContent.includes('Feb 03, 2026'), 'the day');
      writer.press('Enter');
      await page.until(() => page.outline() === 'p @Feb 03, 2026', 'the mention');
      page.all('[data-mention="day"]')[0].dispatch('click');
      await page.until(() => page.panel('Date'), 'the panel of the day');
      const field = page.field('Select date');
      assert.equal(field.value, '2026-02-03');
      field.value = '2026-03-04';
      field.dispatch('change');
      await page.until(() => page.plain() === 'p @Mar 04, 2026', 'the other day');
    });
  },

  async 'should make a formula of the selected letters, change it and take it back'() {
    await inPage(async (page, writer) => {
      writer.type('Of x^2 and more');
      writer.put(0, 3, 0, 6);
      await page.until(() => page.offers('Create equation'), 'the toolbar');
      page.press('Create equation');
      await page.until(() => page.plain() === 'p Of $x^2$ and more', 'the formula');
      writer.put(0, 0, 0, 13);
      writer.copy();
      assert.equal(writer.clipboard.getData('text/plain'), 'Of $x^2$ and more');
      page.all('.mention')[0].click();
      await page.until(() => page.field('Math Equation'), 'the field');
      // A person writes the new formula over the old one.
      assert.equal(page.field('Math Equation').selected, 'x^2');
      page.fill('Math Equation', '\\sqrt{x}').parentNode.dispatch('submit');
      await page.until(() => page.plain() === 'p Of $\\sqrt{x}$ and more', 'the other formula');
      // The second formula of a text has a place of its own.
      writer.put(0, 9, 0, 13);
      await page.settled();
      page.key('e', { ctrlKey: true, shiftKey: true });
      await page.until(() => page.plain() === 'p Of $\\sqrt{x}$ and $more$', 'two formulas');
      writer.put(0, 3, 0, 4);
      await page.settled();
      assert.equal(page.button('Create equation').getAttribute('aria-pressed'), 'true');
      page.press('Create equation');
      await page.until(() => page.plain() === 'p Of \\sqrt{x} and $more$', 'the letters');
    });
  },

  async 'should not bother people who write a sign for something else'() {
    await inPage(async (page, writer) => {
      writer.type('Note: a :) and me@');
      await page.shows('p Note: a :) and me@|');
      assert(!page.panel('Emoji'));
      writer.type('zzz');
      writer.press('Enter');
      writer.type('next');
      // The menu offers a new page with that name, which only Enter takes. Here the person closes it first.
      await page.until(() => page.outline().includes('next'), 'the next words');
    });
  },

  // Some emojis are the same letters as signs that the app draws.
  async 'should show an emoji of the person as it is, and not as a sign'() {
    const isPlain = (node) => node.querySelector('.sign') === null;
    await inNewPage(program, async (page, writer) => {
      writer.type(':slight smile');
      await page.until(() => page.panel('Emoji')?.textContent.includes('🙂'), 'the emoji in the menu');
      assert(isPlain(page.panel('Emoji')));
      writer.press('Enter');
      await page.shows('p 🙂|');
      // An icon of the other page, in the tree, in the menu of `@` and in the text.
      page.press('Remove, rename, and more...: Getting started');
      await page.until(() => page.dialog(), 'the menu');
      page.press('Change icon');
      await page.until(() => page.field('Search emoji'), 'the icons');
      page.fill('Search emoji', 'pin');
      const pin = () => page.all('.emoji').find((node) => node.textContent === '📌');
      await page.until(pin, 'the pin');
      pin().click();
      const inTree = () => page.all('.page-icon').find((node) => node.textContent === '📌');
      await page.until(inTree, 'the icon in the tree');
      assert(isPlain(inTree()));
      writer.type(' @getting');
      const inPages = () => page.panel('Link to page')?.querySelectorAll('button').find((node) => node.textContent.includes('📌'));
      await page.until(inPages, 'the page in the menu');
      assert(isPlain(inPages()));
      writer.press('Enter');
      await page.until(() => page.all('.mention').length === 1, 'the mention');
      assert(page.all('.mention')[0].textContent.includes('📌') && isPlain(page.all('.mention')[0]));
    });
  },

  async 'should put an emoji in with its name'() {
    await inPage(async (page, writer) => {
      writer.type('Go :rock');
      await page.until(() => page.panel('Emoji')?.textContent.includes('🚀'), 'the emoji');
      writer.press('Enter');
      await page.shows('p Go 🚀|');
      writer.type('!');
      await page.shows('p Go 🚀!|');
    });
  },

  async 'should put a page in a document, and take it to the trash with its block'() {
    await inPage(async (page, writer) => {
      page.fill('Page name', 'Outside');
      await page.until(() => page.tree()[0] === 'Outside', 'the name');
      writer.type('/new page');
      await page.until(() => page.panel('Blocks')?.textContent.includes('Document'), 'the menu');
      writer.press('Enter');
      // The new page opens at once.
      await page.until(() => page.field('Page name')?.value === '' && page.tree()[1] === ' Untitled', 'the new page');
      page.fill('Page name', 'Inside');
      await page.until(() => page.tree()[1] === ' Inside', 'its name');
      page.press('Outside');
      await page.until(() => page.plain() === 'page Inside\np', 'the block of the page');
      page.all('.page-link')[0].dispatch('pointermove', { pointerType: 'mouse' });
      page.press('Click to open menu. Drag to move');
      await page.until(() => page.panel('Actions of the block'), 'the menu of the block');
      page.press('Delete');
      await page.until(() => !page.tree().includes(' Inside'), 'no page in the tree');
      page.press('Undo');
      await page.until(() => page.tree().includes(' Inside'), 'the page again');
      await page.until(() => page.plain() === 'page Inside\np', 'its block');
      page.press('Inside');
      await page.until(() => page.field('Page name')?.value === 'Inside', 'the page inside');
      page.press('Outside');
      await page.until(() => page.outline().startsWith('page Inside'), 'the page around it');
    });
  },

  async 'should have the names of pages from the moment that a document shows'() {
    const folder = await newFolder();
    let app = await start(program, folder);
    let page = await openPage(app.line.replace('Open ', ''));
    await page.until(() => page.outline().startsWith('h1 Welcome'), 'the first page');
    await page.add();
    await page.shows('p');
    page.writer.put(0, 0);
    page.writer.type('See @Getting');
    await page.until(() => page.panel('Link to page')?.textContent.includes('Getting started'), 'the page in the menu');
    page.writer.press('Enter');
    await page.until(() => page.plain() === 'p See [Getting started]', 'the mention');
    await page.leave();
    await app.stop();
    app = await start(program, folder);
    // The page cannot ask for anything in time.
    page = await openPage(app.line.replace('Open ', ''), { delay: 400 });
    await page.until(() => page.outline() !== '', 'the document');
    assert.equal(page.plain(), 'p See [Getting started]');
    page.close();
    await app.stop();
  },

  async 'should do things with a link from its menu'() {
    await inPage(async (page, writer) => {
      writer.type('Go to appflowy');
      await page.shows('p Go to appflowy|');
      writer.put(0, 6, 0, 14);
      await page.until(() => page.offers('Link'), 'the toolbar');
      page.press('Link');
      await page.until(() => page.panel('Link'), 'the panel');
      page.fill('Link', 'https://appflowy.com');
      page.field('Link').parentNode.dispatch('submit');
      await page.until(() => page.plain() === 'p Go to <l https://appflowy.com:appflowy>', 'the link');
      const press = () => page.all('.run').find((node) => node.localName === 'a').dispatch('click', { ctrlKey: false });
      press();
      await page.until(() => page.offers('Copy link'), 'the menu of the link');
      page.press('Copy link');
      await page.until(() => page.copiedText === 'https://appflowy.com', 'the address');
      page.press('Edit link');
      await page.until(() => page.field('Link'), 'the panel');
      // The same field finds pages.
      page.fill('Link', 'getting');
      await page.until(() => page.panel('Link').textContent.includes('Getting started'), 'the page');
      page.press('Getting started', -1);
      await page.until(() => page.all('.run').some((node) => node.localName === 'a' && node.getAttribute('href') === null), 'the link to the page');
      press();
      await page.until(() => page.offers('Remove link'), 'the menu again');
      page.press('Remove link');
      await page.until(() => page.plain() === 'p Go to appflowy', 'no link');
    });
  },
};

process.exit(await runTests(tests) ? 0 : 1);
