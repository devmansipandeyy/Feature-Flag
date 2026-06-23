import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { app, request, resetData, superAdminToken, createOrg, signupUser } from './helpers.js';

let adminToken;
let userToken;

beforeEach(async () => {
  resetData();
  const sa = await superAdminToken();
  const org = await createOrg(sa, 'Acme');
  adminToken = (await signupUser('admin@acme.test', 'secret1', 'org_admin', org.id)).body.token;
  userToken = (await signupUser('user@acme.test', 'secret1', 'end_user', org.id)).body.token;
});

const auth = (t) => ({ Authorization: `Bearer ${t}` });

test('flag lifecycle: create → list → toggle → check → delete', async () => {
  const created = await request(app).post('/api/flags').set(auth(adminToken)).send({ key: 'dark_mode', enabled: false });
  assert.equal(created.status, 201);
  assert.equal(created.body.enabled, false);
  const id = created.body.id;

  const list = await request(app).get('/api/flags').set(auth(adminToken));
  assert.equal(list.status, 200);
  assert.equal(list.body.length, 1);
  assert.equal(list.body[0].key, 'dark_mode');

  // end user sees it disabled
  let check = await request(app).get('/api/flags/check?key=dark_mode').set(auth(userToken));
  assert.equal(check.body.enabled, false);

  // toggle on
  const patched = await request(app).patch(`/api/flags/${id}`).set(auth(adminToken)).send({ enabled: true });
  assert.equal(patched.status, 200);
  assert.equal(patched.body.enabled, true);

  // end user now sees it enabled
  check = await request(app).get('/api/flags/check?key=dark_mode').set(auth(userToken));
  assert.equal(check.body.enabled, true);
  assert.equal(check.body.exists, true);

  // delete
  const del = await request(app).delete(`/api/flags/${id}`).set(auth(adminToken));
  assert.equal(del.status, 204);

  const after = await request(app).get('/api/flags').set(auth(adminToken));
  assert.deepEqual(after.body, []);
});

test('duplicate flag key in same org → 409', async () => {
  await request(app).post('/api/flags').set(auth(adminToken)).send({ key: 'dup', enabled: true });
  const again = await request(app).post('/api/flags').set(auth(adminToken)).send({ key: 'dup', enabled: false });
  assert.equal(again.status, 409);
  assert.equal(again.body.error.code, 'CONFLICT');
});

test('create flag with empty key → 400', async () => {
  const res = await request(app).post('/api/flags').set(auth(adminToken)).send({ key: '   ', enabled: true });
  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, 'VALIDATION');
});

test('check with missing ?key= → 400', async () => {
  const res = await request(app).get('/api/flags/check').set(auth(userToken));
  assert.equal(res.status, 400);
});

test('check unknown key → exists:false, enabled:false', async () => {
  const res = await request(app).get('/api/flags/check?key=never_created').set(auth(userToken));
  assert.equal(res.status, 200);
  assert.equal(res.body.exists, false);
  assert.equal(res.body.enabled, false);
});

test('patch without boolean enabled → 400', async () => {
  const created = await request(app).post('/api/flags').set(auth(adminToken)).send({ key: 'x', enabled: false });
  const res = await request(app).patch(`/api/flags/${created.body.id}`).set(auth(adminToken)).send({});
  assert.equal(res.status, 400);
});
