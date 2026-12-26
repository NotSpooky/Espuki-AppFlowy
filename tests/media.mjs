// Images and files of a person, from the page to the folder of the workspace and back, over the real server:
//
//   node tests/media.mjs <program built from backend/browser.espuki> [part of the name of a test]

import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Clipboard } from './tools/dom.mjs';
import { inNewPage, newFolder, openPage, runTests, start } from './tools/app.mjs';

const program = process.argv[2];
assert(program, 'Write the path of the program.');

const inPage = (act, options) => inNewPage(program, act, options);

// A picture of one pixel, and after it as many bytes as a test needs. No reader of PNG looks at them.
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const picture = (size = pixel.length) => Buffer.concat([pixel, Buffer.alloc(size - pixel.length, 7)]);

const files = async (folder) => (await readdir(join(folder, 'files'))).filter((name) => /\.(png|jpg|gif|webp|avif|bmp|svg|mp4|webm|wav|file)$/.test(name));

// What a person pastes when they copied a file or a part of the screen.
function copiedFile(name, bytes) {
  const clipboard = new Clipboard();
  clipboard.files = [new File([bytes], name)];
  return clipboard;
}

async function pick(page, label, name, bytes) {
  const field = page.field(label);
  field.files = [new File([bytes], name)];
  field.dispatch('change');
}

const shownBytes = async (page) => Buffer.from(await (await fetchBlob(page.all('img')[0].getAttribute('src'))).arrayBuffer());

// The address of a file in the memory of the page.
const { resolveObjectURL } = await import('node:buffer');
const fetchBlob = async (address) => resolveObjectURL(address);

