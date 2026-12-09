'use client';

import { useFormState } from 'react-dom';
import { login, register, resetPin, changePin, setOrchestrator, createFamily, adminResetPin, updateFamily } from '@/app/actions';
import SubmitButton from './SubmitButton';

function Message({ state }) {
  if (state?.error) return <p className="msg error" role="alert">{state.error}</p>;
  if (state?.ok) return <p className="msg ok" role="status">{state.ok}</p>;
  return null;
}

const pinProps = { inputMode: 'numeric', pattern: '[0-9]{4,8}', minLength: 4, maxLength: 8, required: true };

export function LoginForm() {
  const [state, action] = useFormState(login, null);
  return (
    <form action={action} className="stack">
      <label>Your name<input name="name" autoComplete="username" required /></label>
      <label>PIN<input name="pin" type="password" autoComplete="current-password" {...pinProps} /></label>
      {state?.needCode && (
        <label>Family code<input name="code" autoComplete="off" required autoFocus /></label>
      )}
      <Message state={state} />
      <SubmitButton pendingText="Signing in…">Sign in</SubmitButton>
    </form>
  );
}

export function RegisterForm() {
  const [state, action] = useFormState(register, null);
  return (
    <form action={action} className="stack">
      <label>Family code<input name="code" autoComplete="off" required /></label>
      <label>
        Your name
        <input name="name" maxLength={40} autoComplete="username" required />
        <span className="hint">How the family knows you, like “Grandma Jo” or “Ben R.”</span>
      </label>
      <label>Choose a PIN (4–8 digits)<input name="pin" type="password" autoComplete="new-password" {...pinProps} /></label>
      <label>Type the PIN again<input name="pin2" type="password" autoComplete="new-password" {...pinProps} /></label>
      <Message state={state} />
      <SubmitButton pendingText="Creating account…">Create account</SubmitButton>
    </form>
  );
}

export function ResetPinForm() {
  const [state, action] = useFormState(resetPin, null);
  return (
    <form action={action} className="stack">
      <label>Admin code<input name="admin" type="password" autoComplete="off" required /></label>
      <label>Name of the person<input name="name" required /></label>
      <label>Their family code <span className="optional">(needed only if two families use that name)</span><input name="code" autoComplete="off" /></label>
      <label>New PIN<input name="pin" type="password" autoComplete="new-password" {...pinProps} /></label>
      <label>Type the new PIN again<input name="pin2" type="password" autoComplete="new-password" {...pinProps} /></label>
      <Message state={state} />
      <SubmitButton pendingText="Resetting…">Reset PIN</SubmitButton>
    </form>
  );
}

export function ChangePinForm() {
  const [state, action] = useFormState(changePin, null);
  return (
    <form action={action} className="stack">
      <label>Current PIN<input name="current" type="password" autoComplete="current-password" {...pinProps} /></label>
      <label>New PIN<input name="pin" type="password" autoComplete="new-password" {...pinProps} /></label>
      <label>Type the new PIN again<input name="pin2" type="password" autoComplete="new-password" {...pinProps} /></label>
      <Message state={state} />
      <SubmitButton pendingText="Changing…">Change PIN</SubmitButton>
    </form>
  );
}

export function OrchestratorForm() {
  const [state, action] = useFormState(setOrchestrator, null);
  return (
    <form action={action} className="stack">
      <label>Admin code<input name="admin" type="password" autoComplete="off" required /></label>
      <label>Name of the person<input name="name" required /></label>
      <label>Their family code <span className="optional">(needed only if two families use that name)</span><input name="code" autoComplete="off" /></label>
      <fieldset className="radios">
        <label><input type="radio" name="role" value="orchestrator" defaultChecked /> Make a gift orchestrator</label>
        <label><input type="radio" name="role" value="admin" /> Make a family admin (also an orchestrator)</label>
        <label><input type="radio" name="role" value="none" /> Remove both roles</label>
      </fieldset>
      <Message state={state} />
      <SubmitButton pendingText="Saving…">Save</SubmitButton>
    </form>
  );
}

export function CreateFamilyForm() {
  const [state, action] = useFormState(createFamily, null);
  return (
    <form action={action} className="stack">
      <label>
        Invitation code
        <input name="invite" autoComplete="off" required />
        <span className="hint">From the person who runs this site.</span>
      </label>
      <label>
        Family name
        <input name="familyName" maxLength={60} required placeholder="e.g. The Starnes Family" />
      </label>
      <label>
        Choose a family code
        <input name="code" minLength={6} maxLength={40} autoComplete="off" required placeholder="e.g. snowfall-2026" />
        <span className="hint">Your relatives type this once to join. 6 or more characters, no spaces. Make it hard to guess.</span>
      </label>
      <label>Your name<input name="name" maxLength={40} autoComplete="username" required /></label>
      <label>Choose a PIN (4–8 digits)<input name="pin" type="password" autoComplete="new-password" {...pinProps} /></label>
      <label>Type the PIN again<input name="pin2" type="password" autoComplete="new-password" {...pinProps} /></label>
      <Message state={state} />
      <SubmitButton pendingText="Creating…">Start our family</SubmitButton>
    </form>
  );
}

export function FamilyDetailsForm({ name, code }) {
  const [state, action] = useFormState(updateFamily, null);
  return (
    <form action={action} className="stack">
      <label>Family name<input name="familyName" maxLength={60} defaultValue={name} required /></label>
      <label>
        Family code
        <input name="code" maxLength={40} defaultValue={code || ''} autoComplete="off" required />
        <span className="hint">New relatives use this to join. Changing it doesn’t sign anyone out.</span>
      </label>
      <Message state={state} />
      <SubmitButton pendingText="Saving…">Save</SubmitButton>
    </form>
  );
}

export function MemberPinForm({ members }) {
  const [state, action] = useFormState(adminResetPin, null);
  return (
    <form action={action} className="inline-form">
      <label className="qty">
        Person
        <select name="userId" required defaultValue="">
          <option value="" disabled>Choose…</option>
          {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </label>
      <label className="qty">
        New PIN
        <input name="pin" inputMode="numeric" pattern="[0-9]{4,8}" minLength={4} maxLength={8} required className="short" autoComplete="off" />
      </label>
      <SubmitButton pendingText="Saving…">Set PIN</SubmitButton>
      <Message state={state} />
    </form>
  );
}
