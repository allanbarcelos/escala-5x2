// Turns (slots) of a day and the placement of the people present on it, for one role.
//
// A day open for `length` minutes is covered by `slots` consecutive turns of `span` minutes
// (work + break): slot 0 opens, the last slot closes, the others are spread in between. Each
// of the minStaff people needed at every moment is a "layer" with one person per slot.
//
// Everybody has a home slot (their fixed turn). On the day, people may move to another slot
// only to fill a hole and only if that keeps 11 hours from yesterday's and tomorrow's shifts.
// Holes that remain are covered with overtime by the neighbours in the layer (up to the daily
// cap, again keeping the 11 hours), and what is left is reported as uncovered.
export class ShiftPlacementService {
  constructor(limitsService) {
    this.limitsService = limitsService;
  }

  // Turns needed to cover a window of `length` minutes with one person at a time.
  slotsPerLayer(length, span) {
    if (length <= 0) return 0;
    if (span <= 0) return Infinity;
    return Math.ceil(length / span);
  }

  // People needed on a day for full coverage without overtime.
  required(length, span, minStaff) {
    return minStaff > 0 ? minStaff * this.slotsPerLayer(length, span) : 0;
  }

  // Start of a slot for a person whose shift lasts `personSpan`: the first slot starts at
  // opening, the last ends at closing, the middle ones are centred on their share of the day.
  slotStart(window, slots, slot, span, personSpan = span) {
    if (slots <= 1 || slot <= 0) return window.start;
    if (slot >= slots - 1) return window.end - personSpan;
    const centre = window.start + span / 2 + (slot * (window.length - span)) / (slots - 1);
    return Math.round(centre - personSpan / 2);
  }

  // The slot of a day with `slotsToday` slots that a team with home slot `team` (out of
  // `teams`) works: the same index when the day has as many slots, else the proportional one.
  mapSlot(team, teams, slotsToday) {
    if (slotsToday <= 1 || teams <= 1) return 0;
    if (slotsToday === teams) return team;
    return Math.round((team * (slotsToday - 1)) / (teams - 1));
  }

  // window: { start, end, length } in minutes from this day's midnight; span: the role's full
  // shift for this window; workers: [{ id, rank, work, slot, previousEnd, nextStart }] where
  // slot is the slot of this day they belong to, previousEnd the end of their last shift and
  // nextStart the opening of the next day they work, both relative to this day's midnight.
  placeDay({ window, minStaff, workers, limits, span }) {
    const result = { shifts: [], required: 0, present: workers.length, gapMinutes: 0, overtimeMinutes: 0, uncoveredMinutes: 0 };
    if (!window || window.length <= 0) return result;

    const slots = minStaff > 0 ? this.slotsPerLayer(window.length, span) : 1;
    result.required = minStaff > 0 ? minStaff * slots : 0;
    const people = workers.map((w) => {
      const work = this.limitsService.workThatFits(limits, w.work, window.length);
      return { ...w, work, span: this.limitsService.spanFor(limits, work), slot: Math.min(w.slot ?? 0, slots - 1) };
    });
    const timesFor = (p, slot) => {
      const start = this.slotStart(window, slots, slot, span, p.span);
      return { start, end: start + p.span };
    };
    const legalAt = (p, start, end) => (p.previousEnd == null || start - p.previousEnd >= limits.interShiftMinutes)
      && (p.nextStart == null || p.nextStart - end >= limits.interShiftMinutes);

    // Group by home slot, then lend people from crowded slots to slots short of people.
    const bySlot = Array.from({ length: slots }, (_, s) => people.filter((p) => p.slot === s).sort((a, b) => a.rank - b.rank));
    for (let s = 0; s < slots && minStaff > 0; s += 1) {
      while (bySlot[s].length < minStaff) {
        const legal = (p) => {
          const t = timesFor(p, s);
          return legalAt(p, t.start, t.end);
        };
        const donor = this.findDonor({ bySlot, slot: s, minStaff, legal });
        if (!donor) break;
        bySlot[donor.from].splice(bySlot[donor.from].indexOf(donor.person), 1);
        bySlot[s].push(donor.person);
      }
    }

    // Shifts: the first minStaff people of each slot are the layers, the rest reinforce it.
    const layers = Array.from({ length: Math.max(1, minStaff) }, () => Array(slots).fill(null));
    bySlot.forEach((group, s) => group.forEach((p, i) => {
      const { start, end } = timesFor(p, s);
      const extra = minStaff === 0 || i >= minStaff;
      const shift = { employeeId: p.id, person: p, start, end, work: p.work, breakMinutes: this.breakOf(limits, p.work), overtime: 0, layer: i, slot: s, extra };
      result.shifts.push(shift);
      if (!extra) layers[i][s] = shift;
    }));

    if (minStaff > 0) {
      for (const layer of layers) this.coverLayer({ layer, window, limits, legalAt, result });
    }
    result.shifts = result.shifts.map(({ person: _person, ...shift }) => shift);
    return result;
  }

  findDonor({ bySlot, slot, minStaff, legal }) {
    // Nearest slots first; a donor slot keeps at least minStaff people.
    const order = bySlot.map((_, s) => s).filter((s) => s !== slot).sort((a, b) => Math.abs(a - slot) - Math.abs(b - slot));
    for (const from of order) {
      if (bySlot[from].length <= minStaff) continue;
      const person = [...bySlot[from]].reverse().find(legal);
      if (person) return { from, person };
    }
    return null;
  }

  // Finds the holes of one layer and covers them with overtime from the neighbours.
  coverLayer({ layer, window, limits, legalAt, result }) {
    const shifts = layer.filter(Boolean).sort((a, b) => a.start - b.start);
    if (!shifts.length) {
      result.gapMinutes += window.length;
      result.uncoveredMinutes += window.length;
      return;
    }
    const holes = [];
    let cursor = window.start;
    for (const s of shifts) {
      if (s.start > cursor) holes.push({ start: cursor, end: s.start });
      cursor = Math.max(cursor, s.end);
    }
    if (cursor < window.end) holes.push({ start: cursor, end: window.end });

    for (const hole of holes) {
      const length = hole.end - hole.start;
      result.gapMinutes += length;
      let left = length;
      // The shift that ends where the hole starts stays longer...
      const before = shifts.find((s) => s.end === hole.start);
      if (before) {
        const extra = this.extension(Math.min(left, limits.overtimeCap - before.overtime), (x) => legalAt(before.person, before.start, before.end + x));
        before.end += extra;
        before.overtime += extra;
        left -= extra;
      }
      // ...and the one that starts where it ends comes earlier.
      const after = shifts.find((s) => s.start === hole.end);
      if (after && left > 0) {
        const extra = this.extension(Math.min(left, limits.overtimeCap - after.overtime), (x) => legalAt(after.person, after.start - x, after.end));
        after.start -= extra;
        after.overtime += extra;
        left -= extra;
      }
      result.overtimeMinutes += length - left;
      result.uncoveredMinutes += left;
    }
  }

  // Longest extension up to `wanted` minutes that keeps the 11 hours (tried in 15-minute steps).
  extension(wanted, isLegal) {
    for (let extra = Math.max(0, wanted); extra > 0; extra = extra > 15 ? extra - 15 : 0) {
      if (isLegal(extra)) return extra;
    }
    return 0;
  }

  breakOf(limits, work) {
    return limits.breakInsideShift ? 0 : this.limitsService.breakFor(limits, work);
  }
}
