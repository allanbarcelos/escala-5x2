import { formatClock } from '../lib/time.js';

const MAX_ROWS = 500;
const MAX_ROLES = 50;
const DAYS = [0, 1, 2, 3, 4, 5, 6];

// Turns the form and the schedule into plain spreadsheet models (sheets, columns, rows, lists
// for dropdowns) and reads a filled spreadsheet back into the form, reporting row by row what
// was fixed or skipped. It knows nothing about the file format: lib/xlsx.js writes and reads
// the .xlsx, so this stays testable and the Excel library loads only when needed.
export class SpreadsheetService {
  constructor({ formTextRepository, formStateService, formDefaultsService, sectorService }) {
    this.text = formTextRepository;
    this.formState = formStateService;
    this.formDefaults = formDefaultsService;
    this.sectors = sectorService;
  }

  get t() { return this.text.spreadsheet(); }

  dayName(d) { return this.text.dayLong(d); }

  // ---- Writing -------------------------------------------------------------------------

  // The registration as a workbook. As a template it has no employees, only the lists.
  registrationModel(data, { template = false } = {}) {
    const t = this.t;
    const c = t.employeeColumns;
    const yesNo = [t.yes, t.no];
    const shiftLabels = Object.values(t.shiftLabels);
    const restLabels = [t.noFixedRest, ...DAYS.map((d) => this.dayName(d))];
    const roleRange = `'${t.sheets.roles}'!$A$2:$A$${MAX_ROLES + 1}`;
    const context = this.sectors.resolve(data.sectorId, data.activityId);
    const regime = context?.regimes.find((r) => r.id === data.regime) ?? context?.regimes[0];
    const roleName = new Map(data.roles.map((r) => [r.id, r.name]));
    const defaultHours = this.formDefaults.defaultWeeklyHours(data);

    const employees = template ? [] : data.employees.map((e) => [
      e.name,
      roleName.get(e.roleId) ?? '',
      e.weeklyHours,
      e.salary || null,
      t.shiftLabels[e.shiftPreference] ?? t.shiftLabels.any,
      e.fixedRestDay >= 0 ? this.dayName(e.fixedRestDay) : t.noFixedRest,
      ...e.unavailableDays.map((off) => (off ? t.yes : t.no)),
    ]);

    return {
      sheets: [
        {
          name: t.sheets.instructions,
          kind: 'notes',
          columns: [{ header: t.instructions[0], width: 110 }],
          rows: t.instructions.slice(1).map((line) => [line]),
        },
        {
          name: t.sheets.employees,
          columns: [
            { header: c.name, width: 28, type: 'text' },
            { header: c.role, width: 28, validation: { type: 'list', range: roleRange } },
            { header: c.weeklyHours, width: 14, type: 'number', validation: { type: 'decimal', min: 1, max: 44 }, note: `Em branco: ${defaultHours} h.` },
            { header: c.salary, width: 16, type: 'money', validation: { type: 'decimal', min: 0, max: 1e7 } },
            { header: c.shift, width: 18, validation: { type: 'list', values: shiftLabels } },
            { header: c.fixedRest, width: 18, validation: { type: 'list', values: restLabels } },
            ...DAYS.map((d) => ({ header: `${c.unavailable}: ${this.text.dayShort(d)}`, width: 11, validation: { type: 'list', values: yesNo } })),
          ],
          rows: employees,
          blankRows: template ? 100 : 30,
        },
        {
          name: t.sheets.roles,
          columns: [
            { header: t.roleColumns.name, width: 32, type: 'text' },
            { header: t.roleColumns.minStaff, width: 22, type: 'number', validation: { type: 'whole', min: 0, max: 50 } },
          ],
          rows: data.roles.map((r) => [r.name, r.minStaff]),
          blankRows: 10,
        },
        {
          name: t.sheets.bands,
          columns: [
            { header: t.bandColumns.role, width: 32, validation: { type: 'list', range: roleRange } },
            { header: t.bandColumns.from, width: 14, type: 'text' },
            { header: t.bandColumns.to, width: 14, type: 'text' },
            { header: t.bandColumns.staff, width: 22, type: 'number', validation: { type: 'whole', min: 0, max: 50 } },
          ],
          rows: data.roles.flatMap((r) => (r.bands ?? []).map((b) => [r.name, b.from, b.to, b.staff])),
          blankRows: 10,
        },
        {
          name: t.sheets.hours,
          columns: [
            { header: t.hoursColumns.day, width: 18, locked: true },
            { header: t.hoursColumns.open, width: 10, validation: { type: 'list', values: yesNo } },
            { header: t.hoursColumns.from, width: 18, type: 'text' },
            { header: t.hoursColumns.to, width: 20, type: 'text' },
          ],
          rows: data.days.map((d, i) => [this.dayName(i), d.open ? t.yes : t.no, d.from, d.to]),
        },
        {
          name: t.sheets.company,
          columns: [{ header: t.companyColumns.field, width: 14 }, { header: t.companyColumns.value, width: 60 }],
          rows: [
            [t.companyColumns.sector, context?.sector.label ?? ''],
            [t.companyColumns.activity, context?.activity.label ?? ''],
            [t.companyColumns.regime, regime?.short ?? ''],
          ],
        },
      ],
    };
  }

