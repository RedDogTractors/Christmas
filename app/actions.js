'use server';

import bcrypt from 'bcryptjs';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { sql, ensureSchema } from '@/lib/db';
import { createSession, destroySession } from '@/lib/session';
import crypto from 'crypto';
import { requireUser, requireOrchestrator, requireFamilyAdmin, ensureSelfGiver } from '@/lib/auth';
import { canManageFor, parseOccasionKey } from '@/lib/occasions';
import { sendTest } from '@/lib/email';
import {
  cleanName, nameKey, validPin, codesMatch, parseMoney, parseUrl, parseIntIn,
} from '@/lib/validate';

const MAX_FAILED = 5;
const LOCK_MINUTES = 15;

function refresh() {
  revalidatePath('/', 'layout');
}

// ---------- Accounts ----------

async function familyByCode(raw) {
  const code = String(raw || '').trim();
  if (!code) return null;
  const rows = await sql`SELECT id, name FROM families WHERE code IS NOT NULL AND lower(code) = lower(${code})`;
  return rows[0] || null;
}

function checkNewAccount(formData) {
  const name = cleanName(formData.get('name'));
  const pin = String(formData.get('pin') || '');
  if (name.length < 1 || name.length > 40) return { error: 'Enter a name up to 40 characters.' };
  if (!validPin(pin)) return { error: 'Your PIN should be 4 to 8 digits.' };
  if (pin !== String(formData.get('pin2') || '')) return { error: 'The two PINs don’t match.' };
  return { name, pin };
}

export async function register(_prev, formData) {
  await ensureSchema();
  const family = await familyByCode(formData.get('code'));
  if (!family) return { error: 'That family code isn’t right. Check with whoever invited you.' };
  const v = checkNewAccount(formData);
  if (v.error) return v;

  const hash = await bcrypt.hash(v.pin, 10);
  // The first person in a family looks after it.
  const rows = await sql`
    INSERT INTO users (name, name_key, pin_hash, family_id, is_family_admin, is_orchestrator)
    SELECT ${v.name}, ${nameKey(v.name)}, ${hash}, ${family.id}, x.first, x.first
    FROM (SELECT NOT EXISTS (SELECT 1 FROM users WHERE family_id = ${family.id}) AS first) x
    ON CONFLICT (family_id, name_key) DO NOTHING
    RETURNING id`;
  if (rows.length === 0) {
    return { error: `Someone in this family already signed up as “${v.name}”. Sign in instead, or add a last initial.` };
  }
  createSession(rows[0].id);
  redirect('/me');
}

export async function createFamily(_prev, formData) {
  await ensureSchema();
  const gate = process.env.NEW_FAMILY_CODE;
  if (!gate) return { error: 'New families can’t be started on this site right now.' };
  if (!codesMatch(formData.get('invite'), gate)) return { error: 'That invitation code isn’t right.' };

  const familyName = cleanName(formData.get('familyName'));
  const code = String(formData.get('code') || '').trim();
  if (!familyName || familyName.length > 60) return { error: 'Give your family a name up to 60 characters.' };
  if (code.length < 6 || code.length > 40 || /\s/.test(code)) {
    return { error: 'Choose a family code of 6 to 40 characters with no spaces.' };
  }
  const v = checkNewAccount(formData);
  if (v.error) return v;

  const fam = await sql`INSERT INTO families (name, code) VALUES (${familyName}, ${code})
    ON CONFLICT DO NOTHING RETURNING id`;
  if (fam.length === 0) return { error: 'That family code is already taken. Try a different one.' };
  const hash = await bcrypt.hash(v.pin, 10);
  const rows = await sql`INSERT INTO users (name, name_key, pin_hash, family_id, is_family_admin, is_orchestrator)
    VALUES (${v.name}, ${nameKey(v.name)}, ${hash}, ${fam[0].id}, true, true) RETURNING id`;
  createSession(rows[0].id);
  redirect('/me');
}

const NO_MATCH = 'That name and PIN don’t match. Check the spelling you signed up with.';

