import express from 'express';
import db from '../db.js';
import { requireAuth, requireRole } from '../auth.js';
import { ApiError } from '../errors.js';
import { requireString } from '../validate.js';

const router = express.Router();

// GET /api/organizations — intentionally PUBLIC so the signup screens can show
// an org dropdown. Trade-off: this lets anyone enumerate tenant names. Accepted
// for the demo; the production fix (auth'd/scoped list or per-org join codes) is
// documented in the README threat model.
router.get('/', (_req, res) => {
  const orgs = db.prepare('SELECT id, name, created_at FROM organizations ORDER BY name').all();
  res.json(orgs);
});

// POST /api/organizations — super_admin only.
router.post('/', requireAuth, requireRole('super_admin'), (req, res) => {
  const name = requireString(req.body?.name, 'name', { max: 120 });
  let info;
  try {
    info = db.prepare('INSERT INTO organizations (name) VALUES (?)').run(name);
  } catch (e) {
    if (e.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      throw new ApiError(409, 'CONFLICT', 'Organization name already exists');
    }
    throw e;
  }
  res.status(201).json({ id: info.lastInsertRowid, name });
});

export default router;
