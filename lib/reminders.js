import { sql, ensureSchema } from './db';
import { CHRISTMAS, today, nextOccurrence, daysBetween, formatDate, whenText, occasionTitle } from './occasions';
import { renderEmail, sendEmail, siteUrl } from './email';

// Reminders repeat until they've done their job:
// - "add ideas to your list" every 7 days, until the person adds something to that list;
// - "see their list" every 10 days, until the reader has opened that person's list.
const SELF_EVERY = 7;
const FAMILY_EVERY = 10;

const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (d, n) => new Date(d.getTime() + n * 86400000);

// Work out every reminder due today. familyId limits it to one family (for previews).
export async function buildReminders({ from = today(), familyId = null } = {}) {
  await ensureSchema();
  const site = siteUrl();
  const fam = familyId ?? null;
  const [recipients, occasions, families, sends, adds, views] = await Promise.all([
    sql`SELECT id, name, family_id, email, email_token FROM users
        WHERE email IS NOT NULL AND email_reminders AND (${fam}::int IS NULL OR family_id = ${fam}::int)`,
    sql`SELECT o.id, o.family_id, o.user_id, o.kind, o.name, o.month, o.day, o.year, o.recurring,
          o.remind_self_days, o.notify_family_days, u.name AS person
        FROM occasions o JOIN users u ON u.id = o.user_id
        WHERE (${fam}::int IS NULL OR o.family_id = ${fam}::int)`,
    sql`SELECT id, christmas_reminders FROM families`,
    sql`SELECT recipient_id, reminder_key, MAX(sent_on) AS last FROM reminder_sends
        WHERE sent_on > current_date - 400 GROUP BY recipient_id, reminder_key`,
    sql`SELECT owner_id, occasion_id, MAX(created_at) AS last FROM items
        WHERE removed_at IS NULL GROUP BY owner_id, occasion_id`,
    sql`SELECT viewer_id, owner_id, occasion_id, viewed_at FROM list_views`,
  ]);
  const lastSent = new Map(sends.map((r) => [`${r.recipient_id}|${r.reminder_key}`, new Date(r.last)]));
  const lastAdd = new Map(adds.map((r) => [`${r.owner_id}|${r.occasion_id ?? 'x'}`, new Date(r.last)]));
  const xmasOn = new Map(families.map((f) => [f.id, f.christmas_reminders]));
  const xmasNext = nextOccurrence(CHRISTMAS, from);
  const xmasDays = daysBetween(from, xmasNext);

  // Is this reminder due today? `done` says whether its job is already done.
  const due = (recipientId, key, days, threshold, every, next, done) => {
    if (!threshold || days < 1 || days > threshold) return false;
    const windowStart = addDays(next, -threshold);
    if (done(windowStart)) return false;
    const last = lastSent.get(`${recipientId}|${key}`);
    return !last || daysBetween(last, from) >= every;
  };
  // A one-time occasion's list counts as started once it has any idea; a yearly list (birthday,
  // Christmas) needs a new idea since this year's reminders began.
  const addedSince = (ownerId, occasionId, recurring = true) => (start) => {
    const t = lastAdd.get(`${ownerId}|${occasionId ?? 'x'}`);
    return Boolean(t && (!recurring || t >= start));
  };
  const viewedSince = (viewerId, ownerId, occasionId) => (start) =>
    views.some((v) => v.viewer_id === viewerId && v.owner_id === ownerId
      && (v.occasion_id ?? null) === (occasionId ?? null) && new Date(v.viewed_at) >= start);
  const viewedAnyChristmas = (viewerId) => (start) =>
    views.some((v) => v.viewer_id === viewerId && v.owner_id !== viewerId && v.occasion_id === null
      && new Date(v.viewed_at) >= start);

  const upcoming = occasions
    .map((o) => ({ ...o, next: nextOccurrence(o, from) }))
    .filter((o) => o.next)
    .map((o) => ({ ...o, days: daysBetween(from, o.next) }));

  const out = [];
  for (const r of recipients) {
    const self = [];
    const others = [];
    const keys = [];

    for (const o of upcoming.filter((x) => x.family_id === r.family_id)) {
      const when = `${formatDate(o.next)}, ${whenText(o.days)}`;
      if (o.user_id === r.id) {
        const key = `self:${o.id}:${iso(o.next)}`;
        if (due(r.id, key, o.days, o.remind_self_days, SELF_EVERY, o.next, addedSince(r.id, o.id, o.recurring))) {
          keys.push(key);
          self.push({
            title: o.kind === 'birthday' ? 'Your birthday' : `Your ${o.name}`,
            detail: `${when}. Add some ideas to your list so your family knows what you’d like.`,
            url: `${site}/me?o=${o.id}`, cta: 'Add to my list',
          });
        }
      } else {
        const key = `fam:${o.id}:${iso(o.next)}`;
        if (due(r.id, key, o.days, o.notify_family_days, FAMILY_EVERY, o.next, viewedSince(r.id, o.user_id, o.id))) {
          keys.push(key);
          others.push({
            title: occasionTitle(o, o.person),
            detail: `${when}. See what they’re hoping for.`,
            url: `${site}/person/${o.user_id}?o=${o.id}`, cta: `See ${o.person}’s list`,
          });
        }
      }
    }

    if (xmasOn.get(r.family_id) !== false) {
      const y = xmasNext.getUTCFullYear();
      const when = `${formatDate(xmasNext)}, ${whenText(xmasDays)}`;
      if (due(r.id, `xself:${y}`, xmasDays, CHRISTMAS.remind_self_days, SELF_EVERY, xmasNext, addedSince(r.id, null))) {
        keys.push(`xself:${y}`);
        self.push({ title: 'Christmas', detail: `${when}. Add some ideas to your Christmas list.`, url: `${site}/me`, cta: 'Add to my list' });
      }
      if (due(r.id, `xfam:${y}`, xmasDays, CHRISTMAS.notify_family_days, FAMILY_EVERY, xmasNext, viewedAnyChristmas(r.id))) {
        keys.push(`xfam:${y}`);
        others.push({ title: 'Christmas shopping', detail: `${when}. Everyone’s Christmas lists are waiting.`, url: `${site}/family`, cta: 'See the family’s lists' });
      }
    }

    if (!keys.length) continue;
    const sections = [];
    if (self.length) sections.push({ heading: 'Time to update your list', items: self });
    if (others.length) sections.push({ heading: 'Coming up in your family', items: others });
    const subject = self.length && !others.length
      ? (self.length === 1 ? `${self[0].title} is coming up: add to your Wishbook list` : 'Your occasions are coming up: add to your Wishbook lists')
      : others.length === 1 && !self.length
        ? `${others[0].title} is coming up`
        : 'Coming up in your family';
    out.push({ recipient: r, keys, sections, subject });
  }
  return out;
}

