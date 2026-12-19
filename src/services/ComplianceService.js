import { hasDemand } from '../lib/demand.js';

const SUNDAY = 6;
const MINUTES_PER_DAY = 1440;

// Checks a finished schedule against the law, independently of how it was built: rest days,
// daily and weekly limits, overtime cap, 11 hours between shifts, Sunday rotation and coverage.
// Returns issues { code, severity: 'error' | 'warning' | 'info', employeeId?, roleId?, week?, day?, vars }.
export class ComplianceService {
  check({ schedule, limits, sundayWeeks, days, employees }) {
    const issues = [];
    const sundayOpen = Boolean(days[SUNDAY]?.open);
    const alternating = limits.regime.kind === 'alternating';
    const source = new Map(employees.map((e) => [e.id, e]));

    for (const { employee, weeks } of schedule.employees) {
      const who = { employeeId: employee.id, vars: { name: employee.name || 'Sem nome' } };
      const contract = source.get(employee.id)?.weeklyHours;
      if (contract && contract * 60 > limits.weeklyMinutes) {
        issues.push({ code: 'contractAboveLimit', severity: 'warning', ...who, vars: { ...who.vars, hours: contract, limit: limits.weeklyMinutes / 60 } });
      }

      const shifts = [];
      weeks.forEach((week, w) => {
        let rest = 0;
        let regular = 0;
        week.forEach((cell, d) => {
          if (cell?.type !== 'work') {
            rest += 1;
            return;
          }
          regular += cell.work - cell.overtime;
          shifts.push({ week: w, day: d, start: (w * 7 + d) * MINUTES_PER_DAY + cell.start, end: (w * 7 + d) * MINUTES_PER_DAY + cell.end });
          if (!alternating && cell.work - cell.overtime > limits.dailyMinutes) issues.push({ code: 'dailyLimit', severity: 'error', ...who, week: w, day: d });
          if (cell.overtime > limits.overtimeCap) issues.push({ code: 'overtimeCap', severity: 'error', ...who, week: w, day: d });
          const raw = source.get(employee.id);
          if (raw?.unavailableDays?.[d]) issues.push({ code: 'unavailable', severity: 'error', ...who, week: w, day: d });
        });
        if (rest < limits.restDays) issues.push({ code: 'restDays', severity: 'error', ...who, week: w, vars: { ...who.vars, rest, required: limits.restDays } });
        if (!alternating && regular > limits.weeklyMinutes) issues.push({ code: 'weeklyLimit', severity: 'error', ...who, week: w });
        const worked = week.filter((c) => c?.type === 'work').length;
        if (!alternating && worked < limits.workDays && worked < days.filter((d) => d.open).length) {
          issues.push({ code: 'fewerDays', severity: 'info', ...who, week: w, vars: { ...who.vars, worked, workDays: limits.workDays } });
        }
      });

      // 11 hours between shifts, including the turn of the cycle (it repeats).
      const cycleMinutes = weeks.length * 7 * MINUTES_PER_DAY;
      shifts.forEach((s, i) => {
        const next = shifts[i + 1] ?? (shifts.length > 1 ? { ...shifts[0], start: shifts[0].start + cycleMinutes } : null);
        if (next && next.start - s.end < limits.interShiftMinutes) {
          issues.push({ code: 'interShift', severity: 'error', ...who, week: s.week, day: s.day, vars: { ...who.vars, hours: ((next.start - s.end) / 60).toFixed(1).replace('.', ',') } });
        }
      });

      if (sundayOpen && !alternating) {
        const offSundays = weeks.map((week, w) => (week[SUNDAY]?.type !== 'work' ? w : null)).filter((w) => w !== null);
        const longest = this.longestCyclicGap(offSundays, weeks.length);
        if (longest > sundayWeeks) issues.push({ code: 'sunday', severity: 'error', ...who, vars: { ...who.vars, weeks: sundayWeeks } });
      }
    }

    for (const { role, coverage } of schedule.roles) {
      const members = schedule.employees.filter((e) => e.employee.roleId === role.id).length;
      if (hasDemand(role) && members === 0) {
        issues.push({ code: 'noEmployees', severity: 'warning', roleId: role.id, vars: { role: role.name } });
        continue;
      }
      coverage.forEach((week, w) => week.forEach((c, d) => {
        if (c?.uncoveredMinutes > 0) issues.push({ code: 'uncovered', severity: 'warning', roleId: role.id, week: w, day: d, vars: { role: role.name, minutes: c.uncoveredMinutes } });
      }));
    }
    return issues;
  }

  // Longest run of weeks until the next Sunday off, going around the cycle.
  longestCyclicGap(offWeeks, cycle) {
    if (!offWeeks.length) return Infinity;
    let longest = 0;
    offWeeks.forEach((w, i) => {
      const next = offWeeks[i + 1] ?? offWeeks[0] + cycle;
      longest = Math.max(longest, next - w);
    });
    return longest;
  }
}
