import { neon } from '@neondatabase/serverless';

let client;

// Tagged-template SQL helper: sql`SELECT ... WHERE id = ${id}` (values are parameterized).
export function sql(strings, ...values) {
  if (!client) {
    if (!process.env.DATABASE_URL) {
      throw new Error('DATABASE_URL is not set. Connect a Neon database in Vercel → Storage.');
    }
    client = neon(process.env.DATABASE_URL);
  }
  return client(strings, ...values);
}

let schemaReady;

// Creates the tables on first use, so there's no separate migration step.
export function ensureSchema() {
  if (!schemaReady) {
    schemaReady = (async () => {
      await sql`CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        name_key TEXT NOT NULL UNIQUE,
        pin_hash TEXT NOT NULL,
        failed_attempts INT NOT NULL DEFAULT 0,
        locked_until TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`;
      await sql`CREATE TABLE IF NOT EXISTS items (
        id SERIAL PRIMARY KEY,
        owner_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        url TEXT,
        price NUMERIC(10,2),
        notes TEXT,
        quantity INT NOT NULL DEFAULT 1 CHECK (quantity >= 1),
        removed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`;
      await sql`CREATE TABLE IF NOT EXISTS claims (
        item_id INT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
        user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        quantity INT NOT NULL CHECK (quantity >= 1),
        purchased BOOLEAN NOT NULL DEFAULT false,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        PRIMARY KEY (item_id, user_id)
      )`;
      await sql`CREATE TABLE IF NOT EXISTS group_gifts (
        id SERIAL PRIMARY KEY,
        item_id INT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
        organizer_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        purchased BOOLEAN NOT NULL DEFAULT false,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`;
      await sql`CREATE TABLE IF NOT EXISTS group_members (
        group_id INT NOT NULL REFERENCES group_gifts(id) ON DELETE CASCADE,
        user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        amount NUMERIC(10,2),
        joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        PRIMARY KEY (group_id, user_id)
      )`;
      // ---- Orchestrator features (added Dec 2026; safe to run on an existing database) ----
      await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS is_orchestrator BOOLEAN NOT NULL DEFAULT false`;
      await sql`ALTER TABLE claims ADD COLUMN IF NOT EXISTS amount NUMERIC(10,2)`;
      // A budget giver: an outside giver (user_id NULL) or an orchestrator's own household (user_id set).
      await sql`CREATE TABLE IF NOT EXISTS givers (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        user_id INT UNIQUE REFERENCES users(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`;
      await sql`CREATE TABLE IF NOT EXISTS budgets (
        giver_id INT NOT NULL REFERENCES givers(id) ON DELETE CASCADE,
        recipient_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        amount NUMERIC(10,2) NOT NULL CHECK (amount >= 0),
        PRIMARY KEY (giver_id, recipient_id)
      )`;
      // A gift arranged by an orchestrator: either an item from someone's list (item_id) or an off-list gift.
      await sql`CREATE TABLE IF NOT EXISTS allocations (
        id SERIAL PRIMARY KEY,
        giver_id INT NOT NULL REFERENCES givers(id) ON DELETE CASCADE,
        recipient_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        item_id INT REFERENCES items(id) ON DELETE CASCADE,
        description TEXT,
        url TEXT,
        quantity INT NOT NULL DEFAULT 1 CHECK (quantity >= 1),
        amount NUMERIC(10,2),
        purchased BOOLEAN NOT NULL DEFAULT false,
        reimbursed BOOLEAN NOT NULL DEFAULT false,
        created_by INT REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`;
      await sql`CREATE INDEX IF NOT EXISTS allocations_item_idx ON allocations(item_id)`;
      await sql`CREATE INDEX IF NOT EXISTS allocations_recipient_idx ON allocations(recipient_id)`;
      await sql`CREATE INDEX IF NOT EXISTS items_owner_idx ON items(owner_id)`;

      // ---- Multiple families (added Dec 2026) ----
      // Existing sites become family #1, keeping their current FAMILY_CODE, so nobody has to re-register.
      await sql`CREATE TABLE IF NOT EXISTS families (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        code TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`;
      await sql`CREATE UNIQUE INDEX IF NOT EXISTS families_code_idx ON families (lower(code)) WHERE code IS NOT NULL`;
      await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS family_id INT REFERENCES families(id) ON DELETE CASCADE`;
      await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS is_family_admin BOOLEAN NOT NULL DEFAULT false`;
      await sql`ALTER TABLE givers ADD COLUMN IF NOT EXISTS family_id INT REFERENCES families(id) ON DELETE CASCADE`;

      const envCode = (process.env.FAMILY_CODE || '').trim() || null;
      const [{ n: familyCount }] = await sql`SELECT COUNT(*)::int AS n FROM families`;
      const [{ n: orphanUsers }] = await sql`SELECT COUNT(*)::int AS n FROM users WHERE family_id IS NULL`;
      if (familyCount === 0 && (orphanUsers > 0 || envCode)) {
        // Fixed id so two servers starting at once can't create two families.
        await sql`INSERT INTO families (id, name, code) VALUES (1, 'Our family', ${envCode})
          ON CONFLICT (id) DO NOTHING`;
      }
      await sql`SELECT setval(pg_get_serial_sequence('families', 'id'),
        GREATEST((SELECT COALESCE(MAX(id), 1) FROM families), 1))`;
      if (envCode) {
        await sql`UPDATE families SET code = ${envCode} WHERE id = 1 AND code IS NULL
          AND NOT EXISTS (SELECT 1 FROM families f WHERE lower(f.code) = lower(${envCode}))`;
      }
      if (orphanUsers > 0) {
        await sql`UPDATE users SET family_id = 1 WHERE family_id IS NULL`;
        // Existing orchestrators look after their family.
        await sql`UPDATE users SET is_family_admin = true WHERE family_id = 1 AND is_orchestrator
          AND NOT EXISTS (SELECT 1 FROM users u WHERE u.family_id = 1 AND u.is_family_admin)`;
        // No orchestrator yet? The first person who signed up becomes the admin.
        await sql`UPDATE users SET is_family_admin = true
          WHERE id = (SELECT id FROM users WHERE family_id = 1 ORDER BY created_at, id LIMIT 1)
          AND NOT EXISTS (SELECT 1 FROM users u WHERE u.family_id = 1 AND u.is_family_admin)`;
      }
      await sql`UPDATE givers g SET family_id = COALESCE(
          (SELECT u.family_id FROM users u WHERE u.id = g.user_id),
          (SELECT u.family_id FROM users u JOIN allocations a ON a.created_by = u.id WHERE a.giver_id = g.id LIMIT 1),
          1)
        WHERE g.family_id IS NULL AND EXISTS (SELECT 1 FROM families WHERE id = 1)`;
      // Names only need to be unique within a family now.
      await sql`ALTER TABLE users DROP CONSTRAINT IF EXISTS users_name_key_key`;
      await sql`CREATE UNIQUE INDEX IF NOT EXISTS users_family_name_idx ON users (family_id, name_key)`;
      await sql`CREATE INDEX IF NOT EXISTS users_name_key_idx ON users (name_key)`;
      await sql`CREATE INDEX IF NOT EXISTS group_gifts_item_idx ON group_gifts(item_id)`;
    })().catch((err) => {
      schemaReady = undefined;
      throw err;
    });
  }
  return schemaReady;
}