export async function login(_prev, formData) {
  await ensureSchema();
  const key = nameKey(formData.get('name'));
  const pin = String(formData.get('pin') || '');
  const code = String(formData.get('code') || '').trim();
  let rows = await sql`SELECT u.id, u.pin_hash, u.failed_attempts, u.locked_until, f.code
    FROM users u JOIN families f ON f.id = u.family_id WHERE u.name_key = ${key}`;
  if (rows.length === 0) return { error: NO_MATCH };
  if (rows.length > 1) {
    // The same name is used in more than one family: the family code tells them apart.
    if (!code) return { needCode: true, error: 'More than one family uses that name. Enter your family code too.' };
    rows = rows.filter((r) => r.code && r.code.toLowerCase() === code.toLowerCase());
    if (rows.length === 0) return { needCode: true, error: NO_MATCH };
  }
  const user = rows[0];

  if (user.locked_until && new Date(user.locked_until) > new Date()) {
    const mins = Math.ceil((new Date(user.locked_until) - new Date()) / 60000);
    return { error: `Too many wrong PINs. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`, needCode: !!code };
  }

  const ok = await bcrypt.compare(pin, user.pin_hash);
  if (!ok) {
    const attempts = user.failed_attempts + 1;
    if (attempts >= MAX_FAILED) {
      await sql`UPDATE users SET failed_attempts = 0,
        locked_until = now() + make_interval(mins => ${LOCK_MINUTES}) WHERE id = ${user.id}`;
      return { error: `Too many wrong PINs. Try again in ${LOCK_MINUTES} minutes.`, needCode: !!code };
    }
    await sql`UPDATE users SET failed_attempts = ${attempts} WHERE id = ${user.id}`;
    return { error: NO_MATCH, needCode: !!code };
  }

  await sql`UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = ${user.id}`;
  createSession(user.id);
  redirect('/family');
}

// Site organizer tools (ADMIN_CODE): find a person by name, using the family code if names repeat.
async function findForSiteAdmin(formData) {
  if (!process.env.ADMIN_CODE) return { error: 'Admin tools aren’t set up. Add ADMIN_CODE in Vercel.' };
  if (!codesMatch(formData.get('admin'), process.env.ADMIN_CODE)) return { error: 'That admin code isn’t right.' };
  const code = String(formData.get('code') || '').trim();
  let rows = await sql`SELECT u.id, u.name, f.code FROM users u JOIN families f ON f.id = u.family_id
    WHERE u.name_key = ${nameKey(formData.get('name'))}`;
  if (code) rows = rows.filter((r) => r.code && r.code.toLowerCase() === code.toLowerCase());
  if (rows.length === 0) return { error: 'No one has signed up with that name' + (code ? ' in that family.' : '.') };
  if (rows.length > 1) return { error: 'More than one family uses that name. Enter the family code too.' };
  return { user: rows[0] };
}

export async function resetPin(_prev, formData) {
  await ensureSchema();
  const found = await findForSiteAdmin(formData);
  if (found.error) return found;
  const pin = String(formData.get('pin') || '');
  if (!validPin(pin)) return { error: 'The new PIN should be 4 to 8 digits.' };
  if (pin !== String(formData.get('pin2') || '')) return { error: 'The two PINs don’t match.' };
  await sql`UPDATE users SET pin_hash = ${await bcrypt.hash(pin, 10)}, failed_attempts = 0, locked_until = NULL
    WHERE id = ${found.user.id}`;
  return { ok: `PIN reset for ${found.user.name}.` };
}

export async function changePin(_prev, formData) {
  const me = await requireUser();
  const rows = await sql`SELECT pin_hash FROM users WHERE id = ${me.id}`;
  if (!(await bcrypt.compare(String(formData.get('current') || ''), rows[0].pin_hash))) {
    return { error: 'Your current PIN isn’t right.' };
  }
  const pin = String(formData.get('pin') || '');
  if (!validPin(pin)) return { error: 'The new PIN should be 4 to 8 digits.' };
  if (pin !== String(formData.get('pin2') || '')) return { error: 'The two new PINs don’t match.' };
  await sql`UPDATE users SET pin_hash = ${await bcrypt.hash(pin, 10)} WHERE id = ${me.id}`;
  return { ok: 'PIN changed.' };
}

export async function logout() {
  destroySession();
  redirect('/');
}

// ---------- Your own list ----------

