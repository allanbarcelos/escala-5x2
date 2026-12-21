import { addDays } from '../services/ScheduleCalculator.js';
import { holidaysBetween, weekdayOf } from './holidays.js';

// The schedule is a cycle of `weeks` weeks that repeats from result.startDate (a Monday).
// These helpers put it on the calendar: which cycle day a real date falls on, and back.

export const WEEKDAYS_SHORT = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
export const WEEKDAYS_LONG = ['segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado', 'domingo'];
export const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

const DAY_MS = 86400000;
const utc = (iso) => Date.parse(`${iso}T00:00:00Z`);
const pad = (n) => String(n).padStart(2, '0');

// Whole days from `from` to `to` (negative when `to` is earlier).
export function daysBetween(from, to) {
  return Math.round((utc(to) - utc(from)) / DAY_MS);
}

// Date of a cycle position. `index` is the absolute day count from startDate, or
// { repetition, week, day }: startDate + (repetition * weeks + week) * 7 + day.
export function dateOf(startDate, weeks, index) {
  const absolute = typeof index === 'number'
    ? index
    : ((index.repetition ?? 0) * weeks + index.week) * 7 + index.day;
  return addDays(startDate, absolute);
}

// Where a date falls in the cycle. Dates before startDate count backwards, so the
// cycle also extends into the past (repetition is then negative).
export function cyclePosition(startDate, weeks, isoDate) {
  const length = Math.max(1, weeks) * 7;
  const offset = daysBetween(startDate, isoDate);
  const inCycle = ((offset % length) + length) % length;
  return { repetition: Math.floor(offset / length), week: Math.floor(inCycle / 7), day: inCycle % 7 };
}

// The cell of one employee on a date: { week, day, repetition, cell }, or null when the
// employee is not in the schedule.
export function cellOn(result, employeeId, isoDate) {
  const row = result?.schedule?.employees?.find((e) => e.employee.id === employeeId);
  if (!row) return null;
  const position = cyclePosition(result.startDate, result.schedule.weeks, isoDate);
  return { ...position, cell: row.weeks[position.week]?.[position.day] ?? null };
}

// Number of days in a month (month is 1..12).
export function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function monthStart(year, month) {
  return `${year}-${pad(month)}-01`;
}

export function monthEnd(year, month) {
  return `${year}-${pad(month)}-${pad(daysInMonth(year, month))}`;
}

// Every date of a month, in order.
export function monthDays(year, month) {
  return Array.from({ length: daysInMonth(year, month) }, (_, i) => `${year}-${pad(month)}-${pad(i + 1)}`);
}

// Calendar of a month in weeks from Monday to Sunday: [[{ date, inMonth }] x 7]. Days of the
// neighbouring months fill the first and last week.
export function monthGrid(year, month) {
  const first = monthStart(year, month);
  const last = monthEnd(year, month);
  const gridStart = addDays(first, -weekdayOf(first));
  const gridEnd = addDays(last, 6 - weekdayOf(last));
  const total = daysBetween(gridStart, gridEnd) + 1;
  const weeks = [];
  for (let i = 0; i < total; i += 7) {
    weeks.push(Array.from({ length: 7 }, (_, d) => {
      const date = addDays(gridStart, i + d);
      return { date, inMonth: date >= first && date <= last };
    }));
  }
  return weeks;
}

// "dezembro de 2026"
export function monthLabel(year, month) {
  return `${MONTHS[month - 1]} de ${year}`;
}

// The month of startDate and the following ones: [{ value: 'YYYY-MM', year, month, label }].
export function monthOptions(startDate, count = 13) {
  const year = Number(startDate.slice(0, 4));
  const month = Number(startDate.slice(5, 7));
  return Array.from({ length: count }, (_, i) => {
    const y = year + Math.floor((month - 1 + i) / 12);
    const m = ((month - 1 + i) % 12) + 1;
    return { value: `${y}-${pad(m)}`, year: y, month: m, label: monthLabel(y, m) };
  });
}

// Holidays from `from` to `to` (inclusive) as a Map date → { date, name, national }. Uses
// result.holidays when the engine provides them and fills the rest (other years, or an
// engine without holidays) from the national calendar and the custom holidays of the form.
export function holidaysIn(result, data, from, to) {
  const byDate = new Map(holidaysBetween(from, to, data?.holidays?.custom ?? []).map((h) => [h.date, h]));
  for (const h of Array.isArray(result?.holidays) ? result.holidays : []) {
    if (h?.date >= from && h.date <= to) byDate.set(h.date, h);
  }
  return byDate;
}

// One employee's month, day by day: [{ date, day, weekday, cell, holiday }].
export function employeeMonth(result, data, employeeId, year, month) {
  const holidays = holidaysIn(result, data, monthStart(year, month), monthEnd(year, month));
  return monthDays(year, month).map((date) => {
    const found = cellOn(result, employeeId, date);
    return { date, day: Number(date.slice(8)), weekday: weekdayOf(date), cell: found?.cell ?? null, holiday: holidays.get(date) ?? null };
  });
}

// "dd/mm"
export function shortDate(iso) {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

// How a cell reads in a list or message: "08:00–16:48", "Folga", "Ausente"…
export function describeCell(cell, formatClock) {
  if (!cell) return '—';
  if (cell.type === 'work') return `${formatClock(cell.start)}–${formatClock(cell.end)}`;
  if (cell.type === 'rest') return 'Folga';
  if (cell.type === 'absent') return 'Ausente (férias ou afastamento)';
  return 'Fechado';
}

// One employee's month as plain text, ready to paste in a message.
export function employeeMonthText({ name, year, month, rows, formatClock }) {
  const lines = [`Escala de ${name || 'funcionário'} – ${monthLabel(year, month)}`, ''];
  for (const r of rows) {
    const holiday = r.holiday ? ` (feriado: ${r.holiday.name})` : '';
    lines.push(`${WEEKDAYS_SHORT[r.weekday]} ${shortDate(r.date)}: ${describeCell(r.cell, formatClock)}${holiday}`);
  }
  return lines.join('\n');
}
