// A person exports and imports documents, looks for words and replaces them, locks a page and gives it a cover, over the
// real server:
//
//   node tests/pages.mjs <program built from backend/browser.espuki> [part of the name of a test]
//
// What each form of file holds has its own tests (`exports.espuki`).

import assert from 'node:assert/strict';
import { resolveObjectURL } from 'node:buffer';
import { Clipboard } from './tools/dom.mjs';
import { inNewPage, runTests } from './tools/app.mjs';

const program = process.argv[2];
assert(program, 'Write the path of the program.');

const inPage = (act, options) => inNewPage(program, act, options);

const written = '<h1>Title</h1><p>a <b>bold</b> <a href="https://appflowy.com">link</a></p><ul><li>One<ul><li>Two</li></ul></li></ul>'
  + '<table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td><p>2</p><p>3</p></td></tr></table><img src="https://appflowy.com/a.png"><blockquote>Said</blockquote>';

const outline = 'h1 Title\np a <b:bold> <l https://appflowy.com:link>\nb One\n  b Two\ntable 160 160\n  row\n    cell\n      p A\n    cell\n      p B\n  row\n    cell\n      p 1\n    cell\n      p 2\n      p 3\nimage https://appflowy.com/a.pngLoad image\nq Said';

async function pasteAll(page, writer) {
  const clipboard = new Clipboard();
  clipboard.setData('text/html', written);
  clipboard.setData('text/plain', 'Title');
  writer.paste(clipboard);
  await page.until(() => page.plain().startsWith(outline), 'the blocks of the page');
}

// Does something of the menu of the open page.
async function inMenu(page, name) {
  page.press('Remove, rename, and more...');
  await page.until(() => page.offers('Move to'), 'the menu of the page');
  page.press(name);
}

// The file that the app gives for a form.
async function exported(page, form, name) {
  await inMenu(page, 'Export');
  await page.until(() => page.offers(form), 'the forms');
  page.press(form);
  await page.until(() => page.offers(`Save the file: ${name}`), 'the file');
  let link;
  const { createElement } = globalThis.document;
  globalThis.document.createElement = (tag) => { const node = createElement(tag); if (tag === 'a') { node.click = () => {}; link = node; } return node; };
  page.press(`Save the file: ${name}`);
  globalThis.document.createElement = createElement;
  assert.equal(link.getAttribute('download'), name);
  const text = await resolveObjectURL(link.getAttribute('href')).text();
  page.press('Close');
  await page.until(() => !page.dialog(), 'no dialog');
  return text;
}

async function importFile(page, name, text) {
  page.press('Add a new page');
  await page.until(() => page.field('Import CSV, Markdown, HTML, text or ZIP'), 'the kinds of page');
  const field = page.field('Import CSV, Markdown, HTML, text or ZIP');
  field.files = [new File([text], name)];
  field.dispatch('change');
  await page.until(() => !page.dialog(), 'the new page');
}