// Whose list an item goes on, and which occasion, checked against the signed-in person.
async function resolveListTarget(me, formData) {
  const ownerId = parseIntIn(formData.get('ownerId'), 1, 2147483647) || me.id;
  if (ownerId !== me.id) {
    if (!canManageFor(me, ownerId)) return { error: 'You can only add to your own list.' };
    const r = await sql`SELECT 1 FROM users WHERE id = ${ownerId} AND family_id = ${me.family_id}`;
    if (!r.length) return { error: 'Choose someone in your family.' };
  }
  const occasionId = parseOccasionKey(formData.get('occasion'));
  if (occasionId) {
    const o = await sql`SELECT 1 FROM occasions WHERE id = ${occasionId} AND user_id = ${ownerId}`;
    if (!o.length) return { error: 'That occasion isn’t on this person’s calendar.' };
  }
  return { ownerId, occasionId };
}

export async function saveItem(_prev, formData) {
  const me = await requireUser();
  const id = parseIntIn(formData.get('id'), 1, 2147483647);
  const name = String(formData.get('name') || '').trim();
  const url = parseUrl(formData.get('url'));
  const price = parseMoney(formData.get('price'));
  const notes = String(formData.get('notes') || '').trim() || null;
  const quantity = parseIntIn(formData.get('quantity') || '1', 1, 99);

  if (!name || name.length > 120) return { error: 'Give the gift a name (up to 120 characters).' };
  if (url === undefined) return { error: 'That link doesn’t look like a web address.' };
  if (price === undefined) return { error: 'Enter the price as a number, like 24.99.' };
  if (notes && notes.length > 500) return { error: 'Keep notes under 500 characters.' };
  if (!quantity) return { error: 'Quantity should be between 1 and 99.' };

  if (id) {
    // The list's owner can edit any idea; whoever added an idea for someone else can edit that one.
    await sql`UPDATE items SET name = ${name}, url = ${url}, price = ${price}, notes = ${notes}, quantity = ${quantity}
      WHERE id = ${id} AND removed_at IS NULL AND (owner_id = ${me.id} OR created_by = ${me.id})`;
  } else {
    const t = await resolveListTarget(me, formData);
    if (t.error) return t;
    await sql`INSERT INTO items (owner_id, name, url, price, notes, quantity, occasion_id, created_by)
      VALUES (${t.ownerId}, ${name}, ${url}, ${price}, ${notes}, ${quantity}, ${t.occasionId}, ${me.id})`;
  }
  refresh();
  return { ok: id ? 'Saved.' : 'Added to the list.', at: Date.now() };
}

// Soft delete: anyone who already claimed it still sees it on their shopping list, flagged.
export async function removeItem(formData) {
  const me = await requireUser();
  const id = parseIntIn(formData.get('id'), 1, 2147483647);
  if (!id) return;
  await sql`UPDATE items SET removed_at = now() WHERE id = ${id} AND (owner_id = ${me.id} OR created_by = ${me.id})`;
  refresh();
}

// ---------- Occasions ----------

