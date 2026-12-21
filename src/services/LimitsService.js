const SIX_HOURS = 360;
const ONE_HOUR = 60;

// Legal limits for one schedule: weekly and daily hours, rest days, breaks and overtime,
// combining the workweek in force, the regime (5x2, 12x36, revezamento) and the activity
// (e.g. teleatendimento has its own cap, farm work its own night hours).
export class LimitsService {
  constructor(laborRulesRepository, regimeRepository) {
    this.rules = laborRulesRepository;
    this.regimes = regimeRepository;
  }

  resolve({ regimeId = '5x2', activityLimits = null, activityNight = null, collectiveAgreement = false } = {}) {
    const workweek = this.rules.workweek();
    const overtime = this.rules.overtime();
    const breaks = this.rules.breaks();
    const minimumWage = this.rules.minimumWage();
    const weeklyRest = this.rules.weeklyRest();
    const sunday = this.rules.sundayRotation();
    const regime = this.regimes.get(regimeId) ?? this.regimes.get('5x2');
    const legalWeekly = workweek.weeklyHours * 60;
    const cappedWeekly = Math.min(legalWeekly, (activityLimits?.weeklyHours ?? Infinity) * 60);
    const restDays = workweek.restDaysPerWeek;
    const workDays = 7 - restDays;
    const dailyCap = Math.min(workweek.dailyMinutes, activityLimits?.dailyMinutes ?? Infinity, regime.dailyMinutes ?? Infinity);
    // What a person can actually work in the week: 6 h × 5 days is 30 h even if the cap is 36 h.
    // 12x36 is not bound by the daily cap; its weekly limit is checked on the average.
    const weeklyMinutes = regime.kind === 'alternating' ? cappedWeekly : Math.min(cappedWeekly, dailyCap * workDays);
    const night = { ...this.rules.nightWork(), ...(activityNight ?? {}) };
    return {
      regime,
      workweek,
      legalWeeklyMinutes: legalWeekly,
      weeklyMinutes,
      restDays,
      workDays,
      dailyMinutes: Math.min(dailyCap, Math.floor(weeklyMinutes / workDays)),
      // 8h24 a day rests on an STF injunction not yet confirmed: shown with a caveat.
      dailyProvisional: Boolean(workweek.provisional),
      divisor: workweek.divisor,
      overtimeCap: overtime.maxDailyMinutes,
      // Regular work plus overtime in one day never goes beyond this (10 h).
      dailyTotalCap: overtime.maxDailyTotalMinutes ?? Infinity,
      overtimePremium: overtime.premium,
      holidayPremium: overtime.holidayPremium ?? 1,
      // Monthly minimum wage: the salary used for people without one and for new hires.
      minimumWage: minimumWage.monthly,
      minimumWageYear: minimumWage.year,
      minimumWageProvisional: Boolean(minimumWage.provisional),
      // Default estimate of what frequent overtime costs beyond its pay (fatigue, sick days…).
      overtimeIndirectRate: this.rules.overtimeIndirectCost()?.defaultRate ?? 0,
      hiringCosts: this.rules.hiringCosts(),
      overtimeDsr: this.rules.overtimeDsr(),
      alternatingBreak: this.rules.alternatingBreak(),
      interShiftMinutes: breaks.interShiftMinutes,
      maxConsecutiveDays: weeklyRest.maxConsecutiveDays,
      womenSundayWeeks: sunday.womenWeeks ?? null,
      partTime: this.rules.partTime(),
      minors: this.rules.minors(),
      night,
      collectiveAgreement: Boolean(collectiveAgreement),
      fixedBreak: activityLimits?.breakMinutes ?? regime.breakMinutes ?? null,
      breakInsideShift: Boolean(regime.breakInsideShift),
      intraShift: breaks.intraShift,
      shiftMinutes: regime.shiftMinutes ?? null,
    };
  }

  // Break for a day of `work` minutes (CLT, art. 71). A regime or activity may fix a shorter
  // one, but past 6 hours of work (overtime included) the hour of art. 71 always applies: it
  // counts the work actually done.
  breakFor(limits, work) {
    if (work <= 0) return 0;
    const rule = [...limits.intraShift].sort((a, b) => b.overMinutes - a.overMinutes).find((r) => work > r.overMinutes);
    const legal = rule?.breakMinutes ?? 0;
    if (limits.fixedBreak === null) return legal;
    return work > SIX_HOURS ? Math.max(limits.fixedBreak, ONE_HOUR, legal) : limits.fixedBreak;
  }

  // Time between arriving and leaving: work plus the break. In revezamento the 15 minutes are
  // inside the 6 hours; only what a longer day adds to the break makes the shift longer.
  spanFor(limits, work) {
    const pause = this.breakFor(limits, work);
    if (!limits.breakInsideShift) return work + pause;
    return work + Math.max(0, pause - (limits.fixedBreak ?? 0));
  }

  // Daily work of one employee: their weekly contract spread over the work days, capped by law.
  employeeDailyMinutes(limits, weeklyHours) {
    const contract = Math.max(0, (weeklyHours || limits.weeklyMinutes / 60) * 60);
    return Math.min(limits.dailyMinutes, Math.floor(Math.min(contract, limits.weeklyMinutes) / limits.workDays));
  }

  // Overtime a person may do in a week: none for minors (CLT, art. 413) and part-time contracts
  // above 26 h; 6 h for part-time contracts up to 26 h (art. 58-A); otherwise only the daily cap.
  weeklyOvertimeBudget(limits, { weeklyHours, minor = false } = {}) {
    if (minor && limits.minors.noOvertime) return 0;
    const hours = weeklyHours || limits.weeklyMinutes / 60;
    // Part-time means shorter than the full week of the regime: 6 hours × 5 days in revezamento
    // or teleatendimento is full time there.
    if (hours > limits.partTime.upToHours || hours * 60 >= limits.weeklyMinutes) return Infinity;
    if (hours > limits.partTime.overtimeAllowedUpToHours) return 0;
    return limits.partTime.maxWeeklyOvertimeMinutes;
  }

  // Monthly hours divisor of one contract: weekly hours × 5 (Súmula 431 TST; 180 for 6-hour
  // shifts, OJ 396), never above the legal one. A shorter contract has a smaller divisor, so
  // its hour is worth the same as a full-time one at the same pay rate.
  divisorFor(limits, weeklyHours) {
    const contract = Math.min(weeklyHours || limits.weeklyMinutes / 60, limits.weeklyMinutes / 60);
    return Math.min(limits.divisor, Math.max(1, contract * 5));
  }

  // The least an hour may be paid: the minimum wage over the legal divisor.
  minimumHourly(limits) {
    return limits.minimumWage / limits.divisor;
  }

  // Longest work that fits in a window of `length` minutes once the break is counted.
  workThatFits(limits, work, length) {
    if (this.spanFor(limits, work) <= length) return work;
    // The break only takes a few values, so try the work left after each of them.
    const breaks = [0, limits.fixedBreak ?? 0, ONE_HOUR, ...limits.intraShift.map((r) => r.breakMinutes)];
    const fits = breaks
      .map((b) => Math.max(0, Math.min(work, length - (limits.breakInsideShift ? Math.max(0, b - (limits.fixedBreak ?? 0)) : b))))
      .filter((w) => this.spanFor(limits, w) <= length);
    return Math.max(0, ...fits);
  }
}
