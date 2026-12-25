// Days in the language of the person. The form of a day is the one that the person chose (`backend/moments.espuki`), and only
// the names come from the language.

const OF_DAY = 86_400_000;

// Writes the days of a document. The names of the months are the ones of the labels, with a comma between them.
export function dayWriter(format, { monthNames, shortMonthNames }) {
  const [names, shortNames] = [monthNames, shortMonthNames].map((all) => all.split(','));
  return (day) => {
    const date = new Date(day * OF_DAY);
    const [year, month, number] = date.toISOString().slice(0, 10).split('-');
    return {
      friendly: `${shortNames[date.getUTCMonth()]} ${number}, ${year}`,
      full: `${names[date.getUTCMonth()]} ${date.getUTCDate()}, ${year}`,
      iso: `${year}-${month}-${number}`,
      yearMonthDay: `${year}/${month}/${number}`,
      monthDayYear: `${month}/${number}/${year}`,
      dayMonthYear: `${number}/${month}/${year}`,
    }[format];
  };
}

// Writes a time, which is its minutes after midnight, as `backend/moments.espuki` does.
export function timeWriter(format) {
  const two = (number) => `${number}`.padStart(2, '0');
  return (time) => {
    const [hour, minute] = [Math.floor(time / 60), time % 60];
    return format === 'hours12' ? `${two(hour % 12 || 12)}:${two(minute)} ${hour < 12 ? 'AM' : 'PM'}` : `${two(hour)}:${two(minute)}`;
  };
}

// The names that the browser has for a language, by the names of the labels. For a language that it does not know they are the
// English ones.
export function dayWords(language) {
  const months = Array.from({ length: 12 }, (_, month) => Date.UTC(2026, month, 1));
  // 5 January 2026 was a Monday.
  const week = Array.from({ length: 7 }, (_, day) => Date.UTC(2026, 0, 5 + day));
  const names = (options, days) => {
    const written = new Intl.DateTimeFormat([language, 'en-US'], { ...options, calendar: 'gregory', timeZone: 'UTC' });
    return days.map((day) => written.format(day).replaceAll(',', '')).join(',');
  };
  return {
    monthNames: names({ month: 'long' }, months),
    shortMonthNames: names({ month: 'short' }, months),
    weekDayNames: names({ weekday: 'long' }, week),
    shortWeekDayNames: names({ weekday: 'short' }, week),
  };
}