export async function saveOccasion(_prev, formData) {
  const me = await requireUser();
  const id = parseIntIn(formData.get('id'), 1, 2147483647);
  const userId = parseIntIn(formData.get('userId'), 1, 2147483647) || me.id;
  if (!canManageFor(me, userId)) return { error: 'You can only add occasions for yourself.' };
  const person = (await sql`SELECT name FROM users WHERE id = ${userId} AND family_id = ${me.family_id}`)[0];
  if (!person) return { error: 'Choose someone in your family.' };

  const kind = formData.get('kind') === 'birthday' ? 'birthday' : 'custom';
  const name = kind === 'birthday' ? 'Birthday' : cleanName(formData.get('name'));
  const month = parseIntIn(formData.get('month'), 1, 12);
  const day = parseIntIn(formData.get('day'), 1, 31);
  const recurring = kind === 'birthday' || formData.get('recurring') === 'yearly';
  const year = recurring ? null : parseIntIn(formData.get('year'), 2000, 2100);
  const selfDays = parseIntIn(formData.get('selfDays') || '60', 0, 365);
  const familyDays = parseIntIn(formData.get('familyDays') || '30', 0, 365);

  if (!name || name.length > 60) return { error: 'Name the occasion (up to 60 characters).' };
  if (!month || !day) return { error: 'Choose the month and day.' };
  if (!recurring && !year) return { error: 'Enter the year for a one-time occasion.' };
  if (selfDays === null || familyDays === null) return { error: 'Reminder days should be between 0 and 365.' };

  if (id) {
    const rows = await sql`UPDATE occasions SET name = ${name}, month = ${month}, day = ${day}, year = ${year},
        recurring = ${recurring}, remind_self_days = ${selfDays}, notify_family_days = ${familyDays}
      WHERE id = ${id} AND family_id = ${me.family_id}
        AND (user_id = ${me.id} OR ${me.is_family_admin || me.is_orchestrator})
      RETURNING id`;
    if (!rows.length) return { error: 'That occasion couldn’t be changed.' };
  } else {
    const rows = await sql`INSERT INTO occasions (family_id, user_id, kind, name, month, day, year, recurring,
        remind_self_days, notify_family_days, created_by)
      VALUES (${me.family_id}, ${userId}, ${kind}, ${name}, ${month}, ${day}, ${year}, ${recurring},
        ${selfDays}, ${familyDays}, ${me.id})
      ON CONFLICT DO NOTHING RETURNING id`;
    if (!rows.length) return { error: `${person.name} already has a birthday saved. Edit it instead.` };
  }
  refresh();
  return { ok: id ? 'Occasion saved.' : 'Occasion added.', at: Date.now() };
}

export async function deleteOccasion(formData) {
  const me = await requireUser();
  const id = parseIntIn(formData.get('id'), 1, 2147483647);
  if (!id) return;
  // Only when its list is empty, so no ideas or claims are lost.
  await sql`DELETE FROM occasions o WHERE o.id = ${id} AND o.family_id = ${me.family_id}
    AND (o.user_id = ${me.id} OR ${me.is_family_admin || me.is_orchestrator})
    AND NOT EXISTS (SELECT 1 FROM items i WHERE i.occasion_id = o.id AND (i.removed_at IS NULL
      OR EXISTS (SELECT 1 FROM claims c WHERE c.item_id = i.id)
      OR EXISTS (SELECT 1 FROM group_gifts g WHERE g.item_id = i.id)
      OR EXISTS (SELECT 1 FROM allocations a WHERE a.item_id = i.id)))`;
  refresh();
}

// ---------- Email reminders ----------

export async function saveEmailSettings(_prev, formData) {
  const me = await requireUser();
  const raw = String(formData.get('email') || '').trim().toLowerCase();
  const on = formData.get('reminders') === 'on';
  if (raw && (raw.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw))) {
    return { error: 'That doesn’t look like an email address.' };
  }
  const token = crypto.randomBytes(18).toString('base64url');
  await sql`UPDATE users SET email = ${raw || null}, email_reminders = ${on},
      email_token = COALESCE(email_token, ${token})
    WHERE id = ${me.id}`;
  refresh();
  return { ok: raw ? (on ? 'Saved. You’ll get reminders by email.' : 'Saved. Reminders are off.') : 'Email removed.', at: Date.now() };
}

export async function unsubscribe(_prev, formData) {
  await ensureSchema();
  const token = String(formData.get('t') || '');
  if (token.length < 10) return { error: 'This unsubscribe link isn’t valid.' };
  const rows = await sql`UPDATE users SET email_reminders = false WHERE email_token = ${token} RETURNING name`;
  if (!rows.length) return { error: 'This unsubscribe link isn’t valid.' };
  return { ok: `Done, ${rows[0].name}. You won’t get any more Wishbook reminder emails.` };
}

export async function setChristmasReminders(formData) {
  const me = await requireFamilyAdmin();
  await sql`UPDATE families SET christmas_reminders = ${formData.get('on') === '1'} WHERE id = ${me.family_id}`;
  refresh();
}

export async function sendTestEmail(_prev) {
  const me = await requireFamilyAdmin();
  const row = (await sql`SELECT email FROM users WHERE id = ${me.id}`)[0];
  if (!row?.email) return { error: 'Add your email address under My list first.' };
  const result = await sendTest(row.email, me.name);
  return result.ok ? { ok: `Test email sent to ${row.email}.`, at: Date.now() } : { error: result.error };
}

