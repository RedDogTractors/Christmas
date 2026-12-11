import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { getShoppingList, getMyArrangements } from '@/lib/queries';
import { money, num } from '@/lib/format';
import { toggleClaimPurchased, toggleGroupPurchased, toggleAllocation } from '@/app/actions';
import Header from '@/components/Header';
import SubmitButton from '@/components/SubmitButton';

const occ = (x) => (x.occasion_kind === 'birthday' ? 'Birthday' : x.occasion_kind ? x.occasion_name : null);
const OccChip = ({ x }) => (occ(x) ? <span className="tagchip">{occ(x)}</span> : null);

export default async function ShoppingPage() {
  const me = await requireUser();
  const [{ claims, groups }, arranged] = await Promise.all([
    getShoppingList(me.id),
    me.is_orchestrator ? getMyArrangements(me.id) : Promise.resolve([]),
  ]);
  const lineAmount = (amount, price, qty) => num(amount) ?? (num(price) !== null ? num(price) * qty : null);

  // Group everything by recipient.
  const byOwner = new Map();
  const bucket = (id, name) => {
    if (!byOwner.has(id)) byOwner.set(id, { id, name, claims: [], groups: [], arranged: [] });
    return byOwner.get(id);
  };
  claims.forEach((c) => bucket(c.owner_id, c.owner_name).claims.push(c));
  groups.forEach((g) => bucket(g.owner_id, g.owner_name).groups.push(g));
  arranged.forEach((a) => bucket(a.owner_id, a.owner_name).arranged.push(a));

  const spend =
    claims.reduce((s, c) => s + (lineAmount(c.amount, c.price, c.quantity) || 0), 0) +
    groups.reduce((s, g) => s + (num(g.amount) || 0), 0) +
    arranged.reduce((s, a) => s + (lineAmount(a.amount, a.price, a.quantity) || 0), 0);
  const total = claims.length + groups.length + arranged.length;
  const done = claims.filter((c) => c.purchased).length + groups.filter((g) => g.purchased).length
    + arranged.filter((a) => a.purchased).length;

  return (
    <>
      <Header user={me} current="shopping" />
      <main className="page">
        <h1>Your shopping list</h1>
        {total === 0 ? (
          <div className="empty">
            <p>You haven’t claimed anything yet. <Link href="/family">Browse the family’s lists</Link> to get started.</p>
          </div>
        ) : (
          <>
            <p className="lede">
              {done} of {total} bought{spend > 0 ? `. About ${money(spend)} in all, based on prices and group shares.` : '.'}
            </p>
            {[...byOwner.values()].map((o) => (
              <section key={o.id} className="recipient">
                <h2><Link href={`/person/${o.id}`}>For {o.name}</Link></h2>
                <ul className="checklist">
                  {o.claims.map((c) => (
                    <li key={`c${c.item_id}`} className={c.purchased ? 'done' : ''}>
                      <div>
                        <span className="item-name">
                          {c.url ? <a href={c.url} target="_blank" rel="noopener noreferrer">{c.name}</a> : c.name}<OccChip x={c} />
                        </span>
                        <span className="item-meta">
                          {lineAmount(c.amount, c.price, c.quantity) !== null ? `${c.quantity > 1 ? `${c.quantity} for ` : ''}${money(lineAmount(c.amount, c.price, c.quantity))}` : c.quantity > 1 ? `${c.quantity} of them` : ''}
                          {c.removed_at && <em className="warn"> {o.name} took this off their list</em>}
                        </span>
                      </div>
                      <form action={toggleClaimPurchased}>
                        <input type="hidden" name="itemId" value={c.item_id} />
                        <SubmitButton className={`check${c.purchased ? ' on' : ''}`} pendingText="…" aria-pressed={c.purchased}>
                          {c.purchased ? 'Bought' : 'Mark bought'}
                        </SubmitButton>
                      </form>
                    </li>
                  ))}
                  {o.groups.map((g) => (
                    <li key={`g${g.group_id}`} className={g.purchased ? 'done' : ''}>
                      <div>
                        <span className="item-name">
                          {g.url ? <a href={g.url} target="_blank" rel="noopener noreferrer">{g.name}</a> : g.name}<OccChip x={g} />
                        </span>
                        <span className="item-meta">
                          Group gift with {g.member_count - 1} other{g.member_count === 2 ? '' : 's'}
                          {num(g.amount) !== null && `, your share ${money(g.amount)}`}
                          {num(g.price) !== null && `, ${money(g.pledged)} of ${money(g.price)} pledged`}
                          {g.organizer_id !== me.id && `, ${g.organizer_name} is buying it`}
                          {g.removed_at && <em className="warn"> {o.name} took this off their list</em>}
                        </span>
                      </div>
                      {g.organizer_id === me.id ? (
                        <form action={toggleGroupPurchased}>
                          <input type="hidden" name="groupId" value={g.group_id} />
                          <SubmitButton className={`check${g.purchased ? ' on' : ''}`} pendingText="…" aria-pressed={g.purchased}>
                            {g.purchased ? 'Bought' : 'Mark bought'}
                          </SubmitButton>
                        </form>
                      ) : (
                        <span className={`check static${g.purchased ? ' on' : ''}`}>{g.purchased ? 'Bought' : 'Not yet'}</span>
                      )}
                    </li>
                  ))}
                  {o.arranged.map((a) => {
                    const amt = lineAmount(a.amount, a.price, a.quantity);
                    return (
                      <li key={`a${a.id}`} className={a.purchased ? 'done' : ''}>
                        <div>
                          <span className="item-name">
                            {a.url ? <a href={a.url} target="_blank" rel="noopener noreferrer">{a.name}</a> : a.name}<OccChip x={a} />
                          </span>
                          <span className="item-meta">
                            From {a.giver_user_id === me.id ? 'your household (off the list)' : a.giver_name}
                            {a.quantity > 1 && `, ${a.quantity}`}
                            {amt !== null && `, ${money(amt)}`}
                            {a.removed_at && <em className="warn"> {o.name} took this off their list</em>}
                          </span>
                        </div>
                        <form action={toggleAllocation}>
                          <input type="hidden" name="id" value={a.id} />
                          <input type="hidden" name="field" value="purchased" />
                          <SubmitButton className={`check${a.purchased ? ' on' : ''}`} pendingText="…" aria-pressed={a.purchased}>
                            {a.purchased ? 'Bought' : 'Mark bought'}
                          </SubmitButton>
                        </form>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </>
        )}
      </main>
    </>
  );
}
