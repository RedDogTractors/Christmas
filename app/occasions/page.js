import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { sql } from '@/lib/db';
import { today, nextOccurrence, daysBetween, formatDate, whenText, MONTHS } from '@/lib/occasions';
import { deleteOccasion } from '@/app/actions';
import Header from '@/components/Header';
import SubmitButton from '@/components/SubmitButton';
import { OccasionForm } from '@/components/OccasionForms';

export const metadata = { title: 'Occasions · Wishbook' };

export default async function OccasionsPage({ searchParams }) {
  const me = await requireUser();
  const manager = me.is_family_admin || me.is_orchestrator;
  const [people, rows] = await Promise.all([
    sql`SELECT id, name FROM users WHERE family_id = ${me.family_id} ORDER BY lower(name)`,
    sql`SELECT o.*, u.name AS person,
          (SELECT COUNT(*)::int FROM items i WHERE i.occasion_id = o.id AND i.removed_at IS NULL) AS item_count
        FROM occasions o JOIN users u ON u.id = o.user_id WHERE o.family_id = ${me.family_id}`,
  ]);
  const from = today();
  const all = rows.map((o) => {
    const next = nextOccurrence(o, from);
    return { ...o, next, days: next ? daysBetween(from, next) : null };
  });
  const upcoming = all.filter((o) => o.next).sort((a, b) => a.days - b.days);
  const past = all.filter((o) => !o.next).sort((a, b) => (b.year - a.year) || (b.month - a.month) || (b.day - a.day));
  const withBirthday = all.filter((o) => o.kind === 'birthday').map((o) => o.user_id);
  const noBirthday = people.filter((p) => !withBirthday.includes(p.id));
  const forId = Number.parseInt(searchParams?.for, 10);
  const defaultFor = manager && people.some((p) => p.id === forId) ? forId : me.id;

  const Row = ({ o }) => {
    const mineOrManaged = o.user_id === me.id || manager;
    const listHref = o.user_id === me.id ? `/me?o=${o.id}` : `/person/${o.user_id}?o=${o.id}`;
    return (
      <li>
        <div className="occ-row">
          <span>
            <strong>{o.user_id === me.id ? 'You' : o.person}</strong>
            {' · '}{o.kind === 'birthday' ? 'Birthday' : o.name}
            <span className="muted">
              {' · '}{o.next ? `${formatDate(o.next)}, ${whenText(o.days)}` : `${MONTHS[o.month - 1]} ${o.day}, ${o.year}`}
              {o.recurring ? ' · yearly' : ''}
            </span>
          </span>
          <Link href={listHref} className="small-link">List{o.item_count ? ` (${o.item_count})` : ''}</Link>
        </div>
        {mineOrManaged && (
          <details className="tag-edit">
            <summary>Edit</summary>
            <OccasionForm occasion={o} />
            {o.item_count === 0 && (
              <form action={deleteOccasion} className="remove-form">
                <input type="hidden" name="id" value={o.id} />
                <SubmitButton className="btn ghost danger" pendingText="Removing…">Remove this occasion</SubmitButton>
              </form>
            )}
          </details>
        )}
      </li>
    );
  };

  return (
    <>
      <Header user={me} current="occasions" />
      <main className="page">
        <h1>Occasions</h1>
        <p className="lede">
          Birthdays and special occasions in your family. Each one has its own wish list. Christmas is always included.
        </p>

        <section className="panel">
          <h2>Add an occasion</h2>
          {manager
            ? <p className="hint">As a family {me.is_family_admin ? 'admin' : 'orchestrator'}, you can add occasions for anyone in the family, such as the children.</p>
            : <p className="hint">You can add occasions for yourself. A family admin or orchestrator can add them for others.</p>}
          <OccasionForm people={manager ? people : null} defaultUserId={defaultFor} birthdayTaken={withBirthday} />
        </section>

        <h2 className="section-title">Coming up</h2>
        {upcoming.length === 0
          ? <div className="empty"><p>No birthdays or occasions yet. Add the first one above.</p></div>
          : <ul className="occ-list">{upcoming.map((o) => <Row key={o.id} o={o} />)}</ul>}

        {noBirthday.length > 0 && (
          <p className="aside">No birthday saved yet for {noBirthday.map((p) => (p.id === me.id ? 'you' : p.name)).join(', ')}.</p>
        )}

        {past.length > 0 && (
          <>
            <h2 className="section-title">Past</h2>
            <ul className="occ-list">{past.map((o) => <Row key={o.id} o={o} />)}</ul>
          </>
        )}
      </main>
    </>
  );
}