// ---------- Claiming gifts for others ----------

// Units still free on an item, optionally ignoring the viewer's own claim (for edits).
async function claimableItem(itemId, me, { ignoreMyClaim }) {
  const meId = me.id;
  const rows = await sql`
    SELECT i.id, i.owner_id,
      (i.quantity
        - COALESCE((SELECT SUM(c.quantity) FROM claims c
                    WHERE c.item_id = i.id AND (${!ignoreMyClaim} OR c.user_id <> ${meId})), 0)
        - (SELECT COUNT(*) FROM group_gifts g WHERE g.item_id = i.id)
        - COALESCE((SELECT SUM(a.quantity) FROM allocations a WHERE a.item_id = i.id), 0))::int AS remaining
    FROM items i JOIN users o ON o.id = i.owner_id
    WHERE i.id = ${itemId} AND i.removed_at IS NULL AND o.family_id = ${me.family_id}`;
  const item = rows[0];
  if (!item || item.owner_id === meId) return null;
  return item;
}

export async function setClaim(formData) {
  const me = await requireUser();
  const itemId = parseIntIn(formData.get('itemId'), 1, 2147483647);
  const qty = parseIntIn(formData.get('quantity'), 0, 99);
  if (!itemId || qty === null) return;

  if (qty === 0) {
    await sql`DELETE FROM claims WHERE item_id = ${itemId} AND user_id = ${me.id}`;
  } else {
    const item = await claimableItem(itemId, me, { ignoreMyClaim: true });
    if (!item || item.remaining < 1) return;
    const take = Math.min(qty, item.remaining);
    await sql`INSERT INTO claims (item_id, user_id, quantity) VALUES (${itemId}, ${me.id}, ${take})
      ON CONFLICT (item_id, user_id) DO UPDATE SET quantity = EXCLUDED.quantity`;
  }
  refresh();
}

export async function toggleClaimPurchased(formData) {
  const me = await requireUser();
  const itemId = parseIntIn(formData.get('itemId'), 1, 2147483647);
  if (!itemId) return;
  await sql`UPDATE claims SET purchased = NOT purchased WHERE item_id = ${itemId} AND user_id = ${me.id}`;
  refresh();
}

export async function startGroup(formData) {
  const me = await requireUser();
  const itemId = parseIntIn(formData.get('itemId'), 1, 2147483647);
  const amount = parseMoney(formData.get('amount'));
  if (!itemId || amount === undefined) return;
  const item = await claimableItem(itemId, me, { ignoreMyClaim: false });
  if (!item || item.remaining < 1) return;
  await sql`
    WITH g AS (INSERT INTO group_gifts (item_id, organizer_id) VALUES (${itemId}, ${me.id}) RETURNING id)
    INSERT INTO group_members (group_id, user_id, amount) SELECT id, ${me.id}, ${amount} FROM g`;
  refresh();
}

export async function joinGroup(formData) {
  const me = await requireUser();
  const groupId = parseIntIn(formData.get('groupId'), 1, 2147483647);
  const amount = parseMoney(formData.get('amount'));
  if (!groupId || amount === undefined) return;
  await sql`
    INSERT INTO group_members (group_id, user_id, amount)
    SELECT g.id, ${me.id}, ${amount}
    FROM group_gifts g JOIN items i ON i.id = g.item_id JOIN users o ON o.id = i.owner_id
    WHERE g.id = ${groupId} AND i.owner_id <> ${me.id} AND i.removed_at IS NULL AND o.family_id = ${me.family_id}
    ON CONFLICT (group_id, user_id) DO UPDATE SET amount = EXCLUDED.amount`;
  refresh();
}

export async function leaveGroup(formData) {
  const me = await requireUser();
  const groupId = parseIntIn(formData.get('groupId'), 1, 2147483647);
  if (!groupId) return;
  await sql`DELETE FROM group_members WHERE group_id = ${groupId} AND user_id = ${me.id}`;
  // Last one out closes the group; otherwise hand organizing to the earliest remaining member.
  await sql`DELETE FROM group_gifts g WHERE g.id = ${groupId}
    AND NOT EXISTS (SELECT 1 FROM group_members m WHERE m.group_id = g.id)`;
  await sql`UPDATE group_gifts g SET organizer_id =
      (SELECT m.user_id FROM group_members m WHERE m.group_id = g.id ORDER BY m.joined_at LIMIT 1)
    WHERE g.id = ${groupId} AND g.organizer_id = ${me.id}`;
  refresh();
}