  // The finished schedule: one sheet with every week, the coverage per day and a summary.
  scheduleModel(result, addDays) {
    const t = this.t;
    const roleName = new Map(result.roles.map((r) => [r.role.id, r.role.name]));
    const short = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
    const dayHeaders = DAYS.map((d) => ({ header: this.text.dayShort(d), width: 16 }));
    const cell = (c) => {
      if (!c || c.type === 'closed') return { value: 'Fechado', style: 'closed' };
      if (c.type === 'rest') return { value: 'Folga', style: 'rest' };
      const extra = c.overtime > 0 ? ` (+${Math.round(c.overtime)} min HE)` : '';
      return { value: `${formatClock(c.start)}–${formatClock(c.end)}${extra}`, style: c.overtime > 0 ? 'overtime' : 'work' };
    };

    const scheduleRows = [];
    const coverageRows = [];
    for (let w = 0; w < result.schedule.weeks; w += 1) {
      const dates = DAYS.map((d) => short(addDays(result.startDate, w * 7 + d)));
      scheduleRows.push({ heading: true, cells: [`Semana ${w + 1}`, '', ...dates] });
      coverageRows.push({ heading: true, cells: [`Semana ${w + 1}`, ...dates] });
      for (const { role, coverage } of result.schedule.roles) {
        for (const { employee, weeks } of result.schedule.employees.filter((e) => e.employee.roleId === role.id)) {
          scheduleRows.push([employee.name || 'Sem nome', roleName.get(employee.roleId) ?? '', ...weeks[w].map(cell)]);
        }
        coverageRows.push([role.name, ...coverage[w].map((c) => (c?.open
          ? { value: `${c.present}/${c.required}${c.uncoveredMinutes > 0 ? ` (falta ${Math.round(c.uncoveredMinutes)} min)` : ''}`, style: c.uncoveredMinutes > 0 ? 'short' : 'work' }
          : { value: 'Fechado', style: 'closed' }))]);
      }
    }

    const hours = (m) => Math.round(m / 6) / 10;
    const people = result.summary.people.map((p) => [
      p.name || 'Sem nome',
      roleName.get(p.roleId) ?? '',
      Math.round(p.shiftsPerWeek * 10) / 10,
      hours(p.weeklyMinutes),
      hours(p.monthlyOvertimeMinutes),
      hours(p.monthlyNightMinutes),
      Math.round(p.monthlyOvertimeCost * 100) / 100,
    ]);

    return {
      sheets: [
        {
          name: t.sheets.schedule,
          columns: [{ header: 'Funcionário', width: 26 }, { header: 'Função', width: 24 }, ...dayHeaders],
          rows: scheduleRows,
          landscape: true,
        },
        {
          name: t.sheets.coverage,
          columns: [{ header: 'Função (presentes/necessários)', width: 30 }, ...dayHeaders],
          rows: coverageRows,
          landscape: true,
        },
        {
          name: t.sheets.summary,
          columns: [
            { header: 'Funcionário', width: 26 },
            { header: 'Função', width: 24 },
            { header: 'Dias/semana', width: 12, type: 'number' },
            { header: 'Horas/semana', width: 13, type: 'number' },
            { header: 'Hora extra/mês (h)', width: 17, type: 'number' },
            { header: 'Noturnas/mês (h)', width: 16, type: 'number' },
            { header: 'Custo HE/mês (R$)', width: 17, type: 'money' },
          ],
          rows: people,
        },
      ],
    };
  }

