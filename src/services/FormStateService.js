import { newId } from '../lib/id.js';
import { isValidIsoDate } from '../lib/referenceDate.js';
import { weekdayOf } from '../lib/holidays.js';
import { isValidTime } from '../lib/time.js';

const PREFERENCES = new Set(['any', 'early', 'late']);
const SEXES = new Set(['', 'F', 'M']);
const MAX_STAFF = 50;
const MAX_NAME = 80;
export const MAX_BANDS = 8;
export const MAX_INDIRECT_RATE = 2;
export const MAX_ROLES = 50;
export const MAX_EMPLOYEES = 500;
export const MAX_CUSTOM_HOLIDAYS = 30;
export const MAX_HOLIDAY_NAME = 60;
export const MAX_CHARGES_RATE = 3;
export const MAX_BENEFITS = 100000;
export const MAX_ADMISSION_COST = 1000000;
// Contracts signed before the EC 141/2026 may still say 44 h; the schedule caps them at the
// limit in force, but the form keeps what the contract says.
export const MAX_CONTRACT_HOURS = 44;
const OVERRIDE_KEY = /^\d{1,2}-[0-6]$/;
const OVERRIDE_VALUES = new Set(['rest', 'work']);

// Brings what was stored in an earlier visit (or imported from a backup file) in line with
// the current form: wrong types, missing fields, roles or activities that no longer exist.
export class FormStateService {
  constructor(formDefaultsService, sectorService) {
    this.formDefaults = formDefaultsService;
    this.sectorService = sectorService;
  }

  restore(stored) {
    const defaults = this.formDefaults.defaults();
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return defaults;

    const context = this.sectorService.resolve(stored.sectorId, stored.activityId);
    const sectorId = this.sectorService.sectors().some((s) => s.id === stored.sectorId) ? stored.sectorId : '';
    const activityId = context ? stored.activityId : '';
    const allowed = context?.regimes.map((r) => r.id) ?? ['5x2'];
    const regime = allowed.includes(stored.regime) ? stored.regime : allowed[0];

    const days = defaults.days.map((d, i) => {
      const s = Array.isArray(stored.days) ? stored.days[i] : null;
      if (!s || typeof s !== 'object') return d;
      return {
        open: bool(s.open, d.open),
        from: isValidTime(s.from) ? s.from : d.from,
        to: isValidTime(s.to) ? s.to : d.to,
      };
    });

    const roleIds = new Set();
    const roles = (Array.isArray(stored.roles) ? stored.roles : [])
      .filter((r) => r && typeof r === 'object' && typeof r.id === 'string')
      .slice(0, MAX_ROLES)
      .map((r) => ({ id: uniqueId(r.id, roleIds, 'role'), name: String(r.name ?? '').slice(0, MAX_NAME), minStaff: clampInt(r.minStaff, 0, MAX_STAFF, 1), bands: restoreBands(r.bands) }));
    const finalRoles = roles.length ? roles : defaults.roles;
    const validRoles = new Set(finalRoles.map((r) => r.id));

    const employeeIds = new Set();
    const employees = (Array.isArray(stored.employees) ? stored.employees : [])
      .filter((e) => e && typeof e === 'object' && typeof e.id === 'string')
      .slice(0, MAX_EMPLOYEES)
      .map((e) => {
        const unavailableDays = Array.from({ length: 7 }, (_, d) => bool(Array.isArray(e.unavailableDays) ? e.unavailableDays[d] : false, false));
        return {
          id: uniqueId(e.id, employeeIds, 'emp'),
          name: String(e.name ?? '').slice(0, MAX_NAME),
          roleId: validRoles.has(e.roleId) ? e.roleId : finalRoles[0].id,
          weeklyHours: clampNumber(e.weeklyHours, 1, MAX_CONTRACT_HOURS, this.formDefaults.defaultWeeklyHours({ sectorId, activityId, regime })),
          salary: clampNumber(e.salary, 0, 1e7, 0),
          shiftPreference: PREFERENCES.has(e.shiftPreference) ? e.shiftPreference : 'any',
          fixedRestDay: clampInt(e.fixedRestDay, -1, 6, -1),
          // Every day unavailable leaves no day to work: drop the restriction instead.
          unavailableDays: unavailableDays.every(Boolean) ? Array(7).fill(false) : unavailableDays,
          sex: SEXES.has(e.sex) ? e.sex : '',
          minor: bool(e.minor, false),
          absent: bool(e.absent, false),
        };
      });

    return {
      sectorId,
      activityId,
      regime,
      days,
      roles: finalRoles,
      employees,
      overtimeIndirectRate: optionalNumber(stored.overtimeIndirectRate, 0, MAX_INDIRECT_RATE),
      collectiveAgreement: bool(stored.collectiveAgreement, false),
      holidays: restoreHolidays(stored.holidays, defaults.holidays),
      startDate: restoreStartDate(stored.startDate),
      chargesRate: optionalNumber(stored.chargesRate, 0, MAX_CHARGES_RATE),
      benefitsPerHire: optionalNumber(stored.benefitsPerHire, 0, MAX_BENEFITS),
      admissionCost: optionalNumber(stored.admissionCost, 0, MAX_ADMISSION_COST),
      overrides: restoreOverrides(stored.overrides, employeeIds),
    };
  }
}

