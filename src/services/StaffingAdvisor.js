const MAX_EXTRA_PEOPLE = 60;

// Answers "how many people does each role need so that nobody does overtime?" by rebuilding
// the role with extra full-time people with no restrictions, starting from a lower bound.
export class StaffingAdvisor {
  constructor(scheduleBuilder) {
    this.builder = scheduleBuilder;
  }

  advise({ days, roles, employees, limits, sundayWeeks, weeks }) {
    return roles.map((role) => {
      const members = employees.filter((e) => e.roleId === role.id);
      const build = (people) => this.builder.buildRole({ days, role, employees: people, limits, sundayWeeks, weeks });
      const shortfall = (people) => {
        const result = build(people);
        return result.coverage.flat().reduce((s, c) => s + (c?.gapMinutes ?? 0), 0);
      };
      const virtual = (n) => Array.from({ length: n }, (_, i) => ({
        id: `virtual-${role.id}-${i}`,
        name: `Nova contratação ${i + 1}`,
        roleId: role.id,
        weeklyHours: limits.weeklyMinutes / 60,
        shiftPreference: 'any',
        unavailableDays: Array(7).fill(false),
        fixedRestDay: -1,
      }));

      const lowerBound = this.lowerBound({ days, role, limits });
      const currentGap = role.minStaff > 0 ? shortfall(members) : 0;
      let hires = 0;
      if (currentGap > 0) {
        hires = Math.max(1, lowerBound - members.length);
        while (hires < MAX_EXTRA_PEOPLE && shortfall([...members, ...virtual(hires)]) > 0) hires += 1;
      }
      let minimumTeam = 0;
      if (role.minStaff > 0) {
        minimumTeam = Math.max(1, lowerBound);
        while (minimumTeam < MAX_EXTRA_PEOPLE && shortfall(virtual(minimumTeam)) > 0) minimumTeam += 1;
      }
      return {
        roleId: role.id,
        name: role.name,
        current: members.length,
        hires,
        reachable: hires < MAX_EXTRA_PEOPLE,
        minimumTeam,
        spare: currentGap === 0 ? Math.max(0, members.length - minimumTeam) : 0,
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
