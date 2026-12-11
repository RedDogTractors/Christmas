'use client';

import { useEffect, useRef, useState } from 'react';
import { useFormState } from 'react-dom';
import { saveOccasion, saveEmailSettings, unsubscribe, sendTestEmail } from '@/app/actions';
import SubmitButton from './SubmitButton';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];

function Message({ state }) {
  if (state?.error) return <p className="msg error" role="alert">{state.error}</p>;
  if (state?.ok) return <p className="msg ok" role="status">{state.ok}</p>;
  return null;
}

// Add or edit an occasion. `people` lists whom it can be for; omit to mean "yourself".
export function OccasionForm({ occasion, people, defaultUserId, birthdayTaken = [] }) {
  const [state, action] = useFormState(saveOccasion, null);
  const ref = useRef(null);
  const editing = Boolean(occasion);
  const [kind, setKind] = useState(occasion?.kind === 'birthday' ? 'birthday' : 'custom');
  const [recurring, setRecurring] = useState(occasion ? (occasion.recurring ? 'yearly' : 'once') : 'once');
  const [who, setWho] = useState(String(defaultUserId ?? ''));
  const thisYear = new Date().getFullYear();

  useEffect(() => {
    if (state?.ok && !editing) { ref.current?.reset(); setKind('custom'); setRecurring('once'); }
  }, [state, editing]);

  const birthdayBlocked = !editing && kind === 'birthday' && birthdayTaken.includes(Number(who));

  return (
    <form ref={ref} action={action} className="item-form">
      {editing && <input type="hidden" name="id" value={occasion.id} />}
      {editing || !people ? (
        <input type="hidden" name="userId" value={occasion?.user_id ?? defaultUserId} />
      ) : (
        <label>
          For
          <select name="userId" value={who} onChange={(e) => setWho(e.target.value)} required>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
      )}
      {editing ? (
        <input type="hidden" name="kind" value={kind} />
      ) : (
        <label>
          Type
          <select name="kind" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="custom">Special occasion</option>
            <option value="birthday">Birthday</option>
          </select>
        </label>
      )}
      {kind === 'custom' && (
        <label className="span-2">
          Occasion
          <input name="name" maxLength={60} required defaultValue={occasion?.name || ''}
            placeholder="e.g. High school graduation, Summer camp, Housewarming" />
        </label>
      )}
      <label>
        Month
        <select name="month" defaultValue={occasion?.month || ''} required>
          <option value="" disabled>Choose…</option>
          {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
        </select>
      </label>
      <label>
        Day
        <input name="day" type="number" min={1} max={31} required defaultValue={occasion?.day || ''} />
      </label>
      {kind === 'custom' && (
        <fieldset className="radios span-2 inline-radios">
          <legend className="sr-only">How often</legend>
          <label><input type="radio" name="recurring" value="once" checked={recurring === 'once'} onChange={() => setRecurring('once')} /> One time</label>
          <label><input type="radio" name="recurring" value="yearly" checked={recurring === 'yearly'} onChange={() => setRecurring('yearly')} /> Every year</label>
        </fieldset>
      )}
      {kind === 'custom' && recurring === 'once' && (
        <label>
          Year
          <input name="year" type="number" min={thisYear - 1} max={thisYear + 10} required
            defaultValue={occasion?.year || thisYear} />
        </label>
      )}
      <details className="span-2 reminder-days" open={editing}>
        <summary>Reminder timing</summary>
        <div className="item-form nested">
          <label>
            Remind them to add ideas
            <span className="days-input"><input name="selfDays" type="number" min={0} max={365}
              defaultValue={occasion?.remind_self_days ?? 60} /> days before</span>
          </label>
          <label>
            Tell the family
            <span className="days-input"><input name="familyDays" type="number" min={0} max={365}
              defaultValue={occasion?.notify_family_days ?? 30} /> days before</span>
          </label>
          <p className="hint span-2">Use 0 to skip that reminder. Reminders go by email to people who’ve turned them on.</p>
        </div>
      </details>
      <div className="span-2 form-foot">
        <SubmitButton pendingText="Saving…" disabled={birthdayBlocked}>{editing ? 'Save occasion' : 'Add occasion'}</SubmitButton>
        {birthdayBlocked && <p className="msg error">That birthday is already saved. Edit it instead.</p>}
        <Message state={state} />
      </div>
    </form>
  );
}

export function EmailSettingsForm({ email, reminders }) {
  const [state, action] = useFormState(saveEmailSettings, null);
  return (
    <form action={action} className="stack">
      <label>
        Email address
        <input name="email" type="email" maxLength={200} defaultValue={email || ''} autoComplete="email" placeholder="you@example.com" />
        <span className="hint">Only you can see this. It’s used only for Wishbook reminders.</span>
      </label>
      <label className="check-label">
        <input type="checkbox" name="reminders" defaultChecked={reminders} /> Send me reminders by email
      </label>
      <Message state={state} />
      <SubmitButton pendingText="Saving…">Save</SubmitButton>
    </form>
  );
}

export function UnsubscribeForm({ token }) {
  const [state, action] = useFormState(unsubscribe, null);
  if (state?.ok) return <p className="msg ok" role="status">{state.ok}</p>;
  return (
    <form action={action} className="stack">
      <input type="hidden" name="t" value={token} />
      <Message state={state} />
      <SubmitButton pendingText="Saving…">Stop reminder emails</SubmitButton>
    </form>
  );
}

export function TestEmailForm() {
  const [state, action] = useFormState(sendTestEmail, null);
  return (
    <form action={action} className="inline-form">
      <SubmitButton className="btn ghost" pendingText="Sending…">Send me a test email</SubmitButton>
      <Message state={state} />
    </form>
  );
}
