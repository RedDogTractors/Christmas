import { sql } from './db';
import { num } from './format';

// Everything the budget page and spreadsheet need, for one orchestrator.
// Privacy rule: nothing where the viewer is the recipient is ever returned.
export async function getPlan(meId, familyId) {
  const [givers, recipients, budgets, allocs, claims, shares] = await Promise.all([
    sql`SELECT g.id, g.name, g.user_id,
          (SELECT COUNT(*)::int FROM allocations a WHERE a.giver_id = g.id) AS alloc_count
        FROM givers g
        WHERE g.family_id = ${familyId}
        ORDER BY (g.user_id = ${meId}) DESC NULLS LAST, (g.user_id IS NULL), lower(g.name)`,
    sql`SELECT id, name FROM users WHERE id <> ${meId} AND family_id = ${familyId} ORDER BY lower(name)`,
    sql`SELECT b.giver_id, b.recipient_id, b.amount FROM budgets b JOIN givers g ON g.id = b.giver_id
        WHERE b.recipient_id <> ${meId} AND g.family_id = ${familyId}`,
    sql`SELECT a.id, a.giver_id, a.recipient_id, a.item_id, a.quantity, a.amount, a.purchased, a.reimbursed,
          COALESCE(i.name, a.description) AS name, COALESCE(i.url, a.url) AS url, i.price, i.removed_at,
          u.name AS created_by_name, a.created_by
        FROM allocations a
        LEFT JOIN items i ON i.id = a.item_id
        LEFT JOIN users u ON u.id = a.created_by
        JOIN givers gf ON gf.id = a.giver_id
        WHERE a.recipient_id <> ${meId} AND gf.family_id = ${familyId}
        ORDER BY a.created_at`,
    // An orchestrator's own claims count against their household budget.
    sql`SELECT g.id AS giver_id, i.owner_id AS recipient_id, c.item_id, c.user_id, c.quantity, c.amount,
          c.purchased, i.name, i.url, i.price, i.removed_at
        FROM claims c
        JOIN givers g ON g.user_id = c.user_id
        JOIN items i ON i.id = c.item_id
        WHERE i.owner_id <> ${meId} AND g.family_id = ${familyId}
        ORDER BY c.created_at`,
    sql`SELECT g.id AS giver_id, i.owner_id AS recipient_id, m.group_id, m.user_id, m.amount,
          gg.purchased, i.name, i.url, i.price, i.removed_at
        FROM group_members m
        JOIN givers g ON g.user_id = m.user_id
        JOIN group_gifts gg ON gg.id = m.group_id
        JOIN items i ON i.id = gg.item_id
        WHERE i.owner_id <> ${meId} AND g.family_id = ${familyId}
        ORDER BY m.joined_at`,
  ]);

  const lines = [
    ...allocs.map((a) => ({
      kind: 'alloc',
      key: `a${a.id}`,
      id: a.id,
      giverId: a.giver_id,
      recipientId: a.recipient_id,
      name: a.name,
      url: a.url,
      onList: a.item_id !== null,
      removed: Boolean(a.removed_at),
      quantity: a.quantity,
      amount: num(a.amount) ?? (num(a.price) !== null ? num(a.price) * a.quantity : null),
      amountSet: num(a.amount) !== null,
      purchased: a.purchased,
      reimbursed: a.reimbursed,
      arrangedBy: a.created_by_name,
      editable: true,
    })),
    ...claims.map((c) => ({
      kind: 'claim',
      key: `c${c.item_id}-${c.user_id}`,
      itemId: c.item_id,
      giverId: c.giver_id,
      recipientId: c.recipient_id,
      name: c.name,
      url: c.url,
      onList: true,
      removed: Boolean(c.removed_at),
      quantity: c.quantity,
      amount: num(c.amount) ?? (num(c.price) !== null ? num(c.price) * c.quantity : null),
      amountSet: num(c.amount) !== null,
      purchased: c.purchased,
      editable: c.user_id === meId,
    })),
    ...shares.map((m) => ({
      kind: 'share',
      key: `s${m.group_id}-${m.user_id}`,
      groupId: m.group_id,
      giverId: m.giver_id,
      recipientId: m.recipient_id,
      name: `${m.name} (group gift share)`,
      url: m.url,
      onList: true,
      removed: Boolean(m.removed_at),
      quantity: 1,
      amount: num(m.amount),
      amountSet: true,
      purchased: m.purchased,
      editable: false,
    })),
  ].filter((l) => {
    // A household budget never includes gifts to that orchestrator themselves.
    const g = givers.find((x) => x.id === l.giverId);
    return g && g.user_id !== l.recipientId;
  });

  const budgetMap = new Map(budgets.map((b) => [`${b.giver_id}:${b.recipient_id}`, num(b.amount)]));

  const giverViews = givers.map((g) => {
    const outside = g.user_id === null;
    const rows = recipients
      .filter((r) => r.id !== g.user_id)
      .map((r) => {
        const rl = lines.filter((l) => l.giverId === g.id && l.recipientId === r.id);
        const budget = budgetMap.get(`${g.id}:${r.id}`) ?? null;
        const planned = rl.reduce((s, l) => s + (l.amount || 0), 0);
        const purchased = rl.filter((l) => l.purchased).reduce((s, l) => s + (l.amount || 0), 0);
        const owed = outside
          ? rl.filter((l) => l.purchased && !l.reimbursed).reduce((s, l) => s + (l.amount || 0), 0)
          : 0;
        return {
          recipient: r, budget, planned, purchased, owed, lines: rl,
          unpriced: rl.filter((l) => l.amount === null).length,
        };
      });
    const sum = (k) => rows.reduce((s, r) => s + (r[k] || 0), 0);
    return {
      ...g,
      outside,
      isMine: g.user_id === meId,
      rows,
      totals: { budget: sum('budget'), planned: sum('planned'), purchased: sum('purchased'), owed: sum('owed') },
    };
  });

  return { givers: giverViews, recipients };
}