export async function toggleGroupPurchased(formData) {
  const me = await requireUser();
  const groupId = parseIntIn(formData.get('groupId'), 1, 2147483647);
  if (!groupId) return;
  await sql`UPDATE group_gifts SET purchased = NOT purchased WHERE id = ${groupId} AND organizer_id = ${me.id}`;
  refresh();
}

// ---------- Roles, granted by the site organizer (admin code) ----------

export async function setOrchestrator(_prev, formData) {
  await ensureSchema();
  const found = await findForSiteAdmin(formData);
  if (found.error) return found;
  const role = String(formData.get('role') || '');
  const { id, name } = found.user;
  if (role === 'orchestrator') {
    await sql`UPDATE users SET is_orchestrator = true WHERE id = ${id}`;
    refresh();
    return { ok: `${name} is now a gift orchestrator.` };
  }
  if (role === 'admin') {
    await sql`UPDATE users SET is_family_admin = true, is_orchestrator = true WHERE id = ${id}`;
    refresh();
    return { ok: `${name} is now a family admin and gift orchestrator.` };
  }
  await sql`UPDATE users SET is_orchestrator = false, is_family_admin = false WHERE id = ${id}`;
  refresh();
  return { ok: `${name} no longer has any special role.` };
}

// ---------- Family admin tools (inside the app) ----------

async function memberOfMyFamily(me, rawId) {
  const id = parseIntIn(rawId, 1, MAXID);
  if (!id) return null;
  const rows = await sql`SELECT id, name, is_family_admin FROM users WHERE id = ${id} AND family_id = ${me.family_id}`;
  return rows[0] || null;
}

export async function adminSetRole(formData) {
  const me = await requireFamilyAdmin();
  const member = await memberOfMyFamily(me, formData.get('userId'));
  if (!member) return;
  const role = String(formData.get('role'));
  const on = formData.get('on') === '1';
  if (role === 'orchestrator') {
    await sql`UPDATE users SET is_orchestrator = ${on} WHERE id = ${member.id}`;
  } else if (role === 'admin') {
    if (!on) {
      // A family always keeps at least one admin.
      const [{ n }] = await sql`SELECT COUNT(*)::int AS n FROM users WHERE family_id = ${me.family_id} AND is_family_admin`;
      if (n <= 1) return;
    }
    await sql`UPDATE users SET is_family_admin = ${on} WHERE id = ${member.id}`;
  }
  refresh();
}

export async function adminResetPin(_prev, formData) {
  const me = await requireFamilyAdmin();
  const member = await memberOfMyFamily(me, formData.get('userId'));
  if (!member) return { error: 'Choose someone in your family.' };
  const pin = String(formData.get('pin') || '');
  if (!validPin(pin)) return { error: 'The new PIN should be 4 to 8 digits.' };
  await sql`UPDATE users SET pin_hash = ${await bcrypt.hash(pin, 10)}, failed_attempts = 0, locked_until = NULL
    WHERE id = ${member.id}`;
  return { ok: `${member.name}’s new PIN is set. Let them know what it is.`, at: Date.now() };
}

export async function updateFamily(_prev, formData) {
  const me = await requireFamilyAdmin();
  const familyName = cleanName(formData.get('familyName'));
  const code = String(formData.get('code') || '').trim();
  if (!familyName || familyName.length > 60) return { error: 'Give your family a name up to 60 characters.' };
  if (code.length < 4 || code.length > 40 || /\s/.test(code)) {
    return { error: 'The family code should be 4 to 40 characters with no spaces.' };
  }
  const taken = await sql`SELECT 1 FROM families WHERE lower(code) = lower(${code}) AND id <> ${me.family_id}`;
  if (taken.length) return { error: 'That family code is already taken. Try a different one.' };
  await sql`UPDATE families SET name = ${familyName}, code = ${code} WHERE id = ${me.family_id}`;
  refresh();
  return { ok: 'Family details saved.', at: Date.now() };
}

