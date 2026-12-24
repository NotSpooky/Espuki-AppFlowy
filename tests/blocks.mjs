// A person uses the blocks that are more than a text, over the real server: tables, columns, the outline, code and callouts,
// and how blocks look:
//
//   node tests/blocks.mjs <program built from backend/browser.espuki> [part of the name of a test]
//
// The rules have their own tests with the results of the original (`blocks.espuki`).

import assert from 'node:assert/strict';
import { Clipboard } from './tools/dom.mjs';
import { inNewPage, runTests } from './tools/app.mjs';

const program = process.argv[2];
assert(program, 'Write the path of the program.');

const inPage = (act, options) => inNewPage(program, act, options);

const small = 'table 160 160\n  row\n    cell\n      p A\n    cell\n      p B\n  row\n    cell\n      p\n    cell\n      p';

// A table with two letters in its first row, from the menu of `/`.
async function addTable(page, writer) {
  writer.type('/table');
  await page.until(() => page.panel('Blocks')?.textContent.includes('Table'), 'the menu');
  writer.press('Enter');
  await page.shows('table 160 160\n  row\n    cell\n      p |\n    cell\n      p\n  row\n    cell\n      p\n    cell\n      p');
  writer.type('A');
  writer.press('Tab');
  await page.until(() => page.caret() === 1, 'the second cell');
  writer.type('B');
}

const cells = (page) => page.all('.block').filter((node) => node.getAttribute('data-kind') === 'cell');

