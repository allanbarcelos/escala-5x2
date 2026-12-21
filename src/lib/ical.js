import { addDays } from '../services/ScheduleCalculator.js';

// iCalendar (RFC 5545) files that phones and calendar apps import. Times are local to
// São Paulo; Brazil has had no daylight saving time since 2019, so one fixed offset is right.
export const TIME_ZONE = 'America/Sao_Paulo';
const CRLF = '\r\n';
const MAX_OCTETS = 75;

const VTIMEZONE = [
  'BEGIN:VTIMEZONE',
  `TZID:${TIME_ZONE}`,
  'BEGIN:STANDARD',
  'DTSTART:19700101T000000',
  'TZOFFSETFROM:-0300',
  'TZOFFSETTO:-0300',
  'TZNAME:-03',
  'END:STANDARD',
  'END:VTIMEZONE',
];

// Text values escape backslash, semicolon, comma and line breaks (RFC 5545 3.3.11).
export function escapeText(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

// Lines longer than 75 octets continue on the next line after a space (RFC 5545 3.1).
// Splits between characters, never inside a multi-byte UTF-8 sequence.
export function foldLine(line) {
  const encoder = new TextEncoder();
  const parts = [];
  let current = '';
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    const limit = parts.length ? MAX_OCTETS - 1 : MAX_OCTETS;
    if (size + bytes > limit) {
      parts.push(current);
      current = '';
      size = 0;
    }
    current += char;
    size += bytes;
  }
  parts.push(current);
  return parts.join(`${CRLF} `);
}

const pad = (n) => String(n).padStart(2, '0');

// Local date-time "YYYYMMDDTHHMMSS" of `minutes` after the midnight of isoDate (may be > 1440).
export function localDateTime(isoDate, minutes) {
  const whole = Math.round(minutes);
  const days = Math.floor(whole / 1440);
  const rest = whole - days * 1440;
  const date = addDays(isoDate, days).replace(/-/g, '');
  return `${date}T${pad(Math.floor(rest / 60))}${pad(rest % 60)}00`;
}

function utcStamp(now) {
  return now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

// UID characters kept to a safe set, so the same shift always gets the same UID and a
// second import updates the event instead of duplicating it.
function safeUid(value) {
  return String(value).replace(/[^A-Za-z0-9._-]/g, '-');
}

// events: [{ uid, date: 'YYYY-MM-DD', start, end (minutes from that day's midnight), summary, description? }]
export function buildCalendar({ name, events, now = new Date() }) {
  const stamp = utcStamp(now);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//escala-5x2//Escala de trabalho//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(name)}`,
    `X-WR-TIMEZONE:${TIME_ZONE}`,
    ...VTIMEZONE,
  ];
  for (const e of events) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${safeUid(e.uid)}@escala-5x2`,
      `DTSTAMP:${stamp}`,
      `DTSTART;TZID=${TIME_ZONE}:${localDateTime(e.date, e.start)}`,
      `DTEND;TZID=${TIME_ZONE}:${localDateTime(e.date, e.end)}`,
      `SUMMARY:${escapeText(e.summary)}`,
    );
    if (e.description) lines.push(`DESCRIPTION:${escapeText(e.description)}`);
    lines.push('TRANSP:OPAQUE', 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join(CRLF) + CRLF;
}
