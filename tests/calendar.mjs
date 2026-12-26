// A person works with the calendar of a database, over the real server, as the tests of the original do
// (`integration_test/desktop/database/database_calendar_test.dart`):
//
//   node tests/calendar.mjs <program built from backend/browser.espuki> [part of the name of a test]

import assert from 'node:assert/strict';
import { newFolder, openPage, runTests, start } from './tools/app.mjs';

const program = process.argv[2];
assert(program, 'Write the path of the program.');

async function open(folder) {
  const app = await start(program, folder);
  const page = await openPage(app.line.replace('Open ', ''));
  await page.until(() => page.root.textContent !== '' && !page.has('Opening...'), 'the app');
  return { app, page };
}

async function withCalendar(act) {
  const folder = await newFolder();
  const { app, page } = await open(folder);
  try {
    await page.add('Calendar');
    await page.until(() => days(page).length >= 28, 'the calendar');
    await act(page, folder, app);
  } finally {
    page.close();
    await app.stop();
  }
}

const isDay = (node) => node.getAttribute('class')?.split(' ')[0] === 'day';
const days = (page) => page.all(isDay);
// The days of the month that the calendar shows, by their number.
const day = (page, number) => days(page).filter((node) => !node.getAttribute('class').includes('other-month'))[number - 1];
const titles = (node) => node.querySelectorAll('.events')[0].querySelectorAll('.card-title').map((title) => title.textContent);
const all = (page) => days(page).flatMap(titles);

// The page of a row, where a person writes its title and goes back.
async function name(page, title) {
  await page.until(() => page.field('Title'), 'the page of the row');
  page.fill('Title', title);
  await page.until(() => page.field('Title').value === title, 'the title');
  page.press('Back to Calendar');
  await page.until(() => days(page).length > 0 && !page.field('Title'), 'the calendar again');
}

