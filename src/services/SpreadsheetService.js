import { newId } from '../lib/id.js';
import { parseNumber } from '../lib/parseNumber.js';
import { isValidIsoDate } from '../lib/referenceDate.js';
import { formatClock } from '../lib/time.js';
import { MAX_CUSTOM_HOLIDAYS, MAX_EMPLOYEES, MAX_HOLIDAY_NAME, MAX_ROLES, mondayOf } from './FormStateService.js';

const MAX_ROWS = MAX_EMPLOYEES;
const MAX_STAFF = 50;
const MAX_SALARY = 1e7;
const DAYS = [0, 1, 2, 3, 4, 5, 6];

// Turns the form and the schedule into plain spreadsheet models (sheets, columns, rows, lists
// for dropdowns) and reads a filled spreadsheet back into the form, reporting row by row what
// was fixed or skipped. It knows nothing about the file format: lib/xlsx.js writes and reads
// the .xlsx, so this stays testable and the Excel library loads only when needed.
//
// Columns are found by their header (case and accents ignored), so people may reorder them or
// add their own; unknown headers are reported and ignored.
export class SpreadsheetService {
  constructor({ formTextRepository, formStateService, formDefaultsService, sectorService, limitsService }) {
    this.text = formTextRepository;
    this.formState = formStateService;
    this.formDefaults = formDefaultsService;
    this.sectors = sectorService;
    this.limits = limitsService ?? formDefaultsService.limitsService;
  }

  get t() { return this.text.spreadsheet(); }

  dayName(d) { return this.text.dayLong(d); }

  // Weekly limit of the law in force (42 h, later 40 h): the most a contract may say.
  legalWeeklyHours() {
    return this.limits.resolve().legalWeeklyMinutes / 60;
  }

  // ---- Writing -------------------------------------------------------------------------

