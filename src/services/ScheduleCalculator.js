// Orchestrates the services: from the form to the finished schedule with its figures, the
// legal checks and the staffing advice. It holds no rule of its own.
export class ScheduleCalculator {
  constructor({ sectorService, limitsService, scheduleBuilder, overtimeService, complianceService, staffingAdvisor, laborRulesRepository, referenceDate }) {
    this.sectorService = sectorService;
    this.limitsService = limitsService;
    this.builder = scheduleBuilder;
    this.overtime = overtimeService;
    this.compliance = complianceService;
    this.advisor = staffingAdvisor;
    this.rules = laborRulesRepository;
    this.referenceDate = referenceDate;
  }

  context(data) {
    const sector = this.sectorService.resolve(data.sectorId, data.activityId);
    const allowed = sector?.regimes.map((r) => r.id) ?? ['5x2'];
    const regimeId = allowed.includes(data.regime) ? data.regime : allowed[0];
    const limits = this.limitsService.resolve({ regimeId, activityLimits: sector?.limits });
    const sundayWeeks = sector?.sundayOffEveryWeeks ?? this.rules.sundayRotation().defaultWeeks;
    return { sector, limits, sundayWeeks };
  }

  calculate(data, { withAdvice = true } = {}) {
    const { sector, limits, sundayWeeks } = this.context(data);
    const roleIds = new Set(data.roles.map((r) => r.id));
    const employees = data.employees.filter((e) => roleIds.has(e.roleId));
    const schedule = this.builder.build({ days: data.days, roles: data.roles, employees, limits, sundayWeeks });
    const summary = this.overtime.summarize({ schedule, limits });
    const indirectRate = data.overtimeIndirectRate ?? limits.overtimeIndirectRate;
    const issues = this.compliance.check({ schedule, limits, sundayWeeks, days: data.days, employees });
    const staffing = withAdvice
      ? this.advisor.advise({ days: data.days, roles: data.roles, employees, limits, sundayWeeks, weeks: schedule.weeks, indirectRate })
      : [];
    return {
      sector,
      limits,
      sundayWeeks,
      schedule,
      roles: schedule.roles,
      summary,
      issues,
      staffing,
      indirectRate,
      startDate: mondayOf(this.referenceDate),
      upcoming: this.rules.upcomingWorkweek(),
      ready: Boolean(sector) && employees.length > 0,
    };
  }
}

// Monday of the week of an ISO date (YYYY-MM-DD), as ISO.
export function mondayOf(isoDate) {
  const date = new Date(`${isoDate}T12:00:00Z`);
  const offset = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - offset);
  return date.toISOString().slice(0, 10);
}

export function addDays(isoDate, days) {
  const date = new Date(`${isoDate}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
