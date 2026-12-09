import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { CreateFamilyForm } from '@/components/AuthForms';
import Header from '@/components/Header';

export const metadata = { title: 'Start a family · Wishbook' };

export default async function StartPage() {
  if (await getCurrentUser()) redirect('/family');
  const open = Boolean(process.env.NEW_FAMILY_CODE);
  return (
    <>
      <Header />
      <main className="page narrow">
        <h1>Start a family</h1>
        <p className="lede">
          Your family gets its own private space with its own family code. Other families on this
          site can’t see your names, lists, or claims. You’ll be your family’s admin and gift orchestrator.
        </p>
        {open ? (
          <section className="panel"><CreateFamilyForm /></section>
        ) : (
          <div className="empty"><p>New families can join by invitation only right now. Ask the person who runs this site.</p></div>
        )}
        <p className="aside">Joining a family that’s already here? <Link href="/register">Use their family code</Link>.</p>
      </main>
    </>
  );
}
