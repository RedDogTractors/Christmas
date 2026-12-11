import { sql } from './db';

// Dates are worked out in the family's time zone, as plain calendar days.
export const SITE_TZ = process.env.SITE_TIMEZONE || 'America/Chicago';

export const CHRISTMAS = {
  key: 'christmas',
  kind: 'christmas',
  name: 'Christmas',
  month: 12,
  day: 25,
  recurring: true,
  remind_self_days: 60,
  notify_family_days: 30,
};

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];

// Today's date (no time) in the site's time zone, as a UTC-midnight Date.
export function today(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: SITE_TZ, year: 'numeric', month: 'numeric', day: 'numeric',
  }).formatToParts(now);
  const get = (t) => Number(parts.find((p) => p.type === t).value);
  return new Date(Date.UTC(get('year'), get('month') - 1, get('day')));
}

function dateFor(year, month, day) {
  // Feb 29 falls on Feb 28 in other years; day 31 in a short month falls on its last day.
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1, Math.min(day, last)));
}

// The next date this occasion happens on or after `from`, or null if a one-time occasion has passed.
export function nextOccurrence(o, from = today()) {
  if (!o.recurring) {
    if (!o.year) return null;
    const d = dateFor(o.year, o.month, o.day);
    return d >= from ? d : null;
  }
  const y = from.getUTCFullYear();
  const d = dateFor(y, o.month, o.day);
  return d >= from ? d : dateFor(y + 1, o.month, o.day);
}

export function daysBetween(a, b) {
  return Math.round((b - a) / 86400000);
}

export function formatDate(d, withYear = false) {
  return d.toLocaleDateString('en-US', {
    timeZone: 'UTC', month: 'long', day: 'numeric', ...(withYear ? { year: 'numeric' } : {}),
  });
}

export function whenText(days) {
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days < 14) return `in ${days} days`;
  if (days < 60) return `in ${Math.round(days / 7)} weeks`;
  return `in ${Math.round(days / 30)} months`;
}

// Name shown for one person's occasion, e.g. "Abigail's birthday".
export function occasionTitle(o, personName) {
  if (o.kind === 'christmas') return 'Christmas';
  if (o.kind === 'birthday') return personName ? `${personName}’s birthday` : 'Birthday';
  return personName ? `${personName}’s ${o.name}` : o.name;
}

// The key used in links: "christmas" or the occasion's id.
export function occasionKey(o) {
  return o.kind === 'christmas' ? 'christmas' : String(o.id);
}

export function parseOccasionKey(raw) {
  const s = String(raw ?? '').trim();
  if (!s || s === 'christmas') return null;
  const n = Number.parseInt(s, 10);
  return Number.isInteger(n) && n > 0 ? n : null;
}

// Every list a person has: Christmas first, then their occasions, upcoming before past.
export async function getPersonOccasions(userId, familyId, from = today()) {
  const rows = await sql`SELECT id, user_id, kind, name, month, day, year, recurring,
      remind_self_days, notify_family_days,
      (SELECT COUNT(*)::int FROM items i WHERE i.occasion_id = o.id AND i.removed_at IS NULL) AS item_count
    FROM occasions o WHERE o.user_id = ${userId} AND o.family_id = ${familyId}`;
  const list = rows.map((o) => {
    const next = nextOccurrence(o, from);
    return { ...o, next, days: next ? daysBetween(from, next) : null, past: !next };
  });
  list.sort((a, b) => (a.past - b.past) || ((a.days ?? 0) - (b.days ?? 0)) || (b.id - a.id));
  const xmas = nextOccurrence(CHRISTMAS, from);
  return [{ ...CHRISTMAS, id: null, user_id: userId, next: xmas, days: daysBetween(from, xmas), past: false }, ...list];
}

// Upcoming occasions for everyone in a family within `withinDays`, soonest first.
export async function getUpcomingForFamily(familyId, withinDays = 60, from = today()) {
  const rows = await sql`SELECT o.id, o.user_id, o.kind, o.name, o.month, o.day, o.year, o.recurring, u.name AS person
    FROM occasions o JOIN users u ON u.id = o.user_id WHERE o.family_id = ${familyId}`;
  return rows
    .map((o) => {
      const next = nextOccurrence(o, from);
      return next ? { ...o, next, days: daysBetween(from, next) } : null;
    })
    .filter((o) => o && o.days <= withinDays)
    .sort((a, b) => a.days - b.days || a.person.localeCompare(b.person));
}

// Who may add occasions and gift ideas for `targetId`: the person, or a family admin or orchestrator.
export function canManageFor(me, targetId) {
  return me.id === targetId || me.is_family_admin || me.is_orchestrator;
}
