// Times are minutes since midnight. A day's window may end after midnight (close <= open).

const HHMM = /^([01]\d|2[0-4]):([0-5]\d)$/;

export function isValidTime(text) {
  const match = HHMM.exec(text ?? '');
  return Boolean(match) && (Number(match[1]) < 24 || match[2] === '00');
}

export function toMinutes(text) {
  const [h, m] = text.split(':').map(Number);
  return h * 60 + m;
}

// "22:00".."02:00" → { start: 1320, end: 1560 }; "00:00".."24:00" → { 0, 1440 }.
export function windowOf({ open, close }) {
  const start = toMinutes(open);
  let end = toMinutes(close);
  if (end <= start) end += 1440;
  return { start, end, length: end - start };
}

// 1560 → "02:00"
export function formatClock(minutes) {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

// 504 → "8h24"; 480 → "8h"; 30 → "30 min"
export function formatDuration(minutes) {
  const total = Math.round(minutes);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
}

// Minutes of [start, end) (may pass midnight, up to 48h) that fall in the night period.
export function nightMinutes(start, end, nightStart, nightEnd) {
  const periods = [];
  // Night period of each calendar day touched by the shift, e.g. 22:00→05:00 (next day).
  for (let day = -1; day <= 2; day += 1) {
    const s = day * 1440 + nightStart;
    const e = nightEnd > nightStart ? day * 1440 + nightEnd : (day + 1) * 1440 + nightEnd;
    periods.push([s, e]);
  }
  return periods.reduce((sum, [s, e]) => sum + Math.max(0, Math.min(end, e) - Math.max(start, s)), 0);
}

// Night work of a shift under `night` ({ startMinute, endMinute, reducedHourMinutes,
// extendAfterNight }): `clock` minutes at night and the `legal` minutes they count as. A shift
// that covers the whole night period keeps earning the night premium after it ends (Súmula
// 60, II, and OJ 388 TST). With the reduced hour (52m30s), 7 clock hours count as 8.
export function nightOf(start, end, night) {
  let clock = nightMinutes(start, end, night.startMinute, night.endMinute);
  if (night.extendAfterNight) {
    for (let day = -1; day <= 1; day += 1) {
      const s = day * 1440 + night.startMinute;
      const e = night.endMinute > night.startMinute ? day * 1440 + night.endMinute : (day + 1) * 1440 + night.endMinute;
      if (start <= s && end > e) clock += end - e;
    }
  }
  const legal = night.reducedHourMinutes ? (clock * 60) / night.reducedHourMinutes : clock;
  return { clock, legal: Math.round(legal), bonus: Math.round(legal - clock) };
}