// ---------- Claiming for an outside giver ----------

const MAXID = 2147483647;

export async function claimFor(formData) {
  const me = await requireUser();
  const itemId = parseIntIn(formData.get('itemId'), 1, MAXID);
  const qty = parseIntIn(formData.get('quantity') || '1', 1, 99);
  const amount = parseMoney(formData.get('amount'));
  const forWho = String(formData.get('for') || 'me');
  if (!itemId || !qty || amount === undefined) return;

  const item = await claimableItem(itemId, me, { ignoreMyClaim: forWho === 'me' });
  if (!item || item.remaining < 1) return;
  const take = Math.min(qty, item.remaining);

  if (forWho === 'me') {
    await sql`INSERT INTO claims (item_id, user_id, quantity, amount) VALUES (${itemId}, ${me.id}, ${take}, ${amount})
      ON CONFLICT (item_id, user_id) DO UPDATE SET quantity = EXCLUDED.quantity,
        amount = COALESCE(EXCLUDED.amount, claims.amount)`;
  } else {
    if (!me.is_orchestrator) return;
    const giverId = parseIntIn(forWho, 1, MAXID);
    const g = giverId && (await sql`SELECT id FROM givers WHERE id = ${giverId} AND user_id IS NULL AND family_id = ${me.family_id}`)[0];
    if (!g) return;
    await sql`INSERT INTO allocations (giver_id, recipient_id, item_id, quantity, amount, created_by)
      VALUES (${g.id}, ${item.owner_id}, ${itemId}, ${take}, ${amount}, ${me.id})`;
  }
  refresh();
}

export async function releaseAllocation(formData) {
  const me = await requireOrchestrator();
  const id = parseIntIn(formData.get('id'), 1, MAXID);
  if (!id) return;
  await sql`DELETE FROM allocations WHERE id = ${id} AND recipient_id <> ${me.id} AND recipient_id IN (SELECT id FROM users WHERE family_id = ${me.family_id})`;
  refresh();
}

export async function toggleAllocation(formData) {
  const me = await requireOrchestrator();
  const id = parseIntIn(formData.get('id'), 1, MAXID);
  const field = formData.get('field');
  if (!id) return;
  if (field === 'reimbursed') {
    await sql`UPDATE allocations SET reimbursed = NOT reimbursed WHERE id = ${id} AND recipient_id <> ${me.id} AND recipient_id IN (SELECT id FROM users WHERE family_id = ${me.family_id})`;
  } else {
    await sql`UPDATE allocations SET purchased = NOT purchased WHERE id = ${id} AND recipient_id <> ${me.id} AND recipient_id IN (SELECT id FROM users WHERE family_id = ${me.family_id})`;
  }
  refresh();
}

// Change the amount on a planned gift: an allocation, or one of your own claims.
export async function setLineAmount(formData) {
  const me = await requireOrchestrator();
  const amount = parseMoney(formData.get('amount'));
  if (amount === undefined) return;
  const kind = formData.get('kind');
  if (kind === 'alloc') {
    const id = parseIntIn(formData.get('id'), 1, MAXID);
    if (id) await sql`UPDATE allocations SET amount = ${amount} WHERE id = ${id} AND recipient_id <> ${me.id} AND recipient_id IN (SELECT id FROM users WHERE family_id = ${me.family_id})`;
  } else if (kind === 'claim') {
    const itemId = parseIntIn(formData.get('itemId'), 1, MAXID);
    if (itemId) await sql`UPDATE claims SET amount = ${amount} WHERE item_id = ${itemId} AND user_id = ${me.id}`;
  }
  refresh();
}

// ---------- Givers and budgets ----------

export async function addGiver(_prev, formData) {
  const me = await requireOrchestrator();
  await ensureSelfGiver(me);
  const name = cleanName(formData.get('name'));
  if (!name || name.length > 60) return { error: 'Enter a name up to 60 characters.' };
  await sql`INSERT INTO givers (name, family_id) VALUES (${name}, ${me.family_id})`;
  refresh();
  return { ok: `Added ${name}.`, at: Date.now() };
}

