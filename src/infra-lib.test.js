import { describe, expect, it } from 'vitest';
import { formatDate, formatMoney, formatNumber, formatPercent } from './lib/format.js';
import { easter, holidaysBetween, nationalHolidays, weekdayOf } from './lib/holidays.js';
import { isValidIsoDate, resolveReferenceDate, todayInBrazil } from './lib/referenceDate.js';
import { formatClock, formatDuration, isValidTime, nightMinutes, toMinutes, windowOf } from './lib/time.js';
import { activeItems, isActive, pickVersion } from './lib/versioning.js';

describe('versioning', () => {
  it('isActive respects inclusive bounds', () => {
    const v = { validFrom: '2026-01-01', validTo: '2026-12-31' };
    expect(isActive(v, '2026-01-01')).toBe(true);
    expect(isActive(v, '2026-12-31')).toBe(true);
    expect(isActive(v, '2025-12-31')).toBe(false);
    expect(isActive(v, '2027-01-01')).toBe(false);
    expect(isActive({}, '1900-01-01')).toBe(true);
  });

  it('pickVersion picks the version in force', () => {
    const versions = [{ validTo: '2026-12-15', v: 1 }, { validFrom: '2026-12-16', validTo: '2027-12-15', v: 2 }, { validFrom: '2027-12-16', v: 3 }];
    expect(pickVersion(versions, '2026-12-15').v).toBe(1);
    expect(pickVersion(versions, '2026-12-16').v).toBe(2);
    expect(pickVersion(versions, '2030-01-01').v).toBe(3);
  });

  it('pickVersion falls back to the previous version in a gap', () => {
    const versions = [{ validFrom: '2026-03-01', v: 2 }, { validTo: '2026-01-31', v: 1 }];
    expect(pickVersion(versions, '2026-02-15').v).toBe(1);
  });

  it('pickVersion prefers the latest validFrom when versions overlap', () => {
    const versions = [{ validFrom: '2026-06-01', v: 2 }, { validFrom: '2026-01-01', validTo: '2026-12-31', v: 1 }];
    expect(pickVersion(versions, '2026-07-01').v).toBe(2);
    expect(pickVersion(versions, '2026-05-31').v).toBe(1);
  });

  it('pickVersion returns null before the first version and the last one after it ends', () => {
    expect(pickVersion([{ validFrom: '2027-01-01', v: 1 }], '2026-12-31')).toBeNull();
    expect(pickVersion([{ validFrom: '2026-01-01', validTo: '2026-06-30', v: 1 }], '2026-12-31').v).toBe(1);
    expect(pickVersion([], '2026-12-31')).toBeNull();
  });

  it('activeItems keeps the latest version of each id', () => {
    const items = [
      { id: 'a', validTo: '2026-12-15', v: 1 },
      { id: 'a', validFrom: '2026-12-01', v: 2 },
      { id: 'b', validFrom: '2027-01-01', v: 3 },
      { id: 'c', v: 4 },
    ];
    expect(activeItems(items, '2026-12-10').map((i) => i.v)).toEqual([2, 4]);
  });
});

describe('referenceDate', () => {
  it('todayInBrazil uses the São Paulo date around midnight UTC', () => {
    expect(todayInBrazil(new Date('2026-12-20T02:59:00Z'))).toBe('2026-12-19');
    expect(todayInBrazil(new Date('2026-12-20T03:00:00Z'))).toBe('2026-12-20');
    expect(todayInBrazil(new Date('2027-01-01T01:00:00Z'))).toBe('2026-12-31');
  });

  it('isValidIsoDate accepts only real dates', () => {
    expect(isValidIsoDate('2026-12-19')).toBe(true);
    expect(isValidIsoDate('2028-02-29')).toBe(true);
    expect(isValidIsoDate('2026-02-29')).toBe(false);
    expect(isValidIsoDate('2026-02-30')).toBe(false);
    expect(isValidIsoDate('2026-13-01')).toBe(false);
    expect(isValidIsoDate('2026-1-01')).toBe(false);
    expect(isValidIsoDate('')).toBe(false);
    expect(isValidIsoDate(undefined)).toBe(false);
    expect(isValidIsoDate(null)).toBe(false);
  });

  it('resolveReferenceDate honours a valid ?data= and ignores an invalid one', () => {
    const now = new Date('2026-12-20T02:00:00Z');
    expect(resolveReferenceDate('?data=2027-12-16', now)).toBe('2027-12-16');
    expect(resolveReferenceDate('?data=2027-02-30', now)).toBe('2026-12-19');
    expect(resolveReferenceDate('', now)).toBe('2026-12-19');
  });
});

