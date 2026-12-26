// Reminders over the real server: the choices in a text and in a cell, the list of notifications, and one that comes while the
// app runs. `reminder/document_reminder_test.dart`, `database/database_reminder_test.dart` and
// `document/document_with_date_reminder_test.dart` of the original check the same things:
//
//   node tests/reminders.mjs <program built from backend/browser.espuki> [part of the name of a test]

import assert from 'node:assert/strict';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { changeKeptFile } from './tools/kept_files.mjs';
import { inMenu, inNewPage, newFolder, openPage, programFolder, runTests, start } from './tools/app.mjs';

const program = process.argv[2];
assert(program, 'Write the path of the program.');

const MINUTE = 60_000;
const two = (number) => `${number}`.padStart(2, '0');
// The day and the time on the clock of this computer, some milliseconds from now.
const clockIn = (milliseconds) => {
  const date = new Date(Date.now() + milliseconds);
  return { day: `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`, time: `${two(date.getHours())}:${two(date.getMinutes())}` };
};
// The day as the app writes it: `Dec 24, 2026`.
const friendly = (day) => new Date(`${day}T12:00`).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });

const mentions = (page) => page.all((node) => ['day', 'moment'].includes(node.getAttribute('data-mention')));

async function write(page, label, value) {
  const field = page.field(label);
  field.value = value;
  field.dispatch('change');
}

// Writes a day in the text, and opens its panel.
async function nameDay(page, writer, day) {
  writer.type(`@${day}`);
  await page.until(() => page.panel('Link to page')?.textContent.includes(friendly(day)), 'the day in the menu');
  writer.press('Enter');
  await page.until(() => mentions(page).length === 1, 'the mention');
  mentions(page)[0].dispatch('click');
  await page.until(() => page.panel('Date'), 'the panel of the day');
}

const chosen = (page) => {
  const [field] = page.all((node) => node.localName === 'select' && node.getAttribute('aria-label') === 'Reminder');
  return field.childNodes.find((node) => node.getAttribute('value') === field.value).textContent;
};
const items = (page) => page.all('.reminder').map((node) => node.querySelector('.page-text').textContent);
const count = (page) => page.all('.count')[0]?.textContent ?? '';

async function openList(page) {
  page.press(page.offers('Notifications') ? 'Notifications' : `Notifications${count(page)}`);
  await page.until(() => page.dialog()?.getAttribute('aria-label') === 'Notifications', 'the notifications');
}

// The next minute, for a reminder five minutes before. Late in a minute it is the one after that, because a reminder whose time is
// over gives no message.
const soon = () => clockIn((new Date().getSeconds() < 30 ? 6 : 7) * MINUTE);

// A reminder five minutes before a time.
async function remind(page, day, time) {
  await nameDay(page, page.writer, day);
  page.press('Include time');
  await page.until(() => page.field('Start time'), 'the field for the time');
  await write(page, 'Start time', time);
  await page.until(() => page.plain().endsWith(`@${friendly(day)} ${time}`), 'the time in the text');
  page.choose('Reminder', '5 mins before');
  await page.until(() => page.plain().endsWith(`@${friendly(day)} ${time}⏰`), 'the reminder');
}

const CAME = 'Remember to check this';
async function hasCome(page) {
  for (let turn = 0; turn < 24 && !page.has(CAME); turn += 1) await page.until(() => page.has(CAME), 'the reminder').catch(() => {});
  assert(page.has(CAME));
}

// A reminder comes, and the program of the desktop does not hear about it.
async function onlyInPage(prepare) {
  const { day, time } = soon();
  const said = join(await newFolder(), 'said');
  const programs = await programFolder({ 'notify-send': 'echo said >> "$SAID"' });
  const app = await start(program, await newFolder(), { PATH: programs, SAID: said });
  const page = await openPage(app.line.replace('Open ', ''));
  await page.until(() => page.outline().startsWith('h1 Welcome'), 'the first page');
  await prepare(page);
  await page.add();
  await page.shows('p');
  page.writer.put(0, 0);
  await remind(page, day, time);
  await hasCome(page);
  await new Promise((resolve) => { setTimeout(resolve, 500); });
  assert.equal(await readFile(said, 'utf8').catch(() => ''), '');
  page.close();
  await app.stop();
}

