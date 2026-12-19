// Average weeks in a month (365.25 / 12 / 7).
export const WEEKS_PER_MONTH = 365.25 / 12 / 7;

// Turns the cycle into monthly figures per person: hours worked, overtime (shift extensions
// and, in 12x36, the weekly average above the legal limit), night hours and overtime cost.
export class OvertimeService {
  summarize({ schedule, limits }) {
    const people = schedule.employees.map(({ employee, weeks }) => {
      let work = 0;
      let overtime = 0;
      let night = 0;
      let shifts = 0;
      for (const week of weeks) {
        for (const cell of week) {
          if (cell?.type !== 'work') continue;
          shifts += 1;
          work += cell.work;
          overtime += cell.overtime;
          night += cell.night;
        }
      }
      const cycleWeeks = weeks.length || 1;
      const weeklyRegular = (work - overtime) / cycleWeeks;
      // Above the weekly limit on average (12x36 at 40 hours): to be compensated or paid.
      const weeklyExcess = limits.regime.kind === 'alternating' ? Math.max(0, weeklyRegular - limits.weeklyMinutes) : 0;
      const monthlyOvertime = (overtime / cycleWeeks + weeklyExcess) * WEEKS_PER_MONTH;
      const salary = Number(employee.salary) || 0;
      // Without a salary, the minimum wage: the least the overtime can cost.
      const hourly = (salary > 0 ? salary : limits.minimumWage) / limits.divisor;
      return {
        employeeId: employee.id,
        roleId: employee.roleId,
        name: employee.name,
        shiftsPerWeek: shifts / cycleWeeks,
        weeklyMinutes: work / cycleWeeks,
        monthlyOvertimeMinutes: monthlyOvertime,
        monthlyExcessMinutes: weeklyExcess * WEEKS_PER_MONTH,
        monthlyNightMinutes: (night / cycleWeeks) * WEEKS_PER_MONTH,
        hourlyRate: hourly,
        monthlyOvertimeCost: (monthlyOvertime / 60) * hourly * (1 + limits.overtimePremium),
        hasSalary: salary > 0,
      };
    });

    const roles = schedule.roles.map(({ role, coverage }) => {
      const sum = (key) => coverage.flat().reduce((s, c) => s + (c?.[key] ?? 0), 0);
      const weeks = coverage.length || 1;
      const members = people.filter((p) => p.roleId === role.id);
      return {
        roleId: role.id,
        name: role.name,
        requiredMinutes: sum('requiredMinutes'),
        gapMinutes: sum('gapMinutes'),
        uncoveredMinutes: sum('uncoveredMinutes'),
        monthlyUncoveredMinutes: (sum('uncoveredMinutes') / weeks) * WEEKS_PER_MONTH,
        monthlyOvertimeMinutes: members.reduce((s, p) => s + p.monthlyOvertimeMinutes, 0),
        monthlyOvertimeCost: members.reduce((s, p) => s + p.monthlyOvertimeCost, 0),
        averageSalary: average(members.filter((p) => p.hasSalary).map((p) => p.hourlyRate * limits.divisor)),
      };
    });

    const total = (list, key) => list.reduce((s, x) => s + x[key], 0);
    const requiredMinutes = total(roles, 'requiredMinutes');
    return {
      people,
      roles,
      monthlyOvertimeMinutes: total(people, 'monthlyOvertimeMinutes'),
      monthlyOvertimeCost: total(people, 'monthlyOvertimeCost'),
      monthlyNightMinutes: total(people, 'monthlyNightMinutes'),
      monthlyUncoveredMinutes: total(roles, 'monthlyUncoveredMinutes'),
      coverageWithoutOvertime: requiredMinutes ? 1 - total(roles, 'gapMinutes') / requiredMinutes : 1,
      coverage: requiredMinutes ? 1 - total(roles, 'uncoveredMinutes') / requiredMinutes : 1,
      // People whose overtime is priced at the minimum wage because no salary was given.
      minimumWageCount: people.filter((p) => p.monthlyOvertimeMinutes > 0 && !p.hasSalary).length,
    };
  }
}

function average(values) {
  return values.length ? values.reduce((s, v) => s + v, 0) / values.length : 0;
}
