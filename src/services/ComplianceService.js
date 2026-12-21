import { hasDemand } from '../lib/demand.js';
import { requiredRest } from './RestDayPlanner.js';

const SUNDAY = 6;
const MINUTES_PER_DAY = 1440;
// 12x36: twelve hours of work, then thirty-six of rest.
const ALTERNATING_REST = 36 * 60;

// Checks a finished schedule against the law, independently of how it was built (manual edits
// included): rest days, daily and weekly limits, overtime cap and the 10-hour day, breaks,
// 11 hours between shifts and the weekly rest of 24 + 11 hours, days in a row, Sunday rotation
// (every other week for women), minors, part-time overtime, 12x36 rest and coverage.
// Returns issues { code, severity: 'error' | 'warning' | 'info', employeeId?, roleId?, week?, day?, vars }.
export class ComplianceService {
  constructor(limitsService = null) {
    this.limitsService = limitsService;
  }

  check({ schedule, limits, sundayWeeks, days, employees }) {
    const issues = [];
    const sundayOpen = Boolean(days[SUNDAY]?.open);
    const alternating = limits.regime.kind === 'alternating';
    const source = new Map(employees.map((e) => [e.id, e]));
    const hours = (minutes) => (minutes / 60).toFixed(1).replace('.', ',');

    for (const { employee, weeks, absent } of schedule.employees) {
      if (absent) continue;
      const raw = source.get(employee.id) ?? employee;
      const who = { employeeId: employee.id, vars: { name: employee.name || 'Sem nome' } };
      const contract = raw.weeklyHours;
      if (contract && contract * 60 > limits.weeklyMinutes) {
        issues.push({ code: 'contractAboveLimit', severity: 'warning', ...who, vars: { ...who.vars, hours: contract, limit: limits.weeklyMinutes / 60 } });
      }
      if (alternating && raw.fixedRestDay >= 0) issues.push({ code: 'fixedRestIgnored', severity: 'info', ...who });
      const budget = this.limitsService?.weeklyOvertimeBudget(limits, raw) ?? Infinity;

      const shifts = [];
      let restTotal = 0;
      const restByWeek = [];
      weeks.forEach((week, w) => {
        let rest = 0;
        let regular = 0;
        let overtime = 0;
        week.forEach((cell, d) => {
          if (cell?.type !== 'work') {
            rest += 1;
            return;
          }
          regular += cell.work - cell.overtime;
          const legalOvertime = cell.overtime + (cell.nightBonus ?? 0);
          overtime += legalOvertime;
          const at = { ...who, week: w, day: d };
          shifts.push({ week: w, day: d, index: w * 7 + d, start: (w * 7 + d) * MINUTES_PER_DAY + cell.start, end: (w * 7 + d) * MINUTES_PER_DAY + cell.end });
          if (!alternating) {
            if (cell.work - cell.overtime > limits.dailyMinutes) issues.push({ code: 'dailyLimit', severity: 'error', ...at });
            if (legalOvertime > limits.overtimeCap) issues.push({ code: 'overtimeCap', severity: 'error', ...at, vars: { ...who.vars, hours: hours(legalOvertime) } });
            if (cell.work > limits.dailyTotalCap) issues.push({ code: 'dailyTotal', severity: 'error', ...at, vars: { ...who.vars, hours: hours(cell.work), limit: hours(limits.dailyTotalCap) } });
            const needed = this.limitsService?.breakFor(limits, cell.work) ?? 0;
            if ((cell.breakMinutes ?? 0) < needed) issues.push({ code: 'breakShort', severity: 'error', ...at, vars: { ...who.vars, minutes: cell.breakMinutes ?? 0, required: needed, hours: hours(cell.work) } });
          }
          if (raw.minor && limits.minors.noNightWork && cell.night > 0) issues.push({ code: 'minorNight', severity: 'error', ...at });
          if (raw.unavailableDays?.[d]) issues.push({ code: 'unavailable', severity: 'error', ...at });
        });
        restTotal += rest;
        restByWeek.push(rest);
        if (!alternating && regular > limits.weeklyMinutes) issues.push({ code: 'weeklyLimit', severity: 'error', ...who, week: w });
        if (!alternating && overtime > 0) {
          if (raw.minor && limits.minors.noOvertime) issues.push({ code: 'minorOvertime', severity: 'error', ...who, week: w });
          else if (overtime > budget) issues.push({ code: 'partTimeOvertime', severity: 'error', ...who, week: w, vars: { ...who.vars, hours: hours(overtime), limit: hours(budget), contract } });
        }
        const worked = week.filter((c) => c?.type === 'work').length;
        if (!alternating && worked < limits.workDays && worked < days.filter((d) => d.open).length) {
          issues.push({ code: 'fewerDays', severity: 'info', ...who, week: w, vars: { ...who.vars, worked, workDays: limits.workDays } });
        }
      });
      // With a collective agreement, rest days may be compensated within the cycle (an
      // average of the weekly rest days, never more than six days in a row).
      const restOk = limits.collectiveAgreement ? restTotal >= limits.restDays * weeks.length : true;
      restByWeek.forEach((rest, w) => {
        if (rest < limits.restDays && (!limits.collectiveAgreement || !restOk)) {
          issues.push({ code: 'restDays', severity: 'error', ...who, week: w, vars: { ...who.vars, rest, required: limits.restDays } });
        }
      });

      this.checkRest({ issues, who, shifts, weeks: weeks.length, limits, alternating, hours });
      if (!alternating) this.checkRun({ issues, who, weeks, limits });

      if (sundayOpen && !alternating) {
        const every = raw.sex === 'F' && limits.womenSundayWeeks ? Math.min(sundayWeeks, limits.womenSundayWeeks) : sundayWeeks;
        const offSundays = weeks.map((week, w) => (week[SUNDAY]?.type !== 'work' ? w : null)).filter((w) => w !== null);
        const longest = this.longestCyclicGap(offSundays, weeks.length);
        if (longest > every) issues.push({ code: 'sunday', severity: 'error', ...who, vars: { ...who.vars, weeks: every } });
      }
    }

    for (const { role, coverage, overlapping } of schedule.roles) {
      const members = schedule.employees.filter((e) => e.employee.roleId === role.id && !e.absent).length;
      const open = days.some((d) => d.open);
      if (hasDemand(role) && open && members === 0) {
        issues.push({ code: 'noEmployees', severity: 'warning', roleId: role.id, vars: { role: role.name } });
        continue;
      }
      if (overlapping) issues.push({ code: 'shortPost', severity: 'info', roleId: role.id, vars: { role: role.name } });
      coverage.forEach((week, w) => week.forEach((c, d) => {
        if (c?.uncoveredMinutes > 0) issues.push({ code: 'uncovered', severity: 'warning', roleId: role.id, week: w, day: d, vars: { role: role.name, minutes: c.uncoveredMinutes } });
      }));
    }
    return issues;
  }

