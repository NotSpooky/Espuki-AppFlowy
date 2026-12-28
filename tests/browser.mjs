// What only a real browser can show: where things are, what the browser does with a drag or a press, and what it cuts off.
//
//   CHROMIUM=<path of Chromium> node tests/browser.mjs <program built from backend/browser.espuki> [part of the name of a test]
//
// The other tests use a page that `tests/tools/dom.mjs` simulates, which has no layout and does what it is told.

import assert from 'node:assert/strict';
import { newFolder, start } from './tools/app.mjs';
import { openBrowser } from './tools/chromium.mjs';
import { contrastInPage } from './tools/contrast.mjs';
import { coveredInPage } from './tools/covered.mjs';

const [program, chosen = ''] = process.argv.slice(2);
assert(program, 'Write the path of the program.');

// What moves or changes its color is as it stays after this.
const movementsEnd = 'Promise.allSettled(document.getAnimations().map((one) => one.finished)).then(() => null)';

// The functions of `chromium.mjs` with what these tests ask the page again and again.
function helped(page) {
  const box = (code) => page.run(`${movementsEnd}.then(() => { const box = (${code}).getBoundingClientRect(); return { x: box.x + box.width / 2, y: box.y + box.height / 2, left: box.left, top: box.top, right: box.right, bottom: box.bottom }; })`);
  const texts = (selector) => page.run(`[...document.querySelectorAll(${JSON.stringify(selector)})].map((node) => node.textContent)`);
  return {
    ...page,
    box,
    texts,
    first: (selector, place = 0) => box(`document.querySelectorAll(${JSON.stringify(selector)})[${place}]`),
    caret: () => box('getSelection().getRangeAt(0)'),
    blocks: () => page.run("[...document.querySelectorAll('.document > .block')].map((node) => node.querySelector(':scope > .line > .text')?.textContent ?? node.getAttribute('data-kind'))"),
    async add(place, title) {
      await page.click('Add a new page');
      await page.click(`css=dialog .actions li:nth-child(${place}) button`);
      await page.until("document.querySelector('dialog') === null && document.activeElement?.matches('.title-text')", 'the new page');
      await page.type(title);
      await page.press('Enter');
    },
    async lines(...words) {
      for (const [place, line] of words.entries()) {
        if (place > 0) await page.press('Enter');
        await page.type(line);
      }
    },
    // A new calendar with the window of a new row on one of its days.
    async addEvent() {
      await page.click('Add a new page');
      await page.click('css=dialog .actions li:nth-child(4) button');
      await page.until("document.querySelector('dialog') === null && document.querySelector('.day') !== null", 'the calendar');
      await page.hover('css=.day:nth-child(12)');
      await page.click('css=.day:nth-child(12) .new-event');
      await page.until("document.querySelector('.row-window') !== null", 'the new row');
    },
    // Opens a row of a grid, whose button shows under the pointer.
    async openRow(place) {
      await page.hover(await this.first('.grid-row', place));
      await page.click(await this.first('.open-row', place));
    },
    // The menu of a sign is right below the caret.
    async hasMenuBelowCaret(what) {
      const [caret, menu] = [await this.caret(), await this.first('.panel')];
      assert(menu.top >= caret.bottom && menu.top - caret.bottom < 12, `The menu of ${what} is at ${menu.top}, and the caret ends at ${caret.bottom}.`);
      return [caret, menu];
    },
    // Drags something and looks at what the page shows before and after the person lets it go.
    async dragShowing(from, to, read, shown, after) {
      await page.drag(from, to, { whileHeld: () => this.becomes(read, shown, 'It should show where it goes.') });
      await this.becomes(read, after, 'It should be where it showed.');
    },
    // Waits for the program to answer: what a check reads has to become true.
    async becomes(read, expected, what) {
      let given;
      for (const end = Date.now() + 5000; Date.now() < end; await page.pause(30)) {
        given = await read();
        if (JSON.stringify(given) === JSON.stringify(expected)) return;
      }
      assert.deepEqual(given, expected, what);
    },
  };
}

const [DOCUMENT, GRID, BOARD] = [1, 2, 3];

// Puts a block where the caret is, with the menu.
async function choose(page, words) {
  await page.type(`/${words}`);
  await page.until("document.querySelector('.panel .chosen') !== null", 'the menu');
  await page.press('Enter');
  await page.pause(200);
}

// Adds a page with a grid, and one before it with three columns, an image of 400 pixels and a table with two rows and two columns.
async function withParts(page) {
  await page.add(GRID, 'Rows');
  await page.add(DOCUMENT, 'Parts');
  await choose(page, '3 columns');
  await page.type('One');
  await page.click('css=.tail');
  await page.run(`(async () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 400, height: 200 });
    canvas.getContext('2d').fillRect(0, 0, 400, 200);
    const clipboardData = new DataTransfer();
    clipboardData.items.add(new File([await new Promise((resolve) => { canvas.toBlob(resolve); })], 'a.png', { type: 'image/png' }));
    document.querySelector('.document').dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
  })()`);
  await page.until("document.querySelector('.picture img')?.naturalWidth === 400", 'the image');
  await page.click('css=.tail');
  await choose(page, 'table');
  await page.until("document.querySelectorAll('[data-kind=\"cell\"]').length === 4", 'the table');
  await page.type('A');
}

// The parts of the code that have a color, by the name of the color, and how many of them are in the window.
const colored = (page, kind) => page.run(`[...CSS.highlights.get('code-${kind}') ?? []].map(String)`);
const inLanguage = async (page, language) => {
  await page.click('css=.code-language');
  await page.type(language);
  await page.click(language);
  await page.until(`document.querySelector('.code-language').textContent === ${JSON.stringify(language)}`, 'the language');
};
const coloredInSight = (page) => page.run("[...CSS.highlights].filter(([name]) => name.startsWith('code-')).flatMap(([, ranges]) => [...ranges]).filter((range) => { const box = range.getBoundingClientRect(); return box.bottom > 0 && box.top < innerHeight; }).length");
const PHONE = { width: 390, height: 844, isPhone: true };

