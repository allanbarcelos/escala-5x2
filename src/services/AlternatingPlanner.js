// 12x36: each post is covered by a pair that alternates days. A 24-hour post has a day and a
// night shift of 12 hours, so it needs 4 people; a 12-hour post needs 2. Each person holds one
// post and works on the days of one parity, counted from the start of the cycle.
export class AlternatingPlanner {
  // people: [{ id, rank, preference }]; window: the longest opening window of the week.
  plan({ people, minStaff, window, shiftMinutes }) {
    const shiftsPerDay = window ? Math.ceil(window.length / shiftMinutes) : 0;
    // Every shift of the day gets its first person before any shift gets a second one, so a
    // short team leaves no hour of the day empty.
    const posts = [];
    for (let layer = 0; layer < minStaff; layer += 1) {
      for (let shift = 0; shift < shiftsPerDay; shift += 1) posts.push({ shift, layer });
    }
    const places = posts.flatMap((post) => [{ post, parity: 0 }, { post, parity: 1 }]);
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
    // People beyond the posts reinforce the day shift, alternating like everyone else.
    leftovers.forEach((p, i) => assignments.set(p.id, { shift: 0, layer: -1, parity: i % 2, extra: true }));
    return { posts, shiftsPerDay, assignments };
  }

  // Start and end of a shift on a day whose window is `window` (minutes from midnight).
  shiftTimes(window, shift, shiftMinutes) {
    const start = window.start + shift * shiftMinutes;
    return { start, end: Math.min(start + shiftMinutes, window.end) };
  }
}