  // Rest between consecutive shifts, going around the cycle: 11 hours, plus 24 hours for each
  // rest day in between (weekly rest of 24 + 11 hours, Súmula 110 TST); in 12x36, 36 hours.
  checkRest({ issues, who, shifts, weeks, limits, alternating, hours }) {
    const cycleMinutes = weeks * 7 * MINUTES_PER_DAY;
    shifts.forEach((s, i) => {
      const next = shifts[i + 1] ?? (shifts.length > 1 ? { ...shifts[0], start: shifts[0].start + cycleMinutes, index: shifts[0].index + weeks * 7 } : null);
      if (!next) return;
      const gap = next.start - s.end;
      const at = { ...who, week: s.week, day: s.day, vars: { ...who.vars, hours: hours(gap) } };
      if (alternating) {
        if (gap < ALTERNATING_REST) issues.push({ code: 'alternatingRest', severity: 'error', ...at });
        return;
      }
      // Days are counted by the opening day each shift belongs to (a night shift that starts
      // after midnight still belongs to the day before).
      const daysBetween = (next.index ?? 0) - s.index;
      if (gap < limits.interShiftMinutes) {
        issues.push({ code: 'interShift', severity: 'error', ...at });
      } else if (daysBetween >= 2) {
        const required = requiredRest(daysBetween, limits.interShiftMinutes, limits.restDays);
        if (gap < required) issues.push({ code: 'weeklyRest', severity: 'error', ...at, vars: { ...at.vars, required: hours(required) } });
      }
    });
  }

  // Longest run of work days, going around the cycle (rest after the 7th day is paid double:
  // OJ 410 SDI-1 TST).
  checkRun({ issues, who, weeks, limits }) {
    const flat = weeks.flat().map((c) => c?.type === 'work');
    if (!flat.some((x) => !x)) {
      if (flat.length) issues.push({ code: 'consecutiveDays', severity: 'error', ...who, vars: { ...who.vars, days: flat.length, limit: limits.maxConsecutiveDays } });
      return;
    }
    const start = flat.indexOf(false);
    let run = 0;
    let reported = false;
    for (let k = 1; k <= flat.length; k += 1) {
      const i = (start + k) % flat.length;
      if (flat[i]) {
        run += 1;
        if (run > limits.maxConsecutiveDays && !reported) {
          issues.push({ code: 'consecutiveDays', severity: 'error', ...who, week: Math.floor(i / 7), day: i % 7, vars: { ...who.vars, days: run, limit: limits.maxConsecutiveDays } });
          reported = true;
        }
      } else {
        run = 0;
        reported = false;
      }
    }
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
