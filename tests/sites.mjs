// What the app gets from other sites, against a server of this computer that stands for all of them:
//
//   node tests/sites.mjs <program built from tests/tools/browser_with_sites.espuki> <the one from site_client.espuki> [part of a name]
//
// Nothing here leaves the computer. No request to a real site is part of the tests.

import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { Clipboard } from './tools/dom.mjs';
import { inNewPage, runTests } from './tools/app.mjs';
import { page as answer, sentTo, startSites } from './tools/sites.mjs';

const [, , program, client] = process.argv;
assert(program && client, 'Write the paths of both programs.');

const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

// What the client says about some addresses, one after another.
async function ask(sites, ...addresses) {
  const { stdout } = await promisify(execFile)(client, addresses, { env: { ...process.env, ...sites.variables } });
  return stdout.trim().split('\n').map((line, place) => line.slice(addresses[place].length + 1));
}

const article = `<html><head><title>Tab</title><meta property="og:title" content="A day &amp; a half"><meta property="og:description" content="Words about it.">
<meta property="og:site_name" content="The Example"><meta property="og:image" content="/pictures/one.png"><script>document.title = 'bad'</script></head><body><h1>x</h1></body></html>`;

const pages = {
  'example.com/article': () => answer(article),
  'example.com/pictures/one.png': () => answer(pixel, { type: 'image/png' }),
  'example.com/plain': () => answer('<title>Only a title</title>'),
  'example.com/liar': () => answer('<title>Liar</title><meta property="og:image" content="https://example.com/article">'),
  'example.com/away': () => sentTo('https://inside.example.com/secret'),
  'www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=abc%26t=1': () => answer(JSON.stringify({ title: 'A film', author_name: 'Somebody', thumbnail_url: 'https://example.com/pictures/one.png', html: '<iframe></iframe>' }), { type: 'application/json' }),
};
const world = () => startSites(({ host, target }) => pages[host + target]?.() ?? answer('no', { status: '404 Not Found' }));

async function inPage(act) {
  const sites = await world();
  try { await inNewPage(program, (page, writer, folder) => act(page, writer, folder, sites), { variables: sites.variables }); } finally { sites.close(); }
}

function paste(writer, text) {
  const clipboard = new Clipboard();
  clipboard.setData('text/plain', text);
  writer.paste(clipboard);
}

const cards = (page) => page.all('.bookmark').map((card) => ({
  title: card.querySelector('.bookmark-title').textContent,
  text: card.querySelector('.bookmark-text')?.textContent ?? '',
  address: card.querySelector('.bookmark-address').textContent,
}));

