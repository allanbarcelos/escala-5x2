import { isValidTime, windowOf } from './time.js';

// How many people of a role must be present at each moment of a day.
//
// A role needs `minStaff` people during the whole opening window, except inside its bands
// ({ from: 'HH:MM', to: 'HH:MM', staff }), where the band's count applies instead (higher for a
// lunch peak, lower for a quiet night). Where bands overlap, the highest count wins. A band
// that ends at or before it starts passes midnight, like the opening hours.
//
// A day's demand is a list of segments { start, end, staff } covering its window, in the
// window's minutes (from that day's midnight, possibly past 1440).

export function bandsOf(role) {
  return (role?.bands ?? []).filter((b) => b && isValidTime(b.from) && isValidTime(b.to) && b.from !== b.to && b.staff >= 0);
}

// Whether a role needs anyone at any time.
export function hasDemand(role) {
  return (role?.minStaff ?? 0) > 0 || bandsOf(role).some((b) => b.staff > 0);
}

export function demandOf(window, role) {
  if (!window || window.length <= 0) return [];
  // Each band on the window's timeline: the window may start late and pass midnight, so the
  // band is also tried one day earlier and one day later.
  const pieces = bandsOf(role).flatMap((band) => {
    const { start, end } = windowOf({ open: band.from, close: band.to });
    return [-1440, 0, 1440]
      .map((shift) => ({ start: Math.max(window.start, start + shift), end: Math.min(window.end, end + shift), staff: band.staff }))
      .filter((p) => p.end > p.start);
  });
  const cuts = [...new Set([window.start, window.end, ...pieces.flatMap((p) => [p.start, p.end])])].sort((a, b) => a - b);
  const segments = [];
  for (let i = 0; i < cuts.length - 1; i += 1) {
    const [start, end] = [cuts[i], cuts[i + 1]];
    const inside = pieces.filter((p) => p.start <= start && p.end >= end);
    const staff = inside.length ? Math.max(...inside.map((p) => p.staff)) : (role?.minStaff ?? 0);
    const last = segments.at(-1);
    if (last && last.staff === staff) last.end = end;
    else segments.push({ start, end, staff });
  }
  return segments;
}

export function peakOf(segments, from = -Infinity, to = Infinity) {
  return segments.reduce((max, s) => (s.end > from && s.start < to ? Math.max(max, s.staff) : max), 0);
}

// Person-minutes the day needs.
export function demandMinutes(segments) {
  return segments.reduce((sum, s) => sum + (s.end - s.start) * s.staff, 0);
}

// Merged intervals where more than `level` people are needed (the `level`-th person's hours).
export function levelIntervals(segments, level) {
  const intervals = [];
  for (const s of segments) {
    if (s.staff <= level) continue;
    const last = intervals.at(-1);
    if (last && last.end === s.start) last.end = s.end;
    else intervals.push({ start: s.start, end: s.end });
  }
  return intervals;
}

// Person-minutes needed but not present: `shifts` are [{ start, end }] in the same minutes.
export function shortfallMinutes(segments, shifts) {
  const cuts = [...new Set([
    ...segments.flatMap((s) => [s.start, s.end]),
    ...shifts.flatMap((s) => [s.start, s.end]),
  ])].sort((a, b) => a - b);
  let missing = 0;
  for (let i = 0; i < cuts.length - 1; i += 1) {
    const [start, end] = [cuts[i], cuts[i + 1]];
    const needed = segments.find((s) => s.start <= start && s.end >= end)?.staff ?? 0;
    if (!needed) continue;
    const present = shifts.filter((s) => s.start <= start && s.end >= end).length;
    missing += Math.max(0, needed - present) * (end - start);
  }
  return missing;
}