export async function renameGiver(formData) {
  const me = await requireOrchestrator();
  const id = parseIntIn(formData.get('id'), 1, MAXID);
  const name = cleanName(formData.get('name'));
  if (!id || !name || name.length > 60) return;
  await sql`UPDATE givers SET name = ${name} WHERE id = ${id} AND user_id IS NULL AND family_id = ${me.family_id}`;
  refresh();
}

export async function removeGiver(formData) {
  const me = await requireOrchestrator();
  const id = parseIntIn(formData.get('id'), 1, MAXID);
  if (!id) return;
  // Only remove givers with no gifts, so nothing is lost by accident.
  await sql`DELETE FROM givers g WHERE g.id = ${id} AND g.user_id IS NULL AND g.family_id = ${me.family_id}
    AND NOT EXISTS (SELECT 1 FROM allocations a WHERE a.giver_id = g.id)`;
  refresh();
}

export async function setBudget(formData) {
  const me = await requireOrchestrator();
  const giverId = parseIntIn(formData.get('giverId'), 1, MAXID);
  const recipientId = parseIntIn(formData.get('recipientId'), 1, MAXID);
  const amount = parseMoney(formData.get('amount'));
  if (!giverId || !recipientId || amount === undefined || recipientId === me.id) return;
  const g = (await sql`SELECT user_id FROM givers WHERE id = ${giverId} AND family_id = ${me.family_id}`)[0];
  if (!g || g.user_id === recipientId) return;
  const r = await sql`SELECT 1 FROM users WHERE id = ${recipientId} AND family_id = ${me.family_id}`;
  if (!r.length) return;
  if (amount === null) {
    await sql`DELETE FROM budgets WHERE giver_id = ${giverId} AND recipient_id = ${recipientId}`;
  } else {
    await sql`INSERT INTO budgets (giver_id, recipient_id, amount) VALUES (${giverId}, ${recipientId}, ${amount})
      ON CONFLICT (giver_id, recipient_id) DO UPDATE SET amount = EXCLUDED.amount`;
  }
  refresh();
}

// A gift that isn't on anyone's list, e.g. something the grandparents picked themselves.
export async function addOffListGift(_prev, formData) {
  const me = await requireOrchestrator();
  const selfId = await ensureSelfGiver(me);
  const giverRaw = String(formData.get('giver') || '');
  const giverId = giverRaw === 'me' ? selfId : parseIntIn(giverRaw, 1, MAXID);
  const recipientId = parseIntIn(formData.get('recipient'), 1, MAXID);
  const description = String(formData.get('description') || '').trim();
  const url = parseUrl(formData.get('url'));
  const amount = parseMoney(formData.get('amount'));
  const quantity = parseIntIn(formData.get('quantity') || '1', 1, 99);
  const purchased = formData.get('purchased') === 'on';

  if (!giverId) return { error: 'Choose who the gift is from.' };
  if (!recipientId || recipientId === me.id) return { error: 'Choose who the gift is for.' };
  if (!description || description.length > 120) return { error: 'Describe the gift (up to 120 characters).' };
  if (url === undefined) return { error: 'That link doesn’t look like a web address.' };
  if (amount === undefined) return { error: 'Enter the amount as a number, like 24.99.' };
  if (!quantity) return { error: 'Quantity should be between 1 and 99.' };
  const g = (await sql`SELECT user_id FROM givers WHERE id = ${giverId} AND family_id = ${me.family_id}`)[0];
  if (!g) return { error: 'Choose who the gift is from.' };
  const r = await sql`SELECT 1 FROM users WHERE id = ${recipientId} AND family_id = ${me.family_id}`;
  if (!r.length) return { error: 'Choose who the gift is for.' };
  if (g.user_id === recipientId) return { error: 'A household budget can’t include gifts to that same person.' };

  await sql`INSERT INTO allocations (giver_id, recipient_id, description, url, quantity, amount, purchased, created_by)
    VALUES (${giverId}, ${recipientId}, ${description}, ${url}, ${quantity}, ${amount}, ${purchased}, ${me.id})`;
  refresh();
  return { ok: 'Gift added.', at: Date.now() };
}
