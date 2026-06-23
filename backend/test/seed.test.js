import { test } from 'node:test';
import assert from 'node:assert/strict';

// Set env before importing the app/db modules (see helpers.js for the why).
process.env.DB_PATH = ':memory:';
process.env.NODE_ENV = 'test';

const { seedDatabase, DEMO_PASSWORD } = await import('../src/seed.js');
const db = (await import('../src/db.js')).default;

seedDatabase();

test('seeds two organizations', () => {
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM organizations').get().n, 2);
});

test('seeds the expected users', () => {
  const emails = db
    .prepare('SELECT email FROM users ORDER BY email')
    .all()
    .map((r) => r.email);
  assert.deepEqual(emails, [
    'admin@acme.test',
    'admin@globex.test',
    'alice@acme.test',
    'bob@acme.test',
    'carol@globex.test',
  ]);
});

test('seeds every flag-evaluation type', () => {
  const acme = db.prepare("SELECT id FROM organizations WHERE name = 'Acme Corp'").get().id;
  const globex = db.prepare("SELECT id FROM organizations WHERE name = 'Globex'").get().id;

  // dark-mode: default OFF with an ON override for alice
  const dark = db.prepare('SELECT id, enabled FROM feature_flags WHERE org_id = ? AND key = ?').get(acme, 'dark-mode');
  assert.equal(dark.enabled, 0);
  const alice = db.prepare('SELECT id FROM users WHERE email = ?').get('alice@acme.test').id;
  assert.equal(db.prepare('SELECT enabled FROM flag_user_overrides WHERE flag_id = ? AND user_id = ?').get(dark.id, alice).enabled, 1);

  // priority-support: default ON with an OFF override for bob
  const prio = db.prepare('SELECT id, enabled FROM feature_flags WHERE org_id = ? AND key = ?').get(acme, 'priority-support');
  assert.equal(prio.enabled, 1);
  const bob = db.prepare('SELECT id FROM users WHERE email = ?').get('bob@acme.test').id;
  assert.equal(db.prepare('SELECT enabled FROM flag_user_overrides WHERE flag_id = ? AND user_id = ?').get(prio.id, bob).enabled, 0);

  // same key, different org, different value (namespacing)
  assert.equal(db.prepare('SELECT enabled FROM feature_flags WHERE org_id = ? AND key = ?').get(acme, 'new-dashboard').enabled, 1);
  assert.equal(db.prepare('SELECT enabled FROM feature_flags WHERE org_id = ? AND key = ?').get(globex, 'new-dashboard').enabled, 0);
});

test('demo password meets the minimum length', () => {
  assert.ok(DEMO_PASSWORD.length >= 6);
});
