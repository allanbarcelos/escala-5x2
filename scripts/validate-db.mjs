// Validates the JSON database before every build: dates, references between tables, sector
// hours and roles, and that every compliance issue has a text.
// Usage: node scripts/validate-db.mjs
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const DB_DIR = join(import.meta.dirname, '..', 'src', 'db');
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$|^24:00$/;
const SOURCE_LINK = /\(source:([\w-]+)\)/g;
const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const ISSUE_CODES = ['restDays', 'dailyLimit', 'weeklyLimit', 'overtimeCap', 'interShift', 'sunday', 'unavailable', 'contractAboveLimit', 'fewerDays', 'noEmployees', 'uncovered'];
const EXPIRY_WARNING_DAYS = 60;

const db = Object.fromEntries(
  readdirSync(DB_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => [f, JSON.parse(readFileSync(join(DB_DIR, f), 'utf8'))]),
);

const errors = [];
const warnings = [];
const sourceIds = new Set(db['sources.json'].sources.map((s) => s.id));
const content = db['content.json'];
const calloutIds = new Set(content.callouts.map((c) => c.id));
const regimeIds = new Set(db['regimes.json'].regimes.map((r) => r.id));

// Dates, sources and source links anywhere in the database.
function walk(node, path) {
  if (Array.isArray(node)) {
    node.forEach((child, i) => walk(child, `${path}[${i}]`));
    return;
  }
  if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      const here = `${path}.${key}`;
      if ((key === 'validFrom' || key === 'validTo') && !ISO_DATE.test(value)) errors.push(`${here}: "${value}" is not YYYY-MM-DD`);
      if (key === 'source' && typeof value === 'string' && !sourceIds.has(value)) errors.push(`${here}: unknown source "${value}"`);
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

// Required single-version tables in labor-rules.json.
const rules = db['labor-rules.json'];
for (const table of ['workweek', 'overtime', 'breaks', 'sundayRotation', 'nightWork', 'minimumWage']) {
  if (!Array.isArray(rules[table]) || !rules[table].length) errors.push(`labor-rules.json: table "${table}" is missing or empty`);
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
for (const r of db['regimes.json'].regimes) {
  if (!['rest-days', 'alternating'].includes(r.kind)) errors.push(`regimes.json: "${r.id}" has unknown kind "${r.kind}"`);
  if (r.kind === 'alternating' && !(r.shiftMinutes > 0)) errors.push(`regimes.json: "${r.id}" needs shiftMinutes`);
  if (r.callout && !calloutIds.has(r.callout)) errors.push(`regimes.json: "${r.id}" uses unknown callout "${r.callout}"`);
}

// Sectors and activities.
const seen = new Set();
for (const sector of db['sectors.json'].sectors) {
  if (seen.has(sector.id)) errors.push(`sectors.json: duplicate sector "${sector.id}"`);
  seen.add(sector.id);
  for (const id of sector.callouts ?? []) if (!calloutIds.has(id)) errors.push(`sectors.json: ${sector.id} uses unknown callout "${id}"`);
  const activityIds = new Set();
  for (const a of sector.activities ?? []) {
    const where = `sectors.json: ${sector.id}/${a.id}`;
    if (activityIds.has(a.id)) errors.push(`${where}: duplicate activity`);
    activityIds.add(a.id);
    for (const id of a.callouts ?? []) if (!calloutIds.has(id)) errors.push(`${where}: unknown callout "${id}"`);
    for (const id of a.regimes ?? []) if (!regimeIds.has(id)) errors.push(`${where}: unknown regime "${id}"`);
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
for (const c of content.callouts) if (!c.text && !c.items?.length) errors.push(`content.json: callout "${c.id}" has no text`);

// Rules that end soon, so they can be renewed in time.
const today = new Date().toISOString().slice(0, 10);
const soon = new Date(Date.now() + EXPIRY_WARNING_DAYS * 86400000).toISOString().slice(0, 10);
for (const table of ['workweek', 'overtime', 'breaks', 'sundayRotation', 'nightWork', 'minimumWage']) {
  const latest = [...(rules[table] ?? [])].sort((a, b) => (a.validFrom ?? '').localeCompare(b.validFrom ?? '')).at(-1);
  if (latest?.validTo && latest.validTo <= soon) warnings.push(`labor-rules.json.${table}: latest version ends on ${latest.validTo}${latest.validTo < today ? ' (expired)' : ''}`);
}

for (const w of warnings) console.warn(`⚠ ${w}`);
if (errors.length) {
  console.error(`Database has ${errors.length} error(s):`);
  for (const e of errors) console.error(`  ✗ ${e}`);
  process.exit(1);
}
console.log(`Database OK: ${Object.keys(db).length} files, ${db['sectors.json'].sectors.reduce((s, x) => s + x.activities.length, 0)} activities in ${db['sectors.json'].sectors.length} sectors, ${sourceIds.size} sources.`);
