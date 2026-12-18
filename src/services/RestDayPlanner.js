const SUNDAY = 6;
const SHORTAGE_WEIGHT = 1000;
// A turn short of people while the day as a whole is not can often be fixed by lending someone
// from another turn, so it weighs less than a real shortage.
const TEAM_SHORTAGE_WEIGHT = 300;
// Squared term: one day missing 4 people is worse than four days missing 1 (a spread shortage
// can still be covered by overtime from those present, and customers notice it less).
const SHORTAGE_SPREAD_WEIGHT = 60;
const ADJACENT_REST_BONUS = 0.4;
const DAYS = [0, 1, 2, 3, 4, 5, 6];

// Chooses, week by week, which days each person of one role works, so that every day has
// as close as possible to the people it needs. Hard rules (never broken):
//   - closed days, unavailable days and the fixed rest day are rest days;
//   - nobody works more than `workDays` days a week (so the legal rest days are kept);
//   - each person rests on Sunday at least once every `sundayWeeks` weeks (staggered in turns);
//   - nobody works day d and the next one when their forbidBoth[d] is set (their shift on d ends
//     less than 11 hours before their shift on the next day starts).
// When the rules leave fewer allowed days than `workDays`, the person works fewer days.
// Soft goals, in this order: no shortage on the day; no shortage in each turn (team); extra
// people spread over the days; rest days together.
export class RestDayPlanner {
  // people: [{ id, rank, team?, unavailableDays: bool[7], fixedRestDay: -1..6, forbidBoth?: bool[7] }]
  // teamNeed[team][day]: people each team needs (one team if omitted: pass `need` instead);
  // open: bool[7]
  // returns weeks[w][personId] = bool[7] (true = works)
  plan({ people, need, teamNeed = [need], open, workDays, weeks, sundayWeeks }) {
    const plan = [];
    const total = DAYS.map((d) => teamNeed.reduce((sum, t) => sum + t[d], 0));
    const state = { teamNeed, total };
    const sundayOpen = open[SUNDAY];
    for (let week = 0; week < weeks; week += 1) {
      const forcedRest = new Map(
        people.map((p) => {
          const rest = DAYS.map((d) => !open[d] || Boolean(p.unavailableDays?.[d]) || p.fixedRestDay === d);
          if (sundayOpen && sundayWeeks > 0 && p.rank % sundayWeeks === week % sundayWeeks) rest[SUNDAY] = true;
          return [p.id, rest];
        }),
      );
      plan.push(this.planWeek({ people, state, workDays, forcedRest, week }));
    }
    return plan;
  }

  planWeek({ people, state, workDays, forcedRest, week }) {
    const counts = {
      total: Array(7).fill(0),
      team: state.teamNeed.map(() => Array(7).fill(0)),
    };
    const works = new Map();
    const allowedDays = (p) => DAYS.filter((d) => !forcedRest.get(p.id)[d]);
    const teamOf = (p) => p.team ?? 0;
    const lack = (p, d) => (state.teamNeed[teamOf(p)][d] - counts.team[teamOf(p)][d]) + (state.total[d] - counts.total[d]);

    // The least flexible people choose first, one day at a time: the day that most lacks
    // people and does not break the 11 hours with a day already chosen.
    const order = [...people].sort((a, b) => allowedDays(a).length - allowedDays(b).length || a.rank - b.rank);
    for (const p of order) {
      const row = Array(7).fill(false);
      for (let picked = 0; picked < workDays; picked += 1) {
        // Rotating the tie-break by person and week spreads rest days instead of piling them up.
        const next = allowedDays(p)
          .filter((d) => !row[d] && this.legalRow(row, d, p.forbidBoth))
          .sort((a, b) => lack(p, b) - lack(p, a) || state.total[b] - state.total[a] || ((a + p.rank + week) % 7) - ((b + p.rank + week) % 7))[0];
        if (next === undefined) break;
        row[next] = true;
        this.shift(counts, teamOf(p), next, 1);
      }
      works.set(p.id, row);
    }

    this.improve({ people, state, counts, works, allowedDays, workDays, teamOf });
    return Object.fromEntries(works);
  }

  shift(counts, team, day, delta) {
    counts.total[day] += delta;
    counts.team[team][day] += delta;
  }

  // Whether working day d too keeps every forbidden pair of days apart.
  legalRow(row, d, forbidBoth) {
    if (!forbidBoth) return true;
    const before = (d + 6) % 7;
    const after = (d + 1) % 7;
    return !(forbidBoth[before] && row[before]) && !(forbidBoth[d] && row[after]);
  }

  // Moves one work day of one person to another of their allowed days (or adds a day to
  // someone short of days) while that lowers the cost. Each change strictly lowers the cost
  // and the passes are bounded, so it ends.
  improve({ people, state, counts, works, allowedDays, workDays, teamOf }) {
    // Moves `p` from day `from` to day `to` when legal; returns an undo function, or null.
    const move = (p, from, to) => {
      const row = works.get(p.id);
      row[from] = false;
      if (!this.legalRow(row, to, p.forbidBoth)) {
        row[from] = true;
        return null;
      }
      row[to] = true;
      this.shift(counts, teamOf(p), from, -1);
      this.shift(counts, teamOf(p), to, 1);
      return () => {
        row[to] = false;
        row[from] = true;
        this.shift(counts, teamOf(p), to, -1);
        this.shift(counts, teamOf(p), from, 1);
      };
    };
    const total = () => this.cost(state, counts) + people.reduce((sum, p) => sum + this.restBonus(works.get(p.id)), 0);

    for (let pass = 0; pass < 30; pass += 1) {
      let improved = false;
      for (const p of people) {
        const row = works.get(p.id);
        const allowed = allowedDays(p);
        // Someone working fewer days than allowed takes a legal day when one frees up.
        if (row.filter(Boolean).length < workDays) {
          const add = allowed.find((d) => !row[d] && this.legalRow(row, d, p.forbidBoth));
          if (add !== undefined) {
            row[add] = true;
            this.shift(counts, teamOf(p), add, 1);
            improved = true;
          }
        }
        for (const from of DAYS) {
          if (!row[from]) continue;
          for (const to of allowed) {
            if (row[to] || !row[from]) continue;
            const before = total();
            const undo = move(p, from, to);
            if (!undo) continue;
            if (total() < before - 1e-9) {
              improved = true;
              continue;
            }
            // Not better alone: maybe someone else can take the day just freed.
            if (this.fillFrom({ people, works, allowedDays, day: from, mover: p, before, move, total })) {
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
  fillFrom({ people, works, allowedDays, day, mover, before, move, total }) {
    for (const q of people) {
      if (q === mover) continue;
      const row = works.get(q.id);
      if (row[day] || !allowedDays(q).includes(day)) continue;
      for (const from of DAYS) {
        if (!row[from]) continue;
        const undo = move(q, from, day);
        if (!undo) continue;
        if (total() < before - 1e-9) return true;
        undo();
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
    for (const d of DAYS) if (!row[d] && !row[(d + 1) % 7]) pairs += 1;
    return -ADJACENT_REST_BONUS * pairs;
  }
}
