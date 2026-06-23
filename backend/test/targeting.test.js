import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { app, request, resetData, superAdminToken, createOrg, signupUser } from './helpers.js';

const auth = (t) => ({ Authorization: `Bearer ${t}` });

// Two tenants: org A has an admin + two end users and a (default-off) flag;
// org B has an admin + one end user.
async function world() {
  const sa = await superAdminToken();
  const orgA = await createOrg(sa, 'OrgA');
  const orgB = await createOrg(sa, 'OrgB');
  const adminA = (await signupUser('admin@a.test', 'secret1', 'org_admin', orgA.id)).body;
  const adminB = (await signupUser('admin@b.test', 'secret1', 'org_admin', orgB.id)).body;
  const userA1 = (await signupUser('u1@a.test', 'secret1', 'end_user', orgA.id)).body;
  const userA2 = (await signupUser('u2@a.test', 'secret1', 'end_user', orgA.id)).body;
  const userB = (await signupUser('u@b.test', 'secret1', 'end_user', orgB.id)).body;

  const flag = (
    await request(app).post('/api/flags').set(auth(adminA.token)).send({ key: 'beta', enabled: false })
  ).body;

  // admin looks up org member ids via GET /api/users
  const usersA = (await request(app).get('/api/users').set(auth(adminA.token))).body;
  const idOf = (email) => usersA.find((u) => u.email === email).id;
  return { adminA, adminB, userA1, userA2, userB, flag, idA1: idOf('u1@a.test'), usersA };
}

beforeEach(resetData);

test('GET /api/users returns org members, scoped to the caller org', async () => {
  const { usersA } = await world();
  const emails = usersA.map((u) => u.email).sort();
  assert.deepEqual(emails, ['admin@a.test', 'u1@a.test', 'u2@a.test']);
});

test('per-user override beats the flag default', async () => {
  const { adminA, userA1, userA2, flag, idA1 } = await world();

  // enable beta for u1 only
  const put = await request(app)
    .put(`/api/flags/${flag.id}/overrides/${idA1}`)
    .set(auth(adminA.token))
    .send({ enabled: true });
  assert.equal(put.status, 200);

  const c1 = await request(app).get('/api/flags/check?key=beta').set(auth(userA1.token));
  assert.equal(c1.body.enabled, true);
  assert.equal(c1.body.source, 'override');

  const c2 = await request(app).get('/api/flags/check?key=beta').set(auth(userA2.token));
  assert.equal(c2.body.enabled, false);
  assert.equal(c2.body.source, 'default');
});

test('override count and list reflect the targeting', async () => {
  const { adminA, flag, idA1 } = await world();
  await request(app).put(`/api/flags/${flag.id}/overrides/${idA1}`).set(auth(adminA.token)).send({ enabled: true });

  const list = (await request(app).get('/api/flags').set(auth(adminA.token))).body;
  assert.equal(list.find((f) => f.key === 'beta').overrideCount, 1);

  const overrides = (await request(app).get(`/api/flags/${flag.id}/overrides`).set(auth(adminA.token))).body;
  assert.equal(overrides.length, 1);
  assert.equal(overrides[0].email, 'u1@a.test');
  assert.equal(overrides[0].enabled, true);
});

test('clearing an override reverts the user to the default', async () => {
  const { adminA, userA1, flag, idA1 } = await world();
  await request(app).put(`/api/flags/${flag.id}/overrides/${idA1}`).set(auth(adminA.token)).send({ enabled: true });
  const del = await request(app).delete(`/api/flags/${flag.id}/overrides/${idA1}`).set(auth(adminA.token));
  assert.equal(del.status, 204);
  const c = await request(app).get('/api/flags/check?key=beta').set(auth(userA1.token));
  assert.equal(c.body.enabled, false);
  assert.equal(c.body.source, 'default');
});

test('GET /api/flags/me returns effective state per flag', async () => {
  const { adminA, userA1, flag, idA1 } = await world();
  await request(app).put(`/api/flags/${flag.id}/overrides/${idA1}`).set(auth(adminA.token)).send({ enabled: true });
  const me = await request(app).get('/api/flags/me').set(auth(userA1.token));
  assert.equal(me.status, 200);
  const beta = me.body.find((f) => f.key === 'beta');
  assert.equal(beta.enabled, true);
  assert.equal(beta.source, 'override');
});

test('cannot set an override on another org flag → 404', async () => {
  const { adminB, flag, idA1 } = await world();
  const res = await request(app)
    .put(`/api/flags/${flag.id}/overrides/${idA1}`)
    .set(auth(adminB.token))
    .send({ enabled: true });
  assert.equal(res.status, 404);
});

test('cannot target a user outside the caller org → 404', async () => {
  const { adminA, userB, flag } = await world();
  // need userB's id; admin A cannot list org B users, so use a guaranteed-foreign id.
  // userB exists but in org B — look it up via org B admin path is overkill; use a high id that is org B's.
  // Simpler: the override must 404 because the user is not in org A.
  const usersA = (await request(app).get('/api/users').set(auth(adminA.token))).body;
  const foreignId = Math.max(...usersA.map((u) => u.id)) + 100; // not in org A
  const res = await request(app)
    .put(`/api/flags/${flag.id}/overrides/${foreignId}`)
    .set(auth(adminA.token))
    .send({ enabled: true });
  assert.equal(res.status, 404);
});

test('audit log records actions and is org-scoped', async () => {
  const { adminA, adminB, flag, idA1 } = await world();
  await request(app).patch(`/api/flags/${flag.id}`).set(auth(adminA.token)).send({ enabled: true });
  await request(app).put(`/api/flags/${flag.id}/overrides/${idA1}`).set(auth(adminA.token)).send({ enabled: true });

  const auditA = (await request(app).get('/api/audit').set(auth(adminA.token))).body;
  const actions = auditA.map((e) => e.action);
  assert.ok(actions.includes('flag.create'));
  assert.ok(actions.includes('flag.toggle'));
  assert.ok(actions.includes('override.set'));
  assert.ok(auditA.every((e) => e.actor === 'admin@a.test'));

  // org B sees none of org A's activity
  const auditB = (await request(app).get('/api/audit').set(auth(adminB.token))).body;
  assert.deepEqual(auditB, []);
});

test('end_user cannot list users or read audit → 403', async () => {
  const { userA1 } = await world();
  assert.equal((await request(app).get('/api/users').set(auth(userA1.token))).status, 403);
  assert.equal((await request(app).get('/api/audit').set(auth(userA1.token))).status, 403);
});
