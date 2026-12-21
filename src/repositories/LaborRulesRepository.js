import { VersionedRepository } from './VersionedRepository.js';

const NO_WEEKLY_REST = { interShiftMinutes: 660, maxConsecutiveDays: 6 };
const NO_PART_TIME = { upToHours: 30, overtimeAllowedUpToHours: 26, maxWeeklyOvertimeMinutes: 360 };
const NO_MINORS = { noNightWork: true, noOvertime: true };
const NO_HIRING_COSTS = { chargesRate: 0, benefitsPerHire: 0, admissionCost: 0 };
const NO_ALTERNATING_BREAK = { indemnifiedMinutes: 0, premium: 0 };

export class LaborRulesRepository extends VersionedRepository {
  workweek() { return this.version('workweek'); }
  overtime() { return this.version('overtime'); }
  breaks() { return this.version('breaks'); }
  sundayRotation() { return this.version('sundayRotation'); }
  nightWork() { return this.version('nightWork'); }
  minimumWage() { return this.version('minimumWage'); }
  overtimeIndirectCost() { return this.optionalVersion('overtimeIndirectCost'); }
  // Tables added later fall back to the law as it stood, so an older database still works.
  weeklyRest() { return this.optionalVersion('weeklyRest') ?? NO_WEEKLY_REST; }
  partTime() { return this.optionalVersion('partTime') ?? NO_PART_TIME; }
  minors() { return this.optionalVersion('minors') ?? NO_MINORS; }
  overtimeDsr() { return this.optionalVersion('overtimeDsr'); }
  hiringCosts() { return this.optionalVersion('hiringCosts') ?? NO_HIRING_COSTS; }
  alternatingBreak() { return this.optionalVersion('alternatingBreak') ?? NO_ALTERNATING_BREAK; }

  // The next workweek version after the reference date (e.g. the 40-hour stage), or null.
  upcomingWorkweek() {
    return [...this.section.workweek]
      .filter((v) => v.validFrom && v.validFrom > this.referenceDate)
      .sort((a, b) => a.validFrom.localeCompare(b.validFrom))[0] ?? null;
  }
}