  // ---- Reading -------------------------------------------------------------------------

  // book: { [sheetName]: rows } with each row an array of cell values (string, number, Date,
  // boolean or null), header row included. Returns { data, report } or throws when the file
  // is not this model.
  parseRegistration(book, current) {
    const t = this.t;
    const sheet = (name) => findSheet(book, name);
    const employeesSheet = sheet(t.sheets.employees);
    if (!employeesSheet) throw new Error(`A planilha não tem a aba “${t.sheets.employees}”. Baixe o modelo e preencha-o.`);

    const report = { errors: [], warnings: [], employees: 0, rolesCreated: [] };
    const warn = (sheetName, row, message) => report.warnings.push({ sheet: sheetName, row, message });
    const fail = (sheetName, row, message) => report.errors.push({ sheet: sheetName, row, message });

    // Company: sector, activity and regime by their labels.
    let data = { ...current };
    const company = sheet(t.sheets.company);
    if (company) {
      const value = (label) => company.find((r) => norm(r[0]) === norm(label))?.[1];
      const sector = this.sectors.sectors().find((s) => norm(s.label) === norm(value(t.companyColumns.sector)));
      const activity = sector?.activities.find((a) => norm(a.label) === norm(value(t.companyColumns.activity)));
      if (sector && activity && (sector.id !== current.sectorId || activity.id !== current.activityId)) {
        data = this.formDefaults.applyActivity(data, sector.id, activity.id);
      }
      const regimes = this.sectors.regimesFor(data.sectorId, data.activityId);
      const regime = regimes.find((r) => norm(r.short) === norm(value(t.companyColumns.regime)) || norm(r.id) === norm(value(t.companyColumns.regime)));
      if (regime) data.regime = regime.id;
    }

    // Roles: replace the list when the sheet has any; keep ids of roles with the same name.
    const rolesSheet = sheet(t.sheets.roles);
    let roles = data.roles;
    if (rolesSheet) {
      const fromSheet = [];
      rowsOf(rolesSheet).forEach(({ row, cells }) => {
        const name = text(cells[0]);
        if (!name) return;
        if (fromSheet.some((r) => norm(r.name) === norm(name))) {
          warn(t.sheets.roles, row, `função “${name}” repetida; usamos a primeira.`);
          return;
        }
        const min = number(cells[1]);
        if (!blank(cells[1]) && (min === null || min < 0)) warn(t.sheets.roles, row, `mínimo inválido para “${name}”; usamos 1.`);
        const existing = data.roles.find((r) => norm(r.name) === norm(name));
        fromSheet.push({ id: existing?.id ?? `role-x${fromSheet.length + 1}`, name, minStaff: min === null || min < 0 ? 1 : Math.min(50, Math.round(min)), bands: existing?.bands ?? [] });
      });
      if (fromSheet.length) roles = fromSheet.slice(0, MAX_ROLES);
    }

    // Time bands: when the sheet exists it replaces the bands of every role.
    const bandsSheet = sheet(t.sheets.bands);
    if (bandsSheet) {
      const byRole = new Map(roles.map((r) => [r.id, []]));
      rowsOf(bandsSheet).forEach(({ row, cells }) => {
        if (cells.every(blank)) return;
        const role = roles.find((r) => norm(r.name) === norm(cells[0]));
        const from = time(cells[1]);
        const to = time(cells[2]);
        const staff = number(cells[3]);
        if (!role) return warn(t.sheets.bands, row, `função “${text(cells[0])}” não está na aba ${t.sheets.roles}; ignoramos a faixa.`);
        if (!from || !to || from === to) return warn(t.sheets.bands, row, `horário inválido na faixa de “${role.name}” (use 11:30 e 14:30); ignoramos a faixa.`);
        if (staff === null || staff < 0) return warn(t.sheets.bands, row, `número de pessoas inválido na faixa de “${role.name}”; ignoramos a faixa.`);
        byRole.get(role.id).push({ id: `band-x${row}`, from, to, staff: Math.min(50, Math.round(staff)) });
      });
      roles = roles.map((r) => ({ ...r, bands: byRole.get(r.id) }));
    }

    // Opening hours: one row per day, matched by the day name.
    const hoursSheet = sheet(t.sheets.hours);
    let days = data.days;
    if (hoursSheet) {
      days = data.days.map((d) => ({ ...d }));
      rowsOf(hoursSheet).forEach(({ row, cells }) => {
        const day = this.dayIndex(cells[0]);
        if (day < 0) return;
        const open = yesNo(cells[1], t);
        const from = time(cells[2]);
        const to = time(cells[3]);
        if (open === null) warn(t.sheets.hours, row, `“${text(cells[1])}” não é Sim ou Não; mantivemos ${days[day].open ? 'aberto' : 'fechado'}.`);
        else days[day].open = open;
        if (days[day].open && (!from || !to)) {
          fail(t.sheets.hours, row, `horário inválido em ${this.dayName(day).toLowerCase()} (use 08:00); mantivemos ${days[day].from}–${days[day].to}.`);
          return;
        }
        if (from) days[day].from = from;
        if (to) days[day].to = to;
      });
    }

    // Employees.
    const employees = [];
    const rolesNow = [...roles];
    rowsOf(employeesSheet).slice(0, MAX_ROWS).forEach(({ row, cells }) => {
      if (cells.every(blank)) return;
      const s = t.sheets.employees;
      let name = text(cells[0]);
      const roleText = text(cells[1]);
      if (!name && !roleText) return;
      if (!name) {
        name = `Funcionário ${employees.length + 1}`;
        warn(s, row, `sem nome; chamamos de “${name}”.`);
      }
      let role = rolesNow.find((r) => norm(r.name) === norm(roleText));
      if (!roleText) {
        role = rolesNow[0];
        warn(s, row, `${name} sem função; colocamos em “${role.name}”.`);
      } else if (!role) {
        role = { id: `role-x${rolesNow.length + 1}`, name: roleText, minStaff: 1, bands: [] };
        rolesNow.push(role);
        report.rolesCreated.push(roleText);
        warn(s, row, `a função “${roleText}” não estava na aba ${t.sheets.roles}; criamos com mínimo de 1 pessoa.`);
      }
      const hours = number(cells[2]);
      let weeklyHours = this.formDefaults.defaultWeeklyHours({ ...data, roles: rolesNow });
      if (!blank(cells[2])) {
        if (hours === null || hours <= 0) warn(s, row, `jornada “${text(cells[2])}” inválida para ${name}; usamos ${weeklyHours} h.`);
        else if (hours > 44) warn(s, row, `jornada de ${hours} h acima de 44 h para ${name}; usamos 44 h.`);
        if (hours !== null && hours > 0) weeklyHours = Math.min(44, hours);
      }
      const salary = number(cells[3]);
      if (!blank(cells[3]) && (salary === null || salary < 0)) warn(s, row, `salário inválido para ${name}; deixamos em branco.`);
      const shift = this.shiftOf(cells[4]);
      if (shift === null) warn(s, row, `turno “${text(cells[4])}” não reconhecido para ${name}; usamos Qualquer.`);
      const rest = this.restOf(cells[5]);
      if (rest === null) warn(s, row, `folga fixa “${text(cells[5])}” não reconhecida para ${name}; deixamos sem folga fixa.`);
      const unavailableDays = DAYS.map((d) => yesNo(cells[6 + d], t) === true);
      if (unavailableDays.every(Boolean)) {
        fail(s, row, `${name} está indisponível todos os dias; ignoramos as indisponibilidades.`);
        unavailableDays.fill(false);
      }
      employees.push(this.formDefaults.newEmployee({ ...data, roles: rolesNow }, {
        name,
        roleId: role.id,
        weeklyHours,
        salary: salary !== null && salary > 0 ? salary : 0,
        shiftPreference: shift ?? 'any',
        fixedRestDay: rest ?? -1,
        unavailableDays,
      }));
    });
    report.employees = employees.length;
    if (!employees.length) fail(t.sheets.employees, null, 'nenhum funcionário encontrado na planilha.');

    const restored = this.formState.restore({ ...data, roles: rolesNow, days, employees });
    // restore() keeps ids; keep the new employees' ids as created.
    return { data: restored, report };
  }

