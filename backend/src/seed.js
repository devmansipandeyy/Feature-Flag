import bcrypt from 'bcryptjs';
import db, { roleId } from './db.js';

// Shared password for every seeded org-member account (kept simple for demos).
export const DEMO_PASSWORD = 'password123';

// Wipes the database and inserts a predictable demo dataset that exercises
// every flag-evaluation case. Wrapped in a transaction so it is all-or-nothing
// and safe to re-run.
export function seedDatabase() {
  const run = db.transaction(() => {
    db.exec(
      `DELETE FROM flag_user_overrides;
       DELETE FROM audit_log;
       DELETE FROM feature_flags;
       DELETE FROM users;
       DELETE FROM organizations;`
    );

    const hash = bcrypt.hashSync(DEMO_PASSWORD, 10);
    const adminRole = roleId('org_admin');
    const userRole = roleId('end_user');

    const insOrg = db.prepare('INSERT INTO organizations (name) VALUES (?)');
    const insUser = db.prepare('INSERT INTO users (org_id, role_id, email, password_hash) VALUES (?, ?, ?, ?)');
    const insFlag = db.prepare('INSERT INTO feature_flags (org_id, key, enabled) VALUES (?, ?, ?)');
    const insOverride = db.prepare('INSERT INTO flag_user_overrides (flag_id, user_id, enabled) VALUES (?, ?, ?)');

    // ── Acme Corp ──────────────────────────────────────────────────────────
    const acme = insOrg.run('Acme Corp').lastInsertRowid;
    insUser.run(acme, adminRole, 'admin@acme.test', hash);
    const alice = insUser.run(acme, userRole, 'alice@acme.test', hash).lastInsertRowid;
    const bob = insUser.run(acme, userRole, 'bob@acme.test', hash).lastInsertRowid;

    // Every flag type:
    insFlag.run(acme, 'new-dashboard', 1); //                 ON for everyone
    insFlag.run(acme, 'beta-search', 0); //                   OFF for everyone
    const darkMode = insFlag.run(acme, 'dark-mode', 0).lastInsertRowid; // OFF default…
    insOverride.run(darkMode, alice, 1); //                   …but ON for alice (targeted enable)
    const priority = insFlag.run(acme, 'priority-support', 1).lastInsertRowid; // ON default…
    insOverride.run(priority, bob, 0); //                     …but OFF for bob (targeted disable)

    // ── Globex ─────────────────────────────────────────────────────────────
    const globex = insOrg.run('Globex').lastInsertRowid;
    insUser.run(globex, adminRole, 'admin@globex.test', hash);
    insUser.run(globex, userRole, 'carol@globex.test', hash);
    // Same key as Acme, different value — proves flags are namespaced per org.
    insFlag.run(globex, 'new-dashboard', 0);
  });
  run();
}

function printSummary() {
  const su = process.env.SUPER_ADMIN_USER || 'superadmin';
  const sp = process.env.SUPER_ADMIN_PASS || 'superadmin123';
  /* eslint-disable no-console */
  console.log('\nSeeded demo data. Accounts (all org passwords: %s):\n', DEMO_PASSWORD);
  console.log('  Super Admin   %s / %s', su, sp);
  console.log('  Acme Corp     admin@acme.test (admin) · alice@acme.test, bob@acme.test (users)');
  console.log('  Globex        admin@globex.test (admin) · carol@globex.test (user)');
  console.log('\nFlags (Acme): new-dashboard=on, beta-search=off, dark-mode=off+on for alice,');
  console.log('              priority-support=on+off for bob.  Globex: new-dashboard=off.\n');
  /* eslint-enable no-console */
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  seedDatabase();
  printSummary();
}
