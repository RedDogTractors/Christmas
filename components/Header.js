import Link from 'next/link';
import { logout } from '@/app/actions';

export default function Header({ user, current }) {
  const links = [
    ['/family', 'Family', 'family'],
    ['/me', 'My list', 'me'],
    ['/shopping', 'My shopping', 'shopping'],
    ['/occasions', 'Occasions', 'occasions'],
  ];
  if (user?.is_orchestrator) links.push(['/plan', 'Budgets', 'plan']);
  if (user?.is_family_admin) links.push(['/manage', 'Manage', 'manage']);
  links.push(['/help', 'Help', 'help']);
  return (
    <header className="site-header">
      <div className="brand">
        <Link href={user ? '/family' : '/'} className="wordmark">Wishbook</Link>
        {user?.family_name && <span className="family-name">{user.family_name}</span>}
      </div>
      <nav aria-label="Main">
        {links.filter(([, , key]) => user || key === 'help').map(([href, label, key]) => (
          <Link key={key} href={href} aria-current={current === key ? 'page' : undefined}>{label}</Link>
        ))}
        {user && (
          <form action={logout}>
            <button type="submit" className="link-btn" title={`Signed in as ${user.name}`}>Sign out</button>
          </form>
        )}
      </nav>
    </header>
  );
}