// Time bands with another number of people: valid times only, at most MAX_BANDS. A band
// being typed (same start and end) is kept; the engine ignores it until it is finished.
export function restoreBands(bands) {
  const ids = new Set();
  return (Array.isArray(bands) ? bands : [])
    .filter((b) => b && isValidTime(b.from) && isValidTime(b.to))
    .slice(0, MAX_BANDS)
    .map((b) => ({ id: uniqueId(typeof b.id === 'string' ? b.id : null, ids, 'band'), from: b.from, to: b.to, staff: clampInt(b.staff, 0, MAX_STAFF, 1) }));
}

export function restoreHolidays(stored, fallback = { mode: 'closed', custom: [] }) {
  if (!stored || typeof stored !== 'object') return { mode: fallback.mode, custom: [] };
  const ids = new Set();
  const custom = (Array.isArray(stored.custom) ? stored.custom : [])
    .filter((h) => h && typeof h === 'object' && isValidIsoDate(h.date))
    .slice(0, MAX_CUSTOM_HOLIDAYS)
    .map((h) => ({ id: uniqueId(typeof h.id === 'string' ? h.id : null, ids, 'hol'), date: h.date, name: String(h.name ?? '').slice(0, MAX_HOLIDAY_NAME) }));
  return { mode: stored.mode === 'open' || stored.mode === 'closed' ? stored.mode : fallback.mode, custom };
}

// The cycle starts on a Monday: any other valid date moves back to the Monday of its week.
export function restoreStartDate(value) {
  if (!isValidIsoDate(value)) return null;
  return mondayOf(value);
}

export function mondayOf(iso) {
  const date = new Date(`${iso}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() - weekdayOf(iso));
  return date.toISOString().slice(0, 10);
}

function restoreOverrides(stored, employeeIds) {
  const result = {};
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return result;
  for (const [id, cells] of Object.entries(stored)) {
    if (!employeeIds.has(id) || !cells || typeof cells !== 'object' || Array.isArray(cells)) continue;
    const kept = Object.fromEntries(Object.entries(cells).filter(([key, value]) => OVERRIDE_KEY.test(key) && OVERRIDE_VALUES.has(value)));
    if (Object.keys(kept).length) result[id] = kept;
  }
  return result;
}

// Keeps the first use of an id; later copies (or missing ids) get a new one.
function uniqueId(id, seen, prefix) {
  let value = typeof id === 'string' && id.trim() ? id.slice(0, 64) : newId(prefix);
  while (seen.has(value)) value = newId(prefix);
  seen.add(value);
  return value;
}

// Only real booleans count: the text "false" must not turn into true.
function bool(value, fallback) {
  return typeof value === 'boolean' ? value : fallback;
}

function optionalNumber(value, min, max) {
  if (value === null || value === undefined || value === '') return null;
  return clampNumber(value, min, max, null);
}

function clampNumber(value, min, max, fallback) {
  if (typeof value !== 'number' && typeof value !== 'string') return fallback;
  if (typeof value === 'string' && !value.trim()) return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

function clampInt(value, min, max, fallback) {
  const n = clampNumber(value, min, max, fallback);
  return n === null ? n : Math.round(n);
}
