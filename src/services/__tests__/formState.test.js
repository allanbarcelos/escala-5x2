import { describe, expect, it } from 'vitest';
import { formFor, servicesOn } from './helpers.js';

const services = servicesOn();

describe('stored and imported forms', () => {
  it('fixes broken data instead of failing', () => {
    const restored = services.formState.restore({
      sectorId: 'nope',
      activityId: 'nope',
      days: [{ open: 1, from: '25:00', to: '18:00' }],
      roles: [{ id: 'r1', name: 'Caixa', minStaff: '3' }],
      employees: [{ id: 'e1', name: 'Ana', roleId: 'gone', weeklyHours: 99, salary: -5, shiftPreference: 'x', fixedRestDay: 9 }],
    });
    expect(restored.sectorId).toBe('');
    expect(restored.days[0]).toEqual({ open: true, from: '08:00', to: '18:00' });
    expect(restored.days).toHaveLength(7);
    expect(restored.roles[0].minStaff).toBe(3);
    expect(restored.employees[0]).toMatchObject({ roleId: 'r1', weeklyHours: 44, salary: 0, shiftPreference: 'any', fixedRestDay: 6 });
  });

  it('keeps employees when the activity changes, moving them to a matching role', () => {
    const data = formFor(services, 'comercio', 'farmacia', [1, 1]);
    const moved = services.formDefaults.applyActivity(data, 'comercio', 'supermercado');
    expect(moved.employees).toHaveLength(2);
    expect(moved.employees.every((e) => moved.roles.some((r) => r.id === e.roleId))).toBe(true);
  });
});
