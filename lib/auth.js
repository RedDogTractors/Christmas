import { redirect } from 'next/navigation';
import { sql, ensureSchema } from './db';
import { readSessionUserId } from './session';

export async function getCurrentUser() {
  const id = readSessionUserId();
  if (!id) return null;
  await ensureSchema();
  const rows = await sql`SELECT u.id, u.name, u.is_orchestrator, u.is_family_admin, u.family_id, f.name AS family_name
    FROM users u JOIN families f ON f.id = u.family_id WHERE u.id = ${id}`;
  return rows[0] || null;
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect('/');
  return user;
}

export async function requireOrchestrator() {
  const user = await requireUser();
  if (!user.is_orchestrator) redirect('/family');
  return user;
}

// Each orchestrator has a "giver" row for their own household budget.
export async function ensureSelfGiver(user) {
  await sql`INSERT INTO givers (name, user_id, family_id) VALUES (${user.name}, ${user.id}, ${user.family_id})
    ON CONFLICT (user_id) DO UPDATE SET name = EXCLUDED.name, family_id = EXCLUDED.family_id`;
  const rows = await sql`SELECT id FROM givers WHERE user_id = ${user.id}`;
  return rows[0].id;
}

export async function requireFamilyAdmin() {
  const user = await requireUser();
  if (!user.is_family_admin) redirect('/family');
  return user;
}
