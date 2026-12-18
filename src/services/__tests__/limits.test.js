import { describe, expect, it } from 'vitest';
import { servicesOn } from './helpers.js';

describe('legal limits by date', () => {
  it('uses 44 hours and one rest day before the amendment', () => {
    const limits = servicesOn('2026-12-15').limits.resolve();
    expect(limits.weeklyMinutes).toBe(44 * 60);
    expect(limits.restDays).toBe(1);
    expect(limits.workDays).toBe(6);
  });

  it('uses 42 hours in five days of 8h24 from 16/12/2026', () => {
    const limits = servicesOn('2026-12-16').limits.resolve();
    expect(limits.weeklyMinutes).toBe(42 * 60);
    expect(limits.restDays).toBe(2);
    expect(limits.dailyMinutes).toBe(504);
    expect(limits.divisor).toBe(210);
  });

  it('uses 40 hours in five days of 8 hours from 16/12/2027', () => {
    const limits = servicesOn('2027-12-16').limits.resolve();
    expect(limits.weeklyMinutes).toBe(40 * 60);
    expect(limits.dailyMinutes).toBe(480);
    expect(limits.divisor).toBe(200);
  });

  it('caps teleatendimento at 6 hours a day', () => {
    const services = servicesOn();
    const context = services.sectors.resolve('servicos', 'call-center');
    const limits = services.limits.resolve({ regimeId: '5x2', activityLimits: context.limits });
    expect(limits.dailyMinutes).toBe(360);
    expect(limits.weeklyMinutes).toBe(30 * 60);
  });

  it('gives revezamento 6-hour turns with the break inside', () => {
    const services = servicesOn();
    const limits = services.limits.resolve({ regimeId: 'revezamento' });
    expect(limits.dailyMinutes).toBe(360);
    expect(services.limits.spanFor(limits, 360)).toBe(360);
  });

  it('applies the CLT breaks', () => {
    const services = servicesOn();
    const limits = services.limits.resolve();
    expect(services.limits.breakFor(limits, 504)).toBe(60);
    expect(services.limits.breakFor(limits, 300)).toBe(15);
    expect(services.limits.breakFor(limits, 240)).toBe(0);
  });

  it('fits a shorter day in a short window', () => {
    const services = servicesOn();
    const limits = services.limits.resolve();
    // 09:00–18:00 (9 h) fits 8 h of work plus 1 h of break.
    expect(services.limits.workThatFits(limits, 504, 540)).toBe(480);
    // 6 hours fit 5h45 of work plus a 15-minute break.
    expect(services.limits.workThatFits(limits, 504, 360)).toBe(345);
  });

  it('knows the next stage', () => {
    expect(servicesOn('2026-12-17').repositories.laborRules.upcomingWorkweek().validFrom).toBe('2027-12-16');
    expect(servicesOn('2027-12-20').repositories.laborRules.upcomingWorkweek()).toBeNull();
  });
});
