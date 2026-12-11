// Sends email through Resend (resend.com). Without RESEND_API_KEY and EMAIL_FROM, nothing is sent.

export function siteUrl() {
  const explicit = process.env.SITE_URL;
  if (explicit) return explicit.replace(/\/+$/, '');
  const prod = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return prod ? `https://${prod}` : 'http://localhost:3000';
}

export function emailConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export async function sendEmail({ to, subject, html, text, unsubscribeUrl }) {
  if (!emailConfigured()) return { ok: false, error: 'Email isn’t set up on this site yet (RESEND_API_KEY and EMAIL_FROM).' };
  const headers = unsubscribeUrl
    ? { 'List-Unsubscribe': `<${unsubscribeUrl}>` }
    : undefined;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [to], subject, html, text, headers }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      return { ok: false, error: `The email service refused the message (${res.status}). ${body.slice(0, 200)}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: `Couldn’t reach the email service: ${err.message}` };
  }
}

// One email layout for everything Wishbook sends.
export function renderEmail({ greeting, intro, sections, footerNote, unsubscribeUrl }) {
  const site = siteUrl();
  const blocks = sections.map((sec) => `
    <h2 style="font:400 20px Georgia,serif;color:#16241C;margin:28px 0 10px">${esc(sec.heading)}</h2>
    ${sec.items.map((it) => `
      <div style="border:1px solid #D3DDD6;border-radius:10px;padding:14px 16px;margin:0 0 10px;background:#fff">
        <div style="font:600 16px Arial,sans-serif;color:#16241C">${esc(it.title)}</div>
        <div style="font:14px Arial,sans-serif;color:#56675D;margin:4px 0 10px">${esc(it.detail)}</div>
        <a href="${esc(it.url)}" style="display:inline-block;background:#1F4A34;color:#F3F6F2;text-decoration:none;font:600 14px Arial,sans-serif;padding:9px 16px;border-radius:999px">${esc(it.cta)}</a>
      </div>`).join('')}`).join('');
  const html = `<!doctype html><html><body style="margin:0;background:#F3F6F2">
  <div style="max-width:560px;margin:0 auto;padding:28px 20px;font:15px/1.55 Arial,sans-serif;color:#16241C">
    <div style="font:400 26px Georgia,serif;color:#A1233A">Wishbook</div>
    <p style="margin:18px 0 6px">${esc(greeting)}</p>
    <p style="margin:0 0 6px;color:#56675D">${esc(intro)}</p>
    ${blocks}
    <p style="font:12px Arial,sans-serif;color:#56675D;margin-top:32px;border-top:1px solid #D3DDD6;padding-top:14px">
      ${esc(footerNote || 'You’re getting this because you turned on Wishbook reminders.')}
      ${unsubscribeUrl ? `<a href="${esc(unsubscribeUrl)}" style="color:#56675D">Stop reminder emails</a>.` : ''}
      <br>Your information is used only to run Wishbook for your family. <a href="${esc(site)}/help" style="color:#56675D">How Wishbook works</a>
    </p>
  </div></body></html>`;
  const text = [
    greeting, '', intro, '',
    ...sections.flatMap((sec) => [sec.heading.toUpperCase(), ...sec.items.map((it) => `- ${it.title}: ${it.detail} ${it.url}`), '']),
    unsubscribeUrl ? `Stop reminder emails: ${unsubscribeUrl}` : '',
  ].join('\n');
  return { html, text };
}

export async function sendTest(to, name) {
  const site = siteUrl();
  const { html, text } = renderEmail({
    greeting: `Hi ${name},`,
    intro: 'This is a test from Wishbook. If you’re reading it, reminder emails are working.',
    sections: [{ heading: 'Nothing to do', items: [{ title: 'Your family’s lists', detail: 'Open Wishbook anytime.', url: `${site}/family`, cta: 'Open Wishbook' }] }],
    footerNote: 'A family admin sent this test.',
  });
  return sendEmail({ to, subject: 'Wishbook test email', html, text });
}