  dayIndex(value) {
    const v = norm(value);
    if (!v) return -1;
    return DAYS.find((d) => norm(this.dayName(d)) === v || norm(this.text.dayShort(d)) === v || norm(this.dayName(d)).startsWith(v)) ?? -1;
  }

  shiftOf(value) {
    const v = norm(value);
    if (!v) return 'any';
    const entry = Object.entries(this.t.shiftLabels).find(([, label]) => norm(label) === v);
    return entry ? entry[0] : null;
  }

  restOf(value) {
    const v = norm(value);
    if (!v || v === norm(this.t.noFixedRest)) return -1;
    const day = this.dayIndex(value);
    return day >= 0 ? day : null;
  }
}

// ---- Cell helpers (exported for tests) -----------------------------------------------------

// Rows after the header, with their 1-based spreadsheet row number.
function rowsOf(rows) {
  return rows.slice(1).map((cells, i) => ({ row: i + 2, cells: cells ?? [] }));
}

function findSheet(book, name) {
  const key = Object.keys(book).find((k) => norm(k) === norm(name));
  return key ? book[key] : null;
}

function blank(value) {
  return value === null || value === undefined || (typeof value === 'string' && !value.trim());
}

export function norm(value) {
  return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
}

export function text(value) {
  if (value === null || value === undefined) return '';
  return String(value).trim().slice(0, 80);
}

