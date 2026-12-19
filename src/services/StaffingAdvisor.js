const MAX_EXTRA_PEOPLE = 60;
// Below this many minutes a month, a gap or overtime is rounding, not a real need.
const NEGLIGIBLE_MINUTES = 1;

// Answers, per role, three questions by rebuilding the role with extra full-time people with
// no restrictions:
// - how many hires are unavoidable to keep the opening hours covered (overtime cannot do it);
// - how many hires remove all overtime;
// - between those two, which team costs least each month: new salaries plus the overtime left
//   and its indirect cost.
export class StaffingAdvisor {
  constructor(scheduleBuilder, overtimeService) {
    this.builder = scheduleBuilder;
    this.overtime = overtimeService;
  }

  // indirectRate: what overtime costs beyond its pay (fatigue, sick days, accidents), as a
  // fraction of that pay. It weighs only in the comparison, not in the overtime shown elsewhere.
  advise({ days, roles, employees, limits, sundayWeeks, weeks, indirectRate = 0 }) {
    return roles.map((role) => {
      const members = employees.filter((e) => e.roleId === role.id);
      // New hires earn what the role already earns on average, or the minimum wage.
      const salaries = members.map((e) => Number(e.salary) || 0).filter((s) => s > 0);
      const hireSalary = salaries.length ? salaries.reduce((s, v) => s + v, 0) / salaries.length : limits.minimumWage;
      const hireSalarySource = salaries.length ? 'role' : 'minimumWage';
      const virtual = (n) => Array.from({ length: n }, (_, i) => ({
        id: `virtual-${role.id}-${i}`,
        name: `Nova contratação ${i + 1}`,
        roleId: role.id,
        weeklyHours: limits.weeklyMinutes / 60,
        salary: hireSalary,
        shiftPreference: 'any',
        unavailableDays: Array(7).fill(false),
        fixedRestDay: -1,
      }));
      const build = (people) => this.builder.buildRole({ days, role, employees: people, limits, sundayWeeks, weeks });
      const shortfall = (people) => build(people).coverage.flat().reduce((s, c) => s + (c?.gapMinutes ?? 0), 0);

      // Monthly figures of the role with `extra` hires, built once per size.
      const evaluated = new Map();
      const evaluate = (extra) => {
        if (!evaluated.has(extra)) {
          const result = build([...members, ...virtual(extra)]);
          const summary = this.overtime.summarize({ schedule: { employees: result.employees, roles: [result] }, limits });
          const salaryCost = extra * hireSalary;
          const indirectCost = summary.monthlyOvertimeCost * indirectRate;
          evaluated.set(extra, {
            hires: extra,
            gapMinutes: result.coverage.flat().reduce((s, c) => s + (c?.gapMinutes ?? 0), 0),
            uncoveredMinutes: summary.monthlyUncoveredMinutes,
            overtimeMinutes: summary.monthlyOvertimeMinutes,
            overtimeCost: summary.monthlyOvertimeCost,
            indirectCost,
            salaryCost,
            total: salaryCost + summary.monthlyOvertimeCost + indirectCost,
          });
        }
        return evaluated.get(extra);
      };

      const lowerBound = this.lowerBound({ days, role, limits });
      const needsStaff = role.minStaff > 0;
      const current = needsStaff ? evaluate(0) : null;

      // Hires that remove every gap, so no overtime is needed.
      let hires = 0;
      if (current && current.gapMinutes > 0) {
        hires = Math.max(1, lowerBound - members.length);
        while (hires < MAX_EXTRA_PEOPLE && evaluate(hires).gapMinutes > 0) hires += 1;
      }
      const reachable = hires < MAX_EXTRA_PEOPLE;

      // Hires without which part of the opening hours stays uncovered even with overtime.
      let requiredHires = 0;
      while (current && requiredHires < hires && evaluate(requiredHires).uncoveredMinutes >= NEGLIGIBLE_MINUTES) requiredHires += 1;

      // Every team size between the unavoidable and the overtime-free one, cheapest first.
      const options = [];
      if (current && reachable && (hires > 0 || current.overtimeMinutes >= NEGLIGIBLE_MINUTES)) {
        for (let extra = requiredHires; extra <= hires; extra += 1) options.push(evaluate(extra));
      }
      const best = options.reduce((a, b) => (b.total < a.total - 0.005 ? b : a), options[0] ?? null);

      let minimumTeam = 0;
      if (needsStaff) {
        minimumTeam = Math.max(1, lowerBound);
        while (minimumTeam < MAX_EXTRA_PEOPLE && shortfall(virtual(minimumTeam)) > 0) minimumTeam += 1;
      }
      return {
        roleId: role.id,
        name: role.name,
        current: members.length,
        hires,
        requiredHires,
        reachable,
        minimumTeam,
        spare: current && current.gapMinutes === 0 ? Math.max(0, members.length - minimumTeam) : 0,
        hireSalary,
        hireSalarySource,
        options,
        best,
        decision: decide({ hires, requiredHires, best, reachable }),
      };
    });
  }

  // Person-shifts needed in a week divided by the shifts one person works: nobody can do with less.
  lowerBound({ days, role, limits }) {
    const windows = this.builder.windows(days);
    if (limits.regime.kind === 'alternating') {
      const longest = Math.max(0, ...windows.filter(Boolean).map((w) => w.length));
      return role.minStaff * Math.ceil(longest / limits.shiftMinutes) * 2;
    }
    const span = this.builder.limitsService.spanFor(limits, limits.dailyMinutes);
    const weekly = windows.reduce((s, w) => s + (w ? this.builder.placement.required(w.length, Math.min(span, w.length), role.minStaff) : 0), 0);
    return Math.ceil(weekly / limits.workDays);
  }
}

// What pays off for the role:
// - none: the team covers everything without overtime;
// - unreachable: the team would have to grow beyond what the advisor tries;
// - overtime: keeping (at most the unavoidable hires and) the overtime is cheapest;
// - hire: hiring until there is no overtime is cheapest;
// - mixed: some hires and a little overtime is cheapest.
function decide({ hires, requiredHires, best, reachable }) {
  if (!reachable) return 'unreachable';
  if (!best) return 'none';
  if (best.hires === hires && best.overtimeMinutes < NEGLIGIBLE_MINUTES) return 'hire';
  if (best.hires === requiredHires) return 'overtime';
  return 'mixed';
}
