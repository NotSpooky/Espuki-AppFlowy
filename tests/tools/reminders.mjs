// A person who writes days, times and reminders in a page of `app.mjs`.

export const MINUTE = 60_000;
const two = (number) => `${number}`.padStart(2, '0');
// The day and the time on the clock of this computer, some milliseconds from now.
export const clockIn = (milliseconds) => {
  const date = new Date(Date.now() + milliseconds);
  return { day: `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`, time: `${two(date.getHours())}:${two(date.getMinutes())}` };
};
// The day as the app writes it: `Dec 24, 2026`.
export const friendly = (day) => new Date(`${day}T12:00`).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });

export const mentions = (page) => page.all((node) => ['day', 'moment'].includes(node.getAttribute('data-mention')));

// Writes a value in a field, as a person who leaves it.
export async function write(page, label, value) {
  const field = page.field(label);
  field.value = value;
  field.dispatch('change');
}

// Writes a day in the text, and opens its panel.
export async function nameDay(page, writer, day) {
  writer.type(`@${day}`);
  await page.until(() => page.panel('Link to page')?.textContent.includes(friendly(day)), 'the day in the menu');
  writer.press('Enter');
  await page.until(() => mentions(page).length === 1, 'the mention');
  mentions(page)[0].dispatch('click');
  await page.until(() => page.panel('Date'), 'the panel of the day');
}

// The next minute, for a reminder five minutes before. Late in a minute it is the one after that, because a reminder whose time is
// over gives no message.
export const soon = () => clockIn((new Date().getSeconds() < 30 ? 6 : 7) * MINUTE);

// A reminder five minutes before a time.
export async function remind(page, day, time) {
  await nameDay(page, page.writer, day);
  page.press('Include time');
  await page.until(() => page.field('Start time'), 'the field for the time');
  await write(page, 'Start time', time);
  await page.until(() => page.plain().endsWith(`@${friendly(day)} ${time}`), 'the time in the text');
  page.choose('Reminder', '5 mins before');
  await page.until(() => page.plain().endsWith(`@${friendly(day)} ${time}⏰`), 'the reminder');
}
