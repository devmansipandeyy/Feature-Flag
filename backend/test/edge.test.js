import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { app, request, resetData, superAdminToken, createOrg, signupUser } from './helpers.js';

const auth = (t) => ({ Authorization: `Bearer ${t}` });

let adminToken;
let aliceToken;
let aliceId;

beforeEach(async () => {
  resetData();
  const sa = await superAdminToken();
  const org = await createOrg(sa, 'Acme');
  adminToken = (await signupUser('admin@acme.test', 'secret1', 'org_admin', org.id)).body.token;
  aliceToken = (await signupUser('alice@acme.test', 'secret1', 'end_user', org.id)).body.token;
  aliceId = (await request(app).get('/api/users').set(auth(adminToken))).body.find(
    (u) => u.email === 'alice@acme.test'
  ).id;
});

test('health check responds', async () => {
  const res = await request(app).get('/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.ok, true);
});

test('unknown route returns JSON 404', async () => {
  const res = await request(app).get('/api/does-not-exist');
  assert.equal(res.status, 404);
  assert.equal(res.body.error.code, 'NOT_FOUND');
});

test('malformed JSON body → 400', async () => {
  const res = await request(app)
    .post('/api/auth/login')
    .set('Content-Type', 'application/json')
    .send('{ not valid json');
  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, 'VALIDATION');
});

test('oversized body → 413', async () => {
  const res = await request(app)
    .post('/api/flags')
    .set(auth(adminToken))
    .send({ key: 'x'.repeat(20000), enabled: true });
  assert.equal(res.status, 413);
});

test('over-length flag key → 400', async () => {
  const res = await request(app).post('/api/flags').set(auth(adminToken)).send({ key: 'k'.repeat(121), enabled: true });
  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, 'VALIDATION');
});

test('over-length org name → 400', async () => {
  const sa = await superAdminToken();
  const res = await request(app).post('/api/organizations').set(auth(sa)).send({ name: 'n'.repeat(121) });
  assert.equal(res.status, 400);
});

test('non-numeric flag id → 404', async () => {
  const res = await request(app).patch('/api/flags/not-a-number').set(auth(adminToken)).send({ enabled: true });
  assert.equal(res.status, 404);
});

test('override upsert is idempotent — last write wins, one row', async () => {
  const flag = (await request(app).post('/api/flags').set(auth(adminToken)).send({ key: 'f', enabled: false })).body;
  await request(app).put(`/api/flags/${flag.id}/overrides/${aliceId}`).set(auth(adminToken)).send({ enabled: true });
  await request(app).put(`/api/flags/${flag.id}/overrides/${aliceId}`).set(auth(adminToken)).send({ enabled: false });

  const overrides = (await request(app).get(`/api/flags/${flag.id}/overrides`).set(auth(adminToken))).body;
  assert.equal(overrides.length, 1);
  assert.equal(overrides[0].enabled, false);
});

test('org_admin cannot call the end-user /me route → 403', async () => {
  const res = await request(app).get('/api/flags/me').set(auth(adminToken));
  assert.equal(res.status, 403);
});

test('/flags/me reflects every flag-evaluation type', async () => {
  // on-for-all, off-for-all, off+override-on, on+override-off
  const onAll = (await request(app).post('/api/flags').set(auth(adminToken)).send({ key: 'on-all', enabled: true })).body;
  await request(app).post('/api/flags').set(auth(adminToken)).send({ key: 'off-all', enabled: false });
  const darkOff = (await request(app).post('/api/flags').set(auth(adminToken)).send({ key: 'dark', enabled: false })).body;
  await request(app).put(`/api/flags/${darkOff.id}/overrides/${aliceId}`).set(auth(adminToken)).send({ enabled: true });
  const prioOn = (await request(app).post('/api/flags').set(auth(adminToken)).send({ key: 'prio', enabled: true })).body;
  await request(app).put(`/api/flags/${prioOn.id}/overrides/${aliceId}`).set(auth(adminToken)).send({ enabled: false });
  void onAll;

  const me = (await request(app).get('/api/flags/me').set(auth(aliceToken))).body;
  const byKey = Object.fromEntries(me.map((f) => [f.key, f]));
  assert.deepEqual(byKey['on-all'], { key: 'on-all', enabled: true, source: 'default' });
  assert.deepEqual(byKey['off-all'], { key: 'off-all', enabled: false, source: 'default' });
  assert.deepEqual(byKey['dark'], { key: 'dark', enabled: true, source: 'override' });
  assert.deepEqual(byKey['prio'], { key: 'prio', enabled: false, source: 'override' });
});
