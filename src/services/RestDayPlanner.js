const SUNDAY = 6;
const SHORTAGE_WEIGHT = 1000;
// A turn short of people while the day as a whole is not can often be fixed by lending someone
// from another turn, so it weighs less than a real shortage.
const TEAM_SHORTAGE_WEIGHT = 300;
// Squared term: one day missing 4 people is worse than four days missing 1 (a spread shortage
// can still be covered by overtime from those present, and customers notice it less).
const SHORTAGE_SPREAD_WEIGHT = 60;
const ADJACENT_REST_BONUS = 0.4;
// Working a day in a turn other than one's own: allowed only when it removes a shortage, so it
// costs more than any surplus or rest-day arrangement but less than a missing person.
const SWITCH_PENALTY = 40;
const MINUTES_PER_DAY = 1440;
const REST = -1;
const DAYS = [0, 1, 2, 3, 4, 5, 6];

// Chooses, week by week, which days each person of one role works, so that every day has
// as close as possible to the people it needs. Hard rules (never broken):
//   - closed days, unavailable days and the fixed rest day are rest days;
//   - nobody works more than `workDays` days a week (so the legal rest days are kept);
//   - each person rests on Sunday at least once every `sundayWeeks` weeks (their own
//     `sundayWeeks` when shorter: every other week for women), staggered between people;
//   - between two shifts there are 11 hours, plus 24 hours for each rest day in between (the
//     weekly rest is 24 h + 11 h: Súmula 110 TST). With `times` (start and end of each turn on
//     each day) that is checked for any two consecutive work days, rest days in between or not;
//     without it, the person's forbidBoth[d] forbids working day d and the next one;
//   - nobody works more than `maxConsecutive` days in a row, across weeks (OJ 410 SDI-1 TST);
//   - people with `noNight` never work a turn marked in `nightTurns[d][team]`.
// When the rules leave fewer allowed days than `workDays`, the person works fewer days.
// Soft goals, in this order: no shortage on the day; no shortage in each turn (team); people
// in their own turn (someone may work another turn on a day when that removes a shortage);
// extra people spread over the days; Saturdays and Sundays shared fairly; rest days together.
export class RestDayPlanner {
  // people: [{ id, rank, team?, unavailableDays: bool[7], fixedRestDay: -1..6, forbidBoth?: bool[7],
  // sundayWeeks?, noNight? }]
  // teamNeed[team][day]: people each team needs (one team if omitted: pass `need` instead);
  // open: bool[7]
  // returns weeks[w][personId] = bool[7] (true = works)
  plan(input) {
    return this.planTurns(input).map((week) => Object.fromEntries(Object.entries(week).map(([id, row]) => [id, row.map((t) => t !== REST)])));
  }

