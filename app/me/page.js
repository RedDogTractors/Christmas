import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { sql } from '@/lib/db';
import { getOwnList } from '@/lib/queries';
import { getPersonOccasions, occasionKey, parseOccasionKey, formatDate, whenText, MONTHS } from '@/lib/occasions';
import { money, num } from '@/lib/format';
import { removeItem, deleteOccasion } from '@/app/actions';
import Header from '@/components/Header';
import ItemForm from '@/components/ItemForm';
import SubmitButton from '@/components/SubmitButton';
import OccasionTabs from '@/components/OccasionTabs';
import { ChangePinForm } from '@/components/AuthForms';
import { OccasionForm, EmailSettingsForm } from '@/components/OccasionForms';

export default async function MyListPage({ searchParams }) {
  const me = await requireUser();
  const occasions = await getPersonOccasions(me.id, me.family_id);
  const wanted = parseOccasionKey(searchParams?.o);
  const current = occasions.find((o) => o.id === wanted) || occasions[0];
  const key = occasionKey(current);
  const [items, [settings]] = await Promise.all([
    getOwnList(me.id, current.id),
    sql`SELECT email, email_reminders FROM users WHERE id = ${me.id}`,
  ]);
  const list = items.map((i) => ({ ...i, price: num(i.price) }));
  const mine = occasions.filter((o) => o.kind !== 'christmas');
  const hasBirthday = mine.some((o) => o.kind === 'birthday');
  const title = current.kind === 'christmas' ? 'Christmas' : current.kind === 'birthday' ? 'birthday' : current.name;

  return (
    <>
      <Header user={me} current="me" />
      <main className="page">
        <h1>Your wish lists</h1>
        <p className="lede">
          Keep a list for each occasion. Everyone else can see your lists and claim things from them. You won’t
          see what’s been claimed, so the surprise holds.
        </p>

        <OccasionTabs occasions={occasions} current={key} hrefFor={(k) => (k === 'christmas' ? '/me' : `/me?o=${k}`)} />

        <section className="panel">
          <h2>Add to your {title} list</h2>
          <p className="hint occ-when">
            {current.past
              ? `This was ${formatDate(new Date(Date.UTC(current.year, current.month - 1, current.day)), true)}.`
              : `${formatDate(current.next)}, ${whenText(current.days)}.`}
          </p>
          <ItemForm key={key} occasion={key} />
        </section>

        {list.length === 0 ? (
          <div className="empty"><p>This list is empty. Add the first thing you’re hoping for above.</p></div>
        ) : (
          <ul className="tags">
            {list.map((item) => (
              <li key={item.id} className="tag">
                <div className="tag-body">
                  <h3 className="tag-title">
                    {item.url ? <a href={item.url} target="_blank" rel="noopener noreferrer">{item.name}</a> : item.name}
                  </h3>
                  <p className="tag-facts">
                    {item.price !== null && <span>{money(item.price)}</span>}
                    {item.quantity > 1 && <span>Wants {item.quantity}</span>}
                  </p>
                  {item.notes && <p className="tag-notes">{item.notes}</p>}
                  <details className="tag-edit">
                    <summary>Edit</summary>
                    <ItemForm item={item} />
                    <form action={removeItem} className="remove-form">
                      <input type="hidden" name="id" value={item.id} />
                      <SubmitButton className="btn ghost danger" pendingText="Removing…">Remove from my list</SubmitButton>
                    </form>
                  </details>
                </div>
              </li>
            ))}
          </ul>
        )}

        <section className="panel" id="occasions">
          <h2>Your occasions</h2>
          <p className="hint">
            Add your birthday and any special occasions. Each gets its own list, and your family is reminded as it gets close.
            {(me.is_family_admin || me.is_orchestrator) && <> To add occasions for others, use <Link href="/occasions">Occasions</Link>.</>}
          </p>
          {mine.length > 0 && (
            <ul className="occ-list">
              {mine.map((o) => (
                <li key={o.id}>
                  <div className="occ-row">
                    <span>
                      <strong>{o.kind === 'birthday' ? 'Birthday' : o.name}</strong>
                      <span className="muted"> · {MONTHS[o.month - 1]} {o.day}{o.recurring ? ', every year' : `, ${o.year}`}{o.past ? ' (past)' : ''}</span>
                    </span>
                  </div>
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
                </li>
              ))}
            </ul>
          )}
          <details className="add-occ" open={mine.length === 0}>
            <summary>{hasBirthday ? 'Add an occasion' : 'Add your birthday or an occasion'}</summary>
            <OccasionForm defaultUserId={me.id} birthdayTaken={hasBirthday ? [me.id] : []} />
          </details>
        </section>

        <section className="panel" id="email">
          <h2>Email reminders</h2>
          <p className="hint">
            Get a reminder to update your list before your occasions, and a heads-up before your family’s. At most one
            email a day, and only when something is coming up.
          </p>
          <EmailSettingsForm email={settings.email} reminders={settings.email_reminders} />
        </section>

        <details className="panel settings">
          <summary>Change your PIN</summary>
          <ChangePinForm />
        </details>
      </main>
    </>
  );
}
