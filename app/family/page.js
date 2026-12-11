import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { getFamilyOverview } from '@/lib/queries';
import Header from '@/components/Header';
import InstallPrompt from '@/components/InstallPrompt';
import { getUpcomingForFamily, formatDate, whenText, occasionTitle } from '@/lib/occasions';

export default async function FamilyPage() {
  const me = await requireUser();
  const [people, upcomingAll] = await Promise.all([
    getFamilyOverview(me.id, me.family_id),
    getUpcomingForFamily(me.family_id, 60),
  ]);
  const upcoming = upcomingAll.slice(0, 6);

  return (
    <>
      <Header user={me} current="family" />
      <main className="page">
        <h1>Hi, {me.name}</h1>
        <p className="lede">Pick someone to see their list. Claimed gifts are hidden from the person they’re for.</p>
        <InstallPrompt />

        {upcoming.length > 0 && (
          <section className="coming-up" aria-label="Coming up">
            <h2>Coming up</h2>
            <ul>
              {upcoming.map((o) => (
                <li key={o.id}>
                  <Link href={o.user_id === me.id ? `/me?o=${o.id}` : `/person/${o.user_id}?o=${o.id}`}>
                    <span className="cu-title">{o.user_id === me.id ? (o.kind === 'birthday' ? 'Your birthday' : `Your ${o.name}`) : occasionTitle(o, o.person)}</span>
                    <span className="cu-when">{formatDate(o.next)} · {whenText(o.days)}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="cu-more"><Link href="/occasions">All occasions</Link></p>
          </section>
        )}

        {people.length === 0 ? (
          <div className="empty">
            <p>No one else has joined yet. Send your family the site link and your family code.</p>
          </div>
        ) : (
          <ul className="people">
            {people.map((p) => (
              <li key={p.id}>
                <Link href={`/person/${p.id}`} className="person">
                  <span className="person-name">{p.name}</span>
                  <span className="person-meta">
                    {p.item_count === 0
                      ? 'No list yet'
                      : p.open_count === 0
                        ? `All ${p.item_count} covered`
                        : `${p.open_count} of ${p.item_count} still open`}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}

        <p className="aside"><Link href="/me">Add to your own list</Link></p>
      </main>
    </>
  );
}