  // Same as plan(), with the turn each person works: weeks[w][personId] = (turn | -1)[7].
  // times[d][team] = { start, end } (minutes from day d's midnight) or null on a closed day;
  // interShiftMinutes: the 11 hours.
  planTurns({ people, need, teamNeed = [need], open, workDays, weeks, sundayWeeks, times = null, interShiftMinutes = 660, maxConsecutive = 7, nightTurns = null, restDays = 7 - workDays }) {
    const total = DAYS.map((d) => teamNeed.reduce((sum, t) => sum + t[d], 0));
    const state = {
      teamNeed,
      total,
      times,
      interShiftMinutes,
      maxConsecutive,
      restDays,
      nightTurns,
      switching: Boolean(times) && teamNeed.length > 1,
      // Saturdays and Sundays worked so far by each person, to share them fairly.
      weekend: new Map(people.map((p) => [p.id, [0, 0]])),
    };
    const forcedRest = (week) => new Map(people.map((p) => {
      const rest = DAYS.map((d) => !open[d] || Boolean(p.unavailableDays?.[d]) || p.fixedRestDay === d);
      const every = Math.min(sundayWeeks || Infinity, p.sundayWeeks || Infinity);
      if (open[SUNDAY] && Number.isFinite(every) && every > 0 && p.rank % every === week % every) rest[SUNDAY] = true;
      return [p.id, rest];
    }));
    const neighbours = (plan, week) => (weeks === 1 ? null : {
      prev: plan[(week + weeks - 1) % weeks] ?? null,
      next: plan[(week + 1) % weeks] ?? null,
    });

    const plan = [];
    for (let week = 0; week < weeks; week += 1) {
      // The previous week is known; the last week also sees the first one (the cycle repeats).
      const around = weeks === 1 ? null : { prev: week > 0 ? plan[week - 1] : null, next: week === weeks - 1 ? plan[0] : null };
      plan.push(this.planWeek({ people, state, workDays, forcedRest: forcedRest(week), week, neighbours: around }).works);
    }
    // The first week was planned without the last one before it, and each week only saw the
    // weeks already planned. At each boundary between two weeks (the last and the first
    // included), plan one side freely and then the other side around it, and keep the pair
    // when the two weeks together lack fewer people.
    if (weeks > 1) {
      const cost = (week, works) => this.evaluate({ people, state, works });
      for (let round = 0; round < 2; round += 1) {
        let changed = false;
        for (let week = 0; week < weeks; week += 1) {
          const next = (week + 1) % weeks;
          // Only where one of the two weeks lacks people: elsewhere there is nothing to gain.
          if (!this.short({ people, state, works: plan[week] }) && !this.short({ people, state, works: plan[next] })) continue;
          const before = cost(week, plan[week]) + cost(next, plan[next]);
          for (const [free, fitted] of [[week, next], [next, week]]) {
            const trial = [...plan];
            const freeSide = free === week ? 'next' : 'prev';
            const around = neighbours(trial, free);
            trial[free] = this.planWeek({ people, state, workDays, forcedRest: forcedRest(free), week: free, neighbours: { ...around, [freeSide]: null }, count: false }).works;
            trial[fitted] = this.planWeek({ people, state, workDays, forcedRest: forcedRest(fitted), week: fitted, neighbours: neighbours(trial, fitted), count: false }).works;
            // The free week must still fit the fitted one on the side it ignored.
            if (!this.fits({ people, state, plan: trial, week: free, weeks })) continue;
            const after = cost(week, trial[week]) + cost(next, trial[next]);
            if (after < before - 1e-9) {
              plan[week] = trial[week];
              plan[next] = trial[next];
              changed = true;
              break;
            }
          }
        }
        if (!changed) break;
      }
    }
    return plan;
  }

  // Whether every work day of a week keeps the rules with both neighbouring weeks.
  fits({ people, state, plan, week, weeks }) {
    const edges = (id) => ({ prev: plan[(week + weeks - 1) % weeks]?.[id] ?? null, next: plan[(week + 1) % weeks]?.[id] ?? null });
    for (const p of people) {
      const row = plan[week][p.id];
      for (let d = 0; d < 7; d += 1) {
        if (row[d] === REST) continue;
        const team = row[d];
        row[d] = REST;
        const ok = this.legalRow(row, d, team, p, state, edges(p.id));
        row[d] = team;
        if (!ok) return false;
      }
    }
    return true;
  }

