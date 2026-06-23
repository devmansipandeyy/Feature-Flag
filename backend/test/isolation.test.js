import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { app, request, resetData, superAdminToken, createOrg, signupUser } from './helpers.js';

beforeEach(resetData);

// Build two tenants with an admin + end user each, and a flag in org A.
async function twoTenants() {
  const sa = await superAdminToken();
  const orgA = await createOrg(sa, 'OrgA');
  const orgB = await createOrg(sa, 'OrgB');
  const adminA = (await signupUser('admin@a.test', 'secret1', 'org_admin', orgA.id)).body;
  const adminB = (await signupUser('admin@b.test', 'secret1', 'org_admin', orgB.id)).body;
  const userA = (await signupUser('user@a.test', 'secret1', 'end_user', orgA.id)).body;
  const userB = (await signupUser('user@b.test', 'secret1', 'end_user', orgB.id)).body;

  const flag = await request(app)
    .post('/api/flags')
    .set('Authorization', `Bearer ${adminA.token}`)
    .send({ key: 'dark_mode', enabled: true });
  return { adminA, adminB, userA, userB, flagId: flag.body.id };
}

test('org B admin cannot see org A flags', async () => {
  const { adminB } = await twoTenants();
  const res = await request(app).get('/api/flags').set('Authorization', `Bearer ${adminB.token}`);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, []);
});

test('org B admin cannot toggle org A flag → 404', async () => {
  const { adminB, flagId } = await twoTenants();
  const res = await request(app)
    .patch(`/api/flags/${flagId}`)
    .set('Authorization', `Bearer ${adminB.token}`)
    .send({ enabled: false });
  assert.equal(res.status, 404);
});

test('org B admin cannot delete org A flag → 404', async () => {
  const { adminB, flagId } = await twoTenants();
  const res = await request(app)
    .delete(`/api/flags/${flagId}`)
    .set('Authorization', `Bearer ${adminB.token}`);
  assert.equal(res.status, 404);
});

test('end users see only their own org flags via /check', async () => {
  const { userA, userB } = await twoTenants();

  const checkA = await request(app)
    .get('/api/flags/check?key=dark_mode')
    .set('Authorization', `Bearer ${userA.token}`);
  assert.equal(checkA.status, 200);
  assert.equal(checkA.body.enabled, true);
  assert.equal(checkA.body.exists, true);

  const checkB = await request(app)
    .get('/api/flags/check?key=dark_mode')
    .set('Authorization', `Bearer ${userB.token}`);
  assert.equal(checkB.status, 200);
  assert.equal(checkB.body.exists, false);
  assert.equal(checkB.body.enabled, false);
});

test('org_admin token rejected on super-admin route → 403', async () => {
  const { adminA } = await twoTenants();
  const res = await request(app)
    .post('/api/organizations')
    .set('Authorization', `Bearer ${adminA.token}`)
    .send({ name: 'Sneaky' });
  assert.equal(res.status, 403);
  assert.equal(res.body.error.code, 'FORBIDDEN');
});

test('end_user token rejected on flag CRUD → 403', async () => {
  const { userA } = await twoTenants();
  const res = await request(app)
    .post('/api/flags')
    .set('Authorization', `Bearer ${userA.token}`)
    .send({ key: 'beta', enabled: true });
  assert.equal(res.status, 403);
});
