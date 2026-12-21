import { jsonDatabase } from '../../repositories/database.js';
import { createServices } from '../container.js';

export const TODAY = '2026-12-17';

export function servicesOn(date = TODAY) {
  return createServices(jsonDatabase, date);
}

// The activity's form with `counts[roleIndex]` employees in each role.
export function formFor(services, sectorId, activityId, counts, patch = {}) {
  const picked = services.formDefaults.applyActivity(services.formDefaults.defaults(), sectorId, activityId);
  // Role ids are random in the app; fixed ones keep tests repeatable.
  const base = { ...picked, roles: picked.roles.map((r, i) => ({ ...r, id: `role-${i + 1}` })) };
  const data = { ...base, ...patch };
  const employees = data.roles.flatMap((role, r) => Array.from({ length: counts[r] ?? 0 }, (_, i) => services.formDefaults.newEmployee(data, {
    id: `${role.id}-e${i}`,
    name: `${role.name} ${i + 1}`,
    roleId: role.id,
    salary: 2500,
  })));
  return { ...data, employees };
}

export const errorsOf = (result) => result.issues.filter((i) => i.severity === 'error');
