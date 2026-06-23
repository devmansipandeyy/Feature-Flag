import express from 'express';
import bcrypt from 'bcryptjs';
import db, { roleId } from '../db.js';
import { signToken } from '../auth.js';
import { ApiError } from '../errors.js';
import { validateEmail, validatePassword } from '../validate.js';

const router = express.Router();

// POST /api/auth/super-admin/login — static config credentials (.env).
router.post('/super-admin/login', (req, res) => {
  const { username, password } = req.body || {};
  const ok =
    typeof username === 'string' &&
    typeof password === 'string' &&
    username === process.env.SUPER_ADMIN_USER &&
    password === process.env.SUPER_ADMIN_PASS;
  if (!ok) throw new ApiError(401, 'UNAUTHENTICATED', 'Invalid super-admin credentials');
  res.json({ token: signToken({ role: 'super_admin' }), role: 'super_admin' });
});

// POST /api/auth/signup — org_admin or end_user joining an existing org.
router.post('/signup', (req, res) => {
  const { role, orgId } = req.body || {};
  const email = validateEmail(req.body?.email);
  validatePassword(req.body?.password);
  if (role !== 'org_admin' && role !== 'end_user') {
    throw new ApiError(400, 'VALIDATION', "role must be 'org_admin' or 'end_user'");
  }
  const org = db.prepare('SELECT id FROM organizations WHERE id = ?').get(orgId);
  if (!org) throw new ApiError(400, 'VALIDATION', 'Organization does not exist');

  const passwordHash = bcrypt.hashSync(req.body.password, 10);
  let info;
  try {
    info = db
      .prepare('INSERT INTO users (org_id, role_id, email, password_hash) VALUES (?, ?, ?, ?)')
      .run(org.id, roleId(role), email, passwordHash);
  } catch (e) {
    if (e.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      throw new ApiError(409, 'CONFLICT', 'Email already registered');
    }
    throw e;
  }
  res.status(201).json({
    token: signToken({ userId: info.lastInsertRowid, role, orgId: org.id, email }),
    role,
    orgId: org.id,
    email,
  });
});

// POST /api/auth/login — org_admin or end_user.
router.post('/login', (req, res) => {
  const email = validateEmail(req.body?.email);
  const password = req.body?.password;
  const user = db
    .prepare(
      `SELECT u.id, u.org_id AS orgId, u.email, u.password_hash, r.name AS role
       FROM users u JOIN roles r ON r.id = u.role_id
       WHERE u.email = ?`
    )
    .get(email);
  // Same response whether the email is unknown or the password is wrong (no enumeration).
  if (!user || typeof password !== 'string' || !bcrypt.compareSync(password, user.password_hash)) {
    throw new ApiError(401, 'UNAUTHENTICATED', 'Invalid email or password');
  }
  res.json({
    token: signToken({ userId: user.id, role: user.role, orgId: user.orgId, email: user.email }),
    role: user.role,
    orgId: user.orgId,
    email: user.email,
  });
});

export default router;
