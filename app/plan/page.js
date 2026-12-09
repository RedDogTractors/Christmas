import Link from 'next/link';
import { requireOrchestrator, ensureSelfGiver } from '@/lib/auth';
import { getPlan } from '@/lib/plan';
import { money } from '@/lib/format';
import {
  setBudget, setLineAmount, toggleAllocation, toggleClaimPurchased, releaseAllocation,
  renameGiver, removeGiver,
} from '@/app/actions';
import Header from '@/components/Header';
import SubmitButton from '@/components/SubmitButton';
import { AddGiverForm, OffListGiftForm } from '@/components/PlanForms';

export const metadata = { title: 'Budgets · Wishbook' };

function giverLabel(g) {
  if (g.isMine) return 'Your household';
  if (!g.outside) return `${g.name}’s household`;
  return g.name;
}

function Bar({ budget, planned, purchased }) {
  const denom = Math.max(budget || 0, planned, 0.01);
  const over = budget !== null && planned > budget;
  const pct = (v) => `${Math.min(100, (v / denom) * 100).toFixed(1)}%`;
  return (
    <div className="bar" role="img" aria-label={`${money(planned) || '$0'} planned, ${money(purchased) || '$0'} bought${budget !== null ? `, budget ${money(budget)}` : ''}`}>
      <span className={`bar-planned${over ? ' over' : ''}`} style={{ width: pct(planned) }} />
      <span className="bar-bought" style={{ width: pct(purchased) }} />
      {over && <span className="bar-limit" style={{ left: pct(budget) }} />}
    </div>
  );
}

function Amount({ value }) {
  return value === null || value === undefined ? <span className="muted">no price</span> : money(value) || '$0';
}

