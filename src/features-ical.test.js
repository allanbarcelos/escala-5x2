import { describe, expect, it } from 'vitest';
import { buildCalendar, escapeText, foldLine, localDateTime } from './lib/ical.js';

const NOW = new Date('2026-12-19T15:04:05.123Z');

describe('iCalendar', () => {
  it('escapes text values', () => {
    expect(escapeText('a,b;c\\d\ne')).toBe('a\\,b\\;c\\\\d\\ne');
  });

  it('folds long lines at 75 octets without splitting characters', () => {
    const line = `DESCRIPTION:${'ção'.repeat(40)}`;
    const folded = foldLine(line);
    const parts = folded.split('\r\n');
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) expect(new TextEncoder().encode(p).length).toBeLessThanOrEqual(75);
    for (const p of parts.slice(1)) expect(p.startsWith(' ')).toBe(true);
    expect(parts.map((p, i) => (i ? p.slice(1) : p)).join('')).toBe(line);
    expect(foldLine('SHORT:x')).toBe('SHORT:x');
  });

  it('writes a calendar with CRLF and a shift crossing midnight', () => {
    const ics = buildCalendar({
      name: 'Escala de Ana',
      now: NOW,
      events: [{ uid: 'e1 2026-12-31', date: '2026-12-31', start: 22 * 60, end: 30 * 60, summary: 'Trabalho, noite', description: 'Feriado: Confraternização' }],
    });
    expect(ics.endsWith('\r\n')).toBe(true);
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
    const lines = ics.split('\r\n');
    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(lines).toContain('VERSION:2.0');
    expect(lines).toContain('TZID:America/Sao_Paulo');
    expect(lines).toContain('DTSTART;TZID=America/Sao_Paulo:20261231T220000');
    expect(lines).toContain('DTEND;TZID=America/Sao_Paulo:20270101T060000');
    expect(lines).toContain('DTSTAMP:20261219T150405Z');
    expect(lines).toContain('SUMMARY:Trabalho\\, noite');
    expect(lines).toContain('UID:e1-2026-12-31@escala-5x2');
    expect(lines.filter((l) => l === 'BEGIN:VEVENT')).toHaveLength(1);
  });

  it('computes local date-times', () => {
    expect(localDateTime('2026-02-28', 0)).toBe('20260228T000000');
    expect(localDateTime('2026-02-28', 1440 + 90)).toBe('20260301T013000');
  });
});