  planWeek({ people, state, workDays, forcedRest, week, neighbours, count = true }) {
    const counts = {
      total: Array(7).fill(0),
      team: state.teamNeed.map(() => Array(7).fill(0)),
    };
    const works = new Map();
    const allowedDays = (p) => DAYS.filter((d) => !forcedRest.get(p.id)[d]);
    const teamOf = (p) => p.team ?? 0;
    const lack = (p, d) => (state.teamNeed[teamOf(p)][d] - counts.team[teamOf(p)][d]) + (state.total[d] - counts.total[d]);
    const legal = (p, row, d, team) => this.legalRow(row, d, team, p, state, neighbours && {
      prev: neighbours.prev?.[p.id] ?? null,
      next: neighbours.next?.[p.id] ?? null,
    });
    const weekendLoad = (p, d) => (d >= 5 ? state.weekend.get(p.id)[d - 5] : 0);

    // The least flexible people choose first, one day at a time: the day that most lacks
    // people and keeps the rest with the days already chosen.
    const order = [...people].sort((a, b) => allowedDays(a).length - allowedDays(b).length || a.rank - b.rank);
    for (const p of order) {
      const row = Array(7).fill(REST);
      for (let picked = 0; picked < workDays; picked += 1) {
        // Rotating the tie-break by person and week spreads rest days instead of piling them up.
        const next = allowedDays(p)
          .filter((d) => row[d] === REST && legal(p, row, d, teamOf(p)))
          .sort((a, b) => lack(p, b) - lack(p, a)
            || weekendLoad(p, a) - weekendLoad(p, b)
            || state.total[b] - state.total[a]
            || ((a + p.rank + week) % 7) - ((b + p.rank + week) % 7))[0];
        if (next === undefined) break;
        row[next] = teamOf(p);
        this.shift(counts, teamOf(p), next, 1);
      }
      works.set(p.id, row);
    }

    const cost = this.improve({ people, state, counts, works, allowedDays, workDays, teamOf, legal });
    if (count) {
      for (const p of people) {
        const row = works.get(p.id);
        const load = state.weekend.get(p.id);
        if (row[5] !== REST) load[0] += 1;
        if (row[6] !== REST) load[1] += 1;
      }
    }
    return { works: Object.fromEntries(works), cost };
  }

  // Whether a finished week leaves a day or a turn without the people it needs.
  short({ people, state, works }) {
    const counts = { total: Array(7).fill(0), team: state.teamNeed.map(() => Array(7).fill(0)) };
    for (const p of people) works[p.id].forEach((t, d) => { if (t !== REST) this.shift(counts, t, d, 1); });
    return DAYS.some((d) => counts.total[d] < state.total[d] - 1e-9 || state.teamNeed.some((need, t) => counts.team[t][d] < need[d] - 1e-9));
  }

  // Cost of a finished week (the same measure improve() lowers).
  evaluate({ people, state, works }) {
    const counts = { total: Array(7).fill(0), team: state.teamNeed.map(() => Array(7).fill(0)) };
    let shares = 0;
    for (const p of people) {
      const row = works[p.id];
      row.forEach((t, d) => { if (t !== REST) this.shift(counts, t, d, 1); });
      shares += this.restBonus(row) + SWITCH_PENALTY * row.filter((t) => t !== REST && t !== (p.team ?? 0)).length;
    }
    return this.cost(state, counts) + shares;
  }

  shift(counts, team, day, delta) {
    counts.total[day] += delta;
    counts.team[team][day] += delta;
  }

  // Whether working day d in `team` keeps the rules with the rest of the row: the rest from
  // the previous and the next work day, the longest run of work days and night work. `edges`
  // has the previous and next weeks' rows of this person (null when not known); without
  // edges the week follows itself.
  legalRow(row, d, team, p, state, edges = null) {
    if (p.noNight && state.nightTurns?.[d]?.[team]) return false;
    const cyclic = !edges;
    const before = this.neighbourWork(row, d, -1, cyclic, edges?.prev);
    const after = this.neighbourWork(row, d, 1, cyclic, edges?.next);
    if (before && this.blocked(state, p, before.day, before.team, d, team, before.gap)) return false;
    if (after && this.blocked(state, p, d, team, after.day, after.team, after.gap)) return false;
    return this.runLength(row, d, cyclic, edges) <= state.maxConsecutive;
  }

  // Nearest work day before (dir -1) or after (dir 1) day d: { day, team, gap } where gap
  // counts days. Looks into the neighbouring week's row, or around the same row when cyclic.
  neighbourWork(row, d, dir, cyclic, other) {
    for (let gap = 1; gap <= 7; gap += 1) {
      const raw = d + dir * gap;
      if (raw >= 0 && raw < 7) {
        if (row[raw] !== REST) return { day: raw, team: row[raw], gap };
        continue;
      }
      const day = (raw + 7) % 7;
      const source = cyclic ? row : other;
      if (!source) return null;
      if (cyclic && day === d) return null;
      if (source[day] !== REST) return { day, team: source[day], gap };
    }
    return null;
  }

