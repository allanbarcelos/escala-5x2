import { isValidTime } from '../lib/time.js';

const PREFERENCES = new Set(['any', 'early', 'late']);
const MAX_STAFF = 50;
export const MAX_BANDS = 8;
export const MAX_INDIRECT_RATE = 2;

// Brings what was stored in an earlier visit (or imported from a backup file) in line with
// the current form: wrong types, missing fields, roles or activities that no longer exist.
export class FormStateService {
  constructor(formDefaultsService, sectorService) {
    this.formDefaults = formDefaultsService;
    this.sectorService = sectorService;
  }

  restore(stored) {
    const defaults = this.formDefaults.defaults();
    if (!stored || typeof stored !== 'object') return defaults;

    const context = this.sectorService.resolve(stored.sectorId, stored.activityId);
    const sectorId = this.sectorService.sectors().some((s) => s.id === stored.sectorId) ? stored.sectorId : '';
    const activityId = context ? stored.activityId : '';
    const allowed = context?.regimes.map((r) => r.id) ?? ['5x2'];
    const regime = allowed.includes(stored.regime) ? stored.regime : allowed[0];

    const days = defaults.days.map((d, i) => {
      const s = Array.isArray(stored.days) ? stored.days[i] : null;
      if (!s || typeof s !== 'object') return d;
      return {
        open: Boolean(s.open),
        from: isValidTime(s.from) ? s.from : d.from,
        to: isValidTime(s.to) ? s.to : d.to,
      };
    });

    const roles = (Array.isArray(stored.roles) ? stored.roles : [])
      .filter((r) => r && typeof r.id === 'string')
      .map((r) => ({ id: r.id, name: String(r.name ?? '').slice(0, 80), minStaff: clampInt(r.minStaff, 0, MAX_STAFF, 1), bands: restoreBands(r.bands) }));
    const finalRoles = roles.length ? roles : defaults.roles;
    const roleIds = new Set(finalRoles.map((r) => r.id));

    const employees = (Array.isArray(stored.employees) ? stored.employees : [])
      .filter((e) => e && typeof e.id === 'string')
      .map((e) => ({
        id: e.id,
        name: String(e.name ?? '').slice(0, 80),
        roleId: roleIds.has(e.roleId) ? e.roleId : finalRoles[0].id,
        weeklyHours: clampNumber(e.weeklyHours, 1, 44, 42),
        salary: clampNumber(e.salary, 0, 1e7, 0),
        shiftPreference: PREFERENCES.has(e.shiftPreference) ? e.shiftPreference : 'any',
        fixedRestDay: clampInt(e.fixedRestDay, -1, 6, -1),
        unavailableDays: Array.from({ length: 7 }, (_, d) => Boolean(e.unavailableDays?.[d])),
      }));

    const overtimeIndirectRate = stored.overtimeIndirectRate === null || stored.overtimeIndirectRate === undefined
      ? null
      : clampNumber(stored.overtimeIndirectRate, 0, MAX_INDIRECT_RATE, null);

    return { sectorId, activityId, regime, days, roles: finalRoles, employees, overtimeIndirectRate };
  }
}

// Time bands with another number of people: valid times only, at most MAX_BANDS. A band
// being typed (same start and end) is kept; the engine ignores it until it is finished.
export function restoreBands(bands) {
  return (Array.isArray(bands) ? bands : [])
    .filter((b) => b && isValidTime(b.from) && isValidTime(b.to))
    .slice(0, MAX_BANDS)
    .map((b, i) => ({ id: typeof b.id === 'string' ? b.id : `band-${i + 1}`, from: b.from, to: b.to, staff: clampInt(b.staff, 0, MAX_STAFF, 1) }));
}

function clampNumber(value, min, max, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

function clampInt(value, min, max, fallback) {
  return Math.round(clampNumber(value, min, max, fallback));
}
