import { MAX_SCENARIO_NAME, MAX_SCENARIOS, sanitizeScenarios } from '../../lib/backup.js';
import { newId } from '../../lib/id.js';

// Saved scenarios live in this browser only, next to the form (see Wizard STORAGE_KEY).
export const SCENARIOS_KEY = 'escala-5x2:scenarios:v1';

export function loadScenarios(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(SCENARIOS_KEY);
    return raw ? sanitizeScenarios(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

export function saveScenarios(list, storage = globalThis.localStorage) {
  try {
    storage?.setItem(SCENARIOS_KEY, JSON.stringify(list));
    return true;
  } catch {
    // Private mode or full storage: the list still works until the page is closed.
    return false;
  }
}

const cleanName = (name, fallback) => String(name ?? '').trim().slice(0, MAX_SCENARIO_NAME) || fallback;

// Newest first. Throws when the list is full, so the user picks one to delete.
export function addScenario(list, { name, data, now = new Date(), id = newId('cenario') }) {
  if (list.length >= MAX_SCENARIOS) throw new Error(`Você já tem ${MAX_SCENARIOS} cenários salvos. Exclua um para salvar outro.`);
  return [{ id, name: cleanName(name, `Cenário ${list.length + 1}`), savedAt: now.toISOString(), data }, ...list];
}

export function renameScenario(list, id, name) {
  return list.map((s) => (s.id === id ? { ...s, name: cleanName(name, s.name) } : s));
}

export function removeScenario(list, id) {
  return list.filter((s) => s.id !== id);
}

// Key figures of a calculated schedule, for the side-by-side comparison. null when the
// scenario has no schedule yet (no activity or no employee).
export function figuresOf(result) {
  if (!result?.ready) return null;
  const { summary, staffing, issues, schedule } = result;
  return {
    people: schedule.employees.filter((e) => !e.employee.absent).length,
    coverage: summary.coverage,
    overtimeMinutes: summary.monthlyOvertimeMinutes,
    overtimeCost: summary.monthlyOvertimeCost,
    requiredHires: (staffing ?? []).reduce((s, r) => s + (r.requiredHires ?? 0), 0),
    uncoveredMinutes: summary.monthlyUncoveredMinutes,
    errors: (issues ?? []).filter((i) => i.severity === 'error').length,
  };
}