// Send everything due today. Each reminder is logged only after its email is accepted.
export async function runReminders({ from = today(), dryRun = false, familyId = null } = {}) {
  const due = await buildReminders({ from, familyId });
  const site = siteUrl();
  const results = [];
  for (const d of due) {
    const unsubscribeUrl = d.recipient.email_token ? `${site}/unsubscribe?t=${d.recipient.email_token}` : null;
    if (dryRun) {
      results.push({ to: d.recipient.email, name: d.recipient.name, subject: d.subject, sections: d.sections, sent: false });
      continue;
    }
    const { html, text } = renderEmail({
      greeting: `Hi ${d.recipient.name},`,
      intro: 'Here’s what’s coming up on Wishbook.',
      sections: d.sections,
      unsubscribeUrl,
    });
    const res = await sendEmail({ to: d.recipient.email, subject: d.subject, html, text, unsubscribeUrl });
    if (res.ok) {
      for (const key of d.keys) {
        await sql`INSERT INTO reminder_sends (recipient_id, reminder_key, sent_on)
          VALUES (${d.recipient.id}, ${key}, ${iso(from)}) ON CONFLICT DO NOTHING`;
      }
    }
    results.push({ to: d.recipient.email, subject: d.subject, sent: res.ok, error: res.error });
    await new Promise((r) => setTimeout(r, 600)); // stay well under the email service's rate limit
  }
  return results;
}
