import ExcelJS from 'exceljs';
import { getCurrentUser } from '@/lib/auth';
import { getPlan } from '@/lib/plan';

export const dynamic = 'force-dynamic';

const MONEY = '"$"#,##0.00';

function label(g) {
  if (g.isMine) return 'My household';
  if (!g.outside) return `${g.name}'s household`;
  return g.name;
}

export async function GET() {
  const me = await getCurrentUser();
  if (!me || !me.is_orchestrator) return new Response('Not allowed', { status: 403 });
  const { givers } = await getPlan(me.id, me.family_id);

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Wishbook';
  wb.created = new Date();

  // ---- Budgets sheet ----
  const bs = wb.addWorksheet('Budgets', { views: [{ state: 'frozen', ySplit: 1 }] });
  bs.columns = [
    { header: 'Giver', key: 'giver', width: 30 },
    { header: 'Recipient', key: 'recipient', width: 22 },
    { header: 'Budget', key: 'budget', width: 13, style: { numFmt: MONEY } },
    { header: 'Planned', key: 'planned', width: 13, style: { numFmt: MONEY } },
    { header: 'Bought', key: 'purchased', width: 13, style: { numFmt: MONEY } },
    { header: 'Remaining', key: 'remaining', width: 13, style: { numFmt: MONEY } },
    { header: 'Awaiting reimbursement', key: 'owed', width: 24, style: { numFmt: MONEY } },
  ];
  let row = 2;
  for (const g of givers) {
    const rows = g.rows.filter((r) => r.budget !== null || r.lines.length > 0);
    if (rows.length === 0) continue;
    const first = row;
    for (const r of rows) {
      bs.addRow({
        giver: label(g), recipient: r.recipient.name, budget: r.budget ?? 0,
        planned: r.planned, purchased: r.purchased,
        remaining: { formula: `C${row}-D${row}` }, owed: g.outside ? r.owed : null,
      });
      row += 1;
    }
    const t = bs.addRow({
      giver: `${label(g)} total`,
      budget: { formula: `SUM(C${first}:C${row - 1})` },
      planned: { formula: `SUM(D${first}:D${row - 1})` },
      purchased: { formula: `SUM(E${first}:E${row - 1})` },
      remaining: { formula: `C${row}-D${row}` },
      owed: g.outside ? { formula: `SUM(G${first}:G${row - 1})` } : null,
    });
    t.font = { bold: true };
    t.eachCell((c) => { c.border = { top: { style: 'thin' } }; });
    row += 1;
    bs.addRow({}); row += 1;
  }

  // ---- Gifts sheet ----
  const gs = wb.addWorksheet('Gifts', { views: [{ state: 'frozen', ySplit: 1 }] });
  gs.columns = [
    { header: 'Giver', key: 'giver', width: 30 },
    { header: 'Recipient', key: 'recipient', width: 22 },
    { header: 'Gift', key: 'gift', width: 40 },
    { header: 'On their list', key: 'onList', width: 13 },
    { header: 'Qty', key: 'qty', width: 6 },
    { header: 'Amount', key: 'amount', width: 13, style: { numFmt: MONEY } },
    { header: 'Bought', key: 'bought', width: 9 },
    { header: 'Reimbursed', key: 'reimbursed', width: 12 },
    { header: 'Link', key: 'link', width: 40 },
  ];
  for (const g of givers) {
    for (const r of g.rows) {
      for (const l of r.lines) {
        gs.addRow({
          giver: label(g), recipient: r.recipient.name, gift: l.name,
          onList: l.onList ? 'Yes' : 'No', qty: l.quantity, amount: l.amount,
          bought: l.purchased ? 'Yes' : 'No',
          reimbursed: g.outside && l.kind === 'alloc' ? (l.reimbursed ? 'Yes' : 'No') : '',
          link: l.url ? { text: l.url, hyperlink: l.url } : '',
        });
      }
    }
  }

  for (const ws of [bs, gs]) {
    const h = ws.getRow(1);
    h.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    h.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4A34' } };
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: ws.columns.length } };
  }

  const buf = await wb.xlsx.writeBuffer();
  const date = new Date().toISOString().slice(0, 10);
  return new Response(buf, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="Wishbook budgets ${date}.xlsx"`,
      'Cache-Control': 'no-store',
    },
  });
}
