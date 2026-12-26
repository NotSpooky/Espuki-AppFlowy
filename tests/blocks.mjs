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

  async 'should put a table inside a list'() {
    await inPage(async (page, writer) => {
      writer.type('- Fruit');
      writer.press('Enter');
      writer.press('Tab');
      writer.type('Prices/table');
      await page.until(() => page.panel('Blocks')?.textContent.includes('Table'), 'the menu');
      writer.press('Enter');
      const table = (cell) => `b Fruit\n  b Prices\n  table 160 160\n    row\n      cell\n        p${cell}\n      cell\n        p\n    row\n      cell\n        p\n      cell\n        p`;
      await page.until(() => page.plain() === table(''), 'the table in the list');
      writer.type('Apple');
      await page.until(() => page.plain() === table(' Apple'), 'the text of the first cell');
    });
  },

  async 'should write a formula in its dialog, and show what is wrong with one'() {
    await inPage(async (page, writer) => {
      writer.type('/formula');
      await page.until(() => page.has('Math Equation'), 'the menu');
      writer.press('Enter');
      const field = () => page.dialog()?.querySelector('textarea');
      const write = (text) => { field().value = text; field().dispatch('input'); };
      const key = (name, details) => field().dispatch('keydown', { key: name, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...details });
      await page.until(field, 'the dialog');
      await page.until(() => page.has('Add a TeX equation'), 'the place for the formula');
      write('\\frac{a}');
      // Shift+Enter is a new line of the formula, and Enter saves it.
      key('Enter', { shiftKey: true });
      await page.settled();
      assert(field());
      key('Enter');
      await page.until(() => !page.dialog(), 'no dialog');
      await page.until(() => page.outline().startsWith('formula Something is missing after `\\frac`.'), 'what is wrong');
      await page.apart();
      page.all('.formula-place')[0].click();
      await page.until(field, 'the dialog again');
      assert.equal(field().value, '\\frac{a}');
      write('\\frac{a}{b}');
      page.press('Done');
      await page.until(() => page.outline().startsWith('formula \\frac{a}{b}'), 'the drawing');
      assert.equal(page.all((node) => node.localName === 'mfrac').length, 1);
      // Cancel changes nothing.
      page.all('.formula-place')[0].click();
      await page.until(field, 'the dialog again');
      write('nothing');
      page.press('Cancel');
      await page.until(() => !page.dialog(), 'no dialog');
      assert(page.outline().startsWith('formula \\frac{a}{b}'));
      await page.apart();
      page.press('Undo');
      await page.until(() => page.outline().includes('Something is missing'), 'the formula before');
      page.press('Redo');
      await page.until(() => page.outline().startsWith('formula \\frac{a}{b}'), 'the formula again');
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
      await page.apart();
      page.all('.grow-column')[0].click();
      await page.until(() => cells(page).length === 9, 'another column');
      page.press('Undo');
      await page.until(() => cells(page).length === 6, 'no column more');
    });
  },

  async 'should close the menu of a cell when the row or the column of the cell goes away'() {
    await inPage(async (page, writer) => {
      await addTable(page, writer);
      for (const [title, left] of [['Row', 2], ['Column', 1]]) {
        cells(page)[0].querySelector('.cell-menu').click();
        await page.until(() => page.panel('Rows and columns'), 'the menu of the cell');
        const list = page.panel('Rows and columns').childNodes.findIndex((node) => node.textContent === title);
        page.panel('Rows and columns').childNodes[list + 1].childNodes.find((node) => node.textContent.endsWith('Delete')).childNodes[0].click();
        await page.until(() => cells(page).length === left, `a table without the ${title.toLowerCase()}`);
        await page.until(() => !page.panel('Rows and columns'), 'no menu');
      }
    });
  },

  async 'should move rows and columns of a table by dragging them'() {
    await inPage(async (page, writer) => {
      writer.type('/table');
      await page.until(() => page.panel('Blocks')?.textContent.includes('Table'), 'the menu');
      writer.press('Enter');
      await page.until(() => writer.texts.length >= 4, 'the table');
      for (const [place, letters] of ['a', 'b', 'c', 'd'].entries()) {
        writer.put(place, 0);
        writer.type(letters);
        await page.until(() => writer.texts[place].textContent === letters, `the letter ${letters}`);
      }
      const cells = () => writer.texts.slice(0, 4).map((node) => node.textContent).join('');
      const middle = (place) => {
        const box = page.all((node) => node.getAttribute('data-kind') === 'cell')[place].getBoundingClientRect();
        return { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 };
      };
      // The caret is in the last cell.
      await page.until(() => page.all((node) => node.getAttribute('data-kind') === 'cell')[3].hasAttribute('data-active'), 'the cell with the caret');
      const drag = (name, from, to) => {
        const grip = page.button(name);
        grip.dispatch('pointerdown', { pointerId: 1, ...middle(from) });
        grip.dispatch('pointermove', middle(to));
        assert.equal(page.all('.drop-mark')[0].hasAttribute('data-shown'), from !== to);
        // The pointer over the button does not take the cell away from it.
        assert.equal(page.all((node) => node.hasAttribute('data-active')).length, 1);
        grip.dispatch('pointerup', middle(to));
      };
      drag('Drag to move the row', 3, 1);
      await page.until(() => cells() === 'cdab', 'the second row before the first one');
      drag('Drag to move the column', 1, 0);
      await page.until(() => cells() === 'dcba', 'the second column before the first one');
      assert(!page.all('.drop-mark')[0].hasAttribute('data-shown'));
      // A press without a move opens the menu, which moves them too.
      drag('Drag to move the row', 0, 0);
      page.button('Drag to move the row').dispatch('pointerdown', { pointerId: 1, ...middle(0) });
      page.button('Drag to move the row').dispatch('pointerup', middle(0));
      await page.until(() => page.panel('Rows and columns'), 'the menu of the cell');
    });
  },

  async 'should change the width of a column with the pointer'() {
    await inPage(async (page, writer) => {
      await addTable(page, writer);
      const edge = cells(page)[0].querySelector('.edge');
      edge.dispatch('pointerdown', { clientX: 100, pointerId: 1 });
      edge.dispatch('pointermove', { clientX: 140 });
      edge.dispatch('pointerup', { clientX: 140 });
      // A cell is 160 pixels wide in these tests.
      await page.until(() => page.outline().startsWith('table 200 160'), 'the new width');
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
      await page.until(() => page.plain() === 'columns\n  column 50\n    p One\n  column 50\n    p Two', 'two columns');
      const [one, two] = page.all('.block').filter((node) => node.getAttribute('data-kind') === 'paragraph');
      await drag(two, one, { clientX: 20, clientY: 21 });
      await page.until(() => page.plain() === 'p Two\np One', 'no columns');
    });
  },

  async 'should open the menu of a block without a text with the right click, and leave a text to the browser'() {
    await inPage(async (page, writer) => {
      writer.type('Words');
      writer.press('Enter');
      writer.type('--- ');
      await page.until(() => page.plain().startsWith('p Words\n---'), 'the line');
      assert(!writer.texts[0].dispatch('contextmenu').defaultPrevented);
      const line = page.all((node) => node.localName === 'hr')[0];
      assert(line.dispatch('contextmenu').defaultPrevented);
      await page.until(() => page.panel('Actions of the block'), 'the menu of the block');
      page.press('Delete');
      await page.until(() => !page.plain().includes('---'), 'no line');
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
      await page.until(() => page.panel('Change icon').querySelector('.emojis').childNodes.length === 1, 'one emoji');
      page.panel('Change icon').querySelector('.emojis').childNodes[0].click();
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
      await page.until(() => page.offers('Color and alignment'), 'the toolbar');
      page.press('Color and alignment');
      await page.until(() => page.field('Background Color: Custom color'), 'the looks');
      page.field('Background Color: Custom color').value = '#102030';
      page.field('Background Color: Custom color').dispatch('change');
      await page.until(() => block().getAttribute('data-background') === '#102030', 'the color of the person');
      assert.equal(block().style['--back'], '#102030');
    });
  },
};

process.exit(await runTests(tests) ? 0 : 1);
