import express from 'express';
import db from '../db.js';
import { requireAuth, requireRole } from '../auth.js';

const router = express.Router();

// GET /api/users — members of the caller's org (org_admin). Used by the
// per-user targeting UI. Org-scoped: only ever returns the caller's own org.
router.get('/', requireAuth, requireRole('org_admin'), (req, res) => {
  const users = db
    .prepare(
      `SELECT u.id, u.email, r.name AS role, u.created_at
       FROM users u JOIN roles r ON r.id = u.role_id
       WHERE u.org_id = ?
       ORDER BY u.email`
    )
    .all(req.user.orgId);
  res.json(users);
});

export default router;
