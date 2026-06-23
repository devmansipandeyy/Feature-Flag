// Demo accounts created by the backend seed (backend/src/seed.js). Used by the
// one-click login panel so reviewers never have to type credentials.
export const DEMO_PASSWORD = 'password123';

export const DEMO_SUPER_ADMIN = { username: 'superadmin', password: 'superadmin123' };

export const DEMO_ADMINS = [
  { email: 'admin@acme.test', note: 'Acme Corp' },
  { email: 'admin@globex.test', note: 'Globex' },
];

export const DEMO_USERS = [
  { email: 'alice@acme.test', note: 'Acme · dark-mode on just for her' },
  { email: 'bob@acme.test', note: 'Acme · priority-support off just for him' },
  { email: 'carol@globex.test', note: 'Globex' },
];
