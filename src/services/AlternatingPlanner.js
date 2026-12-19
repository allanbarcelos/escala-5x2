// 12x36: each post is covered by a pair that alternates days. A 24-hour post has a day and a
// night shift of 12 hours, so it needs 4 people; a 12-hour post needs 2. Each person holds one
// post and works on the days of one parity, counted from the start of the cycle.
//
// People take the places in the order the days are lived: the day shift of the first day, its
// night shift, then the day and night shifts of the second day. With 4 people on a 24-hour post
// that gives A 7h–19h, B 19h–7h, C 7h–19h, D 19h–7h, then A and B again.
export class AlternatingPlanner {
  // people: [{ id, rank, preference }]; shiftNeed[shift]: people each shift of the day needs
  // (from the role's demand, see ScheduleBuilder.alternatingShiftNeed); window: the longest
  // opening window of the week.
  plan({ people, shiftNeed = [], window, shiftMinutes }) {
    const shiftsPerDay = window ? Math.ceil(window.length / shiftMinutes) : 0;
    const need = Array.from({ length: shiftsPerDay }, (_, s) => shiftNeed[s] ?? 0);
    // Every shift of the day gets its first person before any shift gets a second one, so a
    // short team leaves no hour of the day empty.
    const posts = [];
    const layers = Math.max(0, ...need);
    for (let layer = 0; layer < layers; layer += 1) {
      for (let shift = 0; shift < shiftsPerDay; shift += 1) if (need[shift] > layer) posts.push({ shift, layer });
    }
    const places = [];
    for (let layer = 0; layer < layers; layer += 1) {
      for (const parity of [0, 1]) {
        for (const post of posts.filter((p) => p.layer === layer)) places.push({ post, parity });
      }
    }
    const dayPlaces = places.filter((p) => p.post.shift === 0);
    const nightPlaces = places.filter((p) => p.post.shift > 0);

    const assignments = new Map();
    const taken = new Set();
    const take = (person, candidates) => {
      const place = candidates.find((p) => !taken.has(p));
      if (!place) return false;
      taken.add(place);
      assignments.set(person.id, { ...place.post, parity: place.parity, extra: false });
      return true;
    };

    // Preferences first (late = night shift, early = day shift), then everyone else in order.
    const ordered = [...people].sort((a, b) => a.rank - b.rank);
    const leftovers = [];
    for (const p of ordered.filter((x) => x.preference === 'late')) if (!take(p, nightPlaces) && !take(p, places)) leftovers.push(p);
    for (const p of ordered.filter((x) => x.preference === 'early')) if (!take(p, dayPlaces) && !take(p, places)) leftovers.push(p);
    for (const p of ordered.filter((x) => x.preference !== 'late' && x.preference !== 'early')) if (!take(p, places)) leftovers.push(p);
    // People beyond the posts reinforce the shifts in the same order (day, night, next day…),
    // the busiest shifts first, so they spread over the day instead of piling on one shift.
    const reinforce = [...Array(shiftsPerDay).keys()].sort((a, b) => need[b] - need[a] || a - b);
    leftovers.forEach((p, i) => {
      const slot = i % (reinforce.length * 2);
      const preferred = p.preference === 'late' && shiftsPerDay > 1 ? shiftsPerDay - 1 : p.preference === 'early' ? 0 : null;
      assignments.set(p.id, {
        shift: preferred ?? reinforce[slot % reinforce.length] ?? 0,
        layer: -1,
        parity: Math.floor(slot / Math.max(1, reinforce.length)) % 2,
        extra: true,
      });
    });
    return { posts, shiftsPerDay, assignments };
  }

  // Start and end of a shift on a day whose window is `window` (minutes from midnight).
  shiftTimes(window, shift, shiftMinutes) {
    const start = window.start + shift * shiftMinutes;
    return { start, end: Math.min(start + shiftMinutes, window.end) };
  }
}
