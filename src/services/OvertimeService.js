import { holidaysBetween, weekdayOf } from '../lib/holidays.js';

// Average weeks in a month (365.25 / 12 / 7).
export const WEEKS_PER_MONTH = 365.25 / 12 / 7;
const MONTHS_PER_YEAR = 12;
const DAY_MS = 86400000;

// Turns the cycle into monthly figures per person: hours worked, overtime, night hours and
// what they cost on top of the salaries the business already pays:
// - overtime: shift extensions (avoidable by hiring) and structural overtime that hiring does
//   not remove (the minutes the reduced night hour adds; in 12x36 the weekly average above the
//   legal limit, unless a collective agreement compensates it);
// - the night premium on night minutes (counted with the reduced hour);
// - the reflex of overtime and night premium on the paid weekly rest (Súmula 172 TST);
// - holidays worked, paid double (Súmula 146 TST), when the business opens on holidays;
// - in 12x36, the indemnified break (CLT, arts. 59-A and 71, § 4º).
// The hour is worth the salary over the contract's own divisor, never less than the minimum
// wage's hour. Employer charges are applied by whoever compares costs (StaffingAdvisor).
export class OvertimeService {
  constructor(limitsService = null) {
    this.limitsService = limitsService;
  }

  // Share of the paid rest in what is earned on work days: Sundays and holidays over the other
  // days of the next 12 months (about 1/5 to 1/6).
  dsrRate(limits, startDate, holidays = []) {
    if (!limits.overtimeDsr || !startDate) return 0;
    const start = new Date(`${startDate}T12:00:00Z`);
    const holidayDates = new Set(holidays.map((h) => h.date));
    let rest = 0;
    let work = 0;
    for (let i = 0; i < 365; i += 1) {
      const date = new Date(start.getTime() + i * DAY_MS).toISOString().slice(0, 10);
      if (weekdayOf(date) === 6 || holidayDates.has(date)) rest += 1;
      else work += 1;
    }
    return work ? rest / work : 0;
  }

  hourlyRate(limits, employee) {
    const salary = Number(employee.salary) || 0;
    if (!this.limitsService) return (salary > 0 ? salary : limits.minimumWage) / limits.divisor;
    const floor = this.limitsService.minimumHourly(limits);
    if (salary <= 0) return floor;
    return Math.max(floor, salary / this.limitsService.divisorFor(limits, employee.weeklyHours));
  }

