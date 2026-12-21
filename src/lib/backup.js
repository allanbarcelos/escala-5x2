// Full backup of what this site keeps in the browser: the form and the saved scenarios.
// The file is built and read locally; nothing is uploaded.
export const BACKUP_FORMAT = 'escala-5x2-backup';
export const BACKUP_VERSION = 1;
export const MAX_SCENARIOS = 20;
export const MAX_SCENARIO_NAME = 60;
export const MAX_BACKUP_BYTES = 5 * 1024 * 1024;

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

// Saved scenarios in a valid shape: { id, name, savedAt, data }, at most MAX_SCENARIOS, unique ids.
// Anything else is dropped. `restore` (FormStateService.restore) cleans each scenario's form.
export function sanitizeScenarios(list, restore = (data) => data) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const scenarios = [];
  for (const s of list) {
    if (!isObject(s) || !isObject(s.data) || typeof s.id !== 'string' || !s.id || seen.has(s.id)) continue;
    seen.add(s.id);
    const name = String(s.name ?? '').trim().slice(0, MAX_SCENARIO_NAME) || 'Cenário sem nome';
    const savedAt = typeof s.savedAt === 'string' && !Number.isNaN(Date.parse(s.savedAt)) ? s.savedAt : new Date(0).toISOString();
    scenarios.push({ id: s.id, name, savedAt, data: restore(s.data) });
    if (scenarios.length === MAX_SCENARIOS) break;
  }
  return scenarios;
}

export function createBackup({ data, scenarios = [], now = new Date() }) {
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: now.toISOString(), data, scenarios };
}

export function serializeBackup(backup) {
  return JSON.stringify(backup, null, 2);
}

// Reads a backup file's text. Returns { data, scenarios, exportedAt }; throws an Error with a
// message for the user when the file is not a backup of this site.
export function parseBackup(text, restore = (data) => data) {
  if (typeof text !== 'string' || !text.trim()) throw new Error('O arquivo está vazio.');
  if (text.length > MAX_BACKUP_BYTES) throw new Error('Arquivo grande demais (máximo de 5 MB).');
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('O arquivo não é um backup válido (JSON ilegível).');
  }
  if (!isObject(parsed) || parsed.format !== BACKUP_FORMAT) throw new Error('Este arquivo não é um backup da Escala 5x2.');
  if (!Number.isInteger(parsed.version) || parsed.version > BACKUP_VERSION) {
    throw new Error('Este backup foi feito por uma versão mais nova do site. Atualize a página e tente de novo.');
  }
  if (!isObject(parsed.data)) throw new Error('O backup não tem os dados do formulário.');
  if (parsed.scenarios !== undefined && !Array.isArray(parsed.scenarios)) throw new Error('A lista de cenários do backup está corrompida.');
  return {
    data: restore(parsed.data),
    scenarios: sanitizeScenarios(parsed.scenarios ?? [], restore),
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : null,
  };
}