describe('format', () => {
  it('formats money, percent and numbers in pt-BR', () => {
    expect(formatMoney(1234.5)).toMatch(/^R\$\s1\.234,50$/);
    expect(formatMoney(null)).toMatch(/^R\$\s0,00$/);
    expect(formatPercent(0.255)).toMatch(/^25,5\s?%$/);
    expect(formatNumber(1234.567)).toBe('1.234,57');
    expect(formatNumber(undefined)).toBe('0');
  });

  it('formatDate turns ISO into DD/MM/YYYY', () => {
    expect(formatDate('2026-12-19')).toBe('19/12/2026');
  });
});

describe('time', () => {
  it('isValidTime and toMinutes', () => {
    expect(isValidTime('07:30')).toBe(true);
    expect(isValidTime('24:00')).toBe(true);
    expect(isValidTime('24:30')).toBe(false);
    expect(isValidTime('7:30')).toBe(false);
    expect(toMinutes('22:15')).toBe(1335);
  });

  it('windowOf handles windows across midnight and 24-hour operation', () => {
    expect(windowOf({ open: '08:00', close: '18:00' })).toEqual({ start: 480, end: 1080, length: 600 });
    expect(windowOf({ open: '22:00', close: '02:00' })).toEqual({ start: 1320, end: 1560, length: 240 });
    expect(windowOf({ open: '00:00', close: '24:00' })).toEqual({ start: 0, end: 1440, length: 1440 });
    expect(windowOf({ open: '07:00', close: '07:00' }).length).toBe(1440);
  });

  it('formatClock wraps around the day', () => {
    expect(formatClock(1560)).toBe('02:00');
    expect(formatClock(1440)).toBe('00:00');
    expect(formatClock(-30)).toBe('23:30');
    expect(formatClock(504.4)).toBe('08:24');
  });

  it('formatDuration', () => {
    expect(formatDuration(504)).toBe('8h24');
    expect(formatDuration(480)).toBe('8h');
    expect(formatDuration(30)).toBe('30 min');
    expect(formatDuration(65)).toBe('1h05');
    expect(formatDuration(0)).toBe('0 min');
  });

  it('nightMinutes counts the 22:00–05:00 period, across midnight', () => {
    expect(nightMinutes(480, 1080, 1320, 300)).toBe(0);
    expect(nightMinutes(1260, 1800, 1320, 300)).toBe(420);
    expect(nightMinutes(0, 480, 1320, 300)).toBe(300);
    expect(nightMinutes(1380, 1860, 1320, 300)).toBe(360);
    // A night period that does not pass midnight (e.g. 20:00–23:00).
    expect(nightMinutes(1080, 1440, 1200, 1380)).toBe(180);
  });
});

describe('holidays', () => {
  it('computes Easter', () => {
    expect(easter(2026)).toBe('2026-04-05');
    expect(easter(2027)).toBe('2027-03-28');
    expect(easter(2025)).toBe('2025-04-20');
  });

  it('lists national holidays with Good Friday, in date order', () => {
    const list = nationalHolidays(2026);
    expect(list).toHaveLength(10);
    expect(list.find((h) => h.name.includes('Paixão')).date).toBe('2026-04-03');
    expect(nationalHolidays(2027).find((h) => h.name.includes('Paixão')).date).toBe('2027-03-26');
    expect(list.map((h) => h.date)).toEqual([...list.map((h) => h.date)].sort());
    expect(list.every((h) => h.national)).toBe(true);
  });

  it('holidaysBetween crosses years, lets custom override national and drops invalid dates', () => {
    const list = holidaysBetween('2026-12-01', '2027-01-31', [
      { date: '2026-12-25', name: 'Natal (municipal)' },
      { date: '2027-01-20', name: 'São Sebastião' },
      { date: '2026-02-30', name: 'Inválido' },
      { date: '2027-03-01', name: 'Fora do período' },
      null,
    ]);
    expect(list).toEqual([
      { date: '2026-12-25', name: 'Natal (municipal)', national: false },
      { date: '2027-01-01', name: 'Confraternização Universal', national: true },
      { date: '2027-01-20', name: 'São Sebastião', national: false },
    ]);
  });

  it('holidaysBetween names an unnamed custom holiday', () => {
    expect(holidaysBetween('2026-06-01', '2026-06-30', [{ date: '2026-06-04' }])[0].name).toBe('Feriado');
  });

  it('weekdayOf uses Monday = 0 … Sunday = 6', () => {
    expect(weekdayOf('2026-12-21')).toBe(0);
    expect(weekdayOf('2026-12-20')).toBe(6);
    expect(weekdayOf('2026-12-25')).toBe(4);
  });
});
