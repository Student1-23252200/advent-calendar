/**
 * Shared "actions" used by the app and the popup: toggling checks, adding/editing resolutions, celebrations.
 */
import { updateSeason, newId } from './storage.js';
import { dayStatus, currentStreak } from './stats.js';
import { COLORS, MAX_RESOLUTIONS } from './config.js';

/**
 * Toggle a resolution for a day. Returns { season, becameComplete, status }.
 * @param {object} ctx season context
 */
export async function toggleCheck(ctx, day, resId) {
  let before;
  const season = await updateSeason(ctx.seasonYear, (s) => {
    before = dayStatus(s, day).complete;
    const list = s.checks[day] ? [...s.checks[day]] : [];
    const i = list.indexOf(resId);
    if (i === -1) list.push(resId);
    else list.splice(i, 1);
    s.checks[day] = list;
    if (day !== ctx.dayIndex) s.backfilled[day] = true;
    return s;
  });
  const status = dayStatus(season, day);
  return { season, status, becameComplete: !before && status.complete, streak: currentStreak(season, ctx.dayIndex) };
}

export async function addResolution(ctx, { text, emoji, color }) {
  return updateSeason(ctx.seasonYear, (s) => {
    const active = s.resolutions.filter((r) => !r.archived);
    if (active.length >= MAX_RESOLUTIONS) throw new Error('max');
    s.resolutions.push({
      id: newId(),
      text: text.trim().slice(0, 60),
      emoji: emoji || '⭐',
      color: color || COLORS[s.resolutions.length % COLORS.length],
      startDay: ctx.phase === 'active' ? ctx.dayIndex : 1,
      archived: false,
      order: s.resolutions.length,
    });
    return s;
  });
}

export async function editResolution(ctx, id, patch) {
  return updateSeason(ctx.seasonYear, (s) => {
    const r = s.resolutions.find((x) => x.id === id);
    if (r) Object.assign(r, patch, patch.text != null ? { text: patch.text.trim().slice(0, 60) } : {});
    return s;
  });
}

export async function moveResolution(ctx, id, dir) {
  return updateSeason(ctx.seasonYear, (s) => {
    const active = s.resolutions.filter((r) => !r.archived);
    const i = active.findIndex((r) => r.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= active.length) return s;
    const a = s.resolutions.indexOf(active[i]);
    const b = s.resolutions.indexOf(active[j]);
    [s.resolutions[a], s.resolutions[b]] = [s.resolutions[b], s.resolutions[a]];
    return s;
  });
}

export async function deleteResolutionHard(ctx, id) {
  return updateSeason(ctx.seasonYear, (s) => {
    s.resolutions = s.resolutions.filter((r) => r.id !== id);
    for (const d of Object.keys(s.checks)) s.checks[d] = s.checks[d].filter((x) => x !== id);
    return s;
  });
}

export async function markDoorOpened(ctx, day) {
  return updateSeason(ctx.seasonYear, (s) => {
    if (!s.doorsOpened.includes(day)) s.doorsOpened.push(day);
    return s;
  });
}
