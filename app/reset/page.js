import Link from 'next/link';
import { ResetPinForm, OrchestratorForm } from '@/components/AuthForms';
import Header from '@/components/Header';

export const metadata = { title: 'Organizer tools · Wishbook' };

export default function ResetPage() {
  return (
    <>
      <Header />
      <main className="page narrow">
        <h1>Organizer tools</h1>
        <p className="lede">For the person who runs this website. Each action needs the site admin code. Family admins can do most of this from the Manage tab instead.</p>
        <section className="panel">
          <h2>Reset a PIN</h2>
          <ResetPinForm />
        </section>
        <section className="panel">
          <h2>Roles</h2>
          <p className="hint">Gift orchestrators can set budgets, add outside givers like grandparents, and claim gifts on their behalf. Family admins can also manage their family’s members and code.</p>
          <OrchestratorForm />
        </section>
        <p className="aside"><Link href="/">Back to sign in</Link></p>
      </main>
    </>
  );
}
