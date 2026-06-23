import express from 'express';
import db from '../db.js';
import { requireAuth, requireRole } from '../auth.js';

const router = express.Router();

// GET /api/audit — recent activity for the caller's org (org_admin), newest first.
router.get('/', requireAuth, requireRole('org_admin'), (req, res) => {
  const entries = db
    .prepare(
      'SELECT id, actor, action, detail, created_at FROM audit_log WHERE org_id = ? ORDER BY id DESC LIMIT 50'
    )
    .all(req.user.orgId);
  res.json(entries);
});

export default router;
