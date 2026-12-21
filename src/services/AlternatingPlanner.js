const SHIFT = 720;
const DAY = 1440;
const MAX_WEEKS = 28;

// 12x36 as rotating "lines". A line is a post that needs someone in one or more fixed shifts of
// every day (a 24-hour post: the day and the night shift; a 12-hour post: one shift). Its
// shifts are lived in order (day 1 day shift, day 1 night shift, day 2 day shift…) and its
// people take them in turns: with n people, each works one shift in n. Each shift is followed
// by at least 36 hours of rest, so a two-shift line needs at least 4 people and a one-shift line
// 2. With exactly that, it is classic 12x36: A 7h–19h, B 19h–7h, C 7h–19h, D 19h–7h, then A
// and B again. With more people the extra ones join the rotation, so everybody works fewer
// shifts (what keeps the 12x36 within 40 hours a week on average). With fewer, the turns of
// the missing people stay empty and are reported as uncovered.
//
// A day needing 2 people in a shift has two lines covering it; people fill the lines in order,
// each line up to its minimum, and the extra ones go to the line whose people work most.
export class AlternatingPlanner {
  // Fixed shifts of the day from the longest opening window: one shift for up to 12 hours; two
  // for longer windows (back to back for 24 hours, overlapping for less, both of 12 hours).
  // Times are minutes from midnight and the same every day, so the 36 hours always hold.
  shiftsOf(window, shiftMinutes = SHIFT) {
    if (!window) return [];
    if (window.length <= shiftMinutes) return [{ start: window.start, end: window.end }];
    const first = { start: window.start, end: window.start + shiftMinutes };
    const second = window.length >= 2 * shiftMinutes
      ? { start: window.start + shiftMinutes, end: window.start + 2 * shiftMinutes }
      : { start: window.end - shiftMinutes, end: window.end };
    return [first, second];
  }

  // A fixed shift on a day with its own opening window: the part inside the window, or null.
  clip(shift, window) {
    if (!window) return null;
    const start = Math.max(shift.start, window.start);
    const end = Math.min(shift.end, window.end);
    return end > start ? { start, end } : null;
  }

  // people: [{ id, rank, preference }]; shiftNeed[s]: people fixed shift s needs; shifts: the
  // fixed shifts (shiftsOf). Returns the lines and the weeks after which the rotation repeats.
  plan({ people, shiftNeed = [], shifts = [] }) {
    const need = shifts.map((_, s) => shiftNeed[s] ?? 0);
    const layers = Math.max(0, ...need);
    const lines = [];
    for (let layer = 0; layer < layers; layer += 1) {
      const covered = shifts.map((_, s) => s).filter((s) => need[s] > layer);
      if (covered.length) lines.push({ layer, shifts: covered, minimum: this.minimumPeople(shifts, covered), members: [] });
    }

    const ordered = [...people].sort((a, b) => a.rank - b.rank);
    // Each line up to its minimum, in order, so a short team covers the first lines fully.
    const queue = [...ordered];
    for (const line of lines) while (line.members.length < line.minimum && queue.length) line.members.push(queue.shift());
    // The rest join the line whose people work the most hours, as long as the rotation still
    // repeats within a few months.
    for (const p of queue) {
      const candidates = lines
        .map((line, i) => ({ line, i, load: this.hoursPerPerson(shifts, line, line.members.length) }))
        .sort((a, b) => b.load - a.load || a.i - b.i);
      const pick = candidates.find(({ line }) => this.cycleWeeks(lines.map((l) => (l === line ? { ...l, members: [...l.members, p] } : l))) <= MAX_WEEKS);
      (pick?.line ?? lines[0])?.members.push(p);
    }
    for (const line of lines) {
      line.size = Math.max(line.members.length, line.minimum);
      line.positions = this.arrange(line, shifts);
    }
    return { lines, weeks: this.cycleWeeks(lines), shifts };
  }

  // Fewest people a line needs so that each of them rests 36 hours between shifts.
  minimumPeople(shifts, covered) {
    for (let n = 1; n <= 8; n += 1) if (this.restOk(shifts, covered, n)) return n;
    return 8;
  }

  // Whether every person of a line with n people rests at least 36 hours between shifts.
  restOk(shifts, covered, n) {
    const k = covered.length;
    for (let i = 0; i < k; i += 1) {
      const a = shifts[covered[i]];
      const j = i + n;
      const b = shifts[covered[j % k]];
      if (Math.floor(j / k) * DAY + b.start - a.end < 3 * SHIFT) return false;
    }
    return true;
  }

  hoursPerPerson(shifts, line, n) {
    const minutes = line.shifts.reduce((sum, s) => sum + (shifts[s].end - shifts[s].start), 0) * 7;
    return n > 0 ? minutes / n : Infinity;
  }

  // Weeks after which every line repeats: a line with n positions and k shifts a day repeats
  // after n / gcd(n, 7k) weeks. At least 2, so classic 12x36 shows both parities.
  cycleWeeks(lines) {
    let weeks = 2;
    for (const line of lines) {
      const size = Math.max(line.members.length, line.minimum);
      weeks = lcm(weeks, size / gcd(size, 7 * line.shifts.length));
    }
    return weeks;
  }

  // Order of the people in the rotation (null for an empty position). In classic 12x36 each
  // position keeps its shift (position i works shift i mod k), so people who prefer nights get
  // the night positions and people who prefer days the day ones. A short line leaves its last
  // positions empty: the turns nobody covers.
  arrange(line, shifts) {
    const positions = Array(line.size).fill(null);
    const k = line.shifts.length;
    const fixedShift = line.size % k === 0;
    const isNight = (pos) => {
      const shift = shifts[line.shifts[pos % k]];
      return shift.start >= 18 * 60 || shift.end > DAY;
    };
    const free = (want) => positions.findIndex((x, pos) => x === null && (want === null || !fixedShift || isNight(pos) === want));
    const place = (p, want) => {
      const pos = free(want) >= 0 ? free(want) : free(null);
      positions[pos] = p;
    };
    // Without preferences, people simply take the positions in order (A day, B night, C day…).
    const members = line.members;
    if (!members.some((m) => m.preference === 'late' || m.preference === 'early')) {
      members.forEach((p, i) => { positions[i] = p; });
      return positions;
    }
    for (const p of members.filter((m) => m.preference === 'late')) place(p, true);
    for (const p of members.filter((m) => m.preference === 'early')) place(p, false);
    for (const p of members.filter((m) => m.preference !== 'late' && m.preference !== 'early')) place(p, null);
    return positions;
  }

  // Who works shift `s` of absolute day `day`, per line: [{ person (or null), line }].
  owners(planResult, day, s) {
    const out = [];
    for (const line of planResult.lines) {
      const idx = line.shifts.indexOf(s);
      if (idx < 0) continue;
      out.push({ person: line.positions[(day * line.shifts.length + idx) % line.size], line });
    }
    return out;
  }
}

function gcd(a, b) {
  return b ? gcd(b, a % b) : a;
}

function lcm(a, b) {
  return (a * b) / gcd(a, b);
}