const tests = {
  async 'should keep a pasted image and show it again'() {
    const bytes = picture(300_000);
    await inPage(async (page, writer, folder) => {
      writer.type('Look');
      await page.shows('p Look|');
      writer.paste(copiedFile('../../evil.html', bytes));
      await page.until(() => page.plain() === 'p Look\nimage blob\np', 'the image');
      const [name] = await files(folder);
      // The name is one of the app, and the type is the one of the first bytes.
      assert.match(name, /^[0-9a-z-]+\.png$/);
      assert.deepEqual(await readFile(join(folder, 'files', name)), bytes);
      assert.deepEqual(await shownBytes(page), bytes);
      assert.equal((await fetchBlob(page.all('img')[0].getAttribute('src'))).type, 'image/png');
    });
  },

  async 'should put several images in a gallery, and change their order and their layout'() {
    await inPage(async (page, writer, folder) => {
      writer.type('/gallery');
      await page.until(() => page.panel('Blocks')?.textContent.includes('Photo gallery'), 'the menu');
      writer.press('Enter');
      await page.until(() => page.field('Add images'), 'the panel');
      assert.equal(page.plain(), 'gallery 0 images\np');
      // Three images of different sizes at once, and a text that is no image.
      const field = page.field('Add images');
      assert(field.hasAttribute('multiple'));
      field.files = [300, 400, 500].map((size) => new File([picture(size)], `${size}.png`)).concat(new File(['words'], 'notes.txt'));
      field.dispatch('change');
      await page.until(() => page.plain() === 'gallery 3 images\np', 'the images');
      assert.equal((await files(folder)).length, 3);
      const small = () => page.all('.gallery-choice').map((node) => node.querySelector('img')).filter(Boolean);
      const sizes = async () => {
        const addresses = small().map((node) => node.getAttribute('src'));
        return Promise.all(addresses.map(async (address) => (await fetchBlob(address)).size));
      };
      await page.until(() => small().length === 3, 'the small images');
      assert.deepEqual(await sizes(), [300, 400, 500]);
      page.press('Move up: Image 3');
      await page.until(() => small().length === 3, 'the images again');
      for (let turn = 0; turn < 100 && String(await sizes()) !== '300,500,400'; turn += 1) await new Promise((resolve) => { setTimeout(resolve, 10); });
      assert.deepEqual(await sizes(), [300, 500, 400]);
      page.press('Remove this image: Image 1');
      await page.until(() => page.plain() === 'gallery 2 images\np', 'two images');
      page.press('Grid', -1);
      await page.until(() => page.plain() === 'gallery grid 2 images\np', 'the grid of images');
    });
  },

  async 'should put an image of the internet in a gallery, and open the images that the page shows over the whole screen'() {
    await inPage(async (page, writer) => {
      writer.type('/gallery');
      await page.until(() => page.panel('Blocks')?.textContent.includes('Photo gallery'), 'the menu');
      writer.press('Enter');
      await page.until(() => page.field('Add images'), 'the panel');
      const field = page.field('Add images');
      field.files = [300, 400].map((size) => new File([picture(size)], `${size}.png`));
      field.dispatch('change');
      await page.until(() => page.plain() === 'gallery 2 images\np', 'the images');
      page.fill('Image URL', 'nothing');
      page.field('Image URL').parentNode.dispatch('submit');
      page.fill('Image URL', 'https://appflowy.com/a.png');
      page.field('Image URL').parentNode.dispatch('submit');
      await page.until(() => page.plain() === 'gallery 3 images\np', 'the image of the internet');
      // The panel stays for the next one.
      await page.until(() => page.field('Image URL').value === '', 'an empty field');
      const viewer = () => globalThis.document.body.querySelector('.viewer');
      const press = (key) => viewer().dispatch('keydown', { key, ctrlKey: false, metaKey: false, altKey: false });
      const place = () => viewer().querySelector('.viewer-bar').textContent;
      await page.until(() => page.all('.gallery-large')[0].querySelector('img'), 'the large image');
      page.all('.gallery-large')[0].querySelector('.picture-open').dispatch('click');
      // The person did not ask for the one of the internet, so only two are there.
      await page.until(() => viewer()?.querySelector('img').getAttribute('src'), 'the first image');
      assert.equal(place(), '1 / 2100 %');
      press('ArrowRight');
      press('ArrowRight');
      await page.until(() => place() === '2 / 2100 %', 'the last image');
      press('+');
      assert.equal(place(), '2 / 2125 %');
      for (let turn = 0; turn < 30; turn += 1) press('-');
      assert.equal(place(), '2 / 250 %');
      press('0');
      assert.equal(place(), '2 / 2100 %');
      viewer().querySelectorAll('button').at(-1).dispatch('click');
      assert.equal(viewer(), null);
    });
  },

  async 'should choose an image in the menu, change its width and align it'() {
    await inPage(async (page, writer) => {
      writer.type('/image');
      await page.until(() => page.panel('Blocks')?.textContent.includes('Image'), 'the menu');
      writer.press('Enter');
      await page.until(() => page.field('Choose an image'), 'the panel');
      await pick(page, 'Choose an image', 'cat.png', picture());
      await page.until(() => page.plain() === 'image blob\np', 'the image');
      const [side] = page.all('.picture')[0].querySelectorAll('.edge');
      side.dispatch('pointerdown', { clientX: 500, pointerId: 1 });
      side.dispatch('pointermove', { clientX: 250 });
      side.dispatch('pointerup', { clientX: 250 });
      await page.until(() => page.plain() === 'image blob 50%\np', 'half of the width');
      page.all('.picture')[0].dispatch('pointermove', { pointerType: 'mouse' });
      page.press('Click to open menu. Drag to move');
      await page.until(() => page.offers('Duplicate'), 'the menu of the block');
      // The toolbar has another one, for the selected letters.
      page.press('Color and alignment', -1);
      await page.until(() => page.offers('75%'), 'the widths');
      page.press('75%');
      page.press('Align center');
      await page.until(() => page.plain() === 'image blob 75% center\np', 'the look');
    });
  },

  async 'should use an image as the icon of a page and of a callout, and keep it'() {
    const folder = await newFolder();
    let app = await start(program, folder);
    let page = await openPage(app.line.replace('Open ', ''));
    try {
      await page.until(() => page.outline().startsWith('h1 Welcome'), 'the first page');
      await page.add();
      await page.shows('p');
      page.press('Add icon');
      await page.until(() => page.dialog(), 'the picker');
      page.press('Upload');
      await page.until(() => page.field('Choose an image'), 'the field for an image');
      await pick(page, 'Choose an image', 'logo.png', picture());
      await page.until(() => !page.dialog() && page.all('.page-icon').some((node) => node.querySelector('img')), 'the image in the tree');
      page.writer.put(0, 0);
      page.writer.type('/callout');
      await page.until(() => page.panel('Blocks')?.textContent.includes('Callout'), 'the menu');
      page.writer.press('Enter');
      await page.until(() => page.all('.callout-icon').length === 1, 'the callout');
      page.all('.callout-icon')[0].click();
      await page.until(() => page.panel('Change icon'), 'the picker of the callout');
      page.press('Upload');
      await page.until(() => page.field('Choose an image'), 'the field for an image');
      await pick(page, 'Choose an image', 'other.png', picture(5000));
      await page.until(() => page.all('.callout-icon')[0].querySelector('img') && !page.panel('Change icon'), 'the image in the callout');
      assert.equal((await files(folder)).length, 2);
      await page.leave();
      await app.stop();
      app = await start(program, folder);
      page = await openPage(app.line.replace('Open ', ''));
      await page.until(() => page.all('.callout-icon')[0]?.querySelector('img') && page.all('.page-icon').some((node) => node.querySelector('img')), 'both images again');
      assert.equal((await files(folder)).length, 2);
    } finally {
      page.close();
      await app.stop();
    }
  },

  async 'should play a video and a sound of the person, and say when the browser cannot'() {
    const film = Buffer.concat([Buffer.from([0, 0, 0, 32]), Buffer.from('ftypisom'), Buffer.alloc(200_000, 7)]);
    await inPage(async (page, writer, folder) => {
      writer.type('Look');
      await page.shows('p Look|');
      writer.paste(copiedFile('film.txt', film));
      await page.until(() => page.all('video').length === 1, 'the video');
      assert.equal(page.plain(), 'p Look\nfile film.txt\np');
      const [video] = page.all('video');
      const blob = await fetchBlob(video.getAttribute('src'));
      assert.equal(blob.type, 'video/mp4');
      assert.deepEqual(Buffer.from(await blob.arrayBuffer()), film);
      // It waits for the person, who hears its name.
      assert(video.hasAttribute('controls') && !video.hasAttribute('autoplay'));
      assert.equal(video.getAttribute('aria-label'), 'film.txt');
      assert.match((await files(folder))[0], /\.mp4$/);
      // The keys there are for the player, and not for the text.
      const before = page.outline();
      video.dispatch('keydown', { key: 'Backspace', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false });
      await page.settled();
      assert.equal(page.outline(), before);
      video.dispatch('error');
      assert.equal(page.all('video').length, 0);
      assert(page.has('This device cannot play the file.'));
      writer.paste(copiedFile('song.wav', Buffer.from('RIFFabcdWAVEfmt ')));
      await page.until(() => page.all('audio').length === 1, 'the sound');
      assert.equal(page.all('audio')[0].getAttribute('aria-label'), 'song.wav');
    });
  },

  async 'should show a sound in a file for videos without the place of a picture'() {
    await inPage(async (page, writer) => {
      writer.paste(copiedFile('voice.webm', Buffer.concat([Buffer.from([26, 69, 223, 163, 159]), Buffer.from('webm')])));
      await page.until(() => page.all('video').length === 1, 'the player');
      const [video] = page.all('video');
      const address = video.getAttribute('src');
      video.videoWidth = 0;
      video.dispatch('loadedmetadata');
      assert.equal(page.all('video').length, 0);
      assert.equal(page.all('audio')[0].getAttribute('src'), address);
    });
  },

  async 'should refuse a page that says that it is an image, and take it as a file'() {
    const bytes = Buffer.from('<!doctype html><script>alert(1)</script><svg></svg>');
    await inPage(async (page, writer, folder) => {
      writer.type('/image');
      await page.until(() => page.panel('Blocks')?.textContent.includes('Image'), 'the menu');
      writer.press('Enter');
      await page.until(() => page.field('Choose an image'), 'the panel');
      await pick(page, 'Choose an image', 'cat.png', bytes);
      await page.until(() => page.has('The image format is not supported.'), 'the notice');
      assert.deepEqual(await files(folder), []);
      writer.paste(copiedFile('cat.png', bytes));
      await page.until(() => page.plain() === 'file cat.png\np', 'the file');
      assert.match((await files(folder))[0], /\.file$/);
      const saved = new Promise((resolve) => {
        const { createElement } = globalThis.document;
        globalThis.document.createElement = (name) => { const node = createElement(name); if (name === 'a') node.click = () => resolve(node); return node; };
      });
      page.press('Save the file');
      const link = await saved;
      assert.equal(link.getAttribute('download'), 'cat.png');
      const blob = await fetchBlob(link.getAttribute('href'));
      assert.equal(blob.type, 'application/octet-stream');
      assert.deepEqual(Buffer.from(await blob.arrayBuffer()), bytes);
    });
  },

  async 'should refuse a file that is too large'() {
    await inPage(async (page, writer, folder) => {
      const large = new File(['x'], 'large.bin');
      Object.defineProperty(large, 'size', { value: 2 * 1024 ** 3 + 1 });
      const clipboard = new Clipboard();
      clipboard.files = [large];
      writer.paste(clipboard);
      await page.until(() => page.has('The file is too large.'), 'the notice');
      assert.deepEqual(await files(folder), []);
    });
  },

  async 'should show how much of a large file arrived, and play it after a press'() {
    const film = Buffer.concat([Buffer.from([0, 0, 0, 32]), Buffer.from('ftypisom'), randomBytes(24 * 1024 * 1024)]);
    await inPage(async (page, writer, folder) => {
      writer.type('Look');
      await page.shows('p Look|');
      writer.paste(copiedFile('film.mp4', film));
      const shown = new Set();
      await page.until(() => {
        const [banner] = page.all('.arriving');
        if (banner) shown.add(banner.textContent);
        return page.plain() === 'p Look\nfile film.mp4\np';
      }, 'the file');
      assert(shown.size > 5 && [...shown].every((text) => /^film\.mp4\d+ %Cancel$/.test(text)), [...shown].join());
      assert.equal(page.all('.arriving').length, 0);
      const [name] = await files(folder);
      assert(film.equals(await readFile(join(folder, 'files', name))));
      assert(page.has('24 MB'));
      // Nothing takes the bytes until the person asks for them.
      assert.equal(page.all('video').length, 0);
      page.press('Load: film.mp4');
      await page.until(() => page.all('video').length === 1, 'the video');
      const blob = await fetchBlob(page.all('video')[0].getAttribute('src'));
      assert(film.equals(Buffer.from(await blob.arrayBuffer())));
    });
  },

  async 'should end a large file when the person cancels it, and take the next one'() {
    await inPage(async (page, writer, folder) => {
      writer.type('Look');
      await page.shows('p Look|');
      writer.paste(copiedFile('film.mp4', Buffer.alloc(60 * 1024 * 1024, 7)));
      await page.until(() => page.all('.arriving').length === 1, 'the file on its way');
      page.press('Cancel');
      await page.until(() => page.all('.arriving').length === 0, 'the end of it');
      writer.paste(copiedFile('small.bin', Buffer.from('small')));
      await page.until(() => page.plain() === 'p Look\nfile small.bin\np', 'the next file');
      assert(!page.has('The app cannot read'), page.root.textContent);
      const names = await readdir(join(folder, 'files'));
      assert(!names.includes('arriving'), names.join());
      assert.equal((await files(folder)).length, 1);
    });
  },

  async 'should only load an image of the internet when the person asks'() {
    await inPage(async (page, writer) => {
      writer.type('/image');
      await page.until(() => page.panel('Blocks')?.textContent.includes('Image'), 'the menu');
      writer.press('Enter');
      await page.until(() => page.field('Image URL'), 'the panel');
      page.fill('Image URL', 'javascript:alert(1)');
      page.field('Image URL').parentNode.dispatch('submit');
      page.fill('Image URL', 'https://appflowy.com/a.png');
      page.field('Image URL').parentNode.dispatch('submit');
      await page.until(() => page.plain() === 'image https://appflowy.com/a.pngLoad image\np', 'the address');
      assert.equal(page.all('img').length, 0);
      page.press('Load image');
      assert.equal(page.all('img')[0].getAttribute('src'), 'https://appflowy.com/a.png');
      assert.equal(page.all('img')[0].getAttribute('referrerpolicy'), 'no-referrer');
      page.writer.put(0, 0);
      // The test reads the page again after a new start, where nothing loads.
      page.all('.block')[0].querySelector('img').remove();
      page.all('.picture')[0].insertBefore(globalThis.document.createTextNode('https://appflowy.com/a.pngLoad image'), null);
    });
  },

  async 'should keep images and files in a field of a database'() {
    const folder = await newFolder();
    let app = await start(program, folder);
    let page = await openPage(app.line.replace('Open ', ''));
    try {
      await page.until(() => page.outline().startsWith('h1 Welcome'), 'the first page');
      await page.add('Grid');
      await page.until(() => page.grid, 'the grid');
      page.press('New property');
      await page.until(() => page.offers('Files & media'), 'the kinds');
      page.press('Files & media');
      await page.until(() => page.fields().includes('Files & media'), 'the field');
      if (page.dialog()) page.press('Close');
      await page.until(() => !page.dialog(), 'no panel');
      const cell = () => page.cell(0, 'Files & media');
      cell().querySelector('button').dispatch('click');
      await page.until(() => page.field('Choose a file'), 'the panel of the cell');
      await pick(page, 'Choose a file', 'cat.png', picture());
      await page.until(() => cell().textContent.includes('cat.png'), 'the file in the cell');
      await page.until(() => page.dialog().querySelector('img'), 'the image in the panel');
      await pick(page, 'Choose a file', 'notes.txt', Buffer.from('Some notes'));
      await page.until(() => cell().textContent.includes('notes.txt'), 'the other file');
      await pick(page, 'Choose a file', 'song.wav', Buffer.from('RIFFabcdWAVEfmt '));
      await page.until(() => page.dialog().querySelector('audio'), 'the sound in the panel');
      page.press('Delete: song.wav');
      await page.until(() => !cell().textContent.includes('song.wav'), 'no sound');
      page.press('Delete: cat.png');
      await page.until(() => !cell().textContent.includes('cat.png'), 'one file less');
      assert.equal((await files(folder)).length, 3);
      await page.leave();
      await app.stop();
      app = await start(program, folder);
      page = await openPage(app.line.replace('Open ', ''));
      await page.until(() => page.grid && page.cell(0, 'Files & media').textContent.includes('notes.txt'), 'the file again');
      // The app deleted the image that no cell has.
      assert.deepEqual((await files(folder)).map((name) => name.split('.')[1]), ['file']);
    } finally {
      page.close();
      await app.stop();
    }
  },

  async 'should delete the files that nothing needs when it starts, and no other one'() {
    const folder = await newFolder();
    let app = await start(program, folder);
    let page = await openPage(app.line.replace('Open ', ''));
    const again = async () => {
      await page.leave();
      await app.stop();
      app = await start(program, folder);
      page = await openPage(app.line.replace('Open ', ''));
      await page.until(() => page.outline() !== '', 'the page');
    };
    try {
      await page.until(() => page.outline().startsWith('h1 Welcome'), 'the first page');
      await page.add();
      await page.shows('p');
      page.writer.put(0, 0);
      page.writer.paste(copiedFile('one.png', picture()));
      await page.until(() => page.plain() === 'image blob\np', 'the first image');
      page.writer.paste(copiedFile('two.png', picture(5000)));
      await page.until(() => page.all('img').length === 2, 'the second image');
      assert.equal((await files(folder)).length, 2);
      // Undo needs the file while the page is open.
      await new Promise((resolve) => { setTimeout(resolve, 100); });
      page.all('.picture')[0].dispatch('pointermove', { pointerType: 'mouse' });
      page.press('Click to open menu. Drag to move');
      await page.until(() => page.offers('Duplicate'), 'the menu');
      page.press('Delete');
      await page.until(() => page.all('img').length === 1, 'one image');
      assert.equal((await files(folder)).length, 2);
      await writeFile(join(folder, 'files', 'mine.png'), 'A file that the app did not make.');
      await again();
      await page.until(() => page.all('img').length === 1, 'the image that is left');
      const left = (await files(folder)).sort();
      assert.equal(left.length, 2);
      assert(left.includes('mine.png'));
      // A page in the trash still needs its images.
      page.press('Remove, rename, and more...: Untitled');
      await page.until(() => page.offers('Delete'), 'the menu of the page');
      page.press('Delete');
      await page.until(() => !page.tree().includes('Untitled'), 'no page in the tree');
      await again();
      assert.equal((await files(folder)).length, 2);
    } finally {
      page.close();
      await app.stop();
    }
  },
};

process.exit(await runTests(tests) ? 0 : 1);