const tests = {
  async 'should give the same document after it exports and imports a page of HTML'() {
    await inPage(async (page, writer) => {
      page.fill('Page name', 'My <page>');
      await pasteAll(page, writer);
      const before = page.outline();
      const html = await exported(page, 'HTML', 'My <page>.html');
      assert(html.includes('<title>My &lt;page&gt;</title>'));
      await importFile(page, 'Again.html', html);
      await page.until(() => page.field('Page name')?.value === 'Again', 'the imported page');
      await page.until(() => page.plain() === before.replaceAll('|', ''), 'the same document');
    });
  },

  async 'should export and import Markdown and text'() {
    await inPage(async (page, writer) => {
      page.fill('Page name', 'Notes');
      await pasteAll(page, writer);
      const markdown = await exported(page, 'Markdown', 'Notes.md');
      assert.equal(markdown, '# Title\n\na **bold** [link](https://appflowy.com)\n\n* One\n\t* Two\n\n|A|B|\n|---|---|\n|1|2<br>3|\n\n![](https://appflowy.com/a.png)\n\n> Said\n');
      const text = await exported(page, 'Text', 'Notes.txt');
      assert.equal(text, 'Title\na bold link\nOne\nTwo\nA\nB\n1\n2\n3\nSaid\n');
      await importFile(page, 'From.md', markdown);
      await page.until(() => page.plain() === outline.replace('p 2\n      p 3', 'p 2/3'), 'the document of the Markdown');
      await importFile(page, 'Lines.txt', 'One\n# Two');
      await page.until(() => page.plain() === 'p One\np # Two', 'a paragraph for each line');
      await importFile(page, 'a.xyz', 'One');
      await page.until(() => page.has('The app can import CSV, Markdown, HTML, text and ZIP files.'), 'the notice');
    });
  },

  async 'should find words and replace them'() {
    await inPage(async (page, writer) => {
      writer.type('One two');
      writer.press('Enter');
      writer.type('TWO and two');
      await page.shows('p One two\np TWO and two|');
      writer.press('f', { ctrlKey: true });
      await page.until(() => page.field('Find'), 'the search');
      page.fill('Find', 'two');
      await page.until(() => page.has('1 / 3'), 'three matches');
      page.press('Next match');
      await page.until(() => page.has('2 / 3'), 'the second match');
      page.fill('Replace', '2');
      page.press('Replace');
      await page.until(() => page.plain() === 'p One two\np 2 and two', 'one word less');
      page.press('Case sensitive');
      page.fill('Find', 'TWO');
      await page.until(() => page.has('No results'), 'no matches');
      page.fill('Find', 'two');
      await page.until(() => page.has('1 / 2'), 'two matches');
      // Undo takes back all the replacements at once.
      await new Promise((resolve) => { setTimeout(resolve, 100); });
      page.press('Replace all');
      await page.until(() => page.plain() === 'p One 2\np 2 and 2', 'no words');
      page.press('Close');
      await page.until(() => !page.field('Find'), 'no search');
      writer.press('z', { ctrlKey: true });
      await page.until(() => page.plain() === 'p One two\np 2 and two', 'the words again');
    });
  },

  async 'should keep a document and its undo when the person opens the open page again'() {
    await inPage(async (page, writer) => {
      writer.type('One');
      writer.press('Enter');
      writer.type('Two');
      await page.shows('p One\np Two|');
      page.press('Untitled');
      await page.settled();
      writer.press('Enter');
      writer.type('Three');
      await page.shows('p One\np Two\np Three|');
      // Changes that follow each other at once are one for undo.
      await new Promise((resolve) => { setTimeout(resolve, 100); });
      page.press('Undo');
      await page.until(() => !page.plain().includes('Three'), 'the text without the last words');
    });
  },

  async 'should change nothing in a locked page until somebody unlocks it'() {
    await inPage(async (page, writer) => {
      writer.type('Words');
      await page.shows('p Words|');
      await inMenu(page, 'Lock page');
      await page.until(() => page.has('Locked'), 'the lock');
      await page.until(() => page.writer.editor.getAttribute('contenteditable') === 'false', 'a document that nobody can write in');
      // Not even with a message that the page would not send.
      writer.press('Enter');
      page.fill('Page name', 'Another name');
      await new Promise((resolve) => { setTimeout(resolve, 100); });
      assert.equal(page.plain(), 'p Words');
      assert(!page.tree().includes('Another name'));
      page.all('.locked')[0].dispatch('click');
      await page.until(() => page.writer.editor.getAttribute('contenteditable') === 'true', 'the document again');
      writer.put(0, 5);
      writer.type('!');
      await page.shows('p Words!|');
    });
  },

  async 'should give a page a cover'() {
    await inPage(async (page) => {
      page.press('Add Cover');
      await page.until(() => page.offers('Gradient 2'), 'the covers');
      page.press('Gradient 2');
      await page.until(() => page.all('.cover-sunset').length === 1 && !page.dialog(), 'the gradient');
      page.press('Change Cover');
      await page.until(() => page.field('Choose an image'), 'the covers again');
      const field = page.field('Choose an image');
      field.files = [new File([Buffer.from('GIF89a and more')], 'a.gif')];
      field.dispatch('change');
      await page.until(() => page.all('.cover').length === 1 && page.all('.cover')[0].querySelector('img'), 'the image');
      page.press('Change Cover');
      await page.until(() => page.offers('Remove cover'), 'the covers');
      page.press('Remove cover');
      await page.until(() => page.offers('Add Cover'), 'no cover');
    });
  },
};

process.exit(await runTests(tests) ? 0 : 1);
