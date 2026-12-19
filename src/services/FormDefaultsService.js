import { newId } from '../lib/id.js';

const DEFAULT_DAYS = [0, 1, 2, 3, 4, 5, 6].map((d) => ({ open: d < 5, from: '08:00', to: '18:00' }));

// Initial form and what changes when the business owner picks an activity.
export class FormDefaultsService {
  constructor(sectorService, limitsService) {
    this.sectorService = sectorService;
    this.limitsService = limitsService;
  }

  defaults() {
    return {
      sectorId: '',
      activityId: '',
      regime: '5x2',
      days: DEFAULT_DAYS.map((d) => ({ ...d })),
      roles: [{ id: 'role-1', name: 'Atendente', minStaff: 1, bands: [] }],
      employees: [],
      // Indirect cost of overtime as a fraction of its pay; null uses the database default.
      overtimeIndirectRate: null,
    };
  }

  // Weekly hours a new employee starts with: the legal limit for the chosen activity.
  defaultWeeklyHours(data) {
    const context = this.sectorService.resolve(data.sectorId, data.activityId);
    return this.limitsService.resolve({ regimeId: data.regime, activityLimits: context?.limits }).weeklyMinutes / 60;
  }

  newEmployee(data, patch = {}) {
    return {
      id: newId('emp'),
      name: '',
      roleId: data.roles[0]?.id ?? '',
      weeklyHours: this.defaultWeeklyHours(data),
      salary: 0,
      shiftPreference: 'any',
      fixedRestDay: -1,
      unavailableDays: Array(7).fill(false),
      ...patch,
    };
  }

  // Picking an activity brings its hours, roles and first regime. Employees are kept and moved
  // to the role with the same name, or to the first role.
  applyActivity(data, sectorId, activityId) {
    const context = this.sectorService.resolve(sectorId, activityId);
    if (!context) return { ...data, sectorId, activityId: '' };
    const roles = context.activity.roles.map((r, i) => ({
      id: `role-${i + 1}`,
      name: r.name,
      minStaff: r.minStaff,
      bands: (r.bands ?? []).map((b, k) => ({ id: `band-${i + 1}-${k + 1}`, from: b.from, to: b.to, staff: b.staff })),
    }));
    const oldRoles = new Map(data.roles.map((r) => [r.id, r.name]));
    const employees = data.employees.map((e) => {
      const match = roles.find((r) => r.name === oldRoles.get(e.roleId));
      return { ...e, roleId: (match ?? roles[0]).id };
    });
    const days = context.hours.map((h) => (h ? { open: true, from: h.open, to: h.close } : { open: false, from: '08:00', to: '18:00' }));
    return { ...data, sectorId, activityId, regime: context.regimes[0]?.id ?? '5x2', days, roles, employees };
  }
}
