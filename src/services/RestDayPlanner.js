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
const REST = -1;
const DAYS = [0, 1, 2, 3, 4, 5, 6];

// Chooses, week by week, which days each person of one role works, so that every day has
// as close as possible to the people it needs. Hard rules (never broken):
//   - closed days, unavailable days and the fixed rest day are rest days;
//   - nobody works more than `workDays` days a week (so the legal rest days are kept);
//   - each person rests on Sunday at least once every `sundayWeeks` weeks (staggered in turns);
//   - nobody works two days in a row in turns that leave less than 11 hours between them
//     (forbidden[d][a][b]: turn a on day d, then turn b on the next day; or, without that
//     matrix, the person's forbidBoth[d] for their own turn).
// When the rules leave fewer allowed days than `workDays`, the person works fewer days.
// Soft goals, in this order: no shortage on the day; no shortage in each turn (team); people
// in their own turn (with `forbidden`, someone may work another turn on a day when that
// removes a shortage); extra people spread over the days; rest days together.
export class RestDayPlanner {
  // people: [{ id, rank, team?, unavailableDays: bool[7], fixedRestDay: -1..6, forbidBoth?: bool[7] }]
  // teamNeed[team][day]: people each team needs (one team if omitted: pass `need` instead);
  // open: bool[7]
  // returns weeks[w][personId] = bool[7] (true = works)
  plan(input) {
    return this.planTurns(input).map((week) => Object.fromEntries(Object.entries(week).map(([id, row]) => [id, row.map((t) => t !== REST)])));
  }

  // Same as plan(), with the turn each person works: weeks[w][personId] = (turn | -1)[7].
  planTurns({ people, need, teamNeed = [need], open, workDays, weeks, sundayWeeks, forbidden = null }) {
    const plan = [];
    const total = DAYS.map((d) => teamNeed.reduce((sum, t) => sum + t[d], 0));
    const state = { teamNeed, total, forbidden, switching: Boolean(forbidden) && teamNeed.length > 1 };
    const sundayOpen = open[SUNDAY];
    for (let week = 0; week < weeks; week += 1) {
      const forcedRest = new Map(
        people.map((p) => {
          const rest = DAYS.map((d) => !open[d] || Boolean(p.unavailableDays?.[d]) || p.fixedRestDay === d);
          if (sundayOpen && sundayWeeks > 0 && p.rank % sundayWeeks === week % sundayWeeks) rest[SUNDAY] = true;
          return [p.id, rest];
        }),
      );
      // Sunday is followed by the next week's Monday: with one week it is this week's, else the
      // previous week is known while planning, and the last week also checks the first one.
      const neighbours = weeks === 1 ? null : { prev: week > 0 ? plan[week - 1] : null, next: week === weeks - 1 ? plan[0] : null };
      plan.push(this.planWeek({ people, state, workDays, forcedRest, week, neighbours }));
    }
    return plan;
  }

  planWeek({ people, state, workDays, forcedRest, week, neighbours }) {
    const counts = {
      total: Array(7).fill(0),
      team: state.teamNeed.map(() => Array(7).fill(0)),
    };
    const works = new Map();
    const allowedDays = (p) => DAYS.filter((d) => !forcedRest.get(p.id)[d]);
    const teamOf = (p) => p.team ?? 0;
    const lack = (p, d) => (state.teamNeed[teamOf(p)][d] - counts.team[teamOf(p)][d]) + (state.total[d] - counts.total[d]);
    const legal = (p, row, d, team) => this.legalRow(row, d, team, p, state, neighbours && {
      before: neighbours.prev?.[p.id]?.[6] ?? REST,
      after: neighbours.next?.[p.id]?.[0] ?? REST,
    });

    // The least flexible people choose first, one day at a time: the day that most lacks
    // people and does not break the 11 hours with a day already chosen.
    const order = [...people].sort((a, b) => allowedDays(a).length - allowedDays(b).length || a.rank - b.rank);
    for (const p of order) {
      const row = Array(7).fill(REST);
      for (let picked = 0; picked < workDays; picked += 1) {
        // Rotating the tie-break by person and week spreads rest days instead of piling them up.
        const next = allowedDays(p)
          .filter((d) => row[d] === REST && legal(p, row, d, teamOf(p)))
          .sort((a, b) => lack(p, b) - lack(p, a) || state.total[b] - state.total[a] || ((a + p.rank + week) % 7) - ((b + p.rank + week) % 7))[0];
        if (next === undefined) break;
        row[next] = teamOf(p);
        this.shift(counts, teamOf(p), next, 1);
      }
      works.set(p.id, row);
    }

    this.improve({ people, state, counts, works, allowedDays, workDays, teamOf, legal });
    return Object.fromEntries(works);
  }

  shift(counts, team, day, delta) {
    counts.total[day] += delta;
    counts.team[team][day] += delta;
  }

  // Whether working day d in `team` keeps 11 hours from the days before and after. `edges`
  // gives the turn worked on the previous week's Sunday and the next week's Monday; without
  // it, the week follows itself.
  legalRow(row, d, team, p, state, edges = null) {
    const before = (d + 6) % 7;
    const after = (d + 1) % 7;
    const beforeTeam = d === 0 && edges ? edges.before : row[before];
    const afterTeam = d === 6 && edges ? edges.after : row[after];
    return !(beforeTeam !== REST && this.blocked(state, p, before, beforeTeam, team))
      && !(afterTeam !== REST && this.blocked(state, p, d, team, afterTeam));
  }

  // Whether turn a on day d followed by turn b on the next day leaves less than 11 hours.
  blocked(state, p, d, a, b) {
    if (state.forbidden) return Boolean(state.forbidden[d]?.[a]?.[b]);
    return Boolean(p.forbidBoth?.[d]);
  }

  // Moves one work day of one person to another of their allowed days (or adds a day to
  // someone short of days) while that lowers the cost. Each change strictly lowers the cost
  // and the passes are bounded, so it ends.
  improve({ people, state, counts, works, allowedDays, workDays, teamOf, legal }) {
    // Moves `p` from day `from` to day `to`, in `team` (their own by default), when legal;
    // returns an undo function, or null. from === to changes only the turn of that day.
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
    const move = (p, from, to, team = teamOf(p)) => {
      const row = works.get(p.id);
      const was = row[from];
      row[from] = REST;
      if (!legal(p, row, to, team)) {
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
      if (!improved) return;
    }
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
