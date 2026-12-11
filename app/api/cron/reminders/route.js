import { runReminders } from '@/lib/reminders';
import { emailConfigured } from '@/lib/email';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

// Vercel calls this once a day (see vercel.json). With CRON_SECRET set, Vercel sends it as a
// Bearer token and nobody else can trigger a run.
export async function GET(request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get('authorization') !== `Bearer ${secret}`) {
    return new Response('Not allowed', { status: 401 });
  }
  if (!emailConfigured()) return Response.json({ skipped: 'Email is not set up on this site.' });
  const results = await runReminders();
  return Response.json({
    sent: results.filter((r) => r.sent).length,
    failed: results.filter((r) => !r.sent).map((r) => ({ to: r.to, error: r.error })),
  });
}
