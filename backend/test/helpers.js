import request from 'supertest';

// Must be set BEFORE the app/db modules are imported. Static imports are hoisted,
// so we set env here and pull in src/ via dynamic import (evaluated in order).
process.env.DB_PATH = ':memory:';
process.env.JWT_SECRET = 'test-secret';
process.env.SUPER_ADMIN_USER = 'root';
process.env.SUPER_ADMIN_PASS = 'rootpass';
process.env.NODE_ENV = 'test';
process.env.CORS_ORIGIN = '*';

const { createApp } = await import('../src/index.js');
const db = (await import('../src/db.js')).default;

export const app = createApp();
export { db, request };

export function resetData() {
  // Delete child tables before parents to satisfy foreign keys.
  db.exec(
    `DELETE FROM flag_user_overrides;
     DELETE FROM audit_log;
     DELETE FROM feature_flags;
     DELETE FROM users;
     DELETE FROM organizations;`
  );
}

export async function superAdminToken() {
  const res = await request(app)
    .post('/api/auth/super-admin/login')
    .send({ username: 'root', password: 'rootpass' });
  return res.body.token;
}

export async function createOrg(token, name) {
  const res = await request(app)
    .post('/api/organizations')
    .set('Authorization', `Bearer ${token}`)
    .send({ name });
  return res.body; // { id, name }
}

// Returns the auth body { token, role, orgId } for a freshly signed-up user.
export async function signupUser(email, password, role, orgId) {
  const res = await request(app)
    .post('/api/auth/signup')
    .send({ email, password, role, orgId });
  return res;
}
