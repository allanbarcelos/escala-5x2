import { isValidIsoDate } from './referenceDate.js';

// National holidays in Brazil (Lei 662/1949, Lei 6.802/1980, Lei 14.759/2023) plus Good Friday,
// which nearly every municipality declares (Lei 9.093/1995). Carnival and Corpus Christi are
// optional days off, not holidays: the user adds them as custom holidays when they apply.
const FIXED = [
  ['01-01', 'Confraternização Universal'],
  ['04-21', 'Tiradentes'],
  ['05-01', 'Dia do Trabalho'],
  ['09-07', 'Independência do Brasil'],
  ['10-12', 'Nossa Senhora Aparecida'],
  ['11-02', 'Finados'],
  ['11-15', 'Proclamação da República'],
  ['11-20', 'Dia Nacional de Zumbi e da Consciência Negra'],
  ['12-25', 'Natal'],
];

// Easter Sunday of a year (anonymous Gregorian algorithm), as YYYY-MM-DD.
export function easter(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function shift(isoDate, days) {
  const date = new Date(`${isoDate}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

// [{ date: 'YYYY-MM-DD', name, national: true }] of one year, in date order.
export function nationalHolidays(year) {
  const list = FIXED.map(([md, name]) => ({ date: `${year}-${md}`, name, national: true }));
  list.push({ date: shift(easter(year), -2), name: 'Paixão de Cristo (Sexta-feira Santa)', national: true });
  return list.sort((a, b) => a.date.localeCompare(b.date));
}

// National and custom holidays from `from` to `to` (inclusive, YYYY-MM-DD), without
// duplicates (a custom holiday on a national one keeps the custom name). custom: [{ date, name }].
export function holidaysBetween(from, to, custom = []) {
  const byDate = new Map();
  const first = Number(from.slice(0, 4));
  const last = Number(to.slice(0, 4));
  for (let year = first; year <= last; year += 1) {
    for (const h of nationalHolidays(year)) if (h.date >= from && h.date <= to) byDate.set(h.date, h);
  }
  for (const h of custom) {
    if (h && isValidIsoDate(h.date) && h.date >= from && h.date <= to) byDate.set(h.date, { date: h.date, name: String(h.name || 'Feriado'), national: false });
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

// Weekday of a date with Monday = 0 … Sunday = 6, as in the schedule.
export function weekdayOf(isoDate) {
  return (new Date(`${isoDate}T12:00:00Z`).getUTCDay() + 6) % 7;
}