  // schedule: from ScheduleBuilder; startDate: the Monday the cycle starts; holidays:
  // [{ date }] of the next 12 months; holidayMode: 'open' (holidays are worked as scheduled)
  // or 'closed'.
  summarize({ schedule, limits, startDate = null, holidays = [], holidayMode = 'closed' }) {
    const alternating = limits.regime.kind === 'alternating';
    const dsr = this.dsrRate(limits, startDate, holidays);
    const cycleWeeks = schedule.weeks ?? schedule.employees[0]?.weeks.length ?? 1;
    // 12x36 pay already covers the holidays (CLT, art. 59-A, sole paragraph).
    const holidaySlots = holidayMode === 'open' && startDate && !alternating ? this.holidaySlots(startDate, holidays, cycleWeeks) : [];

    const people = schedule.employees.filter((e) => !e.absent).map(({ employee, weeks }) => {
      let work = 0;
      let overtime = 0;
      let night = 0;
      let nightLegal = 0;
      let nightBonus = 0;
      let shifts = 0;
      for (const week of weeks) {
        for (const cell of week) {
          if (cell?.type !== 'work') continue;
          shifts += 1;
          work += cell.work;
          overtime += cell.overtime;
          night += cell.night ?? 0;
          nightLegal += cell.nightLegal ?? cell.night ?? 0;
          nightBonus += cell.nightBonus ?? 0;
        }
      }
      const cycle = weeks.length || 1;
      const perMonth = (minutes) => (minutes / cycle) * WEEKS_PER_MONTH;
      const weeklyRegular = (work - overtime) / cycle;
      // Above the weekly limit on average (12x36 at 40 hours): compensated under a collective
      // agreement, otherwise paid as overtime.
      const weeklyExcess = alternating ? Math.max(0, weeklyRegular - limits.weeklyMinutes) : 0;
      const excessPaid = limits.collectiveAgreement ? 0 : weeklyExcess;
      const hourly = this.hourlyRate(limits, employee);
      const avoidable = perMonth(overtime);
      const structural = perMonth(nightBonus) + excessPaid * WEEKS_PER_MONTH;
      const monthlyOvertime = avoidable + structural;
      const overtimePay = (monthlyOvertime / 60) * hourly * (1 + limits.overtimePremium);
      const nightPremium = (perMonth(nightLegal) / 60) * hourly * (limits.night.premium ?? 0);
      const dsrCost = (overtimePay + nightPremium) * dsr;
      // Holidays worked in a year, paid again (double) and spread over the months.
      let holidayMinutes = 0;
      for (const slot of holidaySlots) {
        const cell = weeks[slot.week]?.[slot.day];
        if (cell?.type === 'work') holidayMinutes += cell.work;
      }
      const holidayCost = ((holidayMinutes / 60) * hourly * limits.holidayPremium) / MONTHS_PER_YEAR;
      const breakIndemnity = alternating
        ? ((perMonth(shifts) * (limits.alternatingBreak.indemnifiedMinutes ?? 0)) / 60) * hourly * (1 + (limits.alternatingBreak.premium ?? 0))
        : 0;
      const salary = Number(employee.salary) || 0;
      return {
        employeeId: employee.id,
        roleId: employee.roleId,
        name: employee.name,
        shiftsPerWeek: shifts / cycle,
        weeklyMinutes: work / cycle,
        monthlyOvertimeMinutes: monthlyOvertime,
        monthlyAvoidableOvertimeMinutes: avoidable,
        monthlyStructuralOvertimeMinutes: structural,
        monthlyExcessMinutes: weeklyExcess * WEEKS_PER_MONTH,
        monthlyCompensatedMinutes: (weeklyExcess - excessPaid) * WEEKS_PER_MONTH,
        monthlyNightMinutes: perMonth(night),
        monthlyNightLegalMinutes: perMonth(nightLegal),
        holidaysWorked: holidaySlots.filter((s) => weeks[s.week]?.[s.day]?.type === 'work').length,
        hourlyRate: hourly,
        monthlyOvertimeCost: overtimePay,
        monthlyNightPremiumCost: nightPremium,
        monthlyDsrCost: dsrCost,
        monthlyHolidayCost: holidayCost,
        monthlyBreakIndemnityCost: breakIndemnity,
        // Everything paid on top of the salary, before employer charges.
        monthlyExtraCost: overtimePay + nightPremium + dsrCost + holidayCost + breakIndemnity,
        hasSalary: salary > 0,
      };
    });

    const roles = schedule.roles.map(({ role, coverage }) => {
      const sum = (key) => coverage.flat().reduce((s, c) => s + (c?.[key] ?? 0), 0);
      const weeks = coverage.length || 1;
      const members = people.filter((p) => p.roleId === role.id);
      const add = (key) => members.reduce((s, p) => s + p[key], 0);
      return {
        roleId: role.id,
        name: role.name,
        requiredMinutes: sum('requiredMinutes'),
        gapMinutes: sum('gapMinutes'),
        uncoveredMinutes: sum('uncoveredMinutes'),
        monthlyUncoveredMinutes: (sum('uncoveredMinutes') / weeks) * WEEKS_PER_MONTH,
        monthlyBreakGapMinutes: (sum('breakGapMinutes') / weeks) * WEEKS_PER_MONTH,
        monthlyOvertimeMinutes: add('monthlyOvertimeMinutes'),
        monthlyAvoidableOvertimeMinutes: add('monthlyAvoidableOvertimeMinutes'),
        monthlyStructuralOvertimeMinutes: add('monthlyStructuralOvertimeMinutes'),
        monthlyExcessMinutes: add('monthlyExcessMinutes'),
        monthlyOvertimeCost: add('monthlyOvertimeCost'),
        monthlyExtraCost: add('monthlyExtraCost'),
        monthlyNightPremiumCost: add('monthlyNightPremiumCost'),
        monthlyDsrCost: add('monthlyDsrCost'),
        monthlyHolidayCost: add('monthlyHolidayCost'),
        monthlyBreakIndemnityCost: add('monthlyBreakIndemnityCost'),
      };
    });

    const total = (list, key) => list.reduce((s, x) => s + x[key], 0);
    const requiredMinutes = total(roles, 'requiredMinutes');
    return {
      people,
      roles,
      dsrRate: dsr,
      monthlyOvertimeMinutes: total(people, 'monthlyOvertimeMinutes'),
      monthlyAvoidableOvertimeMinutes: total(people, 'monthlyAvoidableOvertimeMinutes'),
      monthlyStructuralOvertimeMinutes: total(people, 'monthlyStructuralOvertimeMinutes'),
      monthlyCompensatedMinutes: total(people, 'monthlyCompensatedMinutes'),
      monthlyOvertimeCost: total(people, 'monthlyOvertimeCost'),
      monthlyNightMinutes: total(people, 'monthlyNightMinutes'),
      monthlyNightLegalMinutes: total(people, 'monthlyNightLegalMinutes'),
      monthlyNightPremiumCost: total(people, 'monthlyNightPremiumCost'),
      monthlyDsrCost: total(people, 'monthlyDsrCost'),
      monthlyHolidayCost: total(people, 'monthlyHolidayCost'),
      monthlyBreakIndemnityCost: total(people, 'monthlyBreakIndemnityCost'),
      monthlyExtraCost: total(people, 'monthlyExtraCost'),
      holidaysWorked: total(people, 'holidaysWorked'),
      monthlyUncoveredMinutes: total(roles, 'monthlyUncoveredMinutes'),
      monthlyBreakGapMinutes: total(roles, 'monthlyBreakGapMinutes'),
      coverageWithoutOvertime: requiredMinutes ? 1 - total(roles, 'gapMinutes') / requiredMinutes : 1,
      coverage: requiredMinutes ? 1 - total(roles, 'uncoveredMinutes') / requiredMinutes : 1,
      // People whose hour is priced at the minimum wage because no salary was given.
      minimumWageCount: people.filter((p) => p.monthlyExtraCost > 0 && !p.hasSalary).length,
    };
  }

  // Where each holiday of the next 12 months falls in the cycle: [{ week, day }].
  holidaySlots(startDate, holidays, cycleWeeks) {
    const start = Date.parse(`${startDate}T12:00:00Z`);
    return holidays.map((h) => {
      const index = Math.round((Date.parse(`${h.date}T12:00:00Z`) - start) / DAY_MS);
      if (index < 0) return null;
      return { week: Math.floor(index / 7) % cycleWeeks, day: index % 7 };
    }).filter(Boolean);
  }
}

// Holidays of the 12 months from the cycle start, national and custom.
export function holidaysAhead(startDate, custom = []) {
  const start = new Date(`${startDate}T12:00:00Z`);
  const end = new Date(start.getTime() + 364 * DAY_MS).toISOString().slice(0, 10);
  return holidaysBetween(startDate, end, custom);
}
