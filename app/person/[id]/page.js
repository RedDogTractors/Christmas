import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { sql } from '@/lib/db';
import { getListForGiver, getOffListFor, getOutsideGivers } from '@/lib/queries';
import { money, num } from '@/lib/format';
import { getPersonOccasions, occasionKey, parseOccasionKey, formatDate, whenText, canManageFor } from '@/lib/occasions';
import { setClaim, startGroup, joinGroup, leaveGroup, claimFor, releaseAllocation, removeItem } from '@/app/actions';
import Header from '@/components/Header';
import SubmitButton from '@/components/SubmitButton';
import ItemForm from '@/components/ItemForm';
import OccasionTabs from '@/components/OccasionTabs';

export default async function PersonPage({ params, searchParams }) {
  const me = await requireUser();
  const ownerId = Number.parseInt(params.id, 10);
  if (!Number.isInteger(ownerId)) notFound();
  // Never show anyone the claim status of their own list.
  if (ownerId === me.id) redirect('/me');

  const owner = (await sql`SELECT id, name FROM users WHERE id = ${ownerId} AND family_id = ${me.family_id}`)[0];
  if (!owner) notFound();
  const occasions = await getPersonOccasions(ownerId, me.family_id);
  const wanted = parseOccasionKey(searchParams?.o);
  const current = occasions.find((o) => o.id === wanted) || occasions[0];
  const key = occasionKey(current);
  const isXmas = current.kind === 'christmas';
  const listName = isXmas ? 'Christmas list' : current.kind === 'birthday' ? 'birthday list' : `${current.name} list`;
  const canAdd = canManageFor(me, ownerId);
  // Remember that this list was opened, which stops "come see this list" reminders.
  await sql`INSERT INTO list_views (viewer_id, owner_id, occasion_id) VALUES (${me.id}, ${ownerId}, ${current.id})
    ON CONFLICT (viewer_id, owner_id, COALESCE(occasion_id, 0)) DO UPDATE SET viewed_at = now()`;
  const [items, offList, givers] = await Promise.all([
    getListForGiver(ownerId, me.id, current.id),
    isXmas ? getOffListFor(ownerId, me.id) : Promise.resolve([]),
    me.is_orchestrator ? getOutsideGivers(me.family_id) : Promise.resolve([]),
  ]);

  return (
    <>
      <Header user={me} current="family" />
      <main className="page">
        <p className="crumb"><Link href="/family">Family</Link></p>
        <h1>{owner.name}’s lists</h1>
        <p className="lede">{owner.name} can’t see any of the claims below.</p>

        <OccasionTabs occasions={occasions} current={key}
          hrefFor={(k) => (k === 'christmas' ? `/person/${ownerId}` : `/person/${ownerId}?o=${k}`)} />

        <p className="occ-heading">
          <strong>{owner.name}’s {listName}</strong>
          <span className="muted"> · {current.past
            ? `was ${formatDate(new Date(Date.UTC(current.year, current.month - 1, current.day)), true)}`
            : `${formatDate(current.next)}, ${whenText(current.days)}`}</span>
        </p>

        {items.length === 0 ? (
          <div className="empty"><p>Nothing on this list yet. Check back closer to the day.</p></div>
        ) : (
          <ul className="tags">
            {items.map((item) => <GiftTag key={item.id} item={item} meId={me.id} orchestrator={me.is_orchestrator} givers={givers} />)}
          </ul>
        )}

        {canAdd && !current.past && (
          <details className="panel add-for">
            <summary>Add an idea to {owner.name}’s {listName}</summary>
            <p className="hint">{owner.name} will see ideas you add, but never who claims them.</p>
            <ItemForm key={key} occasion={key} ownerId={ownerId} prompt="Gift idea" />
          </details>
        )}
        {canAdd && (
          <p className="aside"><Link href={`/occasions?for=${ownerId}`}>Add or change {owner.name}’s occasions</Link></p>
        )}

        {offList.length > 0 && (
          <section className="offlist">
            <h2>Also planned for {owner.name}</h2>
            <p className="hint">Gifts that aren’t on the list, so nobody doubles up.</p>
            <ul className="who">
              {offList.map((a) => (
                <li key={a.id}>
                  {a.url ? <a href={a.url} target="_blank" rel="noopener noreferrer">{a.description}</a> : a.description}
                  {a.quantity > 1 && ` (${a.quantity})`}, from {a.giver_name}
                  {me.is_orchestrator && (
                    <form action={releaseAllocation} className="inline-release">
                      <input type="hidden" name="id" value={a.id} />
                      <SubmitButton className="link-btn small" pendingText="…">Remove</SubmitButton>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </>
  );
}

function GiftTag({ item, meId, orchestrator, givers }) {
  const covered = item.remaining === 0;
  const myQty = item.myClaim?.quantity || 0;
  const maxForMe = item.remaining + myQty;
  const canStartGroup = item.remaining > 0;

  return (
    <li className={`tag${covered ? ' covered' : ''}`}>
      <div className="tag-body">
        <div className="tag-head">
          <h3 className="tag-title">
            {item.url ? <a href={item.url} target="_blank" rel="noopener noreferrer">{item.name}</a> : item.name}
          </h3>
          {covered && <span className="stamp">Covered</span>}
        </div>
        <p className="tag-facts">
          {item.price !== null && <span>{money(item.price)}</span>}
          {item.quantity > 1 && <span>Wants {item.quantity}</span>}
          {!covered && item.quantity > 1 && <span className="open">{item.remaining} still needed</span>}
        </p>
        {item.notes && <p className="tag-notes">{item.notes}</p>}
        {item.created_by === meId && (
          <details className="tag-edit">
            <summary>Edit the idea you added</summary>
            <ItemForm item={item} />
            <form action={removeItem} className="remove-form">
              <input type="hidden" name="id" value={item.id} />
              <SubmitButton className="btn ghost danger" pendingText="Removing…">Remove this idea</SubmitButton>
            </form>
          </details>
        )}

        {(item.claims.length > 0 || item.groups.length > 0 || item.allocs.length > 0) && (
          <ul className="who">
            {item.claims.map((c) => (
              <li key={`c${c.user_id}`}>
                {c.user_id === meId ? 'You’re' : `${c.name} is`} getting {c.quantity === 1 && item.quantity === 1 ? 'this' : c.quantity}
                {c.purchased && <span className="bought">bought</span>}
              </li>
            ))}
            {item.allocs.map((a) => (
              <li key={`a${a.id}`}>
                Claimed for {a.giver_name}{item.quantity > 1 ? ` (${a.quantity})` : ''}
                {a.created_by_name && <span className="via"> · arranged by {a.created_by_name}</span>}
                {a.purchased && <span className="bought">bought</span>}
                {orchestrator && (
                  <form action={releaseAllocation} className="inline-release">
                    <input type="hidden" name="id" value={a.id} />
                    <SubmitButton className="link-btn small" pendingText="…">Release</SubmitButton>
                  </form>
                )}
              </li>
            ))}
            {item.groups.map((g) => (
              <li key={`g${g.id}`}>
                Group gift organized by {g.organizer_id === meId ? 'you' : g.organizer_name}
                {g.purchased && <span className="bought">bought</span>}
                <span className="group-line">
                  {g.members.map((m) => `${m.user_id === meId ? 'You' : m.name}${num(m.amount) !== null ? ` ${money(m.amount)}` : ''}`).join(', ')}
                  {item.price !== null && `. ${money(g.pledged)} of ${money(item.price)} pledged`}
                  {item.price === null && g.pledged > 0 && `. ${money(g.pledged)} pledged`}
                </span>
              </li>
            ))}
          </ul>
        )}

        <div className="actions">
          {item.myClaim ? (
            <div className="action-row">
              {maxForMe > 1 && (
                <form action={setClaim} className="inline-form">
                  <input type="hidden" name="itemId" value={item.id} />
                  <label className="qty">
                    How many
                    <input name="quantity" type="number" min={1} max={maxForMe} defaultValue={myQty} />
                  </label>
                  <SubmitButton className="btn ghost">Update</SubmitButton>
                </form>
              )}
              <form action={setClaim}>
                <input type="hidden" name="itemId" value={item.id} />
                <input type="hidden" name="quantity" value="0" />
                <SubmitButton className="btn ghost" pendingText="Releasing…">Release my claim</SubmitButton>
              </form>
            </div>
          ) : null}
          {item.remaining > 0 && (!item.myClaim || (orchestrator && givers.length > 0)) && (
            <ClaimForm item={item} orchestrator={orchestrator} givers={givers} includeMe={!item.myClaim} />
          )}

          {item.groups.map((g) => (
            <form key={g.id} action={joinGroup} className="inline-form">
              <input type="hidden" name="groupId" value={g.id} />
              <label className="qty">
                {g.isMember ? 'Your share' : `Chip in with ${g.organizer_id === meId ? 'your' : `${g.organizer_name}’s`} group`}
                <input name="amount" inputMode="decimal" placeholder="$ amount (optional)" defaultValue={g.myAmount ?? ''} />
              </label>
              <SubmitButton className="btn ghost">{g.isMember ? 'Update share' : 'Join group'}</SubmitButton>
              {g.isMember && (
                <SubmitButton className="btn ghost" formAction={leaveGroup} pendingText="Leaving…">Leave group</SubmitButton>
              )}
            </form>
          ))}

          {canStartGroup && (
            <details className="split">
              <summary>Split it with others</summary>
              <form action={startGroup} className="inline-form">
                <input type="hidden" name="itemId" value={item.id} />
                <label className="qty">
                  Your share
                  <input name="amount" inputMode="decimal" placeholder="$ amount (optional)" />
                </label>
                <SubmitButton pendingText="Starting…">Start a group gift</SubmitButton>
              </form>
              <p className="hint">Reserves one of these for the group. Others can join from this page.</p>
            </details>
          )}
        </div>
      </div>
    </li>
  );
}

function ClaimForm({ item, orchestrator, givers, includeMe }) {
  const showFor = orchestrator && givers.length > 0;
  return (
    <form action={claimFor} className="inline-form">
      <input type="hidden" name="itemId" value={item.id} />
      {showFor ? (
        <label className="qty">
          Claim for
          <select name="for" defaultValue={includeMe ? 'me' : String(givers[0].id)}>
            {includeMe && <option value="me">Me</option>}
            {givers.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </label>
      ) : (
        <input type="hidden" name="for" value="me" />
      )}
      {item.remaining > 1 ? (
        <label className="qty">
          How many
          <input name="quantity" type="number" min={1} max={item.remaining} defaultValue={1} />
        </label>
      ) : (
        <input type="hidden" name="quantity" value="1" />
      )}
      {orchestrator && (
        <label className="qty">
          Price paid
          <input name="amount" inputMode="decimal" placeholder={item.price !== null ? 'List price' : '$ (optional)'} className="short" />
        </label>
      )}
      <SubmitButton pendingText="Claiming…">{showFor ? 'Claim' : 'I’ll get this'}</SubmitButton>
    </form>
  );
}
