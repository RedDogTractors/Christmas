import Link from 'next/link';

export default function Footer() {
  return (
    <footer className="site-footer">
      <p>
        <strong>Your privacy:</strong> what you enter, including email addresses and occasion dates, is used only
        to run Wishbook for your family. We don’t sell it, share it, or use it for advertising or any other purpose.
      </p>
      <p>
        <strong>About links:</strong> some links to stores may earn the site owner a small commission when
        you buy, at no extra cost to you.
      </p>
      <p><Link href="/help">How Wishbook works</Link></p>
    </footer>
  );
}
