import { requireFamilyAdmin } from '@/lib/auth';
import { sql } from '@/lib/db';
import { adminSetRole, setChristmasReminders } from '@/app/actions';
import { emailConfigured } from '@/lib/email';
import { runReminders } from '@/lib/reminders';
import { TestEmailForm } from '@/components/OccasionForms';
import Header from '@/components/Header';
import SubmitButton from '@/components/SubmitButton';
import { FamilyDetailsForm, MemberPinForm } from '@/components/AuthForms';

export const metadata = { title: 'Manage family · Wishbook' };

function RoleButton({ member, role, on, label, disabled }) {
  return (
    <form action={adminSetRole}>
      <input type="hidden" name="userId" value={member.id} />
      <input type="hidden" name="role" value={role} />
      <input type="hidden" name="on" value={on ? '0' : '1'} />
      <SubmitButton className={`check small${on ? ' on' : ''}`} pendingText="…" aria-pressed={on} disabled={disabled}
        title={disabled ? 'Your family needs at least one admin' : undefined}>
        {label}
      </SubmitButton>
    </form>
  );
}

export default async function ManagePage() {
  const me = await requireFamilyAdmin();
  const [family] = await sql`SELECT name, code, christmas_reminders FROM families WHERE id = ${me.family_id}`;
  const [{ with_email: withEmail }] = await sql`SELECT COUNT(*)::int AS with_email FROM users
    WHERE family_id = ${me.family_id} AND email IS NOT NULL AND email_reminders`;
  const preview = await runReminders({ dryRun: true, familyId: me.family_id });
  const members = await sql`SELECT id, name, is_orchestrator, is_family_admin, created_at
    FROM users WHERE family_id = ${me.family_id} ORDER BY lower(name)`;
  const adminCount = members.filter((m) => m.is_family_admin).length;

  return (
    <>
      <Header user={me} current="manage" />
      <main className="page">
        <h1>Manage your family</h1>
        <p className="lede">Only family admins see this page. Nothing here shows anyone’s claims or gifts.</p>

        <section className="panel">
          <h2>Family details</h2>
          <FamilyDetailsForm name={family.name} code={family.code} />
        </section>

        <section className="panel">
          <h2>Members</h2>
          <p className="hint">Tap a role to turn it on or off. Orchestrators get the Budgets tab. Admins get this page.</p>
          <ul className="members">
            {members.map((m) => (
              <li key={m.id}>
                <span className="row-name">{m.name}{m.id === me.id && <span className="muted"> (you)</span>}</span>
                <span className="line-ctl">
                  <RoleButton member={m} role="orchestrator" on={m.is_orchestrator} label="Orchestrator" />
                  <RoleButton member={m} role="admin" on={m.is_family_admin} label="Admin"
                    disabled={m.is_family_admin && adminCount <= 1} />
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="panel">
          <h2>Email reminders</h2>
          {emailConfigured()
            ? <p className="hint">Reminder emails are set up. {withEmail} {withEmail === 1 ? 'person has' : 'people have'} turned them on (each person adds their email under My list). Reminders go out once a day, in the morning.</p>
            : <p className="msg error">Reminder emails aren’t set up on this site yet. The site owner needs to add RESEND_API_KEY and EMAIL_FROM in Vercel.</p>}
          <div className="line-ctl">
            <form action={setChristmasReminders}>
              <input type="hidden" name="on" value={family.christmas_reminders ? '0' : '1'} />
              <SubmitButton className={`check small${family.christmas_reminders ? ' on' : ''}`} pendingText="…" aria-pressed={family.christmas_reminders}>
                Christmas reminders {family.christmas_reminders ? 'on' : 'off'}
              </SubmitButton>
            </form>
            {emailConfigured() && <TestEmailForm />}
          </div>
          <p className="hint">Christmas reminders go to everyone 60 days before (update your list) and 30 days before (time to shop).</p>
          <details className="reminder-preview">
            <summary>Who would get a reminder today ({preview.length})</summary>
            {preview.length === 0 ? <p className="hint">Nobody. Nothing is due today.</p> : (
              <ul className="who">
                {preview.map((r) => (
                  <li key={r.to}><strong>{r.name}</strong>: {r.sections.flatMap((x) => x.items.map((i) => i.title)).join(', ')}</li>
                ))}
              </ul>
            )}
            <p className="hint">This preview only shows titles, never claims, and nothing here is sent.</p>
          </details>
        </section>

        <section className="panel">
          <h2>Forgotten PIN</h2>
          <p className="hint">Set a new PIN for someone, then tell them what it is. They can change it under My list.</p>
          <MemberPinForm members={members} />
        </section>
      </main>
    </>
  );
}
