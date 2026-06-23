import Database from 'better-sqlite3';

// ──────────────────────────────────────────────────────────────────────────
// Data model (multi-tenant feature flags)
//
//   roles ──┐
//           │ role_id
//   organizations ──< users          (a user belongs to one org + one role)
//        │
//        │ org_id
//        └──< feature_flags          UNIQUE(org_id, key)
//                                     → same key can exist in different orgs;
//                                       this is the core tenant-isolation rule.
//
// Super Admin is NOT a row here — it authenticates against config creds (.env).
// ──────────────────────────────────────────────────────────────────────────

const DB_PATH = process.env.DB_PATH || 'feature-flags.db';
const db = new Database(DB_PATH);

// WAL is for on-disk DBs only; :memory: (used by tests) keeps its own journal.
if (DB_PATH !== ':memory:') db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS roles (
    id   INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE
  );

  CREATE TABLE IF NOT EXISTS organizations (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    org_id        INTEGER NOT NULL REFERENCES organizations(id),
    role_id       INTEGER NOT NULL REFERENCES roles(id),
    email         TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at    TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS feature_flags (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    org_id     INTEGER NOT NULL REFERENCES organizations(id),
    key        TEXT NOT NULL,
    enabled    INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(org_id, key)
  );

  -- Per-user targeting: a row here overrides the flag's org-wide default for one
  -- user. Evaluation is: override (if present) → flag default. Deleting a flag
  -- cascades its overrides away.
  CREATE TABLE IF NOT EXISTS flag_user_overrides (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    flag_id    INTEGER NOT NULL REFERENCES feature_flags(id) ON DELETE CASCADE,
    user_id    INTEGER NOT NULL REFERENCES users(id),
    enabled    INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(flag_id, user_id)
  );

  -- Audit trail of flag changes, scoped per organization.
  CREATE TABLE IF NOT EXISTS audit_log (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    org_id     INTEGER NOT NULL REFERENCES organizations(id),
    actor      TEXT NOT NULL,
    action     TEXT NOT NULL,
    detail     TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Indexes for the hot lookups (org-scoped reads). The UNIQUE constraints above
  -- already index (org_id, key), (flag_id, user_id) and email; these cover the rest.
  CREATE INDEX IF NOT EXISTS idx_users_org           ON users(org_id);
  CREATE INDEX IF NOT EXISTS idx_overrides_flag      ON flag_user_overrides(flag_id);
  CREATE INDEX IF NOT EXISTS idx_overrides_user      ON flag_user_overrides(user_id);
  CREATE INDEX IF NOT EXISTS idx_audit_org           ON audit_log(org_id, id);
`);

// Seed the three system roles (idempotent).
const insertRole = db.prepare('INSERT OR IGNORE INTO roles (name) VALUES (?)');
for (const name of ['super_admin', 'org_admin', 'end_user']) insertRole.run(name);

export function roleId(name) {
  const row = db.prepare('SELECT id FROM roles WHERE name = ?').get(name);
  return row ? row.id : null;
}

export default db;
