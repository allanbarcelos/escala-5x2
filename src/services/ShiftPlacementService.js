import { levelIntervals, peakOf, shortfallMinutes } from '../lib/demand.js';
import { nightOf } from '../lib/time.js';

const STEP = 15;
// A break starts at least this long after arriving and ends this long before leaving.
const BREAK_MARGIN = 60;

// Turns (slots) of a day and the placement of the people present on it, for one role.
//
// A day open for `length` minutes is covered by `slots` consecutive turns of `span` minutes
// (work + break): slot 0 opens, the last slot closes, the others are spread in between. Each
// of the people needed at a moment is a "layer" with one person in each turn it needs.
//
// Everybody has a home slot (their fixed turn). On the day, people may move to another slot
// only to fill a hole and only if that keeps the rest from yesterday's and tomorrow's shifts.
// Holes that remain are covered with overtime by the neighbours in the layer (within the daily
// cap, the 10-hour day, their weekly allowance and the rest), with the break recomputed for
// the longer day, and what is left is reported as uncovered.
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

  // Turns of a day and which of them each "layer" needs. The i-th person needed at a time is
  // layer i: it covers the hours where the demand exceeds i, with the fewest turns that cover
  // them. With the same demand all day every layer takes every turn; a lunch band adds a layer
  // that only takes the turn covering lunch. need[s] is how many people turn s needs.
  dayNeed(window, span, demand) {
    const peak = peakOf(demand);
    const slots = window && peak > 0 ? this.slotsPerLayer(window.length, span) : 1;
    const times = window
      ? Array.from({ length: slots }, (_, s) => {
        const start = this.slotStart(window, slots, s, span);
        return { slot: s, start, end: start + span };
      })
      : [];
    const need = Array(slots).fill(0);
    const layers = [];
    for (let level = 0; level < peak; level += 1) {
      const intervals = levelIntervals(demand, level);
      const chosen = new Set();
      for (const interval of intervals) {
        let pos = interval.start;
        while (pos < interval.end) {
          // Of the turns covering this moment, the one that reaches furthest.
          const pick = times.filter((t) => t.start <= pos && t.end > pos).sort((a, b) => b.end - a.end)[0]
            ?? times.filter((t) => t.start > pos && t.start < interval.end).sort((a, b) => a.start - b.start)[0];
          if (!pick) break;
          chosen.add(pick.slot);
          pos = pick.end;
        }
      }
      const layerSlots = [...chosen].sort((a, b) => a - b);
      for (const slot of layerSlots) need[slot] += 1;
      layers.push({ intervals, slots: layerSlots });
    }
    return { slots, times, need, layers, required: need.reduce((sum, n) => sum + n, 0) };
  }

  // window: { start, end, length } in minutes from this day's midnight; span: the role's full
  // shift for this window; demand: the day's segments (see lib/demand.js), or minStaff for the
  // same number of people all day; workers: [{ id, rank, work, slot, previousEnd,
  // previousRequired, nextStart, nextRequired, overtimeBudget, noNight }] where slot is the turn
  // they work today, previousEnd the end of their last shift and nextStart the start of their
  // next one (relative to this day's midnight), with the rest each gap must keep (11 hours, plus
  // 24 hours for each rest day in between: Súmula 110 TST); overtimeBudget the overtime left in
  // their week; noNight forbids night work (minors).
  placeDay({ window, minStaff = 0, demand, workers, limits, span }) {
    const result = { shifts: [], required: 0, present: workers.length, gapMinutes: 0, overtimeMinutes: 0, uncoveredMinutes: 0, breakGapMinutes: 0 };
    if (!window || window.length <= 0) return result;
    const needs = demand ?? (minStaff > 0 ? [{ start: window.start, end: window.end, staff: minStaff }] : []);

    const { slots, need, layers } = this.dayNeed(window, span, needs);
    result.required = need.reduce((sum, n) => sum + n, 0);
    const people = workers.map((w) => {
      const work = this.limitsService.workThatFits(limits, w.work, window.length);
      return {
        ...w,
        work,
        span: this.limitsService.spanFor(limits, work),
        slot: Math.min(w.slot ?? 0, slots - 1),
        overtimeBudget: w.overtimeBudget ?? Infinity,
      };
    });
    const timesFor = (p, slot) => {
      const start = this.slotStart(window, slots, slot, span, p.span);
      return { start, end: start + p.span };
    };
    const legalAt = (p, start, end) => (p.previousEnd == null || start - p.previousEnd >= (p.previousRequired ?? limits.interShiftMinutes))
      && (p.nextStart == null || p.nextStart - end >= (p.nextRequired ?? limits.interShiftMinutes))
      && (!p.noNight || nightOf(start, end, limits.night).clock === 0);

    // Group by turn, then lend people from crowded turns to turns short of people.
    const bySlot = Array.from({ length: slots }, (_, s) => people.filter((p) => p.slot === s));
    for (let s = 0; s < slots; s += 1) {
      while (bySlot[s].length < need[s]) {
        const legal = (p) => {
          const t = timesFor(p, s);
          return legalAt(p, t.start, t.end);
        };
        const donor = this.findDonor({ bySlot, slot: s, need, legal });
        if (!donor) break;
        bySlot[donor.from].splice(bySlot[donor.from].indexOf(donor.person), 1);
        bySlot[s].push(donor.person);
      }
    }

    // Shifts: in each turn, the people with the longest day hold the layers that need the turn
    // (lowest layer first), so a part-time contract does not leave a hole that a full-time
    // colleague on the same turn could have covered; the rest reinforce it.
    const layerShifts = layers.map(() => []);
    bySlot.forEach((group, s) => {
      const layersHere = layers.map((layer, i) => (layer.slots.includes(s) ? i : -1)).filter((i) => i >= 0);
      [...group].sort((a, b) => b.work - a.work || a.rank - b.rank).forEach((p, k) => {
        const { start, end } = timesFor(p, s);
        const layer = layersHere[k] ?? -1;
        const shift = { employeeId: p.id, person: p, start, end, work: p.work, breakMinutes: this.limitsService.breakFor(limits, p.work), overtime: 0, layer, slot: s, extra: layer < 0 };
        result.shifts.push(shift);
        if (layer >= 0) layerShifts[layer].push(shift);
      });
    });

    layers.forEach((layer, i) => this.coverLayer({ shifts: layerShifts[i], intervals: layer.intervals, limits, legalAt, result }));
    this.placeBreaks(result.shifts, limits);
    result.breakGapMinutes = Math.max(0, shortfallMinutes(needs, this.presence(result.shifts)) - result.uncoveredMinutes);
    result.shifts = result.shifts.map(({ person: _person, ...shift }) => shift);
    return result;
  }

  findDonor({ bySlot, slot, need, legal }) {
    // Nearest turns first; a donor turn keeps the people it needs.
    const order = bySlot.map((_, s) => s).filter((s) => s !== slot).sort((a, b) => Math.abs(a - slot) - Math.abs(b - slot));
    for (const from of order) {
      if (bySlot[from].length <= need[from]) continue;
      const person = [...bySlot[from]].sort((a, b) => b.rank - a.rank).find(legal);
      if (person) return { from, person };
    }
    return null;
  }

  // Finds the hours of one layer that its shifts leave empty and covers them with overtime
  // from the neighbouring shifts.
  coverLayer({ shifts: layerShifts, intervals, limits, legalAt, result }) {
    const shifts = [...layerShifts].sort((a, b) => a.start - b.start);
    const holes = [];
    for (const interval of intervals) {
      let cursor = interval.start;
      for (const s of shifts) {
        if (s.end <= cursor) continue;
        if (s.start >= interval.end) break;
        if (s.start > cursor) holes.push({ start: cursor, end: s.start });
        cursor = Math.max(cursor, s.end);
      }
      if (cursor < interval.end) holes.push({ start: cursor, end: interval.end });
    }

    for (const hole of holes) {
      const length = hole.end - hole.start;
      result.gapMinutes += length;
      let left = length;
      // The shift that ends where the hole starts stays longer...
      const before = shifts.find((s) => s.end === hole.start);
      if (before) left -= this.extend(before, left, 'end', limits, legalAt);
      // ...and the one that starts where it ends comes earlier.
      const after = shifts.find((s) => s.start === hole.end);
      if (after && left > 0) left -= this.extend(after, left, 'start', limits, legalAt);
      result.uncoveredMinutes += left;
    }
    result.overtimeMinutes = result.shifts.reduce((sum, s) => sum + s.overtime, 0);
  }

  // Stretches a shift by up to `wanted` clock minutes at its end or start and returns how many
  // it covered. The longer day may need a longer break (art. 71), which also takes clock time,
  // so the overtime is the stretch minus the extra break. Limits: the daily overtime cap with
  // the reduced night hour counted, the 10-hour day, the person's weekly allowance and the rest
  // before and after (tried in 15-minute steps).
  extend(shift, wanted, side, limits, legalAt) {
    const p = shift.person;
    const allowance = Math.min(limits.overtimeCap, p.overtimeBudget + shift.overtime);
    for (let stretch = wanted; stretch > 0; stretch = stretch > STEP ? stretch - STEP : 0) {
      const clock = shift.end - shift.start + stretch;
      const plan = this.overtimeFor(limits, shift.work, clock);
      if (!plan || plan.overtime <= shift.overtime) continue;
      const start = side === 'start' ? shift.start - stretch : shift.start;
      const end = side === 'end' ? shift.end + stretch : shift.end;
      const legalOvertime = plan.overtime + nightOf(start, end, limits.night).bonus;
      if (legalOvertime > allowance) continue;
      if (shift.work + plan.overtime > limits.dailyTotalCap) continue;
      if (!legalAt(p, start, end)) continue;
      p.overtimeBudget -= plan.overtime - shift.overtime;
      Object.assign(shift, { start, end, overtime: plan.overtime, breakMinutes: plan.breakMinutes });
      return stretch;
    }
    return 0;
  }

  // Overtime and break of a shift of `work` regular minutes stretched to `clock` minutes, or
  // null when no split fits exactly (the break would make it longer).
  overtimeFor(limits, work, clock) {
    for (let overtime = Math.max(0, clock - work); overtime >= 0; overtime -= 1) {
      const span = this.limitsService.spanFor(limits, work + overtime);
      if (span === clock) return { overtime, breakMinutes: this.limitsService.breakFor(limits, work + overtime) };
      if (span < clock) return null;
    }
    return null;
  }

  // Staggers the breaks of the people on the same turn around the middle of their shifts, so
  // the post is not left empty while everybody eats at once.
  placeBreaks(shifts, limits) {
    const bySlot = new Map();
    for (const s of shifts) bySlot.set(s.slot, [...(bySlot.get(s.slot) ?? []), s]);
    for (const group of bySlot.values()) {
      group.sort((a, b) => a.start - b.start || a.employeeId.localeCompare(b.employeeId)).forEach((s, k) => {
        const pause = limits.breakInsideShift ? s.breakMinutes : s.breakMinutes;
        if (!pause) return;
        const offset = k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2) * pause;
        const middle = s.start + Math.floor((s.end - s.start - pause) / 2);
        const low = s.start + Math.min(BREAK_MARGIN, Math.floor((s.end - s.start - pause) / 2));
        const high = s.end - pause - Math.min(BREAK_MARGIN, Math.floor((s.end - s.start - pause) / 2));
        s.breakStart = Math.max(low, Math.min(high, middle + offset));
      });
    }
  }

  // Presence of each shift without its break: [{ start, end }].
  presence(shifts) {
    return shifts.flatMap((s) => (s.breakStart == null || !s.breakMinutes
      ? [{ start: s.start, end: s.end }]
      : [{ start: s.start, end: s.breakStart }, { start: s.breakStart + s.breakMinutes, end: s.end }]));
  }
}
