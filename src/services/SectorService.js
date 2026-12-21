import { expandHours } from '../repositories/SectorRepository.js';

// Resolves a sector's activity into everything the schedule needs: default hours and roles,
// the escalas it may use, the Sunday rotation and the notes that apply.
export class SectorService {
  constructor(sectorRepository, regimeRepository, laborRulesRepository) {
    this.sectorRepository = sectorRepository;
    this.regimeRepository = regimeRepository;
    this.laborRulesRepository = laborRulesRepository;
  }

  sectors() { return this.sectorRepository.sectors(); }

  sundayOffEveryWeeks(sectorId) {
    const sector = this.sectorRepository.sector(sectorId);
    return sector?.sundayOffEveryWeeks ?? this.laborRulesRepository.sundayRotation().defaultWeeks;
  }

  regimesFor(sectorId, activityId) {
    const activity = this.sectorRepository.activity(sectorId, activityId);
    const ids = activity?.regimes ?? ['5x2'];
    return ids.map((id) => this.regimeRepository.get(id)).filter(Boolean);
  }

  resolve(sectorId, activityId) {
    const sector = this.sectorRepository.sector(sectorId);
    const activity = sector && this.sectorRepository.activity(sectorId, activityId);
    if (!activity) return null;
    return {
      sector,
      activity,
      hours: expandHours(activity.hours),
      regimes: this.regimesFor(sectorId, activityId),
      sundayOffEveryWeeks: this.sundayOffEveryWeeks(sectorId),
      callouts: [...new Set([...(sector.callouts ?? []), ...(activity.callouts ?? [])])],
      sources: [...(sector.sources ?? []), ...(activity.sources ?? [])],
      limits: activity.limits ?? null,
      // Night hours of the activity when they differ from the CLT's (farm work).
      nightWork: activity.nightWork ?? null,
    };
  }
}