const tests = {
  async 'should show the workspace as the person likes it before its script runs, and do then what they pressed'(open, again) {
    const first = await open();
    await first.click('Settings');
    await first.click('Dark');
    await first.run("(() => { const field = [...document.querySelectorAll('select')].find((one) => [...one.options].some(({ textContent }) => textContent === 'Lavender')); field.selectedIndex = [...field.options].findIndex(({ textContent }) => textContent === 'Lavender'); field.dispatchEvent(new Event('change', { bubbles: true })); })()");
    await first.press('Escape');
    await first.run("document.querySelector('.of-tree').focus()");
    await first.press('ArrowRight');
    const seen = (page) => page.run("[document.documentElement.dataset.theme, document.documentElement.dataset.colors, getComputedStyle(document.documentElement).colorScheme, getComputedStyle(document.querySelector('.app')).backgroundColor, document.querySelector('.tree').getBoundingClientRect().width, document.querySelectorAll('.tree .page-name').length]");
    const look = ['dark', 'lavender', 'dark', 'rgb(27, 26, 29)', 284, 1];
    await first.becomes(() => seen(first), look, 'The look that the person chose.');
    await first.close();
    await again();
    const isJoined = "document.querySelector('[data-joined]') !== null";
    for (const held of ['*/client.js*', '*/changes*']) {
      const page = await open({ held });
      await page.until("performance.getEntriesByName('first-contentful-paint').length > 0", 'the first paint');
      assert.deepEqual([await seen(page), await page.run(isJoined)], [look, false], held);
      await page.run("document.querySelector('.tree').isTheFirst = true");
      // The script knows what the person presses while it waits for the program.
      if (held === '*/changes*') await page.click('Add a new page');
      await page.release();
      await page.until(`${isJoined} && document.querySelector('.document .block') !== null`, 'the document');
      assert.deepEqual([await seen(page), await page.run("document.querySelector('.tree').isTheFirst")], [look, true], held);
      if (held === '*/changes*') await page.until("document.querySelector('dialog') !== null", 'the kinds of page');
    }
  },

  async 'should end the marks where their signs end'(open) {
    const page = await open();
    await page.add(DOCUMENT, 'Marks');
    await page.type('Some **bold** and `code` text, *in* and ~~out~~ of it.');
    await page.becomes(() => page.run("[...document.querySelectorAll('.block .run')].map((node) => `${node.className.slice(4)}:${node.textContent}`)"), [
      ':Some ', 'bold:bold', ': and ', 'code:code', ': text, ', 'italic:in', ': and ', 'strikethrough:out', ': of it.',
    ]);
  },

  async 'should open the menus of a text beside the caret, over it without room below'(open) {
    const page = await open();
    await page.add(DOCUMENT, 'Menus');
    for (const sign of ['/', '@', ':r']) {
      await page.type(sign);
      await page.until("document.querySelector('.panel') !== null", `the menu of ${sign}`);
      const [caret, menu] = await page.hasMenuBelowCaret(sign);
      assert(Math.abs(menu.left - caret.left) < 8 && menu.bottom <= 800);
      if (sign === '/') {
        for (let count = 0; count < 14; count += 1) await page.press('ArrowDown');
        const [list, item] = [await page.first('.panel'), await page.first('.panel .chosen')];
        assert(item.top >= list.top && item.bottom <= list.bottom, 'The menu should follow the arrows.');
      }
      await page.press('Escape');
      for (const _ of sign) await page.press('Backspace');
    }
    await page.lines(...Array.from({ length: 18 }, (_, number) => `Line ${number}`), '/');
    await page.until("document.querySelector('.panel') !== null", 'the menu at the end');
    const [caret, menu] = [await page.caret(), await page.first('.panel')];
    assert(menu.bottom <= caret.top && caret.top - menu.bottom < 12 && menu.top >= 0, `The menu ends at ${menu.bottom}, and the caret starts at ${caret.top}.`);
  },

  async 'should only show the toolbar with a selection, over it'(open) {
    const page = await open();
    const isShown = () => page.run("(document.querySelector('.toolbar')?.getBoundingClientRect().width ?? 0) > 0");
    await page.add(DOCUMENT, 'Toolbar');
    await page.lines('One', 'Two', 'Three');
    assert.equal(await isShown(), false);
    await page.press('Home');
    for (const _ of 'Thr') await page.press('ArrowRight', { shift: true });
    await page.becomes(isShown, true, 'The toolbar should be there.');
    const [caret, toolbar] = [await page.caret(), await page.first('.toolbar')];
    assert(toolbar.bottom <= caret.top && caret.top - toolbar.bottom < 14);
    // A menu shows all that it has when the window has the room.
    await page.click('Font and size');
    await page.until("document.querySelector('.panel') !== null", 'the fonts and the sizes');
    assert.equal(await page.run("(() => { const node = document.querySelector('.panel'); return node.scrollHeight - node.clientHeight; })()"), 0);
    assert((await page.first('.panel')).bottom <= 800);
    await page.press('Escape');
    await page.until("document.querySelector('.panel') === null", 'no fonts');
    // The menu of a block takes its place, and Escape closes that.
    await page.hover(await page.first('.block', 1));
    const handle = await page.first('.handle');
    await page.click('css=.handle-grip');
    await page.until("document.querySelector('.panel') !== null", 'the menu of the block');
    assert.equal(await isShown(), false);
    assert(Math.abs((await page.first('.handle')).top - handle.top) < 2, 'The buttons should stay beside the block.');
    await page.press('Escape');
    await page.until("document.querySelector('.panel') === null", 'no menu');
  },

  async 'should go on writing after a press below the last block'(open) {
    const page = await open();
    await page.add(DOCUMENT, 'Below');
    await page.type('/table');
    await page.until("document.querySelector('.panel button.chosen, .panel .chosen') !== null", 'the menu');
    await page.press('Enter');
    await page.becomes(page.blocks, ['table']);
    await page.click({ x: 700, y: 650 });
    await page.type('After');
    await page.becomes(page.blocks, ['table', 'After']);
    await page.click({ x: 700, y: 700 });
    await page.pause(200);
    // An empty text at the end is the place, so there is never another one.
    await page.click({ x: 700, y: 700 });
    await page.type('Last');
    await page.becomes(page.blocks, ['table', 'After', 'Last']);
    assert.deepEqual(await page.run("[...document.querySelectorAll('.block[data-kind=\"table\"] > .inside')].map((node) => [node.scrollHeight - node.clientHeight, node.scrollWidth - node.clientWidth])"), [[0, 0]]);
  },

  async 'should open a menu beside what opened it, and a dialog in the middle'(open) {
    const page = await open();
    await page.click('Add a new page');
    await page.until("document.querySelector('dialog') !== null", 'the kinds of page');
    const [button, menu] = [await page.box("document.querySelector('[data-opener]')"), await page.first('dialog')];
    assert(menu.top >= button.bottom - 1 && menu.top - button.bottom < 12 && Math.abs(menu.left - button.left) < 12, `The menu is at ${menu.left}, ${menu.top}.`);
    assert.equal(await page.run("(() => { const node = document.querySelector('dialog'); return node.scrollHeight - node.clientHeight; })()"), 0);
    // A press outside closes it.
    await page.click({ x: 900, y: 700 });
    await page.until("document.querySelector('dialog') === null", 'no menu');
    // Each sign has a drawing.
    assert.deepEqual(await page.run("[...document.querySelectorAll('.sign')].filter((node) => !getComputedStyle(node, '::before').maskImage.startsWith('url')).map((node) => node.dataset.sign)"), []);
    await page.press('p', { control: true });
    await page.until("document.querySelector('dialog') !== null", 'the search');
    const search = await page.first('dialog');
    assert(Math.abs(search.x - 640) < 10 && search.bottom < 800);
  },

  async 'should open the menus of the buttons at the right edge with their whole width'(open) {
    for (const width of [1280, 760]) {
      const page = await open({ width, height: 800 });
      await page.add(GRID, `Rows ${width}`);
      const buttons = await page.run(`[...document.querySelectorAll('main button[aria-label]')].filter((node) => node.getBoundingClientRect().right > ${width - 100} && node.getBoundingClientRect().top < 200).map((node) => node.getAttribute('aria-label'))`);
      assert(buttons.includes('Edit View') && buttons.length >= 3, `The buttons at the right edge are ${buttons.join(', ')}.`);
      let count = 0;
      for (const name of buttons) {
        await page.click(name);
        await page.pause(200);
        if (!await page.run("document.querySelector('dialog.menu') !== null")) continue;
        count += 1;
        const [button, menu] = [await page.box("document.querySelector('[data-opener]')"), await page.first('dialog')];
        const oneLine = await page.run("[...document.querySelectorAll('dialog .actions .wide')].every((node) => node.getBoundingClientRect().height < 40)");
        assert(menu.right - menu.left >= 200 && oneLine && menu.left >= 0 && menu.right <= width && menu.bottom <= 800, `The menu of ${name} goes from ${menu.left} to ${menu.right}.`);
        assert(menu.top >= button.bottom - 1 && menu.top - button.bottom < 12, `The menu of ${name} is at ${menu.top}, and the button ends at ${button.bottom}.`);
        await page.press('Escape');
        await page.until("document.querySelector('dialog') === null", 'no menu');
      }
      assert(count >= 2, 'The menus of the view and of the page should open.');
      await page.close();
    }
  },

  async 'should draw formulas with their font, and let a wide one move inside the page of a phone'(open) {
    const desk = await open();
    await desk.add(DOCUMENT, 'Formulas');
    await desk.type('Of x^2');
    for (const _ of 'x^2') await desk.press('ArrowLeft', { shift: true });
    await desk.press('E', { control: true, shift: true });
    await desk.until("document.querySelector('.mention msup') !== null", 'the formula');
    // The small field has its text selected, so what a person writes takes its place.
    await desk.click('css=.mention');
    await desk.until("document.activeElement.getAttribute('aria-label') === 'Math Equation'", 'the field');
    await desk.type('y_1');
    await desk.press('Enter');
    await desk.until("document.querySelector('.mention msub') !== null && document.activeElement.classList.contains('document')", 'the other formula');
    assert.deepEqual(await desk.texts('.mention annotation'), ['y_1']);
    await desk.press('End');
    await desk.press('Enter');
    await desk.type('/formula');
    await desk.until("document.querySelector('.panel .chosen') !== null", 'the menu');
    await desk.press('Enter');
    await desk.until("document.activeElement.localName === 'textarea'", 'the dialog');
    await desk.type(Array.from({ length: 30 }, (_, place) => `x_{${place}}`).join('+'));
    await desk.press('Enter');
    await desk.until("document.querySelector('.formula-block') !== null && document.querySelector('dialog') === null", 'the wide formula');
    assert.deepEqual(await desk.run("[...document.fonts].map(({ family, status }) => [family.replaceAll('\"', ''), status])"), [['STIX Two Math', 'loaded']]);
    await desk.pause(300);
    await desk.close();
    const page = await open(PHONE);
    await page.until("document.querySelector('.formula-block math') !== null", 'the formula on the phone');
    const box = await page.first('.formula-block');
    assert(box.left >= 0 && box.right <= 390, `The formula goes from ${box.left} to ${box.right}.`);
    assert(await page.run("document.querySelector('.formula-block').scrollWidth > document.querySelector('.formula-block').clientWidth"));
    assert.equal(await page.run('document.documentElement.scrollWidth'), 390);
  },

  async 'should color code while a person writes it'(open) {
    const page = await open();
    await page.add(DOCUMENT, 'Code');
    await page.type('/code');
    await page.until("document.querySelector('.panel .chosen') !== null", 'the menu');
    await page.press('Enter');
    await page.until("document.querySelector('.block').dataset.kind === 'code'", 'the code');
    await inLanguage(page, 'JavaScript');
    // An emoji is one character for the program, and two units of the text for the browser.
    await page.lines('const a = "😀"; // 😀 one', 'const b = 2;', 'const c = 3; // two');
    await page.becomes(() => colored(page, 'comment'), ['// 😀 one', '// two'], 'The comments should have their color.');
    assert.deepEqual(await colored(page, 'text'), ['"😀"']);
    // A comment that opens in the middle goes on until a line closes it.
    await page.press('ArrowUp');
    await page.press('Home');
    await page.type('/* ');
    await page.becomes(() => colored(page, 'comment'), ['// 😀 one', '/* const b = 2;', 'const c = 3; // two'], 'The comment should go on.');
    await page.type('x */ ');
    await page.becomes(() => colored(page, 'comment'), ['// 😀 one', '/* x */', '// two'], 'The comment should end.');
    await page.press('z', { control: true });
    await page.becomes(async () => (await page.blocks())[0].includes('/* x */'), false, 'Undo should take the letters away.');
    await page.becomes(async () => (await colored(page, 'number')).includes('3'), false, 'Undo should give the colors before.');
    // In Python these are no comments.
    await inLanguage(page, 'Python');
    await page.becomes(() => colored(page, 'comment'), [], 'The colors should be the ones of the other language.');
    // Another document has no code.
    await page.click('Getting started');
    await page.becomes(() => coloredInSight(page), 0, 'The other document should have no colors.');
  },

  async 'should play a sound of the person without its keys going to the text'(open) {
    const page = await open();
    await page.add(DOCUMENT, 'Music');
    await page.type('A song');
    // Four seconds of silence, with the head of a WAV before them.
    await page.run(`(() => {
      const view = new DataView(new ArrayBuffer(32044));
      const word = (place, text) => [...text].forEach((letter, index) => view.setUint8(place + index, letter.charCodeAt(0)));
      word(0, 'RIFF'); word(8, 'WAVEfmt '); word(36, 'data');
      for (const [place, value] of [[4, 32036], [16, 16], [24, 8000], [28, 8000], [40, 32000]]) view.setUint32(place, value, true);
      for (const [place, value] of [[20, 1], [22, 1], [32, 1], [34, 8]]) view.setUint16(place, value, true);
      for (let place = 44; place < 32044; place += 1) view.setUint8(place, 128);
      const clipboardData = new DataTransfer();
      clipboardData.items.add(new File([view.buffer], 'song.wav'));
      document.querySelector('.document').dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
    })()`);
    const sound = "document.querySelector('.player audio')";
    await page.until(`${sound}?.readyState > 0`, 'the player');
    assert.equal(await page.run(`${sound}.duration`), 4);
    await page.run(`${sound}.focus()`);
    await page.press(' ');
    await page.until(`!${sound}.paused && ${sound}.currentTime > 0`, 'the sound');
    await page.press('Backspace');
    await page.press('x');
    assert.deepEqual(await page.blocks(), ['A song', 'file', '']);
    // What a person writes beside it does not stop it.
    await page.click('css=.document .text');
    await page.press('End');
    await page.type(' of mine');
    await page.becomes(page.blocks, ['A song of mine', 'file', ''], 'The text should have the letters.');
    assert.equal(await page.run(`${sound}.paused`), false);
  },

  async 'should show the images of a gallery over the whole screen, larger with the keys and moved with the mouse'(open) {
    const page = await open();
    await page.add(DOCUMENT, 'Photos');
    await page.type('/gallery');
    await page.until("document.querySelector('.panel .chosen') !== null", 'the menu');
    await page.press('Enter');
    await page.until("document.querySelector('.panel input[type=file]') !== null", 'the panel');
    await page.run(`(async () => {
      const data = new DataTransfer();
      for (const [width, height] of [[400, 200], [600, 3000]]) {
        const canvas = Object.assign(document.createElement('canvas'), { width, height });
        canvas.getContext('2d').fillRect(0, 0, width, height);
        data.items.add(new File([await new Promise((resolve) => { canvas.toBlob(resolve); })], width + '.png'));
      }
      const field = document.querySelector('.panel input[type=file]');
      field.files = data.files;
      field.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    await page.until("document.querySelectorAll('.gallery-small img').length === 2", 'the images');
    await page.press('Escape');
    await page.click('css=.gallery-large .picture-open');
    const image = "document.querySelector('.viewer img')";
    await page.until(`${image}?.getBoundingClientRect().width === 400`, 'the image as large as it is');
    // The focus is in the viewer, also when the button with it has nothing to do.
    await page.press('ArrowRight');
    await page.until(`${image}.naturalHeight === 3000`, 'the next image');
    const { height } = await page.run(`(({ height }) => ({ height }))(document.querySelector('.viewer-room').getBoundingClientRect())`);
    await page.becomes(() => page.run(`Math.round(${image}.getBoundingClientRect().height - ${height}) === 0`), true, 'The image should fit in the window.');
    for (let turn = 0; turn < 4; turn += 1) await page.press('+');
    await page.becomes(() => page.run(`Math.abs(${image}.getBoundingClientRect().height - ${height * 2}) < 20`), true, 'The image should be twice as large.');
    await page.drag({ x: 640, y: 500 }, { x: 640, y: 300 });
    assert.equal(await page.run("document.querySelector('.viewer-room').scrollTop"), 200);
    await page.press('Escape');
    await page.until("document.querySelector('.viewer') === null", 'no viewer');
  },

  async 'should go from day to day with the keys, also on a small screen'(open) {
    const page = await open();
    await page.add(DOCUMENT, 'Days');
    await page.type('@2026-03-04');
    await page.until("document.querySelector('.panel')?.textContent.includes('Mar 04, 2026')", 'the menu');
    await page.press('Enter');
    await page.click('css=[data-mention="day"]');
    const focused = () => page.run("document.activeElement.getAttribute('aria-label')");
    await page.becomes(focused, 'Wednesday, March 4, 2026', 'the day has the focus');
    for (const [key, name] of [
      ['ArrowRight', 'Thursday, March 5, 2026'], ['ArrowDown', 'Thursday, March 12, 2026'], ['ArrowLeft', 'Wednesday, March 11, 2026'],
      ['ArrowUp', 'Wednesday, March 4, 2026'], ['ArrowUp', 'Wednesday, February 25, 2026'], ['ArrowUp', 'Wednesday, February 18, 2026'],
      ['ArrowUp', 'Wednesday, February 11, 2026'], ['PageDown', 'Wednesday, March 11, 2026'],
    ]) {
      await page.press(key);
      await page.becomes(focused, name, key);
    }
    await page.press('Enter');
    await page.until("document.querySelector('[data-mention=\"day\"]').textContent.includes('Mar 11, 2026')", 'the day of the key');
    // A finger has room for each day, and nothing goes out of the screen.
    const phone = await open(PHONE);
    await phone.click('css=[data-mention="day"]');
    await phone.until("document.querySelectorAll('.picker-day').length === 42", 'the calendar on the phone');
    const small = await phone.run("[...document.querySelectorAll('.picker button')].map((node) => node.getBoundingClientRect()).filter(({ width, height, left, right }) => width < 43 || height < 43 || left < 0 || right > innerWidth).length");
    assert.equal(small, 0);
  },

  async 'should have words that a person can read in each theme, light and dark'(open) {
    const page = await open();
    await page.run(contrastInPage);
    // Both attributes stay until the program draws them again, which no check here asks for.
    const inEachTheme = async (what, check) => {
      for (const colors of ['usual', 'dandelion', 'lemonade', 'lavender']) {
        for (const theme of ['light', 'dark']) {
          await page.run(`Object.assign(document.documentElement.dataset, { colors: '${colors}', theme: '${theme}' })`);
          await page.run(movementsEnd);
          assert.deepEqual(await check(), [], `${what} in the theme ${colors}, ${theme}`);
        }
      }
      await page.run("Object.assign(document.documentElement.dataset, { colors: 'usual', theme: 'system' })");
    };
    const pairs = `(() => {
      const { lowPairs, variables } = contrast;
      const backgrounds = variables('back-');
      const texts = variables('text-').filter((name) => !['text-size', 'text-line'].includes(name));
      const code = variables('code-').filter((name) => !['code-back', 'code-words'].includes(name));
      return [
        ...lowPairs(['words', 'quiet', 'link'], ['surface', 'side', 'raised', 'box', 'hover over surface', 'hover over side', 'hover over raised', 'picked over surface', 'picked over raised', ...backgrounds]),
        ...lowPairs(['tree-words', 'tree-quiet'], ['tree', 'tree-hover over tree', 'tree-chosen over tree']),
        ...lowPairs(['on-main'], ['main']),
        ...lowPairs(['code-words'], ['code-back']),
        ...lowPairs(texts, ['surface', 'raised', ...backgrounds]),
        ...lowPairs(code, ['code-back', ...backgrounds]),
        ...(backgrounds.length > 10 && texts.length > 8 && code.length > 8 ? [] : ['The styles have other names.']),
      ];
    })()`;
    await inEachTheme('The colors', () => page.run(pairs));
    // What the pages, the menus and the dialogs do with them.
    const screen = (what) => inEachTheme(what, async () => {
      const { count, low } = await page.run('contrast.lowTexts()');
      return count > 10 ? low : [`only ${count} texts`];
    });
    await screen('The first page');
    await page.add(BOARD, 'Tasks');
    await page.until("document.querySelectorAll('.card').length === 3", 'the cards');
    await screen('A board');
    await page.press('p', { control: true });
    await page.type('start');
    await page.until("document.querySelector('.found mark') !== null", 'what the search found');
    await screen('The search');
    await page.press('Escape');
    await page.click('Settings');
    await page.until("document.querySelector('dialog select') !== null", 'the settings');
    await screen('The settings');
    await page.press('Escape');
    await page.until("document.querySelector('dialog') === null", 'no settings');
    await page.click('css=.section-head .space-name');
    await page.click('Create a new space');
    await page.until("document.querySelector('.new-space') !== null", 'the new space');
    await screen('A new space');
    await page.press('Escape');
    await page.until("document.querySelector('dialog') === null", 'no new space');
    await page.click('Notifications');
    await page.until("document.querySelector('.notifications') !== null", 'the notifications');
    await screen('The notifications');
    await page.press('Escape');
    await page.until("document.querySelector('dialog') === null", 'no notifications');
    await page.click('css=.tree > footer > button');
    await page.until("document.querySelector('.trash-page') !== null", 'the trash');
    await screen('The trash');
    await page.click('Settings');
    await page.until("document.querySelector('dialog h3') !== null", 'the settings again');
    // The check finds a text that nobody can read.
    await page.run(movementsEnd);
    await page.run("document.querySelector('dialog h3').style.color = 'rgb(128 128 128 / 50%)'");
    assert.equal((await page.run('contrast.lowTexts()')).low.length, 1);
  },

  async 'should have words that a person can read in a theme from files with any colors'(open) {
    const page = await open();
    await page.run(contrastInPage);
    // The colors of the page and of the words in the wrong file, a dark tree on a light page and the opposite, and pale words.
    const files = [
      { surface: '0xff202020', text: '0xffffff00', hint: '0xffeeeeee', primary: '0xffffe0e0', onPrimary: '0xffffffff', sidebarBg: '0xff102040', hoverBG3: '0xff000000' },
      { surface: '0xfff0f0f0', text: '0xff101010', hint: '0xff404040', primary: '0xff400000', onPrimary: '0xff300000', sidebarBg: '0xffffe8c0', input: '0xffffffff' },
    ];
    await page.click('Settings');
    await page.click('Upload theme');
    await page.until("document.querySelector('dialog input[type=file]') !== null", 'the place for the files');
    await page.run(`(() => {
      const data = new DataTransfer();
      for (const [place, colors] of ${JSON.stringify(files)}.entries()) data.items.add(new File([JSON.stringify(colors)], place === 0 ? 'Odd.light.json' : 'Odd.dark.json'));
      const field = document.querySelector('dialog input[type=file]');
      field.files = data.files;
      field.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    await page.until("document.documentElement.dataset.colors === 'own'", 'the theme');
    const inBoth = async (what) => {
      for (const isDark of [false, true]) {
        await page.dark(isDark);
        await page.pause(100);
        await page.run(movementsEnd);
        const { count, low } = await page.run('contrast.lowTexts()');
        assert(count > 10, what);
        assert.deepEqual(low, [], `${what}, ${isDark ? 'dark' : 'light'}`);
      }
    };
    await inBoth('The settings');
    await page.press('Escape');
    await page.until("document.querySelector('dialog') === null", 'the page');
    await inBoth('The first page');
    await page.hover('css=.tree .page-text');
    await inBoth('The tree under the pointer');
    await page.add(BOARD, 'Tasks');
    await page.until("document.querySelectorAll('.card').length === 3", 'the cards');
    await inBoth('A board');
  },

  async 'should only color the lines of long code that a person sees'(open) {
    const page = await open();
    await page.add(DOCUMENT, 'Long');
    await page.type('/code');
    await page.until("document.querySelector('.panel .chosen') !== null", 'the menu');
    await page.press('Enter');
    await inLanguage(page, 'JavaScript');
    const code = Array.from({ length: 3000 }, (_, place) => (place === 10 ? '/*' : place === 2900 ? '*/' : `const value${place} = "text"; // comment`)).join('\n');
    await page.run(`(() => { const data = new DataTransfer(); data.setData('text/plain', ${JSON.stringify(code)}); document.querySelector('.document').dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })); })()`);
    const last = "document.querySelector('.document > .block:last-child')";
    await page.until(`${last}.textContent.includes('value2999')`, 'the code');
    const scroll = (share) => page.run(`(() => { let node = document.querySelector('.document'); while (!/auto|scroll/.test(getComputedStyle(node).overflowY)) node = node.parentElement; node.scrollTop = node.scrollHeight * ${share}; })()`);
    // The middle is inside of the comment that a line far over it opened.
    await scroll(0.5);
    await page.becomes(async () => [await coloredInSight(page) > 20, (await colored(page, 'keyword')).length], [true, 0], 'The middle should be a comment.');
    await scroll(1);
    await page.becomes(async () => await coloredInSight(page) > 20 && (await colored(page, 'keyword')).length > 20, true, 'The end should be code again.');
    assert((await colored(page, 'comment')).length < 300);
  },

  async 'should drag blocks, pages, rows, fields and cards'(open) {
    const page = await open();
    const above = ({ x, top }) => ({ x, y: top + 3 });
    await page.add(DOCUMENT, 'Drag');
    await page.lines('One', 'Two', 'Three');
    await page.hover(await page.first('.block', 2));
    await page.drag('css=.handle-grip', above(await page.first('.block', 0)));
    await page.becomes(page.blocks, ['Three', 'One', 'Two']);
    await page.drag(await page.first('.tree .page-text', 1), await page.first('.tree .page-text', 0));
    await page.becomes(() => page.texts('.tree .page-text'), ['Drag', 'Getting started'], 'The page should be inside the other one, which opens.');
    assert((await page.first('.tree .page-text', 1)).left > (await page.first('.tree .page-text', 0)).left);

    await page.add(GRID, 'Rows');
    for (const [place, name] of ['a', 'b', 'c'].entries()) {
      await page.click(await page.box(`document.querySelectorAll('.grid-row')[${place}].querySelector('.cell-text')`));
      await page.type(name);
      await page.press('Enter');
    }
    const rows = () => page.run("[...document.querySelectorAll('.grid-row')].map((node) => node.querySelector('.cell-text')?.textContent)");
    await page.becomes(rows, ['a', 'b', 'c']);
    await page.hover(await page.first('.grid-row', 2));
    await page.drag(await page.first('.row-menu', 2), await page.first('.grid-row', 0));
    await page.becomes(rows, ['c', 'a', 'b']);
    await page.drag(await page.first('.grid-field', 2), await page.first('.grid-field', 1));
    await page.becomes(() => page.texts('.field-text'), ['Name', 'Done', 'Type']);

    await page.add(BOARD, 'Cards');
    const doing = () => page.run("[...document.querySelectorAll('.group')[2].querySelectorAll('.card-title')].map((node) => node.textContent)");
    await page.becomes(doing, []);
    await page.drag('css=.card', await page.first('.group', 2));
    await page.becomes(doing, ['Card 1']);

    // The tabs, whose pinned ones stay before the others.
    for (const name of ['Rows', 'Drag']) {
      await page.click(`Remove, rename, and more...: ${name}`);
      await page.click('Open in a new tab');
      await page.until(`document.querySelector('.tab.chosen .tab-name')?.ariaLabel === '${name}'`, `the tab of ${name}`);
    }
    const tabs = () => page.run("[...document.querySelectorAll('.tab-name')].map((node) => node.ariaLabel)");
    await page.becomes(tabs, ['Cards', 'Rows', 'Drag']);
    await page.drag(await page.first('.tab-name', 2), await page.first('.tab-name', 0));
    await page.becomes(tabs, ['Drag', 'Cards', 'Rows']);
  },

  async 'should change widths with the edges that a person drags, and keep them after a new start'(open, again) {
    let page = await open();
    await withParts(page);
    const parts = {
      tree: ['.beside-tree .edge', "document.querySelector('.tree')"],
      column: ['.block[data-kind="column"] > .line > .edge', "document.querySelector('.block[data-kind=\"column\"]')"],
      cell: ['.block[data-kind="cell"] > .line > .edge', "document.querySelector('.block[data-kind=\"cell\"]')"],
      left: ['.picture > .edge.of-left', "document.querySelector('.picture')"],
      right: ['.picture > .edge.of-right', "document.querySelector('.picture')"],
      field: ['.grid-field > .edge', "document.querySelector('.grid-field')"],
    };
    const lineOf = (selector) => page.run(`[...document.querySelectorAll(${JSON.stringify(selector)})].map((edge) => { const { opacity, width } = getComputedStyle(edge, '::after'); return opacity === '1' ? width : ''; })`);
    // Drags the edge of a part to the side, and gives how much wider the part is.
    const pull = async (part, across) => {
      const [selector, node] = parts[part];
      await page.hover({ x: 5, y: 5 });
      const edge = await page.first(selector);
      const { left, right } = await page.box(node);
      const shown = await lineOf(selector);
      assert(shown.every((each) => each === ''), `The line of the ${part} shows without the pointer: ${shown}.`);
      const place = { x: edge.x, y: edge.y };
      // The place for the pointer is wider than the line, and nothing is over it.
      for (const [beside, height] of [-4, 0, 4].flatMap((each) => [edge.top + 2, edge.y, edge.bottom - 2].map((y) => [each, y]))) {
        const isThere = await page.run(`document.elementFromPoint(${place.x + beside}, ${height}) === document.querySelector(${JSON.stringify(selector)})`);
        assert(isThere, `Something is over the edge of the ${part}, ${beside} pixels beside its line and at ${height}.`);
      }
      await page.hover(place);
      assert.equal((await lineOf(selector))[0], '2px', `The line of the ${part} under the pointer`);
      assert.equal(await page.run(`getComputedStyle(document.querySelector(${JSON.stringify(selector)})).cursor`), 'ew-resize');
      const whileHeld = async () => { assert.equal((await lineOf(selector))[0], '2px', `The line of the ${part} while a person drags it`); };
      await page.drag(place, { x: place.x + across, y: place.y }, { whileHeld });
      await page.pause(150);
      const now = await page.box(node);
      return Math.round(now.right - now.left - right + left);
    };
    const isNear = (given, expected, what, most = 0) => assert(Math.abs(given - expected) <= most, `${what} is ${given}, and not ${expected}.`);

    // From the top to the bottom of the window, over the border of the tree. It gets from 268 to 468 pixels wide.
    const [edge, tree] = [await page.first('.beside-tree .edge'), await page.first('.tree')];
    assert.deepEqual([edge.top, edge.bottom, edge.x], [0, 800, tree.right]);
    assert.equal(await pull('tree', 60), 60);
    assert.equal(await pull('tree', -300), -60);
    assert.equal(await pull('tree', 400), 200);
    assert.equal(await pull('tree', -140), -140);

    // What a column of the page gets, the next one gives, and the third one stays. None has less than a tenth of the page.
    const columns = () => page.run("[...document.querySelectorAll('.block[data-kind=\"column\"]')].map((node) => node.getBoundingClientRect().width)");
    const before = await columns();
    const whole = before[0] + before[1] + before[2];
    isNear(await pull('column', 50), 50, 'The first column', 3);
    const after = await columns();
    isNear(before[1] - after[1], 50, 'What the second column gives', 3);
    isNear(after[2], before[2], 'The third column', 3);
    // A whole drag is one step.
    await page.press('z', { control: true });
    await page.becomes(async () => (await columns()).map(Math.round), before.map(Math.round), 'The columns should be as before.');
    await pull('column', 900);
    isNear((await columns())[1], whole / 10, 'The narrowest column', 3);
    await pull('column', -900);
    isNear((await columns())[0], whole / 10, 'The narrowest column', 3);
    const [bar, block] = [await page.first(parts.column[0]), await page.first('.block[data-kind="columns"] > .inside')];
    assert.deepEqual([bar.top, bar.bottom], [block.top, block.bottom]);

    // The whole column of a table has the line. Its last one is inside of the table.
    assert.equal(await pull('cell', 40), 40);
    await page.hover(await page.first(parts.cell[0], 1));
    assert.deepEqual(await lineOf(parts.cell[0]), ['', '2px', '', '2px']);
    assert.equal(await pull('cell', -400), -164);
    assert.equal(await pull('cell', 100), 100);

    // An image has an edge at each side. In the middle of the page, both sides move.
    isNear(await pull('right', 80), 80, 'The image', 4);
    isNear(await pull('left', 100), -100, 'The image', 4);
    await page.hover(await page.first('.picture'));
    await page.click('Click to open menu. Drag to move');
    await page.click('Color and alignment');
    await page.click('Align center');
    await page.press('Escape');
    await page.until("document.querySelector('.panel, dialog') === null", 'no menu');
    isNear(await pull('right', 40), 80, 'The image in the middle', 4);

    await page.click('css=.tree li:nth-child(2) .page-name');
    await page.until("document.querySelector('.grid') !== null", 'the grid');
    assert.equal(await pull('field', 60), 60);
    assert.equal(await pull('field', -400), -150);
    assert.equal(await pull('field', 35), 35);

    const widths = async (which) => Object.fromEntries(await Promise.all(which.map(async (part) => { const { left, right } = await page.box(parts[part][1]); return [part, Math.round(right - left)]; })));
    const inGrid = await widths(['tree', 'field']);
    await page.click('css=.tree li:first-child .page-name');
    await page.until("document.querySelector('.picture img')?.naturalWidth === 400", 'the image');
    const inDocument = await widths(['tree', 'column', 'cell', 'left']);
    await page.close();
    await again();
    page = await open();
    await page.until("document.querySelector('.picture img')?.naturalWidth === 400", 'the image');
    assert.deepEqual(await widths(['tree', 'column', 'cell', 'left']), inDocument);
    await page.click('css=.tree li:nth-child(2) .page-name');
    await page.until("document.querySelector('.grid') !== null", 'the grid');
    assert.deepEqual(await widths(['tree', 'field']), inGrid);
    assert.equal(inGrid.field, 95);
  },

  async 'should move the edges with the arrows, to the side of the language'(open) {
    const page = await open();
    await withParts(page);
    await page.click('css=.tail');
    await choose(page, 'grid');
    await page.until("document.querySelectorAll('.document .grid-row').length === 3", 'the grid in the document');
    const widthOf = async (selector) => { const { left, right } = await page.first(selector); return Math.round(right - left); };
    const text = () => page.run("document.querySelector('.document').textContent");
    const words = await text();
    // The arrow and the letter go to the edge, and it keeps the focus after the program answers.
    const move = async (edge, part) => {
      const before = await widthOf(part);
      await page.run(`document.querySelector(${JSON.stringify(edge)}).focus()`);
      for (const key of ['ArrowRight', 'ArrowRight', 'x', 'Backspace']) { await page.press(key); await page.pause(100); }
      const now = Number(await page.run('document.activeElement.ariaValueNow'));
      return [await widthOf(part) - before, now];
    };
    assert.deepEqual(await move('.beside-tree .edge', '.tree'), [32, 300]);
    assert.deepEqual(await move('[data-kind="cell"] .edge', '[data-kind="cell"]'), [32, 192]);
    assert.deepEqual(await move('.grid-field .edge', '.grid-field'), [32, 182]);
    const [wider] = await move('[data-kind="column"] .edge', '[data-kind="column"]');
    assert(Math.abs(wider - 32) <= 4, `The column is ${wider} pixels wider.`);
    const [larger] = await move('.of-right', '.picture');
    assert(Math.abs(larger - 32) <= 8, `The image is ${larger} pixels wider.`);
    assert.equal(await text(), words);

    await page.click('Settings');
    await page.run("(() => { const node = [...document.querySelectorAll('select')].find((one) => [...one.options].some((each) => each.textContent === 'العربية')); node.value = [...node.options].find((each) => each.textContent === 'العربية').value; node.dispatchEvent(new Event('change', { bubbles: true })); })()");
    await page.until("document.querySelector('.app').dir === 'rtl'", 'the page from right to left');
    await page.press('Escape');
    await page.until("document.querySelector('dialog') === null", 'the page');
    // The tree is at the right, and its edge at its left. The one of a column is at the left of the column too.
    for (const [edge, part] of [['.beside-tree .edge', '.tree'], ['[data-kind="cell"] .edge', '[data-kind="cell"]'], ['[data-kind="column"] .edge', '[data-kind="column"]'], ['.grid-field .edge', '.grid-field']]) {
      const [line, box, before] = [await page.first(edge), await page.first(part), await widthOf(part)];
      assert(Math.abs(line.x - box.left) <= 6, `The edge is at ${line.x}, and the part starts at ${box.left}.`);
      await page.drag({ x: line.x, y: line.y }, { x: line.x - 40, y: line.y });
      await page.pause(150);
      const more = await widthOf(part) - before;
      assert(Math.abs(more - 40) <= 4, `${part} is ${more} pixels wider.`);
    }
  },

  async 'should only have the edges on a phone that a finger can drag'(open) {
    const desk = await open();
    await withParts(desk);
    await desk.close();
    const page = await open(PHONE);
    await page.until("document.querySelector('.picture img')?.naturalWidth === 400", 'the image');
    const seen = () => page.run("[...document.querySelectorAll('.edge')].filter((edge) => edge.getBoundingClientRect().width > 0).map((edge) => edge.closest('.block, .grid, .app').dataset.kind ?? edge.closest('.block, .grid, .app').className)");
    assert.deepEqual(await seen(), ['image', 'image', 'cell', 'cell', 'cell', 'cell']);
    for (const [edge, part] of [['[data-kind="cell"] .edge', '[data-kind="cell"]'], ['.of-right', '.picture']]) {
      await page.run(`document.querySelector(${JSON.stringify(part)}).scrollIntoView({ block: 'center' })`);
      const [line, box] = [await page.first(edge), await page.first(part)];
      assert.equal(line.right - line.left, 24);
      await page.drag({ x: line.x, y: line.y }, { x: line.x - 60, y: line.y });
      const now = await page.first(part);
      const less = box.right - box.left - now.right + now.left;
      assert(Math.abs(less - 60) <= 3, `${part} is ${less} pixels narrower.`);
    }
    await page.click('css=button.only-small');
    await page.until("document.querySelector('.tree.open')?.getBoundingClientRect().left === 0", 'the tree');
    await page.click('css=.tree li:nth-child(2) .page-name');
    await page.until("document.querySelector('.grid') !== null", 'the grid');
    assert.deepEqual(await seen(), []);
  },

  async 'should tick the box of a card with a finger, and open its row with a press beside it'(open) {
    const desk = await open();
    await desk.add(GRID, 'Rows');
    await desk.click('css=.grid-field:nth-child(3) .field-name');
    await desk.click('Property type: Select');
    await desk.click('URL');
    await desk.press('Escape');
    await desk.until("document.querySelector('dialog') === null", 'the grid');
    await desk.click('css=.grid-row .cell.url .cell-text');
    await desk.type('appflowy.com');
    await desk.press('Enter');
    await desk.until("document.querySelector('.way-out') !== null", 'the link');
    await desk.close();
    const page = await open(PHONE);
    await page.until("document.querySelectorAll('.grid-row').length === 3", 'the rows');
    const boxes = () => page.run("[...document.querySelectorAll('.grid-row .check')].map((node) => node.ariaChecked)");
    const isOpen = () => page.run("document.querySelector('.row-window') !== null");
    await page.click(await page.first('.grid-row .check .box', 1));
    await page.becomes(boxes, ['false', 'true', 'false'], 'The box should be ticked.');
    // The name before the box is part of it, and both are high enough for a finger.
    const cell = await page.first('.grid-row .cell.checkbox', 1);
    assert(cell.bottom - cell.top >= 44 && cell.right - cell.left >= 44);
    for (const place of [{ x: cell.left + 2, y: cell.y }, { x: cell.x, y: cell.bottom - 2 }]) {
      const before = await boxes();
      await page.click(place);
      await page.becomes(async () => (await boxes())[1], before[1] === 'true' ? 'false' : 'true', 'The other state of the box');
    }
    assert.equal(await isOpen(), false);
    // The link goes to its address, and not to the row.
    const link = await page.first('.way-out');
    assert(await page.run(`document.elementFromPoint(${link.x}, ${link.y}).closest('.way-out')?.href === 'https://appflowy.com/'`), 'A press on the sign of the link should be on the link.');
    await page.click({ x: cell.right + 60, y: cell.y });
    await page.becomes(isOpen, true, 'A press beside the box should open the row.');
    assert.deepEqual(await boxes(), ['false', 'true', 'false']);
  },

  async 'should tick the box of a card of a board or a calendar, and open or drag the card from everywhere else'(open) {
    let page = await open();
    // In the window of a row, which closes after it.
    const addFields = async (...kinds) => {
      for (const kind of kinds) {
        const count = await page.run("document.querySelectorAll('.property').length");
        await page.click('Add a new field');
        await page.click(kind);
        await page.until(`document.querySelectorAll('.property').length === ${count + 1}`, `the field ${kind}`);
        // The menu of the new field is open.
        if (await page.run("document.querySelectorAll('dialog').length") > 1) await page.press('Escape');
        await page.pause(150);
      }
      for (let presses = 0; presses < 3 && await page.run("document.querySelector('dialog') !== null"); presses += 1) {
        await page.press('Escape');
        await page.pause(150);
      }
    };
    const boxOf = (card) => `document.querySelectorAll('${card} .check')[0]`;
    const isTicked = (card) => page.run(`${boxOf(card)}.ariaChecked`);
    const isOpen = () => page.run("document.querySelector('.row-window') !== null");
    const close = async () => {
      await page.press('Escape');
      await page.until("document.querySelector('dialog') === null", 'the cards again');
    };
    const cards = () => page.run("[...document.querySelectorAll('.group .cards')].map((group) => [...group.querySelectorAll('.card')].map((card) => `${card.querySelector('.card-title').textContent} ${card.querySelector('.check').ariaChecked}`).join())");

    await page.add(BOARD, 'Work');
    await page.click('css=.card');
    await page.until("document.querySelector('.row-window') !== null", 'the row');
    await addFields('Checkbox', 'Created at');
    await page.until("document.querySelectorAll('.card .check').length === 3", 'a box on each card');
    // A press on another field opens the row.
    await page.click('css=.card .card-field:last-child');
    await page.until("document.querySelector('.row-window') !== null", 'the row');
    await close();
    await page.click(await page.box(`${boxOf('.card')}.querySelector('.box')`));
    await page.becomes(cards, ['', 'Card 1 true,Card 2 false,Card 3 false', '', ''], 'The first box should be ticked.');
    assert.equal(await isOpen(), false);

    // The card and its box are two stops for the keys, one after the other, and no one is inside another one.
    assert.equal(await page.run("document.querySelectorAll(':is(button, [role=\"button\"], [role=\"checkbox\"]) :is(button, [role=\"button\"], [role=\"checkbox\"])').length"), 0);
    const stop = () => page.run('[document.activeElement.role, document.activeElement.ariaLabel ?? document.activeElement.textContent]');
    await page.run("document.querySelector('.card .card-open').focus()");
    assert.deepEqual(await stop(), ['button', 'Card 1']);
    await page.press('Tab');
    assert.deepEqual(await stop(), ['checkbox', 'Checkbox']);
    await page.press(' ');
    await page.becomes(() => isTicked('.card'), 'false', 'The key should tick the box again.');
    assert.deepEqual(await stop(), ['checkbox', 'Checkbox']);
    await page.press('Tab', { shift: true });
    await page.press('Enter');
    await page.until("document.querySelector('.row-window') !== null", 'the row');
    await close();
    assert.deepEqual(await stop(), ['button', 'Card 1']);

    // A drag moves the card and leaves its box as it is, from the box and from the title.
    await page.drag(await page.box(boxOf('.card')), await page.first('.group', 2));
    await page.becomes(cards, ['', 'Card 2 false,Card 3 false', 'Card 1 false', '']);
    // On another card, it goes before that one.
    await page.drag(await page.first('.card .card-title'), await page.box("document.querySelectorAll('.group')[2].querySelector('.card')"));
    await page.becomes(cards, ['', 'Card 3 false', 'Card 2 false,Card 1 false', '']);
    assert.equal(await isOpen(), false);

    await page.addEvent();
    await addFields('Checkbox');
    await page.until("document.querySelector('.day .event .check') !== null", 'the box of the event');
    // Two quick presses tick the box twice, and the day gets no new row, as it does with two presses beside the event.
    const box = await page.box(boxOf('.day .event'));
    await page.click(box);
    await page.becomes(() => isTicked('.day .event'), 'true');
    await page.click(box, { clickCount: 2 });
    await page.becomes(() => isTicked('.day .event'), 'false');
    assert.equal(await page.run("document.querySelectorAll('.day .event').length"), 1);
    assert.equal(await isOpen(), false);
    await page.drag(box, await page.first('.day', 13));
    await page.becomes(() => page.run("[...document.querySelectorAll('.day')].map((day, place) => (day.querySelector('.event') ? place : null)).filter((place) => place !== null)"), [13], 'The event should be on the other day.');
    assert.equal(await isTicked('.day .event'), 'false');
    await page.click('css=.day .event .card-title');
    await page.until("document.querySelector('.row-window') !== null", 'the row of the event');
    await close();
    // The next start opens the last page.
    await page.add(DOCUMENT, 'Last');
    await page.close();

    page = await open(PHONE);
    await page.click('css=button.only-small');
    await page.until("document.querySelector('.tree.open')?.getBoundingClientRect().left === 0", 'the tree');
    await page.click('css=.tree li:nth-child(3) .page-name');
    await page.until("document.querySelector('.card') !== null", 'the board');
    await page.run("document.querySelectorAll('.group')[2].scrollIntoView({ inline: 'end' })");
    const touched = await page.box(boxOf('.card'));
    assert(touched.bottom - touched.top >= 44 && touched.right - touched.left >= 44, 'The box should be high enough for a finger.');
    const first = "document.querySelectorAll('.group')[2].querySelector('.card .check')";
    await page.click(await page.box(first));
    await page.becomes(cards, ['', 'Card 3 false', 'Card 2 true,Card 1 false', ''], 'A finger should tick the box.');
    assert.equal(await isOpen(), false);
    // The card of the group before is in the window too.
    await page.run("document.querySelectorAll('.group')[2].scrollIntoView({ inline: 'center' })");
    const { right, y } = await page.first('.card');
    await page.dragAfterHolding(await page.box(first), { x: right - 5, y });
    await page.becomes(cards, ['', 'Card 2 true,Card 3 false', 'Card 1 false', ''], 'A finger should move the card from its box.');
    // It has the focus, so the board shows all of it.
    await page.becomes(() => page.run('document.activeElement.textContent'), 'Card 2');
    await page.click(await page.box("document.activeElement"));
    await page.until("document.querySelector('.row-window') !== null", 'the row');
    await close();

    // The day of the event has a dot below its number, and the event is in the list below the month.
    await page.click('css=button.only-small');
    await page.until("document.querySelector('.tree.open')?.getBoundingClientRect().left === 0", 'the tree');
    await page.click('css=.tree li:nth-child(2) .page-name');
    await page.until("document.querySelector('.day-mark') !== null", 'the day with an event');
    const [mark, number] = [await page.first('.day-mark'), await page.box("(() => { const range = document.createRange(); range.selectNodeContents([...document.querySelectorAll('.day')].find((day) => day.querySelector('.day-mark')).querySelector('.day-number').lastChild); return range; })()")];
    assert(mark.top >= number.bottom && mark.right - mark.left === 7 && Math.abs(mark.x - number.x) <= 1, `The dot is at ${JSON.stringify(mark)}, and the number at ${JSON.stringify(number)}.`);
    await page.click(mark);
    await page.click(await page.box("document.querySelector('.chosen-day .event .check')"));
    await page.becomes(() => isTicked('.chosen-day .event'), 'true');
    assert.equal(await isOpen(), false);
  },

  async 'should take a card anywhere in a column of a board, and show where it goes'(open) {
    const page = await open();
    await page.add(BOARD, 'Work');
    // The cards of each column. The one that a person drags is in braces where it goes.
    const cards = () => page.run("[...document.querySelectorAll('.group .cards')].map((group) => [...group.childNodes].filter((card) => card.checkVisibility({ visibilityProperty: true })).map((card) => (card.matches('.going') ? `(${card.textContent})` : card.querySelector('.card-title').textContent)).join())");
    const column = (place) => page.first('.group', place);
    const titled = (name) => page.box(`[...document.querySelectorAll('.card-title')].find((title) => title.textContent === '${name}')`);
    const drag = async (name, to, shown, after) => page.dragShowing(await titled(name), to, cards, shown, after);
    await page.becomes(cards, ['', 'Card 1,Card 2,Card 3', '', '']);
    const [doing, done] = [await column(2), await column(3)];
    // An empty column, far below its title, and one with a card, far below that card.
    await drag('Card 1', { x: doing.x, y: 500 }, ['', 'Card 2,Card 3', '(Card 1)', ''], ['', 'Card 2,Card 3', 'Card 1', '']);
    await drag('Card 2', { x: doing.x, y: 750 }, ['', 'Card 3', 'Card 1,(Card 2)', ''], ['', 'Card 3', 'Card 1,Card 2', '']);
    // On another card, it goes before that one. Between two columns, it stays where it showed last.
    await drag('Card 3', await titled('Card 2'), ['', '', 'Card 1,(Card 3),Card 2', ''], ['', '', 'Card 1,Card 3,Card 2', '']);
    await drag('Card 1', { x: (doing.right + done.left) / 2, y: 600 }, ['', '', 'Card 3,Card 2,(Card 1)', ''], ['', '', 'Card 3,Card 2,Card 1', '']);
    // Nothing shows for a card that stays, and nothing changes.
    const undo = () => page.run("[...document.querySelectorAll('button')].filter((node) => node.ariaLabel === 'Undo').map((node) => node.ariaDisabled ?? String(node.disabled))");
    const before = await undo();
    await drag('Card 2', await titled('Card 1'), ['', '', 'Card 3,Card 2,Card 1', ''], ['', '', 'Card 3,Card 2,Card 1', '']);
    assert.deepEqual(await undo(), before);
    // The place that shows is a new element under the pointer, and takes a card at once, also when the browser did not say yet that the
    // pointer is there.
    await page.drag(await titled('Card 1'), await titled('Card 3'), { steps: 2, whileHeld: () => page.becomes(cards, ['', '', '(Card 1),Card 3,Card 2', '']) });
    await page.becomes(cards, ['', '', 'Card 1,Card 3,Card 2', ''], 'A quick drop should move the card.');
    // Each column is as high as the highest one, also when that one is higher than the window.
    await page.run("document.querySelector('.card').style.height = '2000px'");
    const heights = await page.run("[...document.querySelectorAll('.group')].map((group) => group.getBoundingClientRect().height)");
    assert(heights.every((height) => height === heights[0] && height > 2000), `The columns are ${heights.join(', ')} pixels high.`);

    // A board in a document is only as high as its columns, and stays so while a card leaves the highest one.
    await page.add(DOCUMENT, 'Words');
    await choose(page, 'board');
    await page.until("document.querySelectorAll('.document .card').length === 3", 'the board in the document');
    const { x, bottom } = await column(2);
    await drag('Card 1', { x, y: bottom - 5 }, ['', 'Card 2,Card 3', '(Card 1)', ''], ['', 'Card 2,Card 3', 'Card 1', '']);
    await page.close();
    // On a phone, its button for a new row has its words in one line.
    const phone = await open(PHONE);
    await phone.until("document.querySelector('.document .new-record') !== null", 'the board in the document');
    const button = await phone.first('.document .new-record');
    assert(button.bottom - button.top <= 48 && button.right <= PHONE.width, `The button is at ${JSON.stringify(button)}.`);
  },

  async 'should move a column of a board by its title, and change its name with a press on it'(open) {
    let page = await open();
    await page.add(BOARD, 'Work');
    // The names of the columns from left to right, wherever they are in the page. The one that a person drags is in braces.
    const columns = () => page.run("[...document.querySelectorAll('.group:has(.cards)')].sort((one, other) => one.getBoundingClientRect().x - other.getBoundingClientRect().x).map((group) => { const name = group.querySelector('.group-name').textContent; return group.matches('.dragged') ? `(${name})` : name; }).join()");
    const titled = (name) => page.box(`[...document.querySelectorAll('.group-name')].find((title) => title.textContent === '${name}')`);
    const over = async (name) => { const { x } = await titled(name); return { x, y: 500 }; };
    const undo = (name = 'Undo') => page.run(`[...document.querySelectorAll('button')].find((node) => node.ariaLabel === '${name}').disabled`);
    const drag = async (name, to, shown, after) => page.dragShowing(await titled(name), to, columns, shown, after);
    await page.becomes(columns, 'No Status,To Do,Doing,Done');
    // It takes the place of the column under the pointer, to both sides. The one without a value moves too, as in the original.
    await drag('To Do', await over('Doing'), 'No Status,Doing,(To Do),Done', 'No Status,Doing,To Do,Done');
    assert.equal(await page.run("[...document.querySelectorAll('.group')].find((group) => group.textContent.includes('To Do')).querySelectorAll('.card').length"), 3);
    // One step brings everything back.
    await page.click('Undo');
    await page.becomes(columns, 'No Status,To Do,Doing,Done');
    assert.equal(await undo(), true);
    await drag('Doing', await over('No Status'), '(Doing),No Status,To Do,Done', 'Doing,No Status,To Do,Done');
    await drag('No Status', await over('To Do'), 'Doing,To Do,(No Status),Done', 'Doing,To Do,No Status,Done');
    // Away and back to its own place, which changes nothing.
    await page.click('Undo');
    await page.becomes(columns, 'Doing,No Status,To Do,Done');
    const [own, next] = [await titled('Doing'), await over('No Status')];
    await page.drag(own, next, { whileHeld: async () => {
      await page.becomes(columns, 'No Status,(Doing),To Do,Done');
      await page.holdDragged({ x: own.x, y: 500 }, 300);
      await page.becomes(columns, '(Doing),No Status,To Do,Done');
      // The mouse comes up where it is.
      Object.assign(next, { x: own.x });
    } });
    await page.becomes(columns, 'Doing,No Status,To Do,Done');
    assert.equal(await undo('Redo'), false, 'A change would take what comes after the undo away.');
    await page.close();

    // The last column is outside of a narrow window. At the edge, the board scrolls to it.
    page = await open({ width: 900, height: 700 });
    await page.until("document.querySelectorAll('.card').length === 3", 'the board');
    const { right } = await page.first('.board');
    const isOutside = async () => (await titled('Done')).left > right;
    assert(await isOutside());
    await page.drag(await titled('Doing'), { x: right - 6, y: 400 }, { whileHeld: async () => {
      await page.holdDragged({ x: right - 6, y: 400 }, 2500);
      await page.becomes(columns, 'No Status,To Do,Done,(Doing)', 'The board should scroll to its last column.');
    } });
    await page.becomes(columns, 'No Status,To Do,Done,Doing');
    assert.equal(await isOutside(), false);

    // A press on the title of an option gives a field with the whole name selected.
    const naming = "document.querySelector('input.group-name')";
    const press = async (name) => {
      await page.run(`[...document.querySelectorAll('.group-name')].find((title) => title.textContent === '${name}').scrollIntoView({ inline: 'center' })`);
      await page.click(await titled(name));
    };
    const startNaming = async (name) => {
      await press(name);
      await page.until(`document.activeElement === ${naming}`, `the field for the name ${name}`);
    };
    await startNaming('Doing');
    // With the pointer, a person selects letters and moves no column.
    assert.equal(await page.run(`${naming}.closest('.group').draggable`), false);
    await page.type('In work');
    await page.press('Enter');
    await page.becomes(columns, 'No Status,To Do,Done,In work');
    // It keeps what a person wrote when they go on somewhere else, and an empty name is none.
    await startNaming('Done');
    await page.type('Ready');
    await page.click('css=.new-group input');
    await page.becomes(columns, 'No Status,To Do,Ready,In work');
    await startNaming('Ready');
    await page.press('Backspace');
    await page.press('Enter');
    await page.becomes(columns, 'No Status,To Do,Ready,In work');
    // With the keys, and never for the column without a value.
    await page.run("[...document.querySelectorAll('.group-name')].find((title) => title.textContent === 'Ready').focus()");
    await page.press('Enter');
    await page.until(`document.activeElement === ${naming}`, 'the field for the name');
    await page.type('Done');
    await page.press('Enter');
    await page.becomes(columns, 'No Status,To Do,Done,In work');
    await press('No Status');
    assert.equal(await page.run(`${naming} === null`), true);
    await page.close();

    // The same with a finger: a press on the title, and a drag after it stays there for a moment.
    page = await open(PHONE);
    await page.until("document.querySelectorAll('.card').length === 3", 'the board');
    await page.run("document.querySelectorAll('.group')[1].scrollIntoView({ inline: 'center' })");
    const title = await titled('To Do');
    assert(title.bottom - title.top >= 44, 'The title should be high enough for a finger.');
    await page.dragAfterHolding(title, { x: (await page.first('.group', 0)).right - 10, y: 500 });
    await page.becomes(columns, 'To Do,No Status,Done,In work', 'A finger should move the column.');
    await startNaming('To Do');
    await page.type('Later');
    await page.press('Enter');
    await page.becomes(columns, 'Later,No Status,Done,In work');
  },

  async 'should take back and repeat a change with the same keys in each view, from what a person moved'(open) {
    const page = await open();
    const focused = () => page.run("[document.activeElement.className.split(' ').at(-1), document.activeElement.textContent].join(' ')");
    const undo = () => page.press('z', { control: true });
    // Every key: back, again, back, again.
    const goBackAndForth = async (read, before, after) => {
      await page.becomes(read, after);
      for (const [key, options, expected] of [['z', {}, before], ['z', { shift: true }, after], ['z', {}, before], ['y', {}, after]]) {
        await page.press(key, { control: true, ...options });
        await page.becomes(read, expected, `After Ctrl${options.shift ? '+Shift' : ''}+${key}`);
      }
    };
    const box = (code) => page.box(code);
    const named = (selector, name) => box(`[...document.querySelectorAll('${selector}')].find((node) => node.textContent === '${name}')`);

    await page.add(BOARD, 'Work');
    const cards = () => page.run("[...document.querySelectorAll('.group .cards')].map((group) => [...group.querySelectorAll('.card-title')].map((title) => title.textContent).join())");
    const doing = await page.first('.group', 2);
    await page.drag(await named('.card-title', 'Card 1'), { x: doing.x, y: 400 });
    await page.becomes(focused, 'card-open Card 1', 'The moved card should have the focus.');
    // The card is another element after each step, and the keys go on.
    await goBackAndForth(cards, ['', 'Card 1,Card 2,Card 3', '', ''], ['', 'Card 2,Card 3', 'Card 1', '']);
    const columns = () => page.run("[...document.querySelectorAll('.group-name')].map((title) => title.textContent).join()");
    await page.drag(await named('.group-name', 'Doing'), await page.first('.group', 1));
    await page.becomes(focused, 'group-name Doing', 'The title of the moved column should have the focus.');
    await goBackAndForth(columns, 'No Status,To Do,Doing,Done', 'No Status,Doing,To Do,Done');
    await page.drag(await named('.group-name', 'No Status'), await page.first('.group', 1));
    await page.becomes(focused, 'group-name No Status');
    await goBackAndForth(columns, 'No Status,Doing,To Do,Done', 'Doing,No Status,To Do,Done');
    // A new name, and the focus on its title after Enter.
    await page.click(await named('.group-name', 'Doing'));
    await page.until("document.activeElement.matches('input.group-name')", 'the field for the name');
    await page.type('In work');
    // In the field, the keys are for its letters.
    await undo();
    assert.equal(await columns(), ',No Status,To Do,Done');
    await page.press('a', { control: true });
    await page.type('Next');
    await page.press('Enter');
    await page.becomes(focused, 'group-name Next');
    await goBackAndForth(columns, 'Doing,No Status,To Do,Done', 'Next,No Status,To Do,Done');
    // On an empty place of the board, nothing has the focus. In the tree, the keys are not for the board.
    await page.click({ x: doing.x, y: 700 });
    assert.equal(await page.run('document.activeElement === document.body'), true);
    await undo();
    await page.becomes(columns, 'Doing,No Status,To Do,Done');
    await page.press('y', { control: true });
    await page.becomes(columns, 'Next,No Status,To Do,Done');
    await page.run("document.querySelector('.tree .page-name').focus()");
    await undo();
    await page.pause(200);
    assert.equal(await columns(), 'Next,No Status,To Do,Done');

    // The title of a new page has the focus, also when the page before has no name either.
    await page.click('Add a new page');
    await page.click(`css=dialog .actions li:nth-child(${BOARD}) button`);
    await page.until("document.querySelector('dialog') === null && document.activeElement?.matches('.title-text')", 'the page without a name');
    await page.add(GRID, 'Rows');
    for (const [place, name] of ['a', 'b'].entries()) {
      await page.click(await box(`document.querySelectorAll('.grid-row')[${place}].querySelector('.cell-text')`));
      await page.type(name);
      await page.press('Enter');
    }
    const rows = () => page.run("[...document.querySelectorAll('.grid-row')].map((node) => node.querySelector('.cell-text')?.textContent).join()");
    await page.becomes(rows, 'a,b,');
    await page.hover(await page.first('.grid-row', 1));
    await page.drag(await page.first('.row-menu', 1), await page.first('.grid-row', 0));
    await page.becomes(() => page.run("document.activeElement.closest('.grid-row')?.querySelector('.cell-text').textContent"), 'b', 'The moved row should have the focus.');
    await goBackAndForth(rows, 'a,b,', 'b,a,');
    const fields = () => page.run("[...document.querySelectorAll('.field-text')].map((node) => node.textContent).join()");
    await page.drag(await page.first('.grid-field', 2), await page.first('.grid-field', 1));
    await page.becomes(focused, 'field-name Done');
    await goBackAndForth(fields, 'Name,Type,Done', 'Name,Done,Type');
    // A cell that a person writes in keeps the keys, and the grid has them again after that.
    await page.click(await box("document.querySelectorAll('.grid-row')[2].querySelector('.cell-text')"));
    await page.type('cd');
    await undo();
    await page.pause(200);
    assert.deepEqual([await fields(), await page.run("document.activeElement.matches('.cell-input')")], ['Name,Done,Type', true]);

    await page.addEvent();
    await page.press('Escape');
    await page.until("document.querySelector('dialog') === null", 'the calendar again');
    const day = () => page.run("[...document.querySelectorAll('.day')].findIndex((each) => each.querySelector('.event') !== null)");
    await page.drag('css=.day .event', await page.first('.day', 13));
    await page.becomes(focused, 'card-open Untitled');
    await goBackAndForth(day, 11, 13);

    // In a document, the keys are for the text or for the board, where the person is.
    await page.add(DOCUMENT, 'Words');
    await page.type('Before');
    await page.press('Enter');
    await choose(page, 'board');
    await page.until("document.querySelectorAll('.document .card').length === 3", 'the board in the document');
    const third = await page.first('.group', 2);
    await page.drag(await named('.card-title', 'Card 1'), { x: third.x, y: third.bottom - 5 });
    await goBackAndForth(cards, ['', 'Card 1,Card 2,Card 3', '', ''], ['', 'Card 2,Card 3', 'Card 1', '']);
    assert.equal((await page.blocks())[0], 'Before');
    await page.click('css=.document .text');
    await page.press('End');
    await page.type('!');
    await page.becomes(async () => (await page.blocks())[0], 'Before!');
    await undo();
    await page.becomes(async () => (await page.blocks())[0].startsWith('Before!'), false, 'The document should take back its own change.');
    assert.deepEqual(await cards(), ['', 'Card 2,Card 3', 'Card 1', '']);
  },

  async 'should have nothing over what a person presses'(open) {
    const check = async (page, name, allowed) => {
      await page.run(movementsEnd);
      const { count, covered } = await page.run(coveredInPage(allowed));
      assert.deepEqual(covered, [], `What a person cannot press in ${name}`);
      assert(count > 0, `There is nothing to press in ${name}.`);
    };
    const page = await open();
    await withParts(page);
    await check(page, 'the document');
    await page.click('css=[data-kind="cell"] .text');
    await check(page, 'the table with the caret');
    for (const [place, name, sign] of [[GRID, 'the grid', '.grid-row'], [BOARD, 'the board', '.card'], [4, 'the calendar', '.day']]) {
      await page.click('Add a new page');
      await page.click(`css=dialog .actions li:nth-child(${place}) button`);
      await page.until(`document.querySelector('dialog') === null && document.querySelector(${JSON.stringify(sign)}) !== null`, name);
      await check(page, name);
    }
    for (const name of ['Search', 'Notifications', 'Settings', 'Workspace', 'Switch workspace', 'Add a new page', 'Remove, rename, and more...']) {
      await page.click(name);
      await page.until("document.querySelector('.sheet') !== null", name);
      await check(page, name);
      await page.press('Escape');
      await page.until("document.querySelector('.sheet') === null", `no ${name}`);
    }
    await page.click('Trash');
    await check(page, 'the trash');
    // The next start opens the last page.
    await page.click('css=.tree li:nth-child(4) .page-name');
    await page.until("document.querySelector('.document') !== null", 'the document');
    await page.close();
    const small = await open(PHONE);
    for (const place of [1, 2, 3, 4, 5]) {
      await small.click('css=button.only-small');
      await small.until("document.querySelector('.tree.open')?.getBoundingClientRect().left === 0", 'the tree');
      await check(small, 'the tree of a phone');
      await small.click(`css=.tree li:nth-child(${place}) .page-name`);
      await small.until("document.querySelector('.tree.open') === null", 'the page');
      await small.pause(300);
      // A press on a card opens its row, and its box and its menu are over that.
      await check(small, `the page ${place} of a phone`, '.open-row');
    }
  },

  async 'should close what is open over the window of a row before the window'(open) {
    const page = await open();
    await page.add(GRID, 'Rows');
    const isOpen = () => page.run("[document.querySelector('.row-window')?.open ?? false, document.querySelector('.panel') !== null, document.querySelectorAll('.sheet').length]");
    await page.openRow(0);
    await page.becomes(isOpen, [true, false, 0]);
    // The title has the caret, and Enter goes to the document.
    await page.type('Walk');
    await page.press('Enter');
    await page.type('Water /');
    await page.becomes(isOpen, [true, true, 0]);
    await page.hasMenuBelowCaret('/');
    await page.press('Escape');
    await page.becomes(isOpen, [true, false, 0]);
    await page.click(await page.box("document.querySelector('.row-window .row-bar .icon:nth-child(2)')"));
    await page.becomes(isOpen, [true, false, 1]);
    await page.press('Escape');
    await page.becomes(isOpen, [true, false, 0]);
    await page.press('Escape');
    await page.becomes(isOpen, [false, false, 0]);
    await page.becomes(() => page.run("document.querySelector('.grid-row .cell-text').textContent"), 'Walk');
    // A press beside the window closes it too.
    await page.openRow(0);
    await page.becomes(isOpen, [true, false, 0]);
    await page.click({ x: 20, y: 400 });
    await page.becomes(isOpen, [false, false, 0]);
  },

  async 'should show the cover of a page from one side to the other and up to the bar'(open) {
    const first = await open();
    await first.run("[...document.querySelectorAll('.title-icon')].find((node) => node.textContent === 'Add Cover').click()");
    await first.until("document.querySelector('.cover-choice') !== null", 'the covers');
    await first.run("document.querySelector('.cover-choice').click()");
    await first.until("document.querySelector('.title > .cover') !== null", 'the cover');
    await first.close();
    for (const [width, isPhone] of [[1280, false], [2400, false], [390, true]]) {
      const page = await open({ width, height: 800, isPhone });
      await page.until("document.querySelector('.title > .cover') !== null", 'the cover');
      for (const isHidden of width > 720 ? [false, true] : [false]) {
        const isLike = `(document.querySelector('.without-tree') !== null) === ${isHidden}`;
        if (width > 720 && !await page.run(isLike)) await page.run(`document.querySelector('${isHidden ? '.tree .quiet-button' : '.bar > .icon'}').click()`);
        await page.until(width > 720 ? isLike : 'true', 'the tree');
        const [cover, main, bar] = [await page.first('.title > .cover'), await page.first('.app main'), await page.first('.bar')];
        assert(cover.left <= main.left && cover.right >= main.left + await page.run("document.querySelector('.app main').clientWidth"), `The cover goes from ${cover.left} to ${cover.right}, and the page from ${main.left} to ${main.right}.`);
        assert(Math.abs(cover.top - bar.bottom) < 1, `The cover starts at ${cover.top}, and the bar ends at ${bar.bottom}.`);
      }
      await page.close();
    }
  },

  async 'should show each sheet from one edge of a phone to the other'(open) {
    const page = await open(PHONE);
    const press = async (name) => {
      const isThere = await page.run(`(() => { const node = [...document.querySelectorAll('button')].findLast((one) => [one.getAttribute('aria-label') ?? one.textContent.trim(), one.title].includes(${JSON.stringify(name)})); node?.click(); return node !== undefined; })()`);
      assert(isThere, `There is no button ${name}.`);
      await page.pause(150);
    };
    const check = async (names) => {
      for (const name of names) {
        for (const each of name) await press(each);
        await page.until("document.querySelector('.sheet') !== null", name.join(', '));
        await page.run(movementsEnd);
        const [sheet, isWider] = await page.run("(() => { const node = [...document.querySelectorAll('.sheet')].at(-1); const { left, right, bottom } = node.getBoundingClientRect(); return [[left, right, bottom], node.scrollWidth > node.clientWidth]; })()");
        assert.deepEqual([sheet, isWider], [[0, PHONE.width, PHONE.height], false], `The sheet after ${name.join(', ')}`);
        // The ones that the settings opened go back to them.
        for (let presses = 0; presses < 2 && await page.run("document.querySelector('.sheet') !== null"); presses += 1) {
          await page.press('Escape');
          await page.pause(150);
        }
        await page.until("document.querySelector('.sheet') === null", `no sheet after ${name.join(', ')}`);
      }
    };
    const menu = 'Remove, rename, and more...';
    await check([
      ['Add a new page'], [menu], [menu, 'Rename'], [menu, 'Change icon'], [menu, 'Change Cover'], [menu, 'Move to'], [menu, 'Export'], ['Search'], ['Notifications'],
      ['Workspace'], ['Workspace', 'Create a new space'], ['Switch workspace'], ['Switch workspace', 'Rename workspace'], ['Switch workspace', 'Icon of the workspace'], ['Switch workspace', 'Move the data to another folder'],
      ['Settings'], ['Settings', 'Manage data'], ['Settings', 'Notifications'], ['Settings', 'Other sites'], ['Settings', 'Shortcuts'], ['Settings', 'Upload theme'], ['Settings', 'Fonts of Google'],
    ]);
    await press('Workspace');
    await press('Create a new space');
    await press('Create');
    await page.until("document.querySelector('.sheet') === null", 'the new space');
    await check([['Manage Space'], ['Manage Space', 'Background color'], ['Manage Space', 'Delete Space']]);
    await press('New page');
    await page.until("document.activeElement?.matches('.title-text')", 'the new page');
    await press(menu);
    await press('Delete');
    await press('Trash');
    await check([['Delete All'], ['Restore All'], ['Delete permanently']]);
    await press('Add a new page');
    await press('Board');
    await page.until("document.querySelectorAll('.card').length === 3", 'the cards');
    await check([['Filter'], ['Sort'], ['Group by'], ['Properties'], ['Properties', 'Status'], ['Edit View'], ['New view'], ['Group']]);
  },

  async 'should move nothing for a person who wants less movement'(open) {
    // The names of the movements that take some time, which the page notes in each picture that it draws.
    const listen = `(() => {
      globalThis.moved = new Set();
      const look = () => {
        for (const one of document.getAnimations()) if (one.effect.getComputedTiming().endTime > 0) moved.add(one.animationName ?? one.transitionProperty);
        requestAnimationFrame(look);
      };
      look();
    })()`;
    const movements = async (options, act) => {
      const page = await open(options);
      await page.run(listen);
      await act(page);
      const moved = await page.run('[...moved].sort()');
      await page.close();
      return moved;
    };
    const wide = async (page) => {
      await page.hover('css=.tree .page-name');
      await page.click('Settings');
      await page.pause(300);
      await page.press('Escape');
      await page.click('Add a new page');
      await page.pause(300);
      await page.press('Escape');
      await page.hover('css=.document .text');
      await page.run("(() => { const node = document.querySelector('.document .text'); document.querySelector('.document').focus(); getSelection().selectAllChildren(node); })()");
      await page.until("document.querySelector('.toolbar.for-letters') !== null", 'the toolbar');
      await page.pause(300);
    };
    const small = async (page) => {
      await page.click('Open sidebar');
      await page.pause(300);
      await page.click('css=.tree > header > .only-small');
      await page.pause(300);
    };
    assert.deepEqual(await movements({}, wide), ['appears', 'background-color', 'menu-appears', 'opacity', 'toolbar-appears']);
    assert.deepEqual(await movements(PHONE, small), ['appears', 'background-color', 'transform', 'visibility']);
    assert.deepEqual(await movements({ isStill: true }, wide), []);
    assert.deepEqual(await movements({ ...PHONE, isStill: true }, small), []);
  },

  async 'should say that the program does not answer until it does, and that a page started again, with nothing in the way of a press'(open, again, app) {
    for (const options of [{}, PHONE]) {
      const page = await open(options);
      const said = () => page.run("[...document.querySelectorAll('.connection > p')].filter((node) => node.checkVisibility({ visibilityProperty: true })).map((node) => node.className)");
      assert.deepEqual(await said(), []);
      await page.click('css=.tail');
      process.kill(app().pid, 'SIGSTOP');
      try {
        await page.type('While it is away');
        for (const end = Date.now() + 20_000; (await said()).length === 0 && Date.now() < end;) await page.pause(100);
        assert.deepEqual(await said(), ['lost']);
        const box = await page.first('.connection > .lost');
        const { width, height } = await page.run('({ width: innerWidth, height: innerHeight })');
        assert(box.left >= 0 && box.right <= width && box.bottom < height, JSON.stringify(box));
        assert.equal(await page.run(`document.elementFromPoint(${box.x}, ${box.y}).closest('.connection')`), null);
      } finally {
        process.kill(app().pid, 'SIGCONT');
      }
      for (const end = Date.now() + 20_000; (await said()).length > 0 && Date.now() < end;) await page.pause(100);
      assert.deepEqual(await said(), []);
      assert((await page.blocks()).some((text) => text.includes('While it is away')));
      await page.run("document.documentElement.setAttribute('data-unanswered', '')");
      assert.deepEqual(await said(), ['anew']);
      await page.close();
    }
  },

  async 'should have the toolbar at the bottom and rows as cards on a phone'(open) {
    const desk = await open();
    await desk.add(DOCUMENT, 'Words');
    await desk.type('Some words');
    await desk.add(GRID, 'Rows');
    await desk.pause(300);
    await desk.close();
    const page = await open(PHONE);
    await page.until("document.querySelectorAll('.grid-row').length === 3", 'the rows');
    const card = await page.first('.grid-row');
    assert(card.left >= 0 && card.right <= 390);
    // A row without a name says so, and a box says which field it is.
    const shown = (selector) => page.run(`getComputedStyle(document.querySelector(${JSON.stringify(selector)}), '::before').content`);
    assert.equal(await shown('.grid-row .cell:nth-child(2)'), '"Untitled"');
    assert.equal(await shown('.grid-row .cell:nth-child(4)'), '"Done"');
    assert.equal(await page.run('document.documentElement.scrollWidth'), 390);
    await page.click('css=button.only-small');
    await page.until("document.querySelector('.tree.open')?.getBoundingClientRect().left === 0", 'the tree');
    await page.click('css=.tree li:nth-child(2) .page-name');
    await page.until("document.querySelector('.block .text') !== null && getComputedStyle(document.querySelector('.tree')).visibility === 'hidden'", 'the document');
    await page.click('css=.block .text');
    await page.until("(document.querySelector('.toolbar')?.getBoundingClientRect().bottom ?? 0) === innerHeight", 'the toolbar at the bottom');
    const small = await page.run("[...document.querySelectorAll('.toolbar button')].filter((node) => node.getBoundingClientRect().height < 44).length");
    assert.equal(small, 0);
  },
};

let hasFailed = false;
const browser = await openBrowser();
try {
  for (const [name, test] of Object.entries(tests).filter(([each]) => each.includes(chosen))) {
    const folder = await newFolder();
    let app = await start(folder);
    const pages = [];
    const open = async (options) => {
      const page = helped(await browser.page(app.address, options));
      pages.push(page);
      // What the page shows without its script.
      if (options?.held) return page;
      await page.until("document.querySelector('[data-joined] .document, [data-joined] .grid, [data-joined] .board') !== null", 'the app');
      return page;
    };
    // The app stops and starts with the same files.
    const again = async () => {
      await app.stop();
      app = await start(folder);
    };
    try {
      await test(open, again, () => app);
      assert.deepEqual(pages.flatMap(({ problems }) => problems), [], 'The browser found something wrong.');
      console.log(`passed ${name}`);
    } catch (problem) {
      hasFailed = true;
      console.log(`FAILED ${name}\n${problem.stack}`);
    } finally {
      await app.stop();
    }
  }
} finally {
  await browser.close();
}
process.exit(hasFailed ? 1 : 0);