const tests = {
  async 'should show a day with its time'() {
    const { day } = clockIn(0);
    await inNewPage(program, async (page, writer) => {
      await nameDay(page, writer, day);
      page.press('Include time');
      await page.until(() => page.field('Start time'), 'the field for the time');
      await write(page, 'Start time', '11:12');
      await page.until(() => page.plain() === `p @${friendly(day)} 11:12`, 'the time in the text');
      page.press('Include time');
      await page.until(() => page.plain() === `p @${friendly(day)}`, 'only the day');
    });
  },

  async 'should list a reminder that already came, and open its text'() {
    const { day } = clockIn(-26 * 60 * MINUTE);
    const folder = await newFolder();
    let app = await start(program, folder);
    let page = await openPage(app.line.replace('Open ', ''));
    await page.until(() => page.outline().startsWith('h1 Welcome'), 'the first page');
    await page.add();
    await page.shows('p');
    page.fill('Page name', 'Plans');
    page.writer.put(0, 0);
    page.writer.type('Call ');
    await nameDay(page, page.writer, day);
    page.choose('Reminder', '2 days before (09:00)');
    await page.until(() => count(page) === '1', 'the unread reminder');
    assert.equal(page.plain(), `p Call @${friendly(day)}⏰`);
    // It was over when the person wrote it, so no message tells about it.
    assert(!page.has('Remember to check this'));
    page.press('Getting started');
    await page.until(() => page.outline().startsWith('h1 Welcome'), 'another page');
    await openList(page);
    assert.deepEqual(items(page), [`Call @${friendly(day)}`]);
    assert(page.dialog().textContent.includes('Plans'));
    page.all('.reminder')[0].querySelector('.found').dispatch('click');
    await page.until(() => page.outline().includes('Call'), 'the text of the reminder');
    await page.until(() => count(page) === '', 'nothing unread');
    await page.leave();
    await app.stop();
    app = await start(program, folder);
    page = await openPage(app.line.replace('Open ', ''));
    await page.until(() => page.outline().includes('Call'), 'the page after the app started again');
    assert.equal(count(page), '');
    await openList(page);
    assert.equal(items(page).length, 1);
    page.press('Unread');
    await page.until(() => page.has('No unread notifications'), 'nothing unread');
    page.press('Inbox');
    await page.until(() => items(page).length === 1, 'the inbox');
    page.press('Archive all');
    await page.until(() => page.has('Inbox Zero!'), 'an empty inbox');
    page.press('Archived');
    await page.until(() => items(page).length === 1, 'the archived one');
    page.press(`Unarchive this notification: Call @${friendly(day)}`);
    await page.until(() => count(page) === '1', 'an unread one again');
    page.press('Close');
    // Without its text there is no reminder.
    await page.until(() => !page.dialog(), 'no list');
    mentions(page)[0].dispatch('click');
    await page.until(() => page.panel('Date'), 'the panel of the day');
    page.press('Remove');
    await page.until(() => count(page) === '', 'no reminder');
    page.close();
    await app.stop();
  },

  async 'should tell the person when the time comes'() {
    const { day, time } = soon();
    await inNewPage(program, async (page) => {
      await remind(page, day, time);
      page.press('Getting started');
      await page.until(() => page.outline().startsWith('h1 Welcome'), 'another page');
      assert(!page.has(CAME));
      await hasCome(page);
      assert.equal(count(page), '1');
      page.press('Open');
      await page.until(() => page.plain() === `p @${friendly(day)} ${time}⏰`, 'the text of the reminder');
      await page.until(() => !page.has(CAME), 'no message');
      assert.equal(count(page), '');
    });
  },

  async 'should remind of the date of a row, with the choices that fit it'() {
    const folder = await newFolder();
    const app = await start(program, folder);
    const page = await openPage(app.line.replace('Open ', ''));
    await page.until(() => page.outline().startsWith('h1 Welcome'), 'the first page');
    await page.add('Calendar');
    await page.until(() => page.all('.today').length === 1, 'the calendar');
    page.all('.today')[0].parentNode.querySelector('.new-event').dispatch('click');
    await page.until(() => page.field('Title'), 'the page of the row');
    page.fill('Title', 'Dentist');
    page.all('.property')[0].querySelector('.value').querySelector('button').dispatch('click');
    await page.until(() => page.dialog(), 'the panel of the date');
    page.choose('Reminder', 'On day of event (09:00)');
    await page.until(() => chosen(page) === 'On day of event (09:00)', 'the choice');
    page.press('Include time');
    await page.until(() => chosen(page) === 'Time of event', 'the choice for a time');
    page.choose('Reminder', '1 hour before');
    await page.until(() => chosen(page) === '1 hour before', 'another choice');
    page.press('Include time');
    await page.until(() => chosen(page) === 'On day of event (09:00)', 'the choice for a day');
    page.choose('Reminder', '1 week before (09:00)');
    await page.until(() => count(page) === '1', 'a reminder that already came');
    page.press('Close');
    await page.until(() => !page.dialog(), 'no panel');
    page.press('Getting started');
    await page.until(() => page.outline().startsWith('h1 Welcome'), 'another page');
    await openList(page);
    assert.deepEqual(items(page), ['Dentist']);
    page.all('.reminder')[0].querySelector('.found').dispatch('click');
    await page.until(() => page.field('Title')?.value === 'Dentist', 'the page of the row');
    assert.equal(count(page), '');
    page.close();
    await app.stop();
  },

  async 'should know the reminders of a copy before somebody opens it, also in the documents of rows'() {
    const { day } = clockIn(-26 * 60 * MINUTE);
    const app = await start(program, await newFolder());
    const page = await openPage(app.line.replace('Open ', ''));
    await page.until(() => page.outline().startsWith('h1 Welcome'), 'the first page');
    const remind = async (text) => {
      page.writer.put(0, 0);
      page.writer.type(text);
      await nameDay(page, page.writer, day);
      page.choose('Reminder', '2 days before (09:00)');
    };
    await page.add();
    await page.shows('p');
    page.fill('Page name', 'Trip');
    await page.until(() => page.tree().includes('Trip'), 'the page around the others');
    await page.add('Document', 'Trip');
    await page.until(() => page.field('Page name')?.value === '', 'the page inside');
    await remind('Call ');
    await page.until(() => count(page) === '1', 'the reminder of the page');
    await page.add('Grid', 'Trip');
    await page.until(() => page.grid, 'the grid inside');
    page.press('Open as a page', 0);
    await page.until(() => page.field('Name'), 'the page of the row');
    await remind('Pack ');
    await page.until(() => count(page) === '2', 'the reminder of the row');
    page.press('Getting started');
    await page.until(() => page.outline().startsWith('h1 Welcome'), 'another page');
    await inMenu(page, 'Trip', 'Duplicate');
    // Only the page around the others opens.
    await page.until(() => count(page) === '4', 'the reminders of the copies');
    await openList(page);
    assert.deepEqual(items(page).sort(), ['Call', 'Call', 'Pack', 'Pack'].map((word) => `${word} @${friendly(day)}`));
    page.close();
    await app.stop();
  },

  async 'should say a reminder with a program of the desktop when the browser does not'() {
    const { day, time } = soon();
    const said = join(await newFolder(), 'said');
    const programs = await programFolder({ 'notify-send': `for each in "$@"; do echo "$each" >> "$SAID"; done` });
    const app = await start(program, await newFolder(), { PATH: programs, SAID: said });
    const page = await openPage(app.line.replace('Open ', ''));
    await page.until(() => page.outline().startsWith('h1 Welcome'), 'the first page');
    await page.add();
    await page.shows('p');
    page.writer.put(0, 0);
    page.writer.type('-i <b>1 & 2 ');
    globalThis.document.hasFocus = () => false;
    await remind(page, day, time);
    const text = () => readFile(said, 'utf8').catch(() => '');
    await hasCome(page);
    let now = '';
    for (let turn = 0; turn < 400 && now === ''; turn += 1) { await new Promise((resolve) => { setTimeout(resolve, 10); }); now = await text(); }
    // The text cannot be an option of the program, and its marks are only letters.
    assert.deepEqual(now.split('\n'), ['--app-name=AppFlowy', '--', 'Reminder', `-i &lt;b&gt;1 &amp; 2 @${friendly(day)} ${time}`, '']);
    page.close();
    await app.stop();
  },

  async 'should let the browser say a reminder when the person allowed it, and open its page with a press'() {
    const { day, time } = soon();
    const shown = [];
    let isAsked = 0;
    globalThis.Notification = class {
      static permission = 'default';

      static async requestPermission() { isAsked += 1; globalThis.Notification.permission = 'granted'; }

      constructor(title, { body }) { this.listeners = {}; this.words = [title, body]; shown.push(this); }

      addEventListener(name, listener) { this.listeners[name] = listener; }

      close() { this.isClosed = true; }
    };
    try {
      const app = await start(program, await newFolder());
      const page = await openPage(app.line.replace('Open ', ''));
      await page.until(() => page.outline().startsWith('h1 Welcome'), 'the first page');
      // The browser only asks after a press.
      page.press('Settings');
      await page.until(() => page.offers('Enable notifications'), 'the settings');
      assert.equal(isAsked, 0);
      for (const isOn of ['false', 'true']) {
        page.press('Enable notifications');
        await page.until(() => page.button('Enable notifications').getAttribute('aria-checked') === isOn, 'the other choice');
      }
      await page.until(() => isAsked === 1, 'the question of the browser');
      page.press('Close');
      await page.until(() => !page.dialog(), 'the page');
      await page.add();
      await page.shows('p');
      page.fill('Page name', 'Trip');
      page.writer.put(0, 0);
      page.writer.type('Call ');
      globalThis.document.hasFocus = () => false;
      await remind(page, day, time);
      await hasCome(page);
      await page.until(() => shown.length === 1, 'the message');
      assert.deepEqual(shown[0].words, ['Reminder', `Call @${friendly(day)} ${time}`]);
      page.press('Getting started');
      await page.until(() => page.outline().startsWith('h1 Welcome'), 'another page');
      let hasFocus = false;
      globalThis.focus = () => { hasFocus = true; };
      shown[0].listeners.click();
      await page.until(() => page.field('Page name')?.value === 'Trip', 'the page of the reminder');
      assert(hasFocus && shown[0].isClosed);
      assert.equal(count(page), '');
      assert.equal(shown.length, 1);
      page.close();
      await app.stop();
    } finally {
      delete globalThis.Notification;
      globalThis.document.hasFocus = () => true;
    }
  },

  'should only say a reminder in the page while the person looks at it': () => onlyInPage(async () => { globalThis.document.hasFocus = () => true; }),

  'should only say a reminder in the page when the person turned the messages off': () => onlyInPage(async (page) => {
    globalThis.document.hasFocus = () => false;
    page.press('Settings');
    await page.until(() => page.offers('Enable notifications'), 'the settings');
    page.press('Enable notifications');
    await page.until(() => page.button('Enable notifications').getAttribute('aria-checked') === 'false', 'no messages');
    page.press('Close');
    await page.until(() => !page.dialog(), 'the page');
  }),

  // After somebody changed the file by hand.
  async 'should have a reminder once when the file has it two times'() {
    const { day } = clockIn(-26 * 60 * MINUTE);
    const folder = await newFolder();
    let app = await start(program, folder);
    let page = await openPage(app.line.replace('Open ', ''));
    await page.until(() => page.outline().startsWith('h1 Welcome'), 'the first page');
    await page.add();
    await page.shows('p');
    page.writer.put(0, 0);
    await nameDay(page, page.writer, day);
    page.choose('Reminder', 'On day of event (09:00)');
    await page.until(() => count(page) === '1', 'the unread reminder');
    await page.leave();
    await app.stop();
    await changeKeptFile(join(folder, 'reminders.txt'), ([, reminders]) => { reminders.push({ ...reminders[0], state: 'read' }); });
    app = await start(program, folder);
    page = await openPage(app.line.replace('Open ', ''));
    await page.until(() => page.plain().includes('⏰'), 'the page with the reminder');
    // The last one of both counts, so nothing is unread.
    assert.equal(count(page), '');
    page.press('Notifications');
    await page.until(() => page.dialog(), 'the list');
    assert.equal(page.all('.reminder').length, 1);
    page.press('Close');
    page.writer.type('!');
    await page.settled();
    assert.equal(app.errors(), '');
    page.close();
    await app.stop();
  },

  async 'should find the reminders again when it cannot read their list'() {
    const { day } = clockIn(-26 * 60 * MINUTE);
    const folder = await newFolder();
    let app = await start(program, folder);
    let page = await openPage(app.line.replace('Open ', ''));
    await page.until(() => page.outline().startsWith('h1 Welcome'), 'the first page');
    await page.add();
    await page.shows('p');
    page.writer.put(0, 0);
    await nameDay(page, page.writer, day);
    page.choose('Reminder', 'On day of event (09:00)');
    await page.until(() => count(page) === '1', 'the unread reminder');
    await page.leave();
    await app.stop();
    const damaged = (await readFile(join(folder, 'reminders.txt'), 'utf8')).replace('unread', 'lost');
    await writeFile(join(folder, 'reminders.txt'), damaged);
    app = await start(program, folder);
    page = await openPage(app.line.replace('Open ', ''));
    await page.until(() => page.has('The app could not read your reminders'), 'the notice');
    // The page that opens first is the one with the reminder.
    await page.until(() => count(page) === '1', 'the reminder of the open page');
    const [name] = (await readdir(folder)).filter((file) => file.startsWith('reminders-damaged-'));
    assert.equal(await readFile(join(folder, name), 'utf8'), damaged);
    page.close();
    await app.stop();
  },
};

process.exit(await runTests(tests) ? 0 : 1);