  // Days in a row including d once it is worked, across the neighbouring weeks.
  runLength(row, d, cyclic, edges) {
    const worked = (offset) => {
      const raw = d + offset;
      if (raw >= 0 && raw < 7) return raw === d || row[raw] !== REST;
      const source = cyclic ? row : raw < 0 ? edges?.prev : edges?.next;
      return Boolean(source) && source[(raw + 7) % 7] !== REST;
    };
    let run = 1;
    for (let k = 1; k < 14 && worked(-k); k += 1) run += 1;
    for (let k = 1; k < 14 && worked(k); k += 1) run += 1;
    return Math.min(run, 14);
  }

  // Whether turn a on day da followed, `gap` days later, by turn b on day db leaves less rest
  // than the law asks: 11 hours, plus 24 hours per weekly rest day in between (requiredRest).
  blocked(state, p, da, a, db, b, gap = 1) {
    if (state.times) {
      const end = state.times[da]?.[a]?.end;
      const start = state.times[db]?.[b]?.start;
      if (end == null || start == null) return false;
      return gap * MINUTES_PER_DAY + start - end < requiredRest(gap, state.interShiftMinutes, state.restDays);
    }
    return gap === 1 && Boolean(p.forbidBoth?.[da]);
  }

  // Moves one work day of one person to another of their allowed days (or adds a day to
  // someone short of days) while that lowers the cost. Each change strictly lowers the cost
  // and the passes are bounded, so it ends. Returns the final cost.
  improve({ people, state, counts, works, allowedDays, workDays, teamOf, legal }) {
    // Each person's share of the cost (rest days together, days off their turn), kept up to
    // date as their row changes so a move costs a few operations, not a pass over everyone.
    const personCost = (p) => {
      const row = works.get(p.id);
      return this.restBonus(row) + SWITCH_PENALTY * row.filter((t) => t !== REST && t !== teamOf(p)).length;
    };
    const shares = new Map(people.map((p) => [p.id, personCost(p)]));
    let sharesTotal = [...shares.values()].reduce((sum, v) => sum + v, 0);
    const refresh = (p) => {
      const value = personCost(p);
      sharesTotal += value - shares.get(p.id);
      shares.set(p.id, value);
    };
    // Moves `p` from day `from` to day `to`, in `team` (their own by default), when legal;
    // returns an undo function, or null. from === to changes only the turn of that day.
    const move = (p, from, to, team = teamOf(p)) => {
      const row = works.get(p.id);
      const was = row[from];
      row[from] = REST;
      if (!legal(p, row, to, team)) {
        row[from] = was;
        return null;
      }
      // Leaving a day may break the rest between the days around it (a rest day in between
      // asks for more): check the neighbours of the day left too.
      if (from !== to && !this.stillLegal(p, row, from, legal)) {
        row[from] = was;
        return null;
      }
      row[to] = team;
      this.shift(counts, was, from, -1);
      this.shift(counts, team, to, 1);
      refresh(p);
      return () => {
        row[to] = REST;
        row[from] = was;
        this.shift(counts, team, to, -1);
        this.shift(counts, was, from, 1);
        refresh(p);
      };
    };
    const teams = state.teamNeed.map((_, t) => t);
    const total = () => this.cost(state, counts) + sharesTotal;

    for (let pass = 0; pass < 30; pass += 1) {
      let improved = false;
      for (const p of people) {
        const row = works.get(p.id);
        const allowed = allowedDays(p);
        // Someone working fewer days than allowed takes a legal day when one frees up.
        if (row.filter((t) => t !== REST).length < workDays) {
          const add = allowed.find((d) => row[d] === REST && legal(p, row, d, teamOf(p)));
          if (add !== undefined) {
            row[add] = teamOf(p);
            this.shift(counts, teamOf(p), add, 1);
            refresh(p);
            improved = true;
          }
        }
        // Another turn on a day, or back to one's own, when that lowers the cost.
        if (state.switching) {
          for (const day of DAYS) {
            for (const team of teams) {
              if (row[day] === REST || row[day] === team) continue;
              // Only towards a turn short of people, or back home.
              if (team !== teamOf(p) && counts.team[team][day] >= state.teamNeed[team][day]) continue;
              const before = total();
              const undo = move(p, day, day, team);
              if (!undo) continue;
              if (total() < before - 1e-9) improved = true;
              else undo();
            }
          }
        }
        for (const from of DAYS) {
          if (row[from] === REST) continue;
          for (const to of allowed) {
            if (row[to] !== REST || row[from] === REST) continue;
            const before = total();
            const undo = move(p, from, to);
            if (!undo) continue;
            if (total() < before - 1e-9) {
              improved = true;
              continue;
            }
            // Not better alone: maybe someone else can take the day just freed.
            if (this.fillFrom({ people, state, counts, works, allowedDays, day: from, mover: p, before, move, total })) {
              improved = true;
              continue;
            }
            undo();
          }
        }
      }
      if (!improved) return total();
    }
    return total();
  }

