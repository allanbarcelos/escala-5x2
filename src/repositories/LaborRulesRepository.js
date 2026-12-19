import { VersionedRepository } from './VersionedRepository.js';

export class LaborRulesRepository extends VersionedRepository {
  workweek() { return this.version('workweek'); }
  overtime() { return this.version('overtime'); }
  breaks() { return this.version('breaks'); }
  sundayRotation() { return this.version('sundayRotation'); }
  nightWork() { return this.version('nightWork'); }
  minimumWage() { return this.version('minimumWage'); }
  overtimeIndirectCost() { return this.optionalVersion('overtimeIndirectCost'); }

  // The next workweek version after the reference date (e.g. the 40-hour stage), or null.
  upcomingWorkweek() {
    return [...this.section.workweek]
      .filter((v) => v.validFrom && v.validFrom > this.referenceDate)
      .sort((a, b) => a.validFrom.localeCompare(b.validFrom))[0] ?? null;
  }
}