// 42 / "42" / "36,5" / "R$ 2.500,00" → number; anything else → null.
export function number(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const raw = text(value).replace(/[^\d,.-]/g, '');
  if (!raw) return null;
  const normalized = raw.includes(',') ? raw.replace(/\./g, '').replace(',', '.') : raw;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

// "08:00" / "8:00" / "8h" / "08h30" / Excel time (fraction of a day or Date) → "HH:MM" or null.
export function time(value) {
  if (value instanceof Date) return `${pad(value.getUTCHours())}:${pad(value.getUTCMinutes())}`;
  if (typeof value === 'number') {
    if (value < 0 || value > 1) return null;
    const minutes = Math.round(value * 1440);
    return minutes === 1440 ? '24:00' : `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
  }
  const match = /^(\d{1,2})\s*(?:[:h]\s*(\d{2})?)?\s*$/i.exec(text(value));
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2] ?? 0);
  if (h > 24 || m > 59 || (h === 24 && m > 0)) return null;
  return `${pad(h)}:${pad(m)}`;
}

// "Sim"/"S"/"X"/true/1 → true; "Não"/"N"/false/0/blank → false; anything else → null.
export function yesNo(value, t) {
  if (value === true || value === 1) return true;
  if (value === false || value === 0 || value === null || value === undefined || value === '') return false;
  const v = norm(value);
  if ([norm(t.yes), 's', 'x', 'sim', 'yes', 'true'].includes(v)) return true;
  if ([norm(t.no), 'n', 'nao', 'no', 'false', '-'].includes(v)) return false;
  return null;
}

function pad(n) {
  return String(n).padStart(2, '0');
}