  // After day `left` becomes a rest day, the work days on each side of it must still keep the
  // longer rest between them.
  stillLegal(p, row, left, legal) {
    // The first work day after it in the week, or else the last one before it (whose next
    // work day is then in the following week).
    const after = DAYS.find((d) => d > left && row[d] !== REST);
    const check = after ?? [...DAYS].reverse().find((d) => d < left && row[d] !== REST);
    if (check === undefined) return true;
    const team = row[check];
    row[check] = REST;
    const ok = legal(p, row, check, team);
    row[check] = team;
    return ok;
  }

  // Second half of a two-person move: another person moves one of their work days to `day`.
  // Keeps it only if the total cost ends below `before`.
  fillFrom({ people, state, counts, works, allowedDays, day, mover, before, move, total }) {
    for (const q of people) {
      if (q === mover) continue;
      const row = works.get(q.id);
      if (row[day] !== REST || !allowedDays(q).includes(day)) continue;
      // Their own turn first, then any other that lacks people on that day.
      const home = q.team ?? 0;
      const teams = state.switching
        ? [home, ...state.teamNeed.map((_, t) => t).filter((t) => t !== home && counts.team[t][day] < state.teamNeed[t][day])]
        : [home];
      for (const from of DAYS) {
        if (row[from] === REST) continue;
        for (const team of teams) {
          const undo = move(q, from, day, team);
          if (!undo) continue;
          if (total() < before - 1e-9) return true;
          undo();
        }
      }
    }
    return false;
  }

  cost(state, counts) {
    let cost = 0;
    for (const d of DAYS) {
      const shortage = Math.max(0, state.total[d] - counts.total[d]);
      const surplus = Math.max(0, counts.total[d] - state.total[d]);
      cost += SHORTAGE_WEIGHT * shortage + SHORTAGE_SPREAD_WEIGHT * shortage * shortage + surplus * surplus;
      state.teamNeed.forEach((need, t) => {
        cost += TEAM_SHORTAGE_WEIGHT * Math.max(0, need[d] - counts.team[t][d]);
      });
    }
    return cost;
  }

  // Negative cost for each pair of rest days next to each other (Sunday + Monday included).
  restBonus(row) {
    let pairs = 0;
    for (const d of DAYS) if (row[d] === REST && row[(d + 1) % 7] === REST) pairs += 1;
    return -ADJACENT_REST_BONUS * pairs;
  }
}

// Rest the law asks between two shifts `gap` days apart: 11 hours, plus 24 hours for each day
// off in between, up to the weekly rest days (a longer stretch without work is not all rest
// owed: Súmula 110 TST counts the weekly rest of 24 h on top of the 11 hours).
export function requiredRest(gap, interShiftMinutes, restDays) {
  return interShiftMinutes + Math.min(Math.max(0, gap - 1), restDays) * MINUTES_PER_DAY;
}
