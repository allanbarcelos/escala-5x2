import { describe, expect, it } from 'vitest';
import { loadDb, validateDb } from '../scripts/validate-db.mjs';

const TODAY = '2026-12-19';
const real = loadDb();
// Issue texts for new codes may still be in progress; they are checked by the real-db test.
const relevant = (errors) => errors.filter((e) => !/^content\.json: issues\./.test(e));

function broken(mutate) {
  const db = structuredClone(real);
  mutate(db);
  return relevant(validateDb(db, { today: TODAY }).errors);
}

const rules = (db) => db['labor-rules.json'];
const sources = (db) => db['sources.json'];
const firstActivity = (db) => db['sectors.json'].sectors[0].activities[0];

describe('validateDb on the real database', () => {
  it('has no errors', () => {
    expect(validateDb(real, { today: TODAY }).errors).toEqual([]);
  });
});

describe('validateDb catches', () => {
  it('impossible calendar dates', () => {
    const errors = broken((db) => { rules(db).workweek[1].validFrom = '2026-02-30'; });
    expect(errors.some((e) => e.includes('"2026-02-30" is not a real'))).toBe(true);
  });

  it('validFrom after validTo', () => {
    const errors = broken((db) => { rules(db).minimumWage[1].validTo = '2025-06-01'; });
    expect(errors.some((e) => e.includes('validFrom is after validTo'))).toBe(true);
  });

  it('overlapping versions', () => {
    const errors = broken((db) => { rules(db).workweek[1].validFrom = '2026-12-10'; });
    expect(errors.some((e) => e.includes('workweek: versions overlap'))).toBe(true);
  });

  it('a gap between versions', () => {
    const errors = broken((db) => { rules(db).workweek[1].validFrom = '2026-12-20'; });
    expect(errors.some((e) => e.includes('workweek: gap between'))).toBe(true);
  });

  it('an open-ended version that is not the last', () => {
    const errors = broken((db) => { delete rules(db).sundayRotation[0].validTo; });
    expect(errors.some((e) => e.includes('sundayRotation: only the last version may be open-ended'))).toBe(true);
  });

  it('a version without validFrom that is not the first', () => {
    const errors = broken((db) => { delete rules(db).sundayRotation[1].validFrom; });
    expect(errors.some((e) => e.includes('sundayRotation'))).toBe(true);
  });

  it('gaps in any new array table, not only the known ones', () => {
    const errors = broken((db) => {
      rules(db).newTable = [{ validTo: '2026-01-31', x: 1 }, { validFrom: '2026-03-01', x: 2 }];
    });
    expect(errors.some((e) => e.includes('newTable: gap between'))).toBe(true);
  });

  it('a non-boolean provisional flag', () => {
    const errors = broken((db) => { rules(db).overtime[0].provisional = 'yes'; });
    expect(errors.some((e) => e.includes('provisional: must be true or false'))).toBe(true);
  });

  it('a missing required table', () => {
    const errors = broken((db) => { delete rules(db).nightWork; });
    expect(errors).toContain('labor-rules.json: table "nightWork" is missing or empty');
  });

  it('duplicate source ids', () => {
    const errors = broken((db) => { sources(db).sources.push({ ...sources(db).sources[0] }); });
    expect(errors.some((e) => e.includes('duplicate source'))).toBe(true);
  });

  it('a group listing an unknown source', () => {
    const errors = broken((db) => { sources(db).groups[0].ids.push('nope'); });
    expect(errors.some((e) => e.includes('unknown source "nope"'))).toBe(true);
  });

  it('a source in no group and a source in two groups', () => {
    const errors = broken((db) => {
      const [a, b] = sources(db).groups;
      const moved = a.ids.shift();
      b.ids.push(a.ids[0]);
      expect(moved).toBeTruthy();
    });
    expect(errors.some((e) => e.includes('is in 0 groups'))).toBe(true);
    expect(errors.some((e) => e.includes('is in 2 groups'))).toBe(true);
  });

  it('an unknown source reference', () => {
    const errors = broken((db) => { rules(db).overtime[0].source = 'missing'; });
    expect(errors.some((e) => e.includes('unknown source "missing"'))).toBe(true);
  });

  it('non-positive activity limits', () => {
    const errors = broken((db) => { firstActivity(db).limits = { weeklyHours: 0, dailyMinutes: '360' }; });
    expect(errors.some((e) => e.includes('limits.weeklyHours must be a positive number'))).toBe(true);
    expect(errors.some((e) => e.includes('limits.dailyMinutes must be a positive number'))).toBe(true);
  });

  it('sundayOffEveryWeeks outside 1..7 or not an integer', () => {
    expect(broken((db) => { firstActivity(db).sundayOffEveryWeeks = 8; }).some((e) => e.includes('sundayOffEveryWeeks'))).toBe(true);
    expect(broken((db) => { firstActivity(db).sundayOffEveryWeeks = 2.5; }).some((e) => e.includes('sundayOffEveryWeeks'))).toBe(true);
    expect(broken((db) => { db['sectors.json'].sectors[0].sundayOffEveryWeeks = 0; }).some((e) => e.includes('sundayOffEveryWeeks'))).toBe(true);
  });

  it('invalid activity nightWork', () => {
    const night = { startMinute: 1260, endMinute: 300, premium: 0.25, reducedHourMinutes: null };
    expect(broken((db) => { firstActivity(db).nightWork = night; })).toEqual([]);
    for (const bad of [{ startMinute: 1440 }, { endMinute: -1 }, { premium: 1.5 }, { reducedHourMinutes: 'x' }]) {
      const errors = broken((db) => { firstActivity(db).nightWork = { ...night, ...bad }; });
      expect(errors.some((e) => e.includes('nightWork needs'))).toBe(true);
    }
  });

  it('a non-boolean openOnHolidays', () => {
    expect(broken((db) => { firstActivity(db).openOnHolidays = true; })).toEqual([]);
    expect(broken((db) => { firstActivity(db).openOnHolidays = 'sim'; }).some((e) => e.includes('openOnHolidays'))).toBe(true);
  });

  it('invalid role bands', () => {
    const errors = broken((db) => { firstActivity(db).roles[0].bands = [{ from: '08:00', to: '08:00', staff: 1 }]; });
    expect(errors.some((e) => e.includes('band of'))).toBe(true);
  });

  it('a missing issue text', () => {
    const db = structuredClone(real);
    delete db['content.json'].issues.restDays;
    expect(validateDb(db, { today: TODAY }).errors).toContain('content.json: issues.restDays is missing');
  });
});

describe('validateDb warnings', () => {
  it('lists provisional versions in force or upcoming, not past ones', () => {
    const db = structuredClone(real);
    const [past, current] = rules(db).minimumWage;
    past.provisional = true;
    current.provisional = true;
    const { warnings } = validateDb(db, { today: '2026-06-01' });
    expect(warnings.some((w) => w.includes('minimumWage: provisional version 2026-01-01'))).toBe(true);
    expect(warnings.some((w) => w.includes(`minimumWage: provisional version (start)–${past.validTo}`))).toBe(false);
  });

  it('warns when the latest version ends within 60 days of today', () => {
    const db = structuredClone(real);
    rules(db).overtime[0].validTo = '2027-01-31';
    expect(validateDb(db, { today: TODAY }).warnings.some((w) => w.includes('overtime: latest version ends on 2027-01-31'))).toBe(true);
    expect(validateDb(db, { today: '2026-10-01' }).warnings.some((w) => w.includes('overtime: latest version ends'))).toBe(false);
  });
});
