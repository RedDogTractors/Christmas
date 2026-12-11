import Header from '@/components/Header';
import { UnsubscribeForm } from '@/components/OccasionForms';

export const metadata = { title: 'Stop reminders · Wishbook' };

export default function UnsubscribePage({ searchParams }) {
  const token = typeof searchParams?.t === 'string' ? searchParams.t : '';
  return (
    <>
      <Header />
      <main className="page narrow">
        <h1>Stop reminder emails</h1>
        <p className="lede">You won’t get any more Wishbook reminder emails. You can turn them back on anytime under My list.</p>
        <section className="panel">
          <UnsubscribeForm token={token} />
        </section>
      </main>
    </>
  );
}
