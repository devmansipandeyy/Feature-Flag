import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { app, request, resetData, superAdminToken, createOrg, signupUser } from './helpers.js';

beforeEach(resetData);

test('super-admin login succeeds with config creds', async () => {
  const res = await request(app)
    .post('/api/auth/super-admin/login')
    .send({ username: 'root', password: 'rootpass' });
  assert.equal(res.status, 200);
  assert.ok(res.body.token);
  assert.equal(res.body.role, 'super_admin');
});

test('super-admin login fails with wrong creds → 401', async () => {
  const res = await request(app)
    .post('/api/auth/super-admin/login')
    .send({ username: 'root', password: 'nope' });
  assert.equal(res.status, 401);
  assert.equal(res.body.error.code, 'UNAUTHENTICATED');
});

test('signup then login round-trips', async () => {
  const sa = await superAdminToken();
  const org = await createOrg(sa, 'Acme');

  const signup = await signupUser('admin@acme.test', 'secret1', 'org_admin', org.id);
  assert.equal(signup.status, 201);
  assert.ok(signup.body.token);
  assert.equal(signup.body.orgId, org.id);

  const login = await request(app)
    .post('/api/auth/login')
    .send({ email: 'admin@acme.test', password: 'secret1' });
  assert.equal(login.status, 200);
  assert.equal(login.body.role, 'org_admin');
  assert.equal(login.body.orgId, org.id);
});

test('duplicate signup email → 409', async () => {
  const sa = await superAdminToken();
  const org = await createOrg(sa, 'Acme');
  await signupUser('dup@acme.test', 'secret1', 'org_admin', org.id);
  const again = await signupUser('dup@acme.test', 'secret1', 'end_user', org.id);
  assert.equal(again.status, 409);
  assert.equal(again.body.error.code, 'CONFLICT');
});

test('signup with non-existent org → 400', async () => {
  const res = await signupUser('x@acme.test', 'secret1', 'org_admin', 9999);
  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, 'VALIDATION');
});

test('signup with invalid email → 400', async () => {
  const sa = await superAdminToken();
  const org = await createOrg(sa, 'Acme');
  const res = await signupUser('not-an-email', 'secret1', 'org_admin', org.id);
  assert.equal(res.status, 400);
});

test('signup with short password → 400', async () => {
  const sa = await superAdminToken();
  const org = await createOrg(sa, 'Acme');
  const res = await signupUser('y@acme.test', '123', 'org_admin', org.id);
  assert.equal(res.status, 400);
});

test('login with wrong password → 401', async () => {
  const sa = await superAdminToken();
  const org = await createOrg(sa, 'Acme');
  await signupUser('admin@acme.test', 'secret1', 'org_admin', org.id);
  const res = await request(app)
    .post('/api/auth/login')
    .send({ email: 'admin@acme.test', password: 'wrongpass' });
  assert.equal(res.status, 401);
});

test('protected route with no Authorization header → 401', async () => {
  const res = await request(app).get('/api/flags');
  assert.equal(res.status, 401);
  assert.equal(res.body.error.code, 'UNAUTHENTICATED');
});

test('protected route with invalid token → 401', async () => {
  const res = await request(app).get('/api/flags').set('Authorization', 'Bearer not.a.jwt');
  assert.equal(res.status, 401);
});