const tests = {
  async 'should add rows on a day, and show them there again'() {
    await withCalendar(async (page, folder, app) => {
      const today = page.all('.today')[0].parentNode;
      today.querySelector('.new-event').dispatch('click');
      await name(page, 'hello world');
      const again = () => page.all('.today')[0].parentNode;
      assert.deepEqual(titles(again()), ['hello world']);
      // A double press on the day does the same.
      again().dispatch('dblclick');
      await name(page, 'second');
      assert.deepEqual(titles(again()), ['hello world', 'second']);
      await page.leave();
      await app.stop();
      const next = await open(folder);
      await next.page.until(() => days(next.page).length > 0, 'the calendar after a new start');
      assert.deepEqual(all(next.page), ['hello world', 'second']);
      next.page.close();
      await next.app.stop();
    });
  },

  async 'should move a row to another day, and list it without a day'() {
    await withCalendar(async (page) => {
      day(page, 1).querySelector('.new-event').dispatch('click');
      await name(page, 'Trip');
      day(page, 1).querySelector('.event').dispatch('dragstart');
      day(page, 8).dispatch('drop');
      await page.until(() => titles(day(page, 8)).length === 1, 'the row a week later');
      assert.deepEqual(titles(day(page, 1)), []);
      // A person who cannot drag changes the date on the page of the row.
      day(page, 8).querySelector('.event-open').dispatch('click');
      await page.until(() => page.field('Title'), 'the page of the row');
      page.all('.property')[0].querySelector('.value').querySelector('button').dispatch('click');
      await page.until(() => page.dialog(), 'the panel of the date');
      page.press('Clear date');
      await page.until(() => !page.dialog() || page.offers('Close'), 'the date gone');
      if (page.dialog()) page.press('Close');
      await page.until(() => !page.dialog(), 'no panel');
      page.press('Back to Calendar');
      await page.until(() => page.offers('No Date (1)'), 'the row without a day');
      assert.deepEqual(all(page), []);
      page.press('No Date (1)');
      await page.until(() => page.dialog()?.textContent.includes('Trip'), 'the unscheduled rows');
      page.dialog().querySelector('.actions').querySelector('button').dispatch('click');
      await page.until(() => page.field('Title')?.value === 'Trip', 'the page of the row again');
    });
  },

  async 'should pick the first and the last day of a row'() {
    await withCalendar(async (page) => {
      day(page, 1).querySelector('.new-event').dispatch('click');
      await page.until(() => page.field('Title'), 'the page of the row');
      const cell = () => page.all('.property')[0].querySelector('.value').querySelector('button');
      cell().dispatch('click');
      await page.until(() => page.dialog(), 'the panel of the date');
      const pick = (number) => page.all('.picker-day').filter((node) => !node.getAttribute('class').includes('other-month'))[number - 1].click();
      const looks = (look) => page.all('.picker-day').filter((node) => node.getAttribute('class').includes(look)).map((node) => node.textContent);
      assert.deepEqual(looks('picked'), ['1']);
      page.press('End date');
      await page.until(() => page.field('End date'), 'the field for the end');
      pick(4);
      await page.until(() => looks('between').length === 2, 'the days between');
      assert.deepEqual(looks('picked'), ['1', '4']);
      const [start, end] = cell().textContent.split(' → ');
      assert.equal(start, page.field('Select date').value);
      assert.equal(end, page.field('End date').value);
      // Another range starts with another first day, and the cell waits for its last one.
      pick(9);
      await page.until(() => looks('picked').join() === '9', 'the first day');
      assert.equal(cell().textContent, `${start} → ${end}`);
      assert.equal(page.field('End date').value, '');
      pick(7);
      await page.until(() => looks('picked').join() === '7,9', 'the days in their order');
      page.press('Include time');
      await page.until(() => page.field('End time'), 'the times');
      const time = page.field('End time');
      time.value = '2305';
      time.dispatch('change');
      await page.until(() => time.value === '23:05', 'the time in the form of the app');
      assert(cell().textContent.endsWith(' 23:05'));
      time.value = '25:05';
      time.dispatch('change');
      await page.until(() => time.getAttribute('aria-invalid') === 'true', 'a text that is no time');
      assert(cell().textContent.endsWith(' 23:05'));
      page.press('End date');
      await page.until(() => !page.field('End date'), 'one day again');
      assert(!cell().textContent.includes('→'));
    });
  },

  async 'should only show the rows between two days'() {
    await withCalendar(async (page) => {
      for (const [number, title] of [[2, 'Early'], [12, 'Middle'], [25, 'Late']]) {
        day(page, number).querySelector('.new-event').dispatch('click');
        await name(page, title);
      }
      page.press('Filter');
      await page.until(() => page.dialog(), 'the filters');
      page.press('Add filter');
      await page.until(() => page.offers('Date'), 'the fields');
      page.press('Date');
      await page.until(() => page.all('.picker').length === 1, 'the calendar of the filter');
      const pick = (number) => page.all('.picker-day').filter((node) => !node.getAttribute('class').includes('other-month'))[number - 1].click();
      pick(12);
      await page.until(() => all(page).join() === 'Middle', 'the rows of one day');
      page.choose('Condition', 'Is between');
      await page.until(() => page.field('End date'), 'the field for the last day');
      pick(20);
      pick(2);
      await page.until(() => all(page).join() === 'Early,Middle', 'the rows between two days');
    });
  },

  async 'should go through the months and keep the day that starts the weeks'() {
    await withCalendar(async (page, folder, app) => {
      const month = () => page.all('.month-name')[0].textContent;
      const now = month();
      page.press('Next Month');
      await page.until(() => month() !== now, 'the next month');
      page.press('Previous Month');
      await page.until(() => month() === now, 'this month');
      page.press('Previous Month');
      await page.until(() => month() !== now, 'the month before');
      page.press('Today');
      await page.until(() => month() === now, 'this month again');
      const first = () => page.all('.week-days')[0].querySelector('.not-small').textContent;
      assert.equal(first(), 'Sunday');
      page.press('Calendar settings');
      await page.until(() => page.dialog(), 'the settings');
      page.choose('Start week on', 'Monday');
      await page.until(() => first() === 'Monday', 'the weeks from Monday');
      await page.leave();
      await app.stop();
      const next = await open(folder);
      await next.page.until(() => next.page.all('.week-days').length > 0, 'the calendar after a new start');
      assert.equal(next.page.all('.week-days')[0].querySelector('.not-small').textContent, 'Monday');
      next.page.close();
      await next.app.stop();
    });
  },

  async 'should list the rows of the chosen day on a small screen'() {
    await withCalendar(async (page) => {
      const list = () => page.all((node) => node.getAttribute('class')?.includes('chosen-day'))[0];
      day(page, 3).querySelector('.day-number').dispatch('click');
      await page.until(() => day(page, 3).getAttribute('class').includes('chosen'), 'the chosen day');
      assert(list().textContent.includes('No events yet'));
      list().querySelectorAll('button').find((button) => button.querySelector('.sign')?.getAttribute('data-sign') === '+').dispatch('click');
      await name(page, 'Call');
      assert(list().textContent.includes('Call'));
      assert.deepEqual(titles(day(page, 3)), ['Call']);
    });
  },

  async 'should turn a grid into a calendar and back'() {
    await withCalendar(async (page) => {
      const layout = async (name) => {
        page.press('Edit View');
        await page.until(() => page.dialog(), 'the menu of the view');
        page.choose('Layout', name);
      };
      await layout('Grid');
      await page.until(() => page.grid, 'the grid');
      if (page.dialog()) page.press('Close');
      assert.deepEqual(page.fields(), ['Title', 'Date', 'Tags']);
      await layout('Calendar');
      await page.until(() => days(page).length > 0, 'the calendar');
    });
  },
};

process.exit(await runTests(tests) ? 0 : 1);
