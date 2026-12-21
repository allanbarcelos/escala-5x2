import { describe, expect, it } from 'vitest';
import { MAX_SCENARIOS, createBackup, parseBackup, sanitizeScenarios, serializeBackup } from './lib/backup.js';
import { addScenario, figuresOf, loadScenarios, removeScenario, renameScenario, saveScenarios, SCENARIOS_KEY } from './features/scenarios/scenarioStore.js';
import { formFor, servicesOn } from './services/__tests__/helpers.js';

const services = servicesOn();
const restore = (d) => services.formState.restore(d);

describe('backup', () => {
  it('round-trips the form and the scenarios', () => {
    const data = formFor(services, 'comercio', 'supermercado', [3, 1]);
    const scenarios = [{ id: 's1', name: 'Com mais uma', savedAt: '2026-12-01T10:00:00.000Z', data }];
    const text = serializeBackup(createBackup({ data, scenarios, now: new Date('2026-12-19T00:00:00Z') }));
    const back = parseBackup(text, restore);
    expect(back.data.employees).toHaveLength(data.employees.length);
    expect(back.data.activityId).toBe('supermercado');
    expect(back.scenarios).toHaveLength(1);
    expect(back.scenarios[0]).toMatchObject({ id: 's1', name: 'Com mais uma' });
    expect(back.exportedAt).toBe('2026-12-19T00:00:00.000Z');
  });

  it('rejects files that are not a backup', () => {
    expect(() => parseBackup('', restore)).toThrow(/vazio/);
    expect(() => parseBackup('{oops', restore)).toThrow(/JSON/);
    expect(() => parseBackup('[]', restore)).toThrow(/não é um backup/);
    expect(() => parseBackup(JSON.stringify({ format: 'other', data: {} }), restore)).toThrow(/não é um backup/);
    expect(() => parseBackup(JSON.stringify({ format: 'escala-5x2-backup', version: 99, data: {} }), restore)).toThrow(/mais nova/);
    expect(() => parseBackup(JSON.stringify({ format: 'escala-5x2-backup', version: 1, data: null }), restore)).toThrow(/formulário/);
    expect(() => parseBackup(JSON.stringify({ format: 'escala-5x2-backup', version: 1, data: {}, scenarios: 'x' }), restore)).toThrow(/cenários/);
  });

  it('cleans scenarios: bad items, duplicate ids, long names, limit', () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ id: `s${i}`, name: 'x'.repeat(100), savedAt: 'bad', data: {} }));
    const list = sanitizeScenarios([null, { id: 's0', data: 1 }, ...many, many[0]]);
    expect(list).toHaveLength(MAX_SCENARIOS);
    expect(list[0].name).toHaveLength(60);
    expect(list[0].savedAt).toBe('1970-01-01T00:00:00.000Z');
  });
});

describe('scenario store', () => {
  it('adds, renames, removes and persists', () => {
    const memory = new Map();
    const storage = { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v) };
    let list = addScenario([], { name: '  ', data: { a: 1 }, id: 'x', now: new Date('2026-12-19T00:00:00Z') });
    expect(list[0].name).toBe('Cenário 1');
    list = renameScenario(list, 'x', 'Natal');
    expect(saveScenarios(list, storage)).toBe(true);
    expect(memory.has(SCENARIOS_KEY)).toBe(true);
    expect(loadScenarios(storage)[0].name).toBe('Natal');
    expect(removeScenario(list, 'x')).toEqual([]);
    const full = Array.from({ length: MAX_SCENARIOS }, (_, i) => ({ id: String(i) }));
    expect(() => addScenario(full, { name: 'a', data: {} })).toThrow(/20/);
  });

  it('computes comparison figures from a result', () => {
    const data = formFor(services, 'comercio', 'supermercado', [3, 1]);
    const figures = figuresOf(services.calculator.calculate(data));
    expect(figures.people).toBe(4);
    expect(figures.coverage).toBeGreaterThan(0);
    expect(figures.coverage).toBeLessThanOrEqual(1);
    expect(Number.isFinite(figures.overtimeCost)).toBe(true);
    expect(figuresOf(services.calculator.calculate(services.formDefaults.defaults()))).toBeNull();
  });
});