export default async function PlanPage() {
  const me = await requireOrchestrator();
  await ensureSelfGiver(me);
  const { givers, recipients } = await getPlan(me.id, me.family_id);
  const outside = givers.filter((g) => g.outside);
  const grand = givers.reduce(
    (t, g) => ({
      budget: t.budget + g.totals.budget, planned: t.planned + g.totals.planned,
      purchased: t.purchased + g.totals.purchased, owed: t.owed + g.totals.owed,
    }),
    { budget: 0, planned: 0, purchased: 0, owed: 0 },
  );

  return (
    <>
      <Header user={me} current="plan" />
      <main className="page wide">
        <div className="title-row">
          <h1>Gift budgets</h1>
          <a className="btn ghost" href="/plan/export" download>Download spreadsheet</a>
        </div>
        <p className="lede">
          Budgets for your household and for outside givers like grandparents. Gifts for you never
          appear here, so your own surprises stay safe.
        </p>

        <section className="panel overview">
          <h2>Overview</h2>
          <div className="stats">
            <div><span className="stat">{money(grand.budget) || '$0'}</span><span className="stat-label">budgeted</span></div>
            <div><span className="stat">{money(grand.planned) || '$0'}</span><span className="stat-label">planned</span></div>
            <div><span className="stat">{money(grand.purchased) || '$0'}</span><span className="stat-label">bought</span></div>
            <div><span className="stat">{money(grand.owed) || '$0'}</span><span className="stat-label">awaiting reimbursement</span></div>
          </div>
          <ul className="chart">
            {givers.map((g) => (
              <li key={g.id}>
                <a href={`#giver-${g.id}`} className="chart-label">{giverLabel(g)}</a>
                <Bar budget={g.totals.budget || null} planned={g.totals.planned} purchased={g.totals.purchased} />
                <span className="chart-num">
                  {money(g.totals.planned) || '$0'}{g.totals.budget ? ` of ${money(g.totals.budget)}` : ''}
                </span>
              </li>
            ))}
          </ul>
          <p className="legend">
            <span className="key key-bought" /> bought <span className="key key-planned" /> planned
            <span className="key key-over" /> over budget
          </p>
        </section>

        {outside.length === 0 && (
          <div className="empty">
            <p>Add the grandparents or anyone else who won’t use the app under <a href="#givers">Outside givers</a> below. Then you can set their budgets and claim gifts for them.</p>
          </div>
        )}

        {givers.map((g) => (
          <section key={g.id} id={`giver-${g.id}`} className="giver">
            <div className="giver-head">
              <h2>{giverLabel(g)}</h2>
              <p className="giver-totals">
                {money(g.totals.planned) || '$0'} planned of {money(g.totals.budget) || '$0'}
                {' · '}{money(g.totals.purchased) || '$0'} bought
                {g.outside && g.totals.owed > 0 && <> · <strong className="owed">{money(g.totals.owed)} to be reimbursed</strong></>}
              </p>
            </div>
            <ul className="budget-rows">
              {g.rows.map((r) => (
                <li key={r.recipient.id} className={r.budget === null && r.lines.length === 0 ? 'quiet' : ''}>
                  <div className="row-main">
                    <span className="row-name">{r.recipient.name}</span>
                    <Bar budget={r.budget} planned={r.planned} purchased={r.purchased} />
                    <span className="row-num">
                      {money(r.planned) || '$0'}{r.budget !== null ? ` of ${money(r.budget)}` : ''}
                      {r.budget !== null && r.planned > r.budget && <span className="overby">over by {money(r.planned - r.budget)}</span>}
                      {r.budget !== null && r.planned < r.budget && <span className="left">{money(r.budget - r.planned)} left</span>}
                    </span>
                    <form action={setBudget} className="budget-form">
                      <input type="hidden" name="giverId" value={g.id} />
                      <input type="hidden" name="recipientId" value={r.recipient.id} />
                      <label className="sr-only" htmlFor={`b-${g.id}-${r.recipient.id}`}>Budget for {r.recipient.name}</label>
                      <input id={`b-${g.id}-${r.recipient.id}`} name="amount" inputMode="decimal" placeholder="Budget" defaultValue={r.budget ?? ''} />
                      <SubmitButton className="btn ghost small" pendingText="…">Set</SubmitButton>
                    </form>
                  </div>
                  {r.lines.length > 0 && (
                    <ul className="lines">
                      {r.lines.map((l) => (
                        <li key={l.key} className={l.purchased ? 'done' : ''}>
                          <span className="line-name">
                            {l.url ? <a href={l.url} target="_blank" rel="noopener noreferrer">{l.name}</a> : l.name}
                            {l.quantity > 1 && ` ×${l.quantity}`}
                            {!l.onList && <span className="tagchip">off list</span>}
                            {l.removed && <span className="tagchip warnchip">removed from list</span>}
                          </span>
                          <span className="line-ctl">
                            {l.editable && l.kind !== 'share' ? (
                              <form action={setLineAmount} className="amount-form">
                                <input type="hidden" name="kind" value={l.kind} />
                                {l.kind === 'alloc' && <input type="hidden" name="id" value={l.id} />}
                                {l.kind === 'claim' && <input type="hidden" name="itemId" value={l.itemId} />}
                                <input name="amount" inputMode="decimal" aria-label="Amount" defaultValue={l.amount ?? ''} placeholder="$" />
                                <SubmitButton className="link-btn small" pendingText="…">Save</SubmitButton>
                              </form>
                            ) : (
                              <span className="line-amt"><Amount value={l.amount} /></span>
                            )}
                            {l.kind === 'alloc' && (
                              <form action={toggleAllocation}>
                                <input type="hidden" name="id" value={l.id} />
                                <input type="hidden" name="field" value="purchased" />
                                <SubmitButton className={`check small${l.purchased ? ' on' : ''}`} pendingText="…" aria-pressed={l.purchased}>
                                  {l.purchased ? 'Bought' : 'Not bought'}
                                </SubmitButton>
                              </form>
                            )}
                            {l.kind === 'claim' && l.editable && (
                              <form action={toggleClaimPurchased}>
                                <input type="hidden" name="itemId" value={l.itemId} />
                                <SubmitButton className={`check small${l.purchased ? ' on' : ''}`} pendingText="…" aria-pressed={l.purchased}>
                                  {l.purchased ? 'Bought' : 'Not bought'}
                                </SubmitButton>
                              </form>
                            )}
                            {(l.kind === 'share' || (l.kind === 'claim' && !l.editable)) && (
                              <span className={`check small static${l.purchased ? ' on' : ''}`}>{l.purchased ? 'Bought' : 'Not yet'}</span>
                            )}
                            {g.outside && l.kind === 'alloc' && (
                              <form action={toggleAllocation}>
                                <input type="hidden" name="id" value={l.id} />
                                <input type="hidden" name="field" value="reimbursed" />
                                <SubmitButton className={`check small gold${l.reimbursed ? ' on' : ''}`} pendingText="…" aria-pressed={l.reimbursed}>
                                  {l.reimbursed ? 'Repaid' : 'Not repaid'}
                                </SubmitButton>
                              </form>
                            )}
                            {l.kind === 'alloc' && (
                              <form action={releaseAllocation}>
                                <input type="hidden" name="id" value={l.id} />
                                <SubmitButton className="link-btn small danger-text" pendingText="…" aria-label={`Remove ${l.name}`}>Remove</SubmitButton>
                              </form>
                            )}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {r.unpriced > 0 && <p className="hint">{r.unpriced} gift{r.unpriced === 1 ? ' has' : 's have'} no price yet, so totals are low.</p>}
                </li>
              ))}
            </ul>
          </section>
        ))}

        <section className="panel">
          <h2>Add a gift that isn’t on a list</h2>
          <p className="hint">For things a giver picked themselves. To claim something from a wish list, open that person’s list from <Link href="/family">Family</Link> and use “Claim for.”</p>
          <OffListGiftForm
            givers={givers.map((g) => ({ id: g.id, isMine: g.isMine, label: giverLabel(g) })).filter((g) => g.isMine || givers.find((x) => x.id === g.id).outside)}
            recipients={recipients}
          />
        </section>

        <section className="panel" id="givers">
          <h2>Outside givers</h2>
          <p className="hint">People who give through you and don’t use the app. A giver can be removed once it has no gifts.</p>
          {outside.length > 0 && (
            <ul className="giver-list">
              {outside.map((g) => (
                <li key={g.id}>
                  <form action={renameGiver} className="inline-form">
                    <input type="hidden" name="id" value={g.id} />
                    <label className="sr-only" htmlFor={`gn-${g.id}`}>Name</label>
                    <input id={`gn-${g.id}`} name="name" defaultValue={g.name} maxLength={60} required />
                    <SubmitButton className="btn ghost small" pendingText="…">Rename</SubmitButton>
                    {g.alloc_count === 0 && (
                      <SubmitButton className="btn ghost small danger" formAction={removeGiver} pendingText="…">Remove</SubmitButton>
                    )}
                  </form>
                </li>
              ))}
            </ul>
          )}
          <AddGiverForm />
        </section>
      </main>
    </>
  );
}