  // The registration as a workbook. As a template it has no employees, only the lists.
  registrationModel(data, { template = false } = {}) {
    const t = this.t;
    const c = t.employeeColumns;
    const yesNo = [t.yes, t.no];
    const shiftLabels = Object.values(t.shiftLabels);
    const restLabels = [t.noFixedRest, ...DAYS.map((d) => this.dayName(d))];
    const sexLabels = Object.values(t.sexLabels);
    const roleRange = `'${t.sheets.roles}'!$A$2:$A$${MAX_ROLES + 1}`;
    const context = this.sectors.resolve(data.sectorId, data.activityId);
    const regime = context?.regimes.find((r) => r.id === data.regime) ?? context?.regimes[0];
    const roleName = new Map(data.roles.map((r) => [r.id, r.name]));
    const defaultHours = this.formDefaults.defaultWeeklyHours(data);
    const legal = this.legalWeeklyHours();
    const custom = data.holidays?.custom ?? [];

    const employees = template ? [] : data.employees.map((e) => [
      e.name,
      roleName.get(e.roleId) ?? '',
      e.weeklyHours,
      e.salary || null,
      t.shiftLabels[e.shiftPreference] ?? t.shiftLabels.any,
      e.fixedRestDay >= 0 ? this.dayName(e.fixedRestDay) : t.noFixedRest,
      ...e.unavailableDays.map((off) => (off ? t.yes : t.no)),
      t.sexLabels[e.sex ?? ''] ?? t.sexLabels[''],
      e.minor ? t.yes : t.no,
      e.absent ? t.yes : t.no,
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
            { header: c.weeklyHours, width: 14, type: 'number', validation: { type: 'decimal', min: 1, max: legal }, note: `Em branco: ${defaultHours} h.` },
            { header: c.salary, width: 16, type: 'money', validation: { type: 'decimal', min: 0, max: MAX_SALARY } },
            { header: c.shift, width: 18, validation: { type: 'list', values: shiftLabels } },
            { header: c.fixedRest, width: 18, validation: { type: 'list', values: restLabels } },
            ...DAYS.map((d) => ({ header: `${c.unavailable}: ${this.text.dayShort(d)}`, width: 11, validation: { type: 'list', values: yesNo } })),
            { header: c.sex, width: 14, validation: { type: 'list', values: sexLabels }, note: 'Mulheres têm um domingo de folga a cada 15 dias (CLT, art. 386).' },
            { header: c.minor, width: 12, validation: { type: 'list', values: yesNo }, note: 'Sem trabalho noturno nem hora extra.' },
            { header: c.absent, width: 12, validation: { type: 'list', values: yesNo }, note: 'De férias ou afastado: fica fora da escala.' },
          ],
          rows: employees,
          blankRows: template ? 100 : 30,
        },
        {
          name: t.sheets.roles,
          columns: [
            { header: t.roleColumns.name, width: 32, type: 'text' },
            { header: t.roleColumns.minStaff, width: 22, type: 'number', validation: { type: 'whole', min: 0, max: MAX_STAFF } },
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
            { header: t.bandColumns.staff, width: 22, type: 'number', validation: { type: 'whole', min: 0, max: MAX_STAFF } },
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
          name: t.sheets.holidays,
          columns: [
            { header: t.holidayColumns.date, width: 18, type: 'text' },
            { header: t.holidayColumns.name, width: 40, type: 'text' },
          ],
          rows: custom.map((h) => [formatDate(h.date), h.name]),
          blankRows: 10,
        },
        {
          name: t.sheets.company,
          columns: [{ header: t.companyColumns.field, width: 34 }, { header: t.companyColumns.value, width: 60 }],
          rows: [
            [t.companyColumns.sector, context?.sector.label ?? ''],
            [t.companyColumns.activity, context?.activity.label ?? ''],
            [t.companyColumns.regime, regime?.short ?? ''],
            [t.companyColumns.agreement, data.collectiveAgreement ? t.yes : t.no],
            [t.companyColumns.holidays, t.holidayModes[data.holidays?.mode] ?? t.holidayModes.closed],
            [t.companyColumns.startDate, data.startDate ? formatDate(data.startDate) : ''],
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
      if (c.type === 'absent') return { value: 'Ausente', style: 'closed' };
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

    // Company: sector, activity, regime, agreement, holidays and start date by their labels.
    let data = { ...current };
    const company = sheet(t.sheets.company);
    if (company) {
      const cc = t.companyColumns;
      const find = (label) => company.findIndex((r) => r && headerKey(r[0]) === headerKey(label));
      const value = (label) => company[find(label)]?.[1];
      const sector = this.sectors.sectors().find((s) => norm(s.label) === norm(value(cc.sector)));
      const activity = sector?.activities.find((a) => norm(a.label) === norm(value(cc.activity)));
      if (sector && activity && (sector.id !== current.sectorId || activity.id !== current.activityId)) {
        data = this.formDefaults.applyActivity(data, sector.id, activity.id);
      }
      const regimes = this.sectors.regimesFor(data.sectorId, data.activityId);
      const regime = regimes.find((r) => norm(r.short) === norm(value(cc.regime)) || norm(r.id) === norm(value(cc.regime)));
      if (regime) data.regime = regime.id;

      if (find(cc.agreement) >= 0) {
        const agreement = yesNo(value(cc.agreement), t);
        if (agreement === null) warn(t.sheets.company, find(cc.agreement) + 1, `“${shown(value(cc.agreement))}” não é Sim ou Não em ${cc.agreement}; mantivemos ${data.collectiveAgreement ? 'Sim' : 'Não'}.`);
        else data.collectiveAgreement = agreement;
      }
      if (find(cc.holidays) >= 0 && !blank(value(cc.holidays))) {
        const mode = Object.entries(t.holidayModes).find(([, label]) => norm(label) === norm(value(cc.holidays)))?.[0];
        if (!mode) warn(t.sheets.company, find(cc.holidays) + 1, `“${shown(value(cc.holidays))}” não reconhecido em ${cc.holidays} (use ${Object.values(t.holidayModes).join(' ou ')}); mantivemos o atual.`);
        else data.holidays = { ...(data.holidays ?? { custom: [] }), mode };
      }
      if (find(cc.startDate) >= 0) {
        const raw = value(cc.startDate);
        const iso = date(raw);
        if (blank(raw)) data.startDate = null;
        else if (!iso) warn(t.sheets.company, find(cc.startDate) + 1, `data de início “${shown(raw)}” inválida (use 04/01/2027); mantivemos a atual.`);
        else {
          data.startDate = mondayOf(iso);
          if (data.startDate !== iso) warn(t.sheets.company, find(cc.startDate) + 1, `a escala começa numa segunda-feira; usamos ${formatDate(data.startDate)}.`);
        }
      }
    }

    // Roles: replace the list when the sheet has any; keep ids of roles with the same name.
    const rolesSheet = sheet(t.sheets.roles);
    let roles = data.roles;
    if (rolesSheet) {
      const cols = this.columns(rolesSheet, t.sheets.roles, { name: [t.roleColumns.name], minStaff: [t.roleColumns.minStaff, 'Mínimo'] }, warn);
      const fromSheet = [];
      rowsOf(rolesSheet).forEach(({ row, cells }) => {
        const name = text(cols.get(cells, 'name'));
        if (!name) return;
        if (fromSheet.some((r) => norm(r.name) === norm(name))) {
          warn(t.sheets.roles, row, `função “${name}” repetida; usamos a primeira.`);
          return;
        }
        if (fromSheet.length >= MAX_ROLES) {
          warn(t.sheets.roles, row, `mais de ${MAX_ROLES} funções; ignoramos “${name}”.`);
          return;
        }
        const cell = cols.get(cells, 'minStaff');
        const min = number(cell);
        let minStaff = 1;
        if (!blank(cell) && (min === null || min < 0)) warn(t.sheets.roles, row, `mínimo “${shown(cell)}” inválido para “${name}”; usamos 1.`);
        else if (min !== null) {
          minStaff = Math.min(MAX_STAFF, Math.round(min));
          if (min > MAX_STAFF) warn(t.sheets.roles, row, `mínimo de ${min} pessoas para “${name}” acima de ${MAX_STAFF}; usamos ${MAX_STAFF}.`);
        }
        const existing = data.roles.find((r) => norm(r.name) === norm(name));
        fromSheet.push({ id: existing?.id ?? newId('role'), name, minStaff, bands: existing?.bands ?? [] });
      });
      if (fromSheet.length) roles = fromSheet;
    }

    // Time bands: when the sheet exists it replaces the bands of every role.
    const bandsSheet = sheet(t.sheets.bands);
    if (bandsSheet) {
      const bc = t.bandColumns;
      const cols = this.columns(bandsSheet, t.sheets.bands, { role: [bc.role], from: [bc.from, 'Das'], to: [bc.to, 'Às'], staff: [bc.staff, 'Pessoas'] }, warn);
      const byRole = new Map(roles.map((r) => [r.id, []]));
      rowsOf(bandsSheet).forEach(({ row, cells }) => {
        if (cells.every(blank)) return;
        const roleCell = cols.get(cells, 'role');
        const role = roles.find((r) => norm(r.name) === norm(roleCell));
        const from = time(cols.get(cells, 'from'));
        const to = time(cols.get(cells, 'to'));
        const staff = number(cols.get(cells, 'staff'));
        if (!role) return warn(t.sheets.bands, row, `função “${shown(roleCell)}” não está na aba ${t.sheets.roles}; ignoramos a faixa.`);
        if (!from || !to || from === to) return warn(t.sheets.bands, row, `horário inválido na faixa de “${role.name}” (use 11:30 e 14:30); ignoramos a faixa.`);
        if (staff === null || staff < 0) return warn(t.sheets.bands, row, `número de pessoas inválido na faixa de “${role.name}”; ignoramos a faixa.`);
        if (byRole.get(role.id).length >= 8) return warn(t.sheets.bands, row, `“${role.name}” já tem 8 faixas; ignoramos esta.`);
        if (staff > MAX_STAFF) warn(t.sheets.bands, row, `${staff} pessoas na faixa de “${role.name}” acima de ${MAX_STAFF}; usamos ${MAX_STAFF}.`);
        byRole.get(role.id).push({ id: newId('band'), from, to, staff: Math.min(MAX_STAFF, Math.round(staff)) });
      });
      roles = roles.map((r) => ({ ...r, bands: byRole.get(r.id) }));
    }

    // Opening hours: one row per day, matched by the day name.
    const hoursSheet = sheet(t.sheets.hours);
    let days = data.days;
    if (hoursSheet) {
      const hc = t.hoursColumns;
      const cols = this.columns(hoursSheet, t.sheets.hours, { day: [hc.day], open: [hc.open, 'Abre'], from: [hc.from, 'Abertura'], to: [hc.to, 'Fechamento'] }, warn);
      days = data.days.map((d) => ({ ...d }));
      rowsOf(hoursSheet).forEach(({ row, cells }) => {
        const day = this.dayIndex(cols.get(cells, 'day'));
        if (day < 0) return;
        const openCell = cols.get(cells, 'open');
        const open = yesNo(openCell, t);
        const from = time(cols.get(cells, 'from'));
        const to = time(cols.get(cells, 'to'));
        if (open === null) warn(t.sheets.hours, row, `“${shown(openCell)}” não é Sim ou Não; mantivemos ${days[day].open ? 'aberto' : 'fechado'}.`);
        else days[day].open = open;
        if (days[day].open && (!from || !to)) {
          fail(t.sheets.hours, row, `horário inválido em ${this.dayName(day).toLowerCase()} (use 08:00); mantivemos ${days[day].from}–${days[day].to}.`);
          return;
        }
        if (from) days[day].from = from;
        if (to) days[day].to = to;
      });
    }

    // Custom holidays (state and city): when the sheet exists it replaces the list.
    const holidaysSheet = sheet(t.sheets.holidays);
    if (holidaysSheet) {
      const hc = t.holidayColumns;
      const cols = this.columns(holidaysSheet, t.sheets.holidays, { date: [hc.date, 'Data'], name: [hc.name, 'Nome', 'Feriado'] }, warn);
      const custom = [];
      rowsOf(holidaysSheet).forEach(({ row, cells }) => {
        if (cells.every(blank)) return;
        const raw = cols.get(cells, 'date');
        const iso = date(raw);
        const name = text(cols.get(cells, 'name')).slice(0, MAX_HOLIDAY_NAME) || 'Feriado';
        if (!iso) return warn(t.sheets.holidays, row, `data “${shown(raw)}” inválida (use 25/01/2027); ignoramos o feriado.`);
        if (custom.some((h) => h.date === iso)) return warn(t.sheets.holidays, row, `${formatDate(iso)} repetido; usamos o primeiro.`);
        if (custom.length >= MAX_CUSTOM_HOLIDAYS) return warn(t.sheets.holidays, row, `mais de ${MAX_CUSTOM_HOLIDAYS} feriados; ignoramos ${formatDate(iso)}.`);
        custom.push({ id: newId('hol'), date: iso, name });
      });
      data.holidays = { mode: data.holidays?.mode ?? 'closed', custom };
    }

    // Employees.
    const s = t.sheets.employees;
    const ec = t.employeeColumns;
    const spec = {
      name: [ec.name, 'Nome', 'Apelido'],
      role: [ec.role],
      weeklyHours: [ec.weeklyHours, 'Jornada', 'Jornada semanal'],
      salary: [ec.salary, 'Salário', 'Salário mensal'],
      shift: [ec.shift, 'Turno'],
      fixedRest: [ec.fixedRest],
      sex: [ec.sex],
      minor: [ec.minor, 'Menor de 18 anos', 'Menor'],
      absent: [ec.absent, 'Ausente (férias ou afastamento)'],
      ...Object.fromEntries(DAYS.map((d) => [`off${d}`, [`${ec.unavailable}: ${this.text.dayShort(d)}`, `${ec.unavailable}: ${this.dayName(d)}`]])),
    };
    // Added after the first version of the template: older files do not have them.
    const optional = ['sex', 'minor', 'absent'];
    const cols = this.columns(employeesSheet, s, spec, warn, optional);
    if (!cols.has('name') && !cols.has('role')) {
      fail(s, 1, `colunas “${ec.name}” e “${ec.role}” não encontradas na primeira linha. Baixe o modelo e copie os dados para ele.`);
    }

    const employees = [];
    const rolesNow = [...roles];
    const legal = this.legalWeeklyHours();
    const filled = rowsOf(employeesSheet).filter(({ cells }) => !blank(cols.get(cells, 'name')) || !blank(cols.get(cells, 'role')));
    if (filled.length > MAX_ROWS) {
      warn(s, filled[MAX_ROWS].row, `a planilha tem ${filled.length} funcionários; importamos os ${MAX_ROWS} primeiros e deixamos de fora ${filled.length - MAX_ROWS}.`);
    }
    const seenNames = new Map();
    filled.slice(0, MAX_ROWS).forEach(({ row, cells }) => {
      let name = text(cols.get(cells, 'name'));
      const roleText = text(cols.get(cells, 'role'));
      if (!name) {
        name = `Funcionário ${employees.length + 1}`;
        warn(s, row, `sem nome; chamamos de “${name}”.`);
      }
      const previous = seenNames.get(norm(name));
      if (previous) warn(s, row, `o nome “${name}” já aparece na linha ${previous}; confira se não é a mesma pessoa.`);
      else seenNames.set(norm(name), row);

      let role = rolesNow.find((r) => norm(r.name) === norm(roleText));
      if (!roleText) {
        role = rolesNow[0];
        warn(s, row, `${name} sem função; colocamos em “${role.name}”.`);
      } else if (!role && rolesNow.length >= MAX_ROLES) {
        role = rolesNow[0];
        warn(s, row, `mais de ${MAX_ROLES} funções; colocamos ${name} em “${role.name}”.`);
      } else if (!role) {
        role = { id: newId('role'), name: roleText, minStaff: 1, bands: [] };
        rolesNow.push(role);
        report.rolesCreated.push(roleText);
        warn(s, row, `a função “${roleText}” não estava na aba ${t.sheets.roles}; criamos com mínimo de 1 pessoa.`);
      }

      const hoursCell = cols.get(cells, 'weeklyHours');
      const hours = number(hoursCell);
      let weeklyHours = this.formDefaults.defaultWeeklyHours({ ...data, roles: rolesNow });
      if (!blank(hoursCell)) {
        if (hours === null || hours <= 0) warn(s, row, `jornada “${shown(hoursCell)}” inválida para ${name}; usamos ${weeklyHours} h.`);
        else if (hours > legal) warn(s, row, `jornada de ${formatHours(hours)} h acima do limite legal de ${formatHours(legal)} h para ${name}; usamos ${formatHours(legal)} h.`);
        else if (hours < 1) warn(s, row, `jornada de ${formatHours(hours)} h abaixo de 1 h para ${name}; usamos 1 h.`);
        if (hours !== null && hours > 0) weeklyHours = Math.max(1, Math.min(legal, hours));
      }

      const salaryCell = cols.get(cells, 'salary');
      let salary = number(salaryCell);
      if (!blank(salaryCell) && (salary === null || salary < 0)) {
        warn(s, row, `salário “${shown(salaryCell)}” inválido para ${name}; deixamos em branco.`);
        salary = 0;
      } else if (salary > MAX_SALARY) {
        warn(s, row, `salário de ${name} acima de R$ 10 milhões; usamos R$ 10 milhões.`);
        salary = MAX_SALARY;
      }

      const shiftCell = cols.get(cells, 'shift');
      const shift = this.shiftOf(shiftCell);
      if (shift === null) warn(s, row, `turno “${shown(shiftCell)}” não reconhecido para ${name}; usamos Qualquer.`);
      const restCell = cols.get(cells, 'fixedRest');
      let rest = this.restOf(restCell);
      if (rest === null) warn(s, row, `folga fixa “${shown(restCell)}” não reconhecida para ${name}; deixamos sem folga fixa.`);
      const sexCell = cols.get(cells, 'sex');
      const sex = this.sexOf(sexCell);
      if (sex === null) warn(s, row, `sexo “${shown(sexCell)}” não reconhecido para ${name} (use F ou M); deixamos sem informar.`);
      const flag = (key, label) => {
        const cell = cols.get(cells, key);
        const v = yesNo(cell, t);
        if (v === null) warn(s, row, `“${shown(cell)}” não é Sim ou Não em ${label} para ${name}; usamos Não.`);
        return v === true;
      };
      const minor = flag('minor', ec.minor);
      const absent = flag('absent', ec.absent);

      const unavailableDays = DAYS.map((d) => yesNo(cols.get(cells, `off${d}`), t) === true);
      if (unavailableDays.every(Boolean)) {
        fail(s, row, `${name} está indisponível todos os dias; ignoramos as indisponibilidades.`);
        unavailableDays.fill(false);
      }
      if (rest >= 0 && unavailableDays[rest]) {
        warn(s, row, `a folga fixa de ${name} (${this.dayName(rest).toLowerCase()}) cai num dia em que não pode trabalhar; deixamos sem folga fixa.`);
        rest = -1;
      }

      employees.push(this.formDefaults.newEmployee({ ...data, roles: rolesNow }, {
        name,
        roleId: role.id,
        weeklyHours,
        salary: salary !== null && salary > 0 ? salary : 0,
        shiftPreference: shift ?? 'any',
        fixedRestDay: rest ?? -1,
        unavailableDays,
        sex: sex ?? '',
        minor,
        absent,
      }));
    });
    report.employees = employees.length;
    if (!employees.length) fail(t.sheets.employees, null, 'nenhum funcionário encontrado na planilha.');

    // restore() keeps the ids created here and brings every other field in line.
    const restored = this.formState.restore({ ...data, roles: rolesNow, days, employees });
    return { data: restored, report };
  }

  // Finds each column of `spec` ({ key: [header, ...aliases] }) in the header row. Unknown
  // headers and missing columns (except `optional` ones) become warnings on row 1.
  columns(rows, sheetName, spec, warn, optional = []) {
    const header = rows[0] ?? [];
    const index = new Map();
    const byLabel = new Map();
    for (const [key, labels] of Object.entries(spec)) for (const label of labels) byLabel.set(headerKey(label), key);
    header.forEach((cell, i) => {
      if (blank(cell)) return;
      const key = byLabel.get(headerKey(cell));
      if (!key) warn(sheetName, 1, `coluna “${shown(cell)}” não reconhecida; ignoramos.`);
      else if (!index.has(key)) index.set(key, i);
    });
    for (const [key, labels] of Object.entries(spec)) {
      if (!index.has(key) && !optional.includes(key)) warn(sheetName, 1, `coluna “${labels[0]}” não encontrada; usamos o valor padrão.`);
    }
    return {
      has: (key) => index.has(key),
      get: (cells, key) => (index.has(key) ? cells[index.get(key)] ?? null : null),
    };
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

  // "F" / "Feminino" / "Mulher" → 'F'; "M" / "Masculino" / "Homem" → 'M'; blank → ''.
  sexOf(value) {
    const v = norm(value);
    if (!v || v === norm(this.t.sexLabels[''])) return '';
    if (['f', 'fem', 'mulher', norm(this.t.sexLabels.F)].includes(v)) return 'F';
    if (['m', 'masc', 'homem', norm(this.t.sexLabels.M)].includes(v)) return 'M';
    return null;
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

// Header as a key: accents, case, punctuation and notes in parentheses do not matter, so
// "Jornada semanal" matches "Jornada semanal (horas)".
export function headerKey(value) {
  return norm(value).replace(/\(.*?\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
}

export function text(value) {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return formatDate(isoOfDate(value));
  return String(value).trim().slice(0, 80);
}

// A cell as shown in a message: dates as dd/mm/aaaa, not as the browser's long date text.
function shown(value) {
  return text(value);
}

// 42 / "42" / "36,5" / "R$ 2.500,00" / "1.621,5" → number; dates and anything else → null.
export function number(value) {
  if (value instanceof Date || typeof value === 'boolean') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  return parseNumber(text(value));
}

// Date cell, "25/01/2027", "25/1/27", "2027-01-25" or an Excel serial number → "YYYY-MM-DD" or null.
export function date(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : isoOfDate(value);
  if (typeof value === 'number') {
    // Excel counts days from 1899-12-30; only plausible dates (1990–2100) are accepted.
    if (!Number.isInteger(value) || value < 32874 || value > 73050) return null;
    return isoOfDate(new Date(Date.UTC(1899, 11, 30) + value * 86400000));
  }
  const raw = text(value);
  if (isValidIsoDate(raw)) return raw;
  const match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(raw);
  if (!match) return null;
  const year = match[3].length === 2 ? 2000 + Number(match[3]) : Number(match[3]);
  const iso = `${year}-${pad(Number(match[2]))}-${pad(Number(match[1]))}`;
  return isValidIsoDate(iso) ? iso : null;
}

// "2027-01-25" → "25/01/2027".
export function formatDate(iso) {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

// Excel stores dates as UTC midnight; read the UTC parts so the time zone cannot shift the day.
function isoOfDate(value) {
  return `${value.getUTCFullYear()}-${pad(value.getUTCMonth() + 1)}-${pad(value.getUTCDate())}`;
}

function formatHours(n) {
  return String(Math.round(n * 100) / 100).replace('.', ',');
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
  if (!v) return false;
  if ([norm(t.yes), 's', 'x', 'sim', 'yes', 'true'].includes(v)) return true;
  if ([norm(t.no), 'n', 'nao', 'no', 'false', '-'].includes(v)) return false;
  return null;
}

function pad(n) {
  return String(n).padStart(2, '0');
}
