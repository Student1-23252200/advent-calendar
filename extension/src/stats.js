/**
 * Statistics — pure functions over a season object.
 * Season shape: { resolutions: [{id, startDay, archived}], checks: { "1": [id] }, backfilled: { "3": true } }
 */

/** Resolutions that apply to a given day (active, created on/before that day). */
export function resolutionsForDay(season, day) {
  return season.resolutions.filter((r) => !r.archived && (r.startDay || 1) <= day);
}

export function isChecked(season, day, resId) {
  return (season.checks[day] || []).includes(resId);
}

/** { done, total, complete, partial } for a day. */
export function dayStatus(season, day) {
  const list = resolutionsForDay(season, day);
  const done = list.filter((r) => isChecked(season, day, r.id)).length;
  const total = list.length;
  return { done, total, complete: total > 0 && done === total, partial: done > 0 && done < total };
}

/** Success rate up to (and including) `uptoDay`. Returns null when nothing to measure yet. */
export function successRate(season, uptoDay) {
  let done = 0;
  let total = 0;
  for (let d = 1; d <= uptoDay; d++) {
    const s = dayStatus(season, d);
    done += s.done;
    total += s.total;
  }
  return total ? done / total : null;
}

export function completeDaysCount(season, uptoDay) {
  let n = 0;
  for (let d = 1; d <= uptoDay; d++) if (dayStatus(season, d).complete) n++;
  return n;
}

/**
 * Current streak of complete days ending today.
 * If today is not complete yet, the streak is counted up to yesterday (today doesn't break it before midnight).
 */
export function currentStreak(season, todayDay) {
  if (todayDay < 1) return 0;
  let d = todayDay;
  if (!dayStatus(season, d).complete) d -= 1;
  let n = 0;
  while (d >= 1 && dayStatus(season, d).complete) {
    n++;
    d--;
  }
  return n;
}

export function bestStreak(season, uptoDay) {
  let best = 0;
  let cur = 0;
  for (let d = 1; d <= uptoDay; d++) {
    if (dayStatus(season, d).complete) {
      cur++;
      best = Math.max(best, cur);
    } else cur = 0;
  }
  return best;
}

/** Per-resolution stats: { id, done, days, rate, perDay: ('done'|'miss'|'future'|'na')[] } */
export function resolutionStats(season, uptoDay, length = 24) {
  return season.resolutions
    .filter((r) => !r.archived)
    .map((r) => {
      const start = r.startDay || 1;
      let done = 0;
      let days = 0;
      const perDay = [];
      for (let d = 1; d <= length; d++) {
        if (d < start) perDay.push('na');
        else if (d > uptoDay) perDay.push('future');
        else {
          days++;
          const c = isChecked(season, d, r.id);
          if (c) done++;
          perDay.push(c ? 'done' : 'miss');
        }
      }
      return { id: r.id, done, days, rate: days ? done / days : null, perDay };
    });
}

export function bestResolution(season, uptoDay) {
  const stats = resolutionStats(season, uptoDay).filter((s) => s.days > 0);
  if (!stats.length) return null;
  stats.sort((a, b) => b.rate - a.rate || b.done - a.done);
  return season.resolutions.find((r) => r.id === stats[0].id) || null;
}

/** Summary for UI / share card. */
export function summary(season, uptoDay, length = 24) {
  return {
    rate: successRate(season, uptoDay),
    completeDays: completeDaysCount(season, uptoDay),
    streak: currentStreak(season, uptoDay),
    bestStreak: bestStreak(season, uptoDay),
    doorsOpened: (season.doorsOpened || []).length,
    best: bestResolution(season, uptoDay),
    length,
    uptoDay,
  };
}
