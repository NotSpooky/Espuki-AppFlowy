// A person writes in the app over its real server, with `ui/client.js` and `ui/editor.js`:
//
//   node tests/writing.mjs <program built from backend/browser.espuki> [part of the name of a test]
//
// The rules of the keys have their own tests with the results of the original (`editing.espuki`, `shortcuts.espuki`).
// These check that the page, the program and the disk agree on them.

import assert from 'node:assert/strict';
import { Clipboard } from './tools/dom.mjs';
import { inNewPage, runTests } from './tools/app.mjs';

const program = process.argv[2];
assert(program, 'Write the path of the program.');

const inPage = (act, options) => inNewPage(program, act, options);

const styled = (html, text) => {
  const clipboard = new Clipboard();
  clipboard.setData('text/html', html);
  clipboard.setData('text/plain', text);
  return clipboard;
};

const tests = {
  async 'should keep what a person types at full speed'() {
    await inPage(async (page, writer) => {
      writer.type('Hello, wörld 😀 and more');
      await page.shows('p Hello, wörld 😀 and more|');
      writer.press('Enter');
      writer.type('next line');
      await page.shows('p Hello, wörld 😀 and more\np next line|');
      writer.press('Backspace');
      writer.press('Backspace');
      await page.shows('p Hello, wörld 😀 and more\np next li|');
    });
  },

  async 'should join the two halves of an emoji'() {
    await inPage(async (page, writer) => {
      for (const half of '😀'.split('')) writer.type([half]);
      await page.shows('p 😀|');
    });
  },

  async 'should turn Markdown into blocks while the person goes on typing'() {
    await inPage(async (page, writer) => {
      writer.type('# Title');
      writer.press('Enter');
      writer.type('- one');
      writer.press('Enter');
      writer.press('Tab');
      writer.type('two **bold** x');
      await page.shows('h1 Title\nb one\n  b two <b:bold> x|');
    });
  },

  async 'should do the same with a keyboard on the screen'() {
    await inPage(async (page, writer) => {
      writer.type('[] ');
      writer.compose(['T', 'Ta', 'Task']);
      writer.press('Enter');
      writer.compose(['d', 'do', 'done']);
      await page.shows('t Task\nt done|');
      writer.press('Enter');
      writer.press('Enter');
      writer.type('/');
      await page.until(() => page.has('Bulleted list'), 'the menu');
      writer.compose(['q', 'qu', 'quo'], { end: false });
      await page.until(() => !page.has('Bulleted list') && page.has('Quote'), 'only the quote in the menu');
      page.press('Quote');
      writer.editor.dispatch('compositionend', { data: 'quo' });
      await page.shows('t Task\nt done\nq |');
    }, { hasKeys: false });
  },

  async 'should not change a text while the person composes a letter in it'() {
    await inPage(async (page, writer) => {
      writer.type('#');
      writer.compose([' ', ' に', ' にほ'], { end: false });
      await new Promise((resolve) => { setTimeout(resolve, 200); });
      assert.equal(page.outline(), 'p # にほ|');
      writer.editor.dispatch('compositionend', { data: ' にほ' });
      await page.shows('h1 にほ|');
    });
  },

  async 'should choose a block in the menu with the keys'() {
    await inPage(async (page, writer) => {
      writer.type('/');
      await page.until(() => page.has('Heading 1'), 'the menu');
      writer.press('ArrowDown');
      writer.press('ArrowDown');
      await page.until(() => page.button('Heading 2').getAttribute('aria-pressed') === 'true', 'the second heading');
      writer.press('Enter');
      await page.shows('h2 |');
      writer.type('a /bul');
      await page.until(() => page.has('Bulleted list'), 'the list in the menu');
      writer.press('Escape');
      await page.until(() => !page.has('Bulleted list'), 'no menu');
      await page.shows('h2 a /bul|');
    });
  },

  async 'should put styles on a selection of several blocks'() {
    await inPage(async (page, writer) => {
      writer.type('first');
      writer.press('Enter');
      writer.type('second');
      await page.shows('p first\np second|');
      writer.put(0, 2, 1, 3);
      await page.until(() => page.all((node) => node.getAttribute('class') === 'toolbar for-letters').length === 1, 'the toolbar');
      page.press('Italic');
      await page.shows('p fi<i:rst>\np <i:sec|>ond');
      page.press('Color');
      await page.until(() => page.has('Text color'), 'the colors');
      page.press('Text color: Red');
      await page.shows('p fi<i color-red:rst>\np <i color-red:sec|>ond');
      writer.press('Backspace');
      await page.shows('p fi|ond');
    });
  },

  async 'should give a color that the person makes an opacity, before or after they choose it'() {
    await inPage(async (page, writer) => {
      const opacity = 'Text color: Custom color: Opacity';
      const change = (field, value) => { page.field(field).value = value; page.field(field).dispatch('input'); page.field(field).dispatch('change'); };
      const openColors = async () => {
        page.press('Color');
        await page.until(() => page.has('Text color'), 'the colors');
      };
      writer.type('some words');
      writer.put(0, 5, 0, 10);
      await page.until(() => page.all((node) => node.getAttribute('class') === 'toolbar for-letters').length === 1, 'the toolbar');
      await openColors();
      assert.equal(page.field(opacity).value, '100');
      // Without a color, the opacity waits for one.
      change(opacity, '50');
      await page.settled();
      assert.equal(page.plain(), 'p some words');
      change('Text color: Custom color', '#a34afd');
      // The numbers come from the formula of the original (`color_picker.dart`).
      await page.shows('p some <#a34afd7f:words|>');
      await openColors();
      assert.equal(page.field(opacity).value, '50');
      change(opacity, '20');
      await page.shows('p some <#a34afd33:words|>');
      await openColors();
      change(opacity, '100');
      await page.shows('p some <#a34afd:words|>');
    });
  },

  async 'should give a selection letters, a size and a color that the person makes, and take them away again'() {
    await inPage(async (page, writer) => {
      const toolbar = () => page.all((node) => node.getAttribute('class') === 'toolbar for-letters').length === 1;
      const choose = (field, value) => { page.field(field).value = value; page.field(field).dispatch('change'); };
      writer.type('some words');
      writer.put(0, 5, 0, 10);
      await page.until(toolbar, 'the toolbar');
      page.press('Color');
      await page.until(() => page.has('Text color'), 'the colors');
      choose('Text color: Custom color', '#a34afd');
      await page.shows('p some <#a34afd:words|>');
      page.press('Color');
      await page.until(() => page.has('Background Color'), 'the colors');
      choose('Background Color: Custom color', '#102030');
      await page.shows('p some <#a34afd on #102030:words|>');
      page.press('Font and size');
      await page.until(() => page.offers('Times New Roman'), 'the letters');
      page.press('Times New Roman');
      await page.shows('p some <#a34afd on #102030 font Times New Roman:words|>');
      page.press('Font and size');
      await page.until(() => page.offers('28'), 'the sizes');
      page.press('28');
      await page.shows('p some <#a34afd on #102030 font Times New Roman size 28:words|>');
      // The panel shows what the selected letters have.
      const isChosen = (name) => page.button(name).getAttribute('aria-pressed') === 'true';
      page.press('Font and size');
      await page.until(() => page.offers('28') && isChosen('28') && isChosen('Times New Roman') && !isChosen('Default size'), 'the letters of the selection');
      choose('Another font on this device', 'My "Font"; 2');
      await page.shows('p some <#a34afd on #102030 font My Font 2 size 28:words|>');
      page.press('Font and size');
      await page.until(() => page.field('Another font on this device')?.value === 'My Font 2', 'the letters of the person');
      page.press('The one of the app');
      await page.shows('p some <#a34afd on #102030 size 28:words|>');
      // Letters with several sizes have no chosen one.
      writer.put(0, 0, 0, 10);
      await page.until(toolbar, 'the toolbar');
      page.press('Font and size');
      await page.until(() => page.offers('28') && !isChosen('28') && !isChosen('Default size') && isChosen('The one of the app'), 'no size');
      writer.put(0, 5, 0, 10);
      await page.settled();
      page.press('Font and size');
      await page.until(() => page.offers('Default size'), 'the sizes');
      await page.apart();
      page.press('Default size');
      await page.shows('p some <#a34afd on #102030:words|>');
      page.press('Undo');
      await page.shows('p some <#a34afd on #102030 size 28:words|>');
    });
  },

  async 'should give a selection a link, and refuse one that runs code'() {
    await inPage(async (page, writer) => {
      writer.type('a link');
      writer.put(0, 2, 0, 6);
      await page.until(() => page.all((node) => node.getAttribute('class') === 'toolbar for-letters').length === 1, 'the toolbar');
      page.press('Link');
      await page.until(() => page.field('Link'), 'the field');
      page.fill('Link', 'javascript:alert(1)').parentNode.dispatch('submit');
      await new Promise((resolve) => { setTimeout(resolve, 100); });
      assert(page.field('Link'));
      page.fill('Link', 'appflowy.com').parentNode.dispatch('submit');
      await page.until(() => !page.field('Link'), 'no field');
      await page.shows('p a <l https://appflowy.com:link|>');
      const opened = [];
      globalThis.open = (address, target, features) => opened.push([address, target, features]);
      page.all((node) => node.localName === 'a')[0].dispatch('click', { ctrlKey: true });
      assert.deepEqual(opened, [['https://appflowy.com', '_blank', 'noopener']]);
    });
  },

  async 'should undo and redo each step'() {
    await inPage(async (page, writer) => {
      writer.type('one');
      await page.shows('p one|');
      await new Promise((resolve) => { setTimeout(resolve, 80); });
      writer.press('Enter');
      await page.shows('p one\np |');
      await new Promise((resolve) => { setTimeout(resolve, 80); });
      writer.type('- ');
      await page.shows('p one\nb |');
      writer.press('z', { ctrlKey: true });
      await page.shows('p one\np - |');
      writer.press('z', { ctrlKey: true });
      await page.until(() => page.outline() === 'p one\np |' || page.outline() === 'p one\np -|', 'an undo of the letters');
      while (page.outline() !== 'p one|') {
        const before = page.outline();
        writer.press('z', { ctrlKey: true });
        await page.until(() => page.outline() !== before, 'another undo');
      }
      writer.press('z', { ctrlKey: true, shiftKey: true });
      await page.shows('p one\np |');
    });
  },

  async 'should copy blocks with their kinds and styles'() {
    await inPage(async (page, writer) => {
      writer.type('- one *it*');
      writer.press('Enter');
      writer.type('two');
      await page.shows('b one <i:it>\nb two|');
      writer.put(0, 0, 1, 3);
      writer.copy();
      assert.equal(writer.clipboard.getData('text/plain'), 'one it\ntwo');
      assert.match(writer.clipboard.getData('text/html'), /<ul><li>one it<\/li><\/ul><ul><li>two<\/li><\/ul>/);
      writer.put(1, 3);
      writer.press('Enter');
      writer.press('Enter');
      await page.shows('b one <i:it>\nb two\np |');
      writer.paste();
      await page.shows('b one <i:it>\nb two\nb one <i:it>\nb two|');
      writer.put(2, 0, 3, 3);
      writer.cut();
      await page.shows('b one <i:it>\nb two\nb |');
    });
  },

  async 'should paste a page of another program without its code'() {
    await inPage(async (page, writer) => {
      writer.paste(styled(
        '<html><head><style>p { color: red }</style></head><body><!-- a --><h2 onclick="alert(1)">Title</h2><p>Some <b>bold</b>\n   text<script>alert(1)</script></p><ul><li>One<ul><li>Two</li></ul></li></ul><p><a href="javascript:alert(1)">bad</a> <a href="https://appflowy.com">good</a></p></body></html>',
        'nothing',
      ));
      await page.shows('h2 Title\np Some <b:bold> text\nb One\n  b Two\np bad <l https://appflowy.com:good|>');
    });
  },

  async 'should paste Markdown, plain text and code'() {
    await inPage(async (page, writer) => {
      writer.paste(styled('', '# Title\n- One'));
      await page.shows('h1 Title\nb One|');
      writer.press('Enter');
      writer.press('Enter');
      await page.shows('h1 Title\nb One\np |');
      writer.press('v', { ctrlKey: true, shiftKey: true });
      writer.paste(styled('<b>x</b>', '# a\n# b'));
      await page.shows('h1 Title\nb One\np # a\np # b|');
      writer.press('Enter');
      writer.type('```');
      writer.paste(styled('<b>x</b>', 'if a:\n  b'));
      await page.shows('h1 Title\nb One\np # a\np # b\ncode if a:/  b|');
    });
  },

  async 'should tick tasks and close toggles'() {
    await inPage(async (page, writer) => {
      writer.type('[] task');
      await page.shows('t task|');
      page.press('Done');
      await page.shows('x task|');
      writer.press('Enter');
      writer.press('Enter');
      writer.type('> toggle');
      writer.press('Enter');
      writer.type('inside');
      await page.shows('x task\ng toggle\n  p inside|');
      page.press('Open or close');
      await page.until(() => page.outline().includes('g- toggle'), 'a closed toggle');
    });
  },

  async 'should move, copy, turn and delete a block with its menu'() {
    await inPage(async (page, writer) => {
      writer.type('one');
      writer.press('Enter');
      writer.type('two');
      await page.shows('p one\np two|');
      const inMenu = async (name) => {
        page.press('Actions of the block');
        await page.until(() => page.has('Move up'), 'the menu of the block');
        page.press(name);
        await page.until(() => !page.has('Move up'), 'no menu');
      };
      await inMenu('Move up');
      await page.shows('p two|\np one');
      await inMenu('Duplicate');
      await page.shows('p two|\np two\np one');
      await inMenu('Delete');
      await page.shows('p |two\np one');
      page.press('Actions of the block');
      await page.until(() => page.has('Turn into'), 'the menu of the block');
      page.press('Turn into');
      await page.until(() => page.has('Callout'), 'the kinds');
      page.press('Callout');
      await page.shows('c |two\np one');
    });
  },

  async 'should add a block with the button beside another one, and drag it'() {
    await inPage(async (page, writer) => {
      writer.type('one');
      await page.shows('p one|');
      page.press('Click to add below');
      await page.until(() => page.has('Numbered list'), 'the menu');
      page.press('Numbered list');
      await page.shows('p one\nn |');
      writer.type('two');
      await page.shows('p one\nn two|');
      const grip = page.button('Click to open menu. Drag to move');
      const [first] = page.all((node) => node.getAttribute('class') === 'line');
      grip.dispatch('dragstart', { dataTransfer: new Clipboard() });
      first.dispatch('dragover', { clientY: 21, clientX: 20 });
      first.dispatch('drop');
      grip.dispatch('dragend');
      await page.shows('n two|\np one');
    });
  },

  async 'should go between the title and the document'() {
    await inPage(async (page, writer) => {
      const title = page.fill('Page name', 'My page');
      await page.until(() => page.tree()[0] === 'My page', 'the name in the tree');
      title.focus();
      title.parentNode.dispatch('submit');
      await page.until(() => globalThis.document.activeElement === writer.editor, 'the caret in the text');
      writer.type('text');
      await page.shows('p text|');
      writer.put(0, 0);
      writer.press('Backspace');
      await page.until(() => globalThis.document.activeElement === page.field('Page name'), 'the caret in the title');
      await page.shows('p text');
      assert.equal(globalThis.document.title, 'My page - AppFlowy');
    });
  },

  async 'should delete a selection of blocks before composed letters'() {
    await inPage(async (page, writer) => {
      writer.type('first');
      writer.press('Enter');
      writer.type('second');
      await page.shows('p first\np second|');
      writer.put(0, 2, 1, 3);
      writer.editor.dispatch('compositionstart');
      writer.editor.dispatch('compositionend', { data: 'に' });
      await page.shows('p fiに|ond');
    });
  },
};

process.exit(await runTests(tests) ? 0 : 1);