const tests = {
  async 'should ask with encryption and say no more than it has to'() {
    const sites = await world();
    assert.deepEqual(await ask(sites, 'http://example.com/plain'), ['200 27']);
    const [{ host, target, headers }] = sites.asked;
    assert.deepEqual({ host, target }, { host: 'example.com', target: '/plain' });
    assert.deepEqual(headers, {
      host: 'example.com',
      'user-agent': 'Mozilla/5.0 (compatible)',
      accept: '*/*',
      'accept-encoding': 'identity',
      connection: 'close',
      authorization: 'Client-ID the-key-of-a-person',
      'accept-version': 'v1',
    });
    sites.close();
  },

  async 'should follow a site to another one without the key of the person'() {
    const sites = await startSites(({ host }) => (host === 'example.com' ? sentTo('https://www.example.com/next') : answer('there')));
    assert.deepEqual(await ask(sites, 'https://example.com/'), ['200 5']);
    assert.deepEqual(sites.asked.map(({ host, headers }) => [host, 'authorization' in headers]), [['example.com', true], ['www.example.com', false]]);
    sites.close();
  },

  async 'should never reach this computer or a private network'() {
    const sites = await startSites(({ target }) => sentTo({ '/name': 'https://inside.example.com/', '/number': 'http://127.0.0.1/', '/local': 'https://localhost/' }[target]));
    assert.deepEqual(await ask(sites, 'https://inside.example.com/', 'https://example.com/name', 'https://example.com/number', 'https://example.com/local'), ['private', 'private', 'lost', 'lost']);
    // Only the ones that were asked for heard something, and never the one with the private address.
    assert(sites.asked.every(({ host }) => host === 'example.com'));
    sites.close();
  },

  async 'should give up at its limits'() {
    const slow = (socket) => { socket.write('HTTP/1.1 200 OK\r\n'); };
    const answers = { '/loop': () => sentTo('/loop'), '/large': () => answer('x'.repeat(200_000)), '/gone': () => answer('', { status: '404 Not Found' }), '/packed': () => answer('x', { headers: { 'Content-Encoding': 'gzip' } }), '/other': () => 'SSH-2.0-x\r\n\r\n', '/slow': () => slow };
    const sites = await startSites(({ target }) => answers[target]());
    assert.deepEqual(await ask(sites, 'https://example.com/loop', 'https://example.com/large', 'https://example.com/gone', 'https://example.com/packed', 'https://example.com/other', 'https://unknown.example.com/'), ['lost', 'too large', 'refused 404', 'garbled', 'garbled', 'unknown']);
    // The first request and five other addresses.
    assert.equal(sites.asked.filter(({ target }) => target === '/loop').length, 6);
    assert.deepEqual(await ask(sites, 'https://example.com/slow'), ['late']);
    sites.close();
  },

  async 'should not talk with a site without the encryption that it needs'() {
    const old = await startSites(() => answer('x'), { groups: 'X25519:P-256' });
    const other = await startSites(() => answer('x'), { names: ['other.org'] });
    assert.deepEqual([...await ask(old, 'https://example.com/'), ...await ask(other, 'https://example.com/')], ['weak', 'weak']);
    assert.deepEqual([old.asked.length, other.asked.length], [0, 0]);
    old.close();
    other.close();
  },

  async 'should offer ways to show a pasted address, and ask its site only for a preview'() {
    await inPage(async (page, writer, folder, sites) => {
      paste(writer, 'https://example.com/article');
      await page.until(() => page.offers('Bookmark'), 'the ways to show it');
      await page.settled();
      assert.equal(sites.asked.length, 0);
      page.press('Bookmark');
      await page.until(() => cards(page)[0]?.title === 'A day & a half', 'the preview');
      assert.deepEqual(cards(page), [{ title: 'A day & a half', text: 'Words about it.', address: 'The Example · https://example.com/article' }]);
      assert.deepEqual(sites.asked.map(({ target }) => target), ['/article', '/pictures/one.png']);
      assert(sites.asked.every(({ headers }) => !('authorization' in headers)));
      const kept = (await readdir(join(folder, 'files'))).filter((name) => name.endsWith('.png'));
      assert.equal(kept.length, 1);
      assert(pixel.equals(await readFile(join(folder, 'files', kept[0]))));
    });
  },

  async 'should show the preview again without asking anybody'() {
    const sites = await world();
    await inNewPage(program, async (page, writer) => {
      paste(writer, 'https://example.com/article');
      await page.until(() => page.offers('Embed'), 'the ways to show it');
      page.press('Embed');
      await page.until(() => cards(page)[0]?.title === 'A day & a half', 'the preview');
      assert.equal(page.all('.bookmark.large').length, 1);
    }, { variables: sites.variables, async reopen(page) {
      await page.until(() => page.all('.bookmark.large')[0]?.querySelector('img'), 'the image of the preview');
      assert.equal(sites.asked.length, 2);
    } });
    sites.close();
  },

  async 'should change a link between its ways to show, and write another address for it'() {
    await inPage(async (page, writer, folder, sites) => {
      writer.type('Before');
      writer.press('Enter');
      paste(writer, 'https://example.com/article');
      await page.until(() => page.offers('URL'), 'the ways to show it');
      page.press('URL');
      await page.until(() => !page.offers('URL'), 'no ways');
      assert.equal(page.plain(), 'p Before\np <l https://example.com/article:https://example.com/article>');
      writer.press('Enter');
      paste(writer, 'https://example.com/plain');
      await page.until(() => page.offers('Bookmark'), 'the ways to show it');
      page.press('Bookmark');
      await page.until(() => cards(page)[0]?.title === 'Only a title', 'the preview');
      const act = async (name) => {
        page.all('.bookmark')[0].dispatch('pointermove', { pointerType: 'mouse' });
        page.press('Click to open menu. Drag to move');
        await page.until(() => page.offers(name), 'the menu of the block');
        page.press(name);
      };
      await act('Convert to Embed');
      await page.until(() => page.all('.bookmark.large').length === 1, 'the large one');
      await act('Replace');
      await page.until(() => page.field('Address'), 'the field for the address');
      assert.equal(page.field('Address').value, 'https://example.com/plain');
      const send = (text) => { page.fill('Address', text); page.field('Address').parentNode.dispatch('submit'); };
      send('no address');
      await page.until(() => page.has('This is not the address of a site.'), 'what is wrong');
      send('example.com/article');
      await page.until(() => cards(page)[0]?.title === 'A day & a half', 'the other page');
      assert.equal(page.all('.bookmark.large').length, 1);
      const before = sites.asked.length;
      await act('Reload');
      await page.until(() => sites.asked.length === before + 2, 'another question to the site');
      await act('Convert to URL');
      await page.until(() => cards(page).length === 0, 'no card');
      assert.equal(page.plain(), 'p Before\np <l https://example.com/article:https://example.com/article>\np <l https://example.com/article:https://example.com/article>\np');
    });
  },

  async 'should say why there is no preview, and keep the address'() {
    await inPage(async (page, writer, folder, sites) => {
      paste(writer, 'https://example.com/away');
      await page.until(() => page.offers('Bookmark'), 'the ways to show it');
      page.press('Bookmark');
      await page.until(() => page.has('The app does not ask this computer or a private network: example.com'), 'the reason');
      assert.deepEqual(cards(page), [{ title: 'https://example.com/away', text: '', address: 'https://example.com/away' }]);
      assert.deepEqual(sites.asked.map(({ host }) => host), ['example.com']);
    });
  },

  async 'should not keep as an image what is none'() {
    await inPage(async (page, writer, folder) => {
      paste(writer, 'https://example.com/liar');
      await page.until(() => page.offers('Bookmark'), 'the ways to show it');
      page.press('Bookmark');
      await page.until(() => cards(page)[0]?.title === 'Liar', 'the preview');
      assert.equal(page.all('.bookmark-image').length, 0);
      assert.deepEqual((await readdir(join(folder, 'files'))).filter((name) => /-\d+\./.test(name)), []);
    });
  },

  async 'should describe a video of YouTube with its title and its image'() {
    await inPage(async (page, writer) => {
      paste(writer, 'https://www.youtube.com/watch?v=abc&t=1');
      await page.until(() => page.offers('Bookmark'), 'the ways to show it');
      page.press('Bookmark');
      await page.until(() => cards(page)[0]?.title === 'A film', 'the preview');
      assert.deepEqual(cards(page)[0].text, 'Somebody');
    });
  },

  async 'should load a video of another site only when the person plays it'() {
    await inPage(async (page, writer, folder, sites) => {
      paste(writer, 'https://video.example.com/film.mp4');
      await page.until(() => page.offers('Video'), 'the ways to show it');
      page.press('Video');
      await page.until(() => page.offers('Play video: video.example.com'), 'the video');
      assert.equal(page.all('video').length, 0);
      page.press('Play video: video.example.com');
      assert.equal(page.all('video')[0].getAttribute('src'), 'https://video.example.com/film.mp4');
      // The page asks for a video by itself, and the program never does.
      assert.equal(sites.asked.length, 0);
    });
  },

  async 'should ask nobody after the person turned the other sites off'() {
    await inPage(async (page, writer, folder, sites) => {
      page.press('Settings');
      await page.until(() => page.offers('Get content from other sites'), 'the settings');
      page.press('Get content from other sites');
      page.press('Close');
      await page.until(() => !page.dialog(), 'no settings');
      writer.put(0, 0);
      paste(writer, 'https://example.com/article');
      await page.until(() => page.offers('Bookmark'), 'the ways to show it');
      assert(page.has('The content of other sites is off in the settings.'));
      page.press('Bookmark');
      await page.until(() => cards(page).length === 1, 'the bookmark');
      await page.settled();
      assert.equal(cards(page)[0].title, 'https://example.com/article');
      assert.equal(sites.asked.length, 0);
    });
  },
};

process.exit(await runTests(tests, { programs: 2 }) ? 0 : 1);
