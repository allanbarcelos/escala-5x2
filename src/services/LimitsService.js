// Legal limits for one schedule: weekly and daily hours, rest days, breaks and overtime,
// combining the workweek in force, the regime (5x2, 12x36, revezamento) and the activity
// (e.g. teleatendimento has its own cap).
export class LimitsService {
  constructor(laborRulesRepository, regimeRepository) {
    this.rules = laborRulesRepository;
    this.regimes = regimeRepository;
  }

  resolve({ regimeId = '5x2', activityLimits = null } = {}) {
    const workweek = this.rules.workweek();
    const overtime = this.rules.overtime();
    const breaks = this.rules.breaks();
    const minimumWage = this.rules.minimumWage();
    const regime = this.regimes.get(regimeId) ?? this.regimes.get('5x2');
    const legalWeekly = workweek.weeklyHours * 60;
    const cappedWeekly = Math.min(legalWeekly, (activityLimits?.weeklyHours ?? Infinity) * 60);
    const restDays = workweek.restDaysPerWeek;
    const workDays = 7 - restDays;
    const dailyCap = Math.min(workweek.dailyMinutes, activityLimits?.dailyMinutes ?? Infinity, regime.dailyMinutes ?? Infinity);
    // What a person can actually work in the week: 6 h × 5 days is 30 h even if the cap is 36 h.
    // 12x36 is not bound by the daily cap; its weekly limit is checked on the average.
    const weeklyMinutes = regime.kind === 'alternating' ? cappedWeekly : Math.min(cappedWeekly, dailyCap * workDays);
    return {
      regime,
      workweek,
      legalWeeklyMinutes: legalWeekly,
      weeklyMinutes,
      restDays,
      workDays,
      dailyMinutes: Math.min(dailyCap, Math.floor(weeklyMinutes / workDays)),
      divisor: workweek.divisor,
      overtimeCap: overtime.maxDailyMinutes,
      overtimePremium: overtime.premium,
      // Monthly minimum wage: the salary used for people without one and for new hires.
      minimumWage: minimumWage.monthly,
      minimumWageYear: minimumWage.year,
      // Default estimate of what frequent overtime costs beyond its pay (fatigue, sick days…).
      overtimeIndirectRate: this.rules.overtimeIndirectCost()?.defaultRate ?? 0,
      interShiftMinutes: breaks.interShiftMinutes,
      fixedBreak: activityLimits?.breakMinutes ?? regime.breakMinutes ?? null,
      breakInsideShift: Boolean(regime.breakInsideShift),
      intraShift: breaks.intraShift,
      shiftMinutes: regime.shiftMinutes ?? null,
    };
  }

  // Break for a day of `work` minutes (CLT, art. 71), unless the regime or activity fixes one.
  breakFor(limits, work) {
    if (work <= 0) return 0;
    if (limits.fixedBreak !== null) return limits.fixedBreak;
    const rule = [...limits.intraShift].sort((a, b) => b.overMinutes - a.overMinutes).find((r) => work > r.overMinutes);
    return rule?.breakMinutes ?? 0;
  }

  // Time between arriving and leaving: work plus the break, unless the break is inside the work.
  spanFor(limits, work) {
    return limits.breakInsideShift ? work : work + this.breakFor(limits, work);
  }

  // Daily work of one employee: their weekly contract spread over the work days, capped by law.
  employeeDailyMinutes(limits, weeklyHours) {
    const contract = Math.max(0, (weeklyHours || limits.weeklyMinutes / 60) * 60);
    return Math.min(limits.dailyMinutes, Math.floor(Math.min(contract, limits.weeklyMinutes) / limits.workDays));
  }

  // Longest work that fits in a window of `length` minutes once the break is counted.
  workThatFits(limits, work, length) {
    if (this.spanFor(limits, work) <= length) return work;
    // The break only takes a few values, so try the work left after each of them.
    const breaks = [0, limits.fixedBreak ?? 0, ...limits.intraShift.map((r) => r.breakMinutes)];
    const fits = breaks
      .map((b) => Math.max(0, Math.min(work, length - (limits.breakInsideShift ? 0 : b))))
      .filter((w) => this.spanFor(limits, w) <= length);
    return Math.max(0, ...fits);
  }
}
