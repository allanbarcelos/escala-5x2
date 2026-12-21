import { hasDemand } from '../lib/demand.js';

const MAX_EXTRA_PEOPLE = 60;
// Hiring stops when this many more people in a row do not reduce the gap: the rest of it cannot
// be covered by more people (a rule or an availability blocks it).
const NO_PROGRESS_LIMIT = 6;
// Below this many minutes a month, a gap or overtime is rounding, not a real need.
const NEGLIGIBLE_MINUTES = 1;
const MONTHS_TO_SPREAD_ADMISSION = 12;

// Answers, per role, three questions by rebuilding the role with extra full-time people with
// no restrictions:
// - how many hires are unavoidable to keep the opening hours covered (overtime cannot do it);
// - how many hires remove all overtime that hiring can remove (shift extensions and, in 12x36,
//   the weekly average above the limit); the reduced night hour is not removable;
// - between those two, which team costs least each month for the business: new salaries,
//   benefits and the admission spread over a year, overtime with its reflex on the paid rest,
//   night premium, holidays, employer charges on all pay, and the indirect cost of overtime.
export class StaffingAdvisor {
  constructor(scheduleBuilder, overtimeService) {
    this.builder = scheduleBuilder;
    this.overtime = overtimeService;
  }

  // costs: { chargesRate, benefitsPerHire, admissionCost }; summaryContext: { startDate,
  // holidays, holidayMode } for the overtime summary.
  advise({ days, roles, employees, limits, sundayWeeks, weeks, indirectRate = 0, costs = {}, summaryContext = {} }) {
    const chargesRate = costs.chargesRate ?? 0;
    const benefits = costs.benefitsPerHire ?? 0;
    const admission = costs.admissionCost ?? 0;
    const fullWeekly = limits.weeklyMinutes / 60;
    const anyOpen = days.some((d) => d.open);
    const alternating = limits.regime.kind === 'alternating';
    return roles.map((role) => {
      const members = employees.filter((e) => e.roleId === role.id && !e.absent);
      // New hires earn what the role already pays per hour, on a full-time contract, never less
      // than the minimum wage.
      const salaries = members
        .filter((e) => Number(e.salary) > 0)
        .map((e) => (Number(e.salary) * fullWeekly) / Math.min(fullWeekly, e.weeklyHours || fullWeekly));
      const average = salaries.length ? salaries.reduce((s, v) => s + v, 0) / salaries.length : 0;
      const hireSalary = Math.max(limits.minimumWage, average);
      const hireSalarySource = average >= limits.minimumWage ? 'role' : 'minimumWage';
      const perHire = hireSalary * (1 + chargesRate) + benefits + admission / MONTHS_TO_SPREAD_ADMISSION;
      const virtual = (n) => Array.from({ length: n }, (_, i) => ({
        id: `virtual-${role.id}-${i}`,
        name: `Nova contratação ${i + 1}`,
        roleId: role.id,
        weeklyHours: fullWeekly,
        salary: hireSalary,
        shiftPreference: 'any',
        unavailableDays: Array(7).fill(false),
        fixedRestDay: -1,
      }));
      // 12x36 finds its own cycle: more people change how long the rotation takes to repeat.
      const build = (people) => this.builder.buildRole({ days, role, employees: people, limits, sundayWeeks, weeks: alternating ? undefined : weeks });
      const summarize = (built, context = summaryContext) => this.overtime.summarize({
        schedule: { weeks: built.coverage.length, employees: built.employees, roles: [built] },
        limits,
        ...context,
      });

      // Monthly figures of the role with `extra` hires, built once per size.
      const evaluated = new Map();
      const evaluate = (extra) => {
        if (!evaluated.has(extra)) {
          const built = build([...members, ...virtual(extra)]);
          const summary = summarize(built);
          const removableExcess = limits.collectiveAgreement ? 0 : summary.roles[0].monthlyExcessMinutes;
          const salaryCost = extra * hireSalary;
          const indirectCost = summary.monthlyOvertimeCost * indirectRate;
          const payCost = summary.monthlyExtraCost;
          evaluated.set(extra, {
            hires: extra,
            gapMinutes: built.coverage.flat().reduce((s, c) => s + (c?.gapMinutes ?? 0), 0),
            uncoveredMinutes: summary.monthlyUncoveredMinutes,
            overtimeMinutes: summary.monthlyOvertimeMinutes,
            avoidableMinutes: summary.monthlyAvoidableOvertimeMinutes + removableExcess,
            structuralMinutes: Math.max(0, summary.monthlyStructuralOvertimeMinutes - removableExcess),
            overtimeCost: summary.monthlyOvertimeCost,
            payCost,
            indirectCost,
            salaryCost,
            chargesCost: (salaryCost + payCost) * chargesRate,
            benefitsCost: extra * (benefits + admission / MONTHS_TO_SPREAD_ADMISSION),
            total: extra * perHire + payCost * (1 + chargesRate) + indirectCost,
          });
        }
        return evaluated.get(extra);
      };
      const needsMore = (e) => e.gapMinutes > 0 || e.avoidableMinutes >= NEGLIGIBLE_MINUTES;

      const lowerBound = this.lowerBound({ days, role, limits });
      const needsStaff = hasDemand(role) && anyOpen;
      const current = needsStaff ? evaluate(0) : null;

      // Hires that remove every gap and all removable overtime; stops when more people stop
      // helping.
      let hires = 0;
      let reachable = true;
      if (current && needsMore(current)) {
        hires = current.gapMinutes > 0 ? Math.max(1, lowerBound - members.length) : 1;
        let best = Infinity;
        let stale = 0;
        while (needsMore(evaluate(hires))) {
          const left = evaluate(hires).gapMinutes + evaluate(hires).avoidableMinutes;
          if (left < best - NEGLIGIBLE_MINUTES) {
            best = left;
            stale = 0;
          } else {
            stale += 1;
          }
          if (stale >= NO_PROGRESS_LIMIT || hires + 1 >= MAX_EXTRA_PEOPLE) {
            reachable = false;
            break;
          }
          hires += 1;
        }
      }

      // Hires without which part of the opening hours stays uncovered even with overtime. More
      // people never uncover more, so a binary search finds the fewest.
      let requiredHires = 0;
      if (reachable && current && current.uncoveredMinutes >= NEGLIGIBLE_MINUTES) {
        let [low, high] = [1, hires];
        while (low < high) {
          const middle = Math.floor((low + high) / 2);
          if (evaluate(middle).uncoveredMinutes >= NEGLIGIBLE_MINUTES) low = middle + 1;
          else high = middle;
        }
        requiredHires = low;
      }

      // Every team size between the unavoidable and the overtime-free one.
      const options = [];
      if (current && reachable && hires > 0) {
        for (let extra = requiredHires; extra <= hires; extra += 1) options.push(evaluate(extra));
      }
      const best = options.reduce((a, b) => (b.total < a.total - 0.005 ? b : a), options[0] ?? null);

      // Smallest team, all new, with no gap and no removable overtime.
      let minimumTeam = 0;
      if (needsStaff) {
        minimumTeam = Math.max(1, lowerBound);
        while (minimumTeam < MAX_EXTRA_PEOPLE) {
          // Without anyone today the team is all new: the evaluations above already built it.
          if (!members.length) {
            const e = evaluate(minimumTeam);
            // In 12x36 the removable overtime is the weekly excess, which more people remove.
            if (e.gapMinutes <= 0 && (alternating ? e.avoidableMinutes : 0) < NEGLIGIBLE_MINUTES) break;
            minimumTeam += 1;
            continue;
          }
          const built = build(virtual(minimumTeam));
          const gap = built.coverage.flat().reduce((s, c) => s + (c?.gapMinutes ?? 0), 0);
          const excess = alternating && !limits.collectiveAgreement ? summarize(built, {}).roles[0].monthlyExcessMinutes : 0;
          if (gap <= 0 && excess < NEGLIGIBLE_MINUTES) break;
          minimumTeam += 1;
        }
      }
      return {
        roleId: role.id,
        name: role.name,
        current: members.length,
        hires,
        requiredHires,
        reachable,
        minimumTeam,
        spare: current && !needsMore(current) ? Math.max(0, members.length - minimumTeam) : 0,
        hireSalary,
        hireSalarySource,
        perHire,
        structuralMinutes: current?.structuralMinutes ?? 0,
        options,
        best,
        decision: decide({ hires, requiredHires, best, reachable }),
      };
    });
  }

  // Person-shifts needed in a week divided by the shifts one person works: nobody can do with less.
  lowerBound({ days, role, limits }) {
    if (limits.regime.kind === 'alternating') {
      const rotation = this.builder.alternatingPlan({ days, role, people: [], limits });
      return rotation.lines.reduce((s, line) => s + line.minimum, 0);
    }
    const windows = this.builder.windows(days);
    const { teamNeed } = this.builder.layout({ windows, role, limits });
    const weekly = teamNeed.flat().reduce((s, n) => s + n, 0);
    return Math.ceil(weekly / limits.workDays);
  }
}

// What pays off for the role:
// - none: the team covers everything without removable overtime;
// - unreachable: more people do not close the gap (a rule or an availability blocks it);
// - overtime: keeping (at most the unavoidable hires and) the overtime is cheapest;
// - hire: hiring until there is no removable overtime is cheapest;
// - mixed: some hires and a little overtime is cheapest.
function decide({ hires, requiredHires, best, reachable }) {
  if (!reachable) return 'unreachable';
  if (!best) return 'none';
  if (best.hires === hires && best.avoidableMinutes < NEGLIGIBLE_MINUTES) return 'hire';
  if (best.hires === requiredHires) return 'overtime';
  return 'mixed';
}
