// Validates the JSON database before every build: dates, versioned rule tables, references
// between tables, sector hours and roles, and that every compliance issue has a text.
// Usage: node scripts/validate-db.mjs
// validateDb() is pure (tests feed it broken copies); the CLI part runs it on src/db.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isValidIsoDate, todayInBrazil } from '../src/lib/referenceDate.js';
import { ISSUE_CODES } from '../src/services/issueCodes.js';

const DB_DIR = fileURLToPath(new URL('../src/db', import.meta.url));
const TIME = /^([01]\d|2[0-3]):[0-5]\d$|^24:00$/;
const SOURCE_LINK = /\(source:([\w-]+)\)/g;
const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const REQUIRED_TABLES = ['workweek', 'overtime', 'breaks', 'sundayRotation', 'nightWork', 'minimumWage'];
const EXPIRY_WARNING_DAYS = 60;

// { 'labor-rules.json': {...}, ... } read from a directory.
export function loadDb(dir = DB_DIR) {
  return Object.fromEntries(
    readdirSync(dir)
      .filter((f) => f.endsWith('.json'))
      .map((f) => [f, JSON.parse(readFileSync(join(dir, f), 'utf8'))]),
  );
}

function addDays(isoDate, days) {
  const date = new Date(`${isoDate}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

const isPositive = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;
const isMinuteOfDay = (v) => Number.isInteger(v) && v >= 0 && v <= 1439;

export function validateDb(db, { today = todayInBrazil() } = {}) {
  const errors = [];
  const warnings = [];
  const sourcesDb = db['sources.json'] ?? { sources: [], groups: [] };
  const sourceIds = new Set(sourcesDb.sources.map((s) => s.id));
  const content = db['content.json'] ?? {};
  const calloutIds = new Set((content.callouts ?? []).map((c) => c.id));
  const regimeIds = new Set((db['regimes.json']?.regimes ?? []).map((r) => r.id));

  // Dates, sources and source links anywhere in the database.
  function walk(node, path) {
    if (Array.isArray(node)) {
      node.forEach((child, i) => walk(child, `${path}[${i}]`));
      return;
    }
    if (node && typeof node === 'object') {
      for (const [key, value] of Object.entries(node)) {
        const here = `${path}.${key}`;
        if ((key === 'validFrom' || key === 'validTo') && !isValidIsoDate(value)) errors.push(`${here}: "${value}" is not a real YYYY-MM-DD date`);
        if (key === 'source' && typeof value === 'string' && !sourceIds.has(value)) errors.push(`${here}: unknown source "${value}"`);
        if (key === 'provisional' && typeof value !== 'boolean') errors.push(`${here}: must be true or false`);
        walk(value, here);
      }
      if (node.validFrom && node.validTo && node.validFrom > node.validTo) errors.push(`${path}: validFrom is after validTo`);
      if (Array.isArray(node.sources) && node.sources.every((s) => s && s.id && !s.url)) {
        for (const s of node.sources) if (!sourceIds.has(s.id)) errors.push(`${path}.sources: unknown source "${s.id}"`);
      }
      return;
    }
    if (typeof node === 'string') {
      for (const [, id] of node.matchAll(SOURCE_LINK)) if (!sourceIds.has(id)) errors.push(`${path}: unknown source link "${id}"`);
    }
  }
  for (const [file, data] of Object.entries(db)) walk(data, file);

  // Sources: unique ids, and every source listed in exactly one group.
  const seenSources = new Set();
  for (const s of sourcesDb.sources) {
    if (seenSources.has(s.id)) errors.push(`sources.json: duplicate source "${s.id}"`);
    seenSources.add(s.id);
  }
  const groupCount = new Map();
  for (const g of sourcesDb.groups ?? []) {
    for (const id of g.ids ?? []) {
      if (!sourceIds.has(id)) errors.push(`sources.json: group "${g.title}" lists unknown source "${id}"`);
      groupCount.set(id, (groupCount.get(id) ?? 0) + 1);
    }
  }
  for (const id of sourceIds) {
    const n = groupCount.get(id) ?? 0;
    if (n !== 1) errors.push(`sources.json: source "${id}" is in ${n} groups (must be exactly 1)`);
  }

  // Versioned single-value tables in labor-rules.json: every array is one. Versions must chain
  // with no gap and no overlap, so exactly one is in force on any date.
  const rules = db['labor-rules.json'] ?? {};
  for (const table of REQUIRED_TABLES) {
    if (!Array.isArray(rules[table]) || !rules[table].length) errors.push(`labor-rules.json: table "${table}" is missing or empty`);
  }
  for (const [table, versions] of Object.entries(rules)) {
    if (!Array.isArray(versions)) continue;
    const where = `labor-rules.json.${table}`;
    if (versions.some((v) => v.notes !== undefined && typeof v.notes !== 'string')) errors.push(`${where}: notes must be text`);
    const sorted = [...versions].sort((a, b) => (a.validFrom ?? '').localeCompare(b.validFrom ?? ''));
    sorted.forEach((v, i) => {
      if (i > 0 && !v.validFrom) errors.push(`${where}: only the first version may have no validFrom`);
      if (i < sorted.length - 1 && !v.validTo) errors.push(`${where}: only the last version may be open-ended (version from ${v.validFrom ?? 'the start'} has no validTo)`);
      const next = sorted[i + 1];
      if (next && v.validTo && next.validFrom && isValidIsoDate(v.validTo)) {
        const expected = addDays(v.validTo, 1);
        if (next.validFrom < expected) errors.push(`${where}: versions overlap (${v.validTo} and ${next.validFrom})`);
        else if (next.validFrom > expected) errors.push(`${where}: gap between ${v.validTo} and ${next.validFrom}`);
      }
      if (v.provisional === true && (!v.validTo || v.validTo >= today)) {
        warnings.push(`${where}: provisional version ${v.validFrom ?? '(start)'}–${v.validTo ?? '(open)'}${v.validFrom && v.validFrom > today ? ' (upcoming)' : ' (in force)'}`);
      }
    });
  }
  for (const [i, w] of (rules.workweek ?? []).entries()) {
    if (!(w.weeklyHours > 0 && w.dailyMinutes > 0 && w.restDaysPerWeek >= 1 && w.restDaysPerWeek < 7 && w.divisor > 0)) {
      errors.push(`labor-rules.json.workweek[${i}]: weeklyHours, dailyMinutes, restDaysPerWeek (1–6) and divisor are required`);
    }
  }
  for (const [i, w] of (rules.minimumWage ?? []).entries()) {
    if (!(w.monthly > 0)) errors.push(`labor-rules.json.minimumWage[${i}]: monthly must be a positive amount`);
  }

  // Regimes.
  for (const r of db['regimes.json']?.regimes ?? []) {
    if (!['rest-days', 'alternating'].includes(r.kind)) errors.push(`regimes.json: "${r.id}" has unknown kind "${r.kind}"`);
    if (r.kind === 'alternating' && !(r.shiftMinutes > 0)) errors.push(`regimes.json: "${r.id}" needs shiftMinutes`);
    if (r.callout && !calloutIds.has(r.callout)) errors.push(`regimes.json: "${r.id}" uses unknown callout "${r.callout}"`);
  }

  const checkSundayOff = (value, where) => {
    if (value !== undefined && !(Number.isInteger(value) && value >= 1 && value <= 7)) errors.push(`${where}: sundayOffEveryWeeks must be an integer from 1 to 7`);
  };

  // Sectors and activities.
  const seen = new Set();
  for (const sector of db['sectors.json']?.sectors ?? []) {
    if (seen.has(sector.id)) errors.push(`sectors.json: duplicate sector "${sector.id}"`);
    seen.add(sector.id);
    checkSundayOff(sector.sundayOffEveryWeeks, `sectors.json: ${sector.id}`);
    for (const id of sector.callouts ?? []) if (!calloutIds.has(id)) errors.push(`sectors.json: ${sector.id} uses unknown callout "${id}"`);
    const activityIds = new Set();
    for (const a of sector.activities ?? []) {
      const where = `sectors.json: ${sector.id}/${a.id}`;
      if (activityIds.has(a.id)) errors.push(`${where}: duplicate activity`);
      activityIds.add(a.id);
      checkSundayOff(a.sundayOffEveryWeeks, where);
      for (const id of a.callouts ?? []) if (!calloutIds.has(id)) errors.push(`${where}: unknown callout "${id}"`);
      for (const id of a.regimes ?? []) if (!regimeIds.has(id)) errors.push(`${where}: unknown regime "${id}"`);
      if (a.limits !== undefined) {
        if (!a.limits || typeof a.limits !== 'object') errors.push(`${where}: limits must be an object`);
        else {
          for (const [key, value] of Object.entries(a.limits)) {
            if (key !== 'source' && key !== 'notes' && !isPositive(value)) errors.push(`${where}: limits.${key} must be a positive number`);
          }
        }
      }
      if (a.openOnHolidays !== undefined && typeof a.openOnHolidays !== 'boolean') errors.push(`${where}: openOnHolidays must be true or false`);
      if (a.nightWork !== undefined) {
        const n = a.nightWork;
        const ok = n && typeof n === 'object'
          && isMinuteOfDay(n.startMinute) && isMinuteOfDay(n.endMinute)
          && typeof n.premium === 'number' && n.premium >= 0 && n.premium <= 1
          && (n.reducedHourMinutes === undefined || n.reducedHourMinutes === null || isPositive(n.reducedHourMinutes));
        if (!ok) errors.push(`${where}: nightWork needs startMinute/endMinute 0–1439, premium 0–1 and reducedHourMinutes (number or null)`);
      }
      if (!a.roles?.length) errors.push(`${where}: at least one role is required`);
      for (const role of a.roles ?? []) {
        if (!role.name || !Number.isInteger(role.minStaff) || role.minStaff < 0) errors.push(`${where}: role needs a name and an integer minStaff ≥ 0`);
        for (const band of role.bands ?? []) {
          if (!TIME.test(band.from ?? '') || !TIME.test(band.to ?? '') || band.from === band.to || !Number.isInteger(band.staff) || band.staff < 0) {
            errors.push(`${where}: band of "${role.name}" needs from/to "HH:MM" (different) and an integer staff ≥ 0`);
          }
        }
      }
      const covered = new Set();
      for (const [key, hours] of Object.entries(a.hours ?? {})) {
        const [from, to = from] = key.split('-');
        const start = DAY_KEYS.indexOf(from);
        const end = DAY_KEYS.indexOf(to);
        if (start < 0 || end < start) {
          errors.push(`${where}: invalid day key "${key}"`);
          continue;
        }
        for (let d = start; d <= end; d += 1) {
          if (covered.has(d)) errors.push(`${where}: ${DAY_KEYS[d]} appears in more than one key`);
          covered.add(d);
        }
        if (!Array.isArray(hours) || hours.length !== 2 || !hours.every((h) => TIME.test(h))) errors.push(`${where}: "${key}" must be ["HH:MM", "HH:MM"]`);
      }
      if (!covered.size) errors.push(`${where}: no opening hours`);
    }
  }

  // Every compliance issue has a text, and every callout a title or text.
  for (const code of ISSUE_CODES) if (!content.issues?.[code]) errors.push(`content.json: issues.${code} is missing`);
  for (const c of content.callouts ?? []) if (!c.text && !c.items?.length) errors.push(`content.json: callout "${c.id}" has no text`);

  // Rules that end soon (dates in Brazil), so they can be renewed in time.
  const soon = addDays(today, EXPIRY_WARNING_DAYS);
  for (const [table, versions] of Object.entries(rules)) {
    if (!Array.isArray(versions)) continue;
    const latest = [...versions].sort((a, b) => (a.validFrom ?? '').localeCompare(b.validFrom ?? '')).at(-1);
    if (latest?.validTo && latest.validTo <= soon) warnings.push(`labor-rules.json.${table}: latest version ends on ${latest.validTo}${latest.validTo < today ? ' (expired)' : ''}`);
  }

  return { errors, warnings };
}

// CLI: node scripts/validate-db.mjs
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const db = loadDb();
  const { errors, warnings } = validateDb(db);
  for (const w of warnings) console.warn(`⚠ ${w}`);
  if (errors.length) {
    console.error(`Database has ${errors.length} error(s):`);
    for (const e of errors) console.error(`  ✗ ${e}`);
    process.exit(1);
  }
  const sectors = db['sectors.json'].sectors;
  console.log(`Database OK: ${Object.keys(db).length} files, ${sectors.reduce((s, x) => s + x.activities.length, 0)} activities in ${sectors.length} sectors, ${db['sources.json'].sources.length} sources.`);
}
