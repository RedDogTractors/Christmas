'use client';

import { useEffect, useRef } from 'react';
import { useFormState } from 'react-dom';
import { addGiver, addOffListGift } from '@/app/actions';
import SubmitButton from './SubmitButton';

function Message({ state }) {
  if (state?.error) return <p className="msg error" role="alert">{state.error}</p>;
  if (state?.ok) return <p className="msg ok" role="status">{state.ok}</p>;
  return null;
}

function useResetOnSuccess(state) {
  const ref = useRef(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);
  return ref;
}

export function AddGiverForm() {
  const [state, action] = useFormState(addGiver, null);
  const ref = useResetOnSuccess(state);
  return (
    <form ref={ref} action={action} className="inline-form">
      <label className="grow">
        New outside giver
        <input name="name" maxLength={60} placeholder="e.g. Grandma & Grandpa Russell" required />
      </label>
      <SubmitButton pendingText="Adding…">Add giver</SubmitButton>
      <Message state={state} />
    </form>
  );
}

export function OffListGiftForm({ givers, recipients }) {
  const [state, action] = useFormState(addOffListGift, null);
  const ref = useResetOnSuccess(state);
  return (
    <form ref={ref} action={action} className="item-form">
      <label>
        From
        <select name="giver" defaultValue="me" required>
          {givers.map((g) => (
            <option key={g.id} value={g.isMine ? 'me' : g.id}>{g.label}</option>
          ))}
        </select>
      </label>
      <label>
        For
        <select name="recipient" defaultValue="" required>
          <option value="" disabled>Choose…</option>
          {recipients.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
      </label>
      <label className="span-2">
        Gift
        <input name="description" maxLength={120} required placeholder="e.g. Savings bond, sweater from Grandma" />
      </label>
      <label className="span-2">
        Link <span className="optional">(optional)</span>
        <input name="url" inputMode="url" />
      </label>
      <label>
        Amount
        <input name="amount" inputMode="decimal" placeholder="0.00" />
      </label>
      <label>
        How many?
        <input name="quantity" type="number" min={1} max={99} defaultValue={1} />
      </label>
      <label className="span-2 check-label">
        <input type="checkbox" name="purchased" /> Already bought
      </label>
      <div className="span-2 form-foot">
        <SubmitButton pendingText="Adding…">Add gift</SubmitButton>
        <Message state={state} />
      </div>
    </form>
  );
}