const tests = {
  async 'should write in a table and move with the keys'() {
    await inPage(async (page, writer) => {
      await addTable(page, writer);
      await page.shows(small.replace('p B', 'p B|'));
      writer.press('ArrowDown');
      await page.until(() => page.caret() === 3, 'the cell below');
      writer.press('ArrowUp');
      await page.until(() => page.caret() === 1, 'the cell above');
      writer.press('Tab', { shiftKey: true });
      await page.until(() => page.caret() === 0, 'the cell before');
      writer.press('Backspace');
      writer.press('Backspace');
      await page.shows(small.replace('p A', 'p |').replace('p B', 'p B'));
    });
  },

  async 'should change rows and columns with the menu of a cell'() {
    await inPage(async (page, writer) => {
      await addTable(page, writer);
      const menu = () => cells(page)[1].querySelector('.cell-menu').click();
      menu();
      await page.until(() => page.panel('Rows and columns'), 'the menu of the cell');
      page.press('Insert below');
      await page.until(() => cells(page).length === 6, 'another row');
      page.press('Move left');
      await page.until(() => page.offers('Header column'), 'the first column');
      page.press('Row. Background Color: Yellow');
      await page.until(() => cells(page).filter((cell) => cell.getAttribute('data-background') === 'yellow').length === 2, 'the color of the row');
      page.press('Header column');
      await page.until(() => cells(page).filter((cell) => cell.hasAttribute('data-header')).length === 3, 'the header');
      // Changes that follow each other at once are one for undo.
      await new Promise((resolve) => { setTimeout(resolve, 100); });
      page.all('.grow-column')[0].click();
      await page.until(() => cells(page).length === 9, 'another column');
      page.press('Undo');
      await page.until(() => cells(page).length === 6, 'no column more');
    });
  },

  async 'should change the width of a column with the pointer'() {
    await inPage(async (page, writer) => {
      await addTable(page, writer);
      const edge = cells(page)[0].querySelector('.edge');
      edge.dispatch('pointerdown', { clientX: 100, pointerId: 1 });
      edge.dispatch('pointermove', { clientX: 140 });
      edge.dispatch('pointerup', { clientX: 140 });
      // Everything is 500 pixels wide in these tests.
      await page.until(() => page.outline().startsWith('table 540 160'), 'the new width');
    });
  },

  async 'should put blocks beside each other with the pointer, and again below'() {
    await inPage(async (page, writer) => {
      writer.type('One');
      writer.press('Enter');
      writer.type('Two');
      await page.shows('p One\np Two|');
      const [first, second] = page.all('.block');
      const [, grip] = page.all('.handle')[0].childNodes;
      const drag = async (from, to, place) => {
        from.dispatch('pointermove', { pointerType: 'mouse' });
        grip.dispatch('dragstart', { dataTransfer: new Clipboard() });
        to.dispatch('dragover', place);
        to.dispatch('drop');
      };
      await drag(second, first, { clientX: 500, clientY: 30 });
      await page.until(() => page.outline().replace('|', '') === 'columns\n  column 50\n    p One\n  column 50\n    p Two', 'two columns');
      const [one, two] = page.all('.block').filter((node) => node.getAttribute('data-kind') === 'paragraph');
      await drag(two, one, { clientX: 20, clientY: 21 });
      await page.until(() => page.outline().replace('|', '') === 'p Two\np One', 'no columns');
    });
  },

  async 'should list the headings, also while a person writes them'() {
    await inPage(async (page, writer) => {
      writer.type('/toc');
      await page.until(() => page.panel('Blocks')?.textContent.includes('Outline'), 'the menu');
      writer.press('Enter');
      await page.until(() => page.outline().startsWith('outline'), 'the outline');
      assert(page.all('.outline')[0].textContent.includes('Add headings to create a table of contents.'));
      writer.type('# First');
      await page.until(() => page.outline() === 'outline / First\nh1 First|', 'the heading in the outline');
      writer.press('Enter');
      writer.type('Some words');
      await page.until(() => page.outline().endsWith('p Some words|') && !page.isWaiting, 'the words');
      page.press('First');
      await page.until(() => page.outline() === 'outline / First\nh1 First|\np Some words', 'the caret in the heading');
    });
  },

  async 'should choose the language of some code and copy it'() {
    await inPage(async (page, writer) => {
      writer.type('```');
      await page.shows('code |');
      writer.type('let x = 1');
      page.press('Language: Auto');
      await page.until(() => page.panel('Language'), 'the languages');
      page.fill('Search for a language', 'rust');
      await page.until(() => page.panel('Language').querySelectorAll('button').length === 1, 'one language');
      page.press('Rust');
      await page.until(() => page.offers('Language: Rust'), 'the language');
      page.press('Copy');
      await page.until(() => page.copiedText === 'let x = 1', 'the copy');
    });
  },

  async 'should change the icon of a callout'() {
    await inPage(async (page, writer) => {
      writer.type('/callout');
      await page.until(() => page.panel('Blocks')?.textContent.includes('Callout'), 'the menu');
      writer.press('Enter');
      await page.shows('c |');
      page.all('.callout-icon')[0].click();
      await page.until(() => page.panel('Change icon'), 'the icons');
      page.fill('Search emoji', 'rocket');
      await page.until(() => page.panel('Change icon').querySelectorAll('.emoji').length === 1, 'one emoji');
      page.panel('Change icon').querySelector('.emoji').click();
      await page.until(() => page.all('.callout-icon')[0].textContent === '🚀', 'the icon');
    });
  },

  async 'should change how a block looks, and keep it when it is another kind'() {
    await inPage(async (page, writer) => {
      writer.type('Words');
      await page.shows('p Words|');
      await page.until(() => page.offers('Color and alignment'), 'the toolbar');
      page.press('Color and alignment');
      await page.until(() => page.panel('Color and alignment'), 'the looks');
      page.press('Align center');
      page.press('Background Color: Green');
      page.press('Right to left');
      const block = () => page.all('.block')[0];
      await page.until(() => block().childNodes[0].getAttribute('dir') === 'rtl', 'the direction');
      assert.deepEqual(['data-align', 'data-background'].map((name) => block().getAttribute(name)), ['center', 'green']);
      page.press('Turn into');
      await page.until(() => page.panel('Turn into'), 'the kinds');
      page.press('Quote');
      await page.shows('q Words|');
      assert.equal(block().getAttribute('data-align'), 'center');
    });
  },
};

process.exit(await runTests(tests) ? 0 : 1);
