import { isValidIsoDate } from '../lib/referenceDate.js';
import { holidaysAhead } from './OvertimeService.js';

const COMMERCE = 'comercio';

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
    const limits = this.limitsService.resolve({
      regimeId,
      activityLimits: sector?.limits,
      activityNight: sector?.nightWork,
      collectiveAgreement: Boolean(data.collectiveAgreement),
    });
    const sundayWeeks = sector?.sundayOffEveryWeeks ?? this.rules.sundayRotation().defaultWeeks;
    return { sector, limits, sundayWeeks };
  }

  // Cost settings of the form, or the database defaults.
  costs(data, limits) {
    const defaults = limits.hiringCosts;
    return {
      chargesRate: data.chargesRate ?? defaults.chargesRate ?? 0,
      benefitsPerHire: data.benefitsPerHire ?? defaults.benefitsPerHire ?? 0,
      admissionCost: data.admissionCost ?? defaults.admissionCost ?? 0,
    };
  }

  calculate(data, { withAdvice = true } = {}) {
    const { sector, limits, sundayWeeks } = this.context(data);
    const roleIds = new Set(data.roles.map((r) => r.id));
    const employees = data.employees.filter((e) => roleIds.has(e.roleId));
    const startDate = isValidIsoDate(data.startDate) ? mondayOf(data.startDate) : mondayOf(this.referenceDate);
    const holidays = holidaysAhead(startDate, data.holidays?.custom ?? []);
    const holidayMode = data.holidays?.mode === 'open' ? 'open' : 'closed';
    const schedule = this.builder.build({ days: data.days, roles: data.roles, employees, limits, sundayWeeks, overrides: data.overrides ?? {} });
    const summaryContext = { startDate, holidays, holidayMode };
    const summary = this.overtime.summarize({ schedule, limits, ...summaryContext });
    const indirectRate = data.overtimeIndirectRate ?? limits.overtimeIndirectRate;
    const costs = this.costs(data, limits);
    const issues = this.compliance.check({ schedule, limits, sundayWeeks, days: data.days, employees });
    if (holidayMode === 'open' && summary.holidaysWorked > 0) {
      // Commerce may open on holidays only when a collective agreement allows it (Lei
      // 10.101/2000, art. 6º-A); elsewhere, holidays worked are paid double or compensated.
      const commerce = sector?.sector.id === COMMERCE;
      issues.push({
        code: 'holidayWork',
        severity: commerce && !limits.collectiveAgreement ? 'warning' : 'info',
        vars: { count: summary.holidaysWorked, commerce: commerce ? 'yes' : 'no' },
      });
    }
    const staffing = withAdvice
      ? this.advisor.advise({ days: data.days, roles: data.roles, employees, limits, sundayWeeks, weeks: schedule.weeks, indirectRate, costs, summaryContext })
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
      costs,
      holidays,
      holidayMode,
      startDate,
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
