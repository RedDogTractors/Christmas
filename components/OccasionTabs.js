import Link from 'next/link';
import { formatDate, occasionKey } from '@/lib/occasions';

function label(o) {
  if (o.kind === 'christmas') return 'Christmas';
  if (o.kind === 'birthday') return 'Birthday';
  return o.name;
}

// Chips for switching between one person's lists.
export default function OccasionTabs({ occasions, current, hrefFor }) {
  const upcoming = occasions.filter((o) => !o.past);
  const past = occasions.filter((o) => o.past);
  const chip = (o) => {
    const key = occasionKey(o);
    const date = o.next ? formatDate(o.next) : `${formatDate(new Date(Date.UTC(o.year, o.month - 1, o.day)), true)}`;
    return (
      <Link key={key} href={hrefFor(key)} className={`occ-chip${current === key ? ' on' : ''}${o.past ? ' past' : ''}`}
        aria-current={current === key ? 'page' : undefined}>
        <span className="occ-name">{label(o)}</span>
        <span className="occ-date">{date}{o.kind !== 'christmas' && o.item_count > 0 ? ` · ${o.item_count}` : ''}</span>
      </Link>
    );
  };
  return (
    <nav className="occ-tabs" aria-label="Lists">
      {upcoming.map(chip)}
      {past.length > 0 && <span className="occ-past-label">Past</span>}
      {past.map(chip)}
    </nav>
  );
}
