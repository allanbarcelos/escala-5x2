import { VersionedRepository } from './VersionedRepository.js';

const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

// "mon-fri" → [0..4]; "sun" → [6]. Monday is day 0.
export function expandDayKey(key) {
  const [from, to = from] = key.split('-');
  const start = DAY_KEYS.indexOf(from);
  const end = DAY_KEYS.indexOf(to);
  if (start < 0 || end < 0 || end < start) throw new Error(`sectors.json: invalid day key "${key}"`);
  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}

// { "mon-fri": ["08:00", "18:00"] } → seven entries, null on closed days.
export function expandHours(hours) {
  const week = Array(7).fill(null);
  for (const [key, [open, close]] of Object.entries(hours)) {
    for (const day of expandDayKey(key)) week[day] = { open, close };
  }
  return week;
}

export class SectorRepository extends VersionedRepository {
  sectors() {
    return this.collection('sectors').map((s) => ({
      ...s,
      activities: (s.activities ?? []).filter((a) => !a.validFrom || a.validFrom <= this.referenceDate)
        .filter((a) => !a.validTo || a.validTo >= this.referenceDate),
    }));
  }

  sector(id) { return this.sectors().find((s) => s.id === id) ?? null; }

  activity(sectorId, activityId) {
    return this.sector(sectorId)?.activities.find((a) => a.id === activityId) ?? null;
  }
}
