import express from 'express';
import db from '../db.js';
import { requireAuth, requireRole } from '../auth.js';
import { ApiError } from '../errors.js';
import { requireString } from '../validate.js';
import { audit } from '../audit.js';

const router = express.Router();

// Org is ALWAYS derived from req.user.orgId (the JWT), never the request body,
// and every query is scoped `WHERE org_id = ?`. Cross-org access returns 404.
//
// Flag evaluation for a given user:
//   1. a flag_user_overrides row for (flag, user)  → use that
//   2. otherwise                                    → the flag's org-wide default
// Evaluation is done in SQL with a LEFT JOIN (no per-flag N+1). `ov` is the
// override's enabled value, or null when the user has no override for the flag.
function resolve(defaultEnabled, ov) {
  if (ov !== null && ov !== undefined) return { enabled: !!ov, source: 'override' };
  return { enabled: !!defaultEnabled, source: 'default' };
}

// Load a flag the caller's org owns, or throw 404 (no existence leak).
function ownFlag(orgId, id) {
  const flag = db.prepare('SELECT id, key, enabled FROM feature_flags WHERE id = ? AND org_id = ?').get(id, orgId);
  if (!flag) throw new ApiError(404, 'NOT_FOUND', 'Feature flag not found');
  return flag;
}

// ── Org Admin: flag CRUD ──────────────────────────────────────────────────

// GET /api/flags — list with per-flag override counts (single grouped query).
router.get('/', requireAuth, requireRole('org_admin'), (req, res) => {
  const flags = db
    .prepare(
      `SELECT f.id, f.key, f.enabled, f.created_at, f.updated_at, COUNT(o.id) AS overrideCount
       FROM feature_flags f
       LEFT JOIN flag_user_overrides o ON o.flag_id = f.id
       WHERE f.org_id = ?
       GROUP BY f.id
       ORDER BY f.key`
    )
    .all(req.user.orgId);
  res.json(flags.map((f) => ({ ...f, enabled: !!f.enabled })));
});

// POST /api/flags — create a flag in the caller's org.
router.post('/', requireAuth, requireRole('org_admin'), (req, res) => {
  const key = requireString(req.body?.key, 'key', { max: 120 });
  const enabled = req.body?.enabled ? 1 : 0;
  let info;
  try {
    info = db
      .prepare('INSERT INTO feature_flags (org_id, key, enabled) VALUES (?, ?, ?)')
      .run(req.user.orgId, key, enabled);
  } catch (e) {
    if (e.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      throw new ApiError(409, 'CONFLICT', 'Feature flag already exists for this organization');
    }
    throw e;
  }
  audit(req.user.orgId, req.user.email, 'flag.create', `${key} (${enabled ? 'enabled' : 'disabled'})`);
  res.status(201).json({ id: info.lastInsertRowid, key, enabled: !!enabled, overrideCount: 0 });
});

// PATCH /api/flags/:id — set the org-wide default.
router.patch('/:id', requireAuth, requireRole('org_admin'), (req, res) => {
  const { enabled } = req.body || {};
  if (typeof enabled !== 'boolean') throw new ApiError(400, 'VALIDATION', 'enabled (boolean) is required');
  const flag = ownFlag(req.user.orgId, req.params.id);
  db.prepare("UPDATE feature_flags SET enabled = ?, updated_at = datetime('now') WHERE id = ?").run(
    enabled ? 1 : 0,
    flag.id
  );
  audit(req.user.orgId, req.user.email, 'flag.toggle', `${flag.key} → ${enabled ? 'enabled' : 'disabled'}`);
  res.json({ id: flag.id, enabled });
});

// DELETE /api/flags/:id — delete (overrides cascade).
router.delete('/:id', requireAuth, requireRole('org_admin'), (req, res) => {
  const flag = ownFlag(req.user.orgId, req.params.id);
  db.prepare('DELETE FROM feature_flags WHERE id = ?').run(flag.id);
  audit(req.user.orgId, req.user.email, 'flag.delete', flag.key);
  res.status(204).end();
});

// ── Org Admin: per-user targeting ─────────────────────────────────────────

// GET /api/flags/:id/overrides — users with an explicit setting for this flag.
router.get('/:id/overrides', requireAuth, requireRole('org_admin'), (req, res) => {
  const flag = ownFlag(req.user.orgId, req.params.id);
  const rows = db
    .prepare(
      `SELECT o.user_id AS userId, u.email, o.enabled
       FROM flag_user_overrides o JOIN users u ON u.id = o.user_id
       WHERE o.flag_id = ? ORDER BY u.email`
    )
    .all(flag.id);
  res.json(rows.map((r) => ({ ...r, enabled: !!r.enabled })));
});

// PUT /api/flags/:id/overrides/:userId — set a per-user override.
router.put('/:id/overrides/:userId', requireAuth, requireRole('org_admin'), (req, res) => {
  const { enabled } = req.body || {};
  if (typeof enabled !== 'boolean') throw new ApiError(400, 'VALIDATION', 'enabled (boolean) is required');
  const flag = ownFlag(req.user.orgId, req.params.id);
  const target = db
    .prepare('SELECT id, email FROM users WHERE id = ? AND org_id = ?')
    .get(req.params.userId, req.user.orgId);
  if (!target) throw new ApiError(404, 'NOT_FOUND', 'User not found in your organization');

  db.prepare(
    `INSERT INTO flag_user_overrides (flag_id, user_id, enabled) VALUES (?, ?, ?)
     ON CONFLICT(flag_id, user_id) DO UPDATE SET enabled = excluded.enabled, updated_at = datetime('now')`
  ).run(flag.id, target.id, enabled ? 1 : 0);
  audit(
    req.user.orgId,
    req.user.email,
    'override.set',
    `${flag.key} for ${target.email} → ${enabled ? 'enabled' : 'disabled'}`
  );
  res.json({ flagId: flag.id, userId: target.id, email: target.email, enabled });
});

// DELETE /api/flags/:id/overrides/:userId — revert a user to the flag default.
router.delete('/:id/overrides/:userId', requireAuth, requireRole('org_admin'), (req, res) => {
  const flag = ownFlag(req.user.orgId, req.params.id);
  const result = db
    .prepare('DELETE FROM flag_user_overrides WHERE flag_id = ? AND user_id = ?')
    .run(flag.id, req.params.userId);
  if (result.changes === 0) throw new ApiError(404, 'NOT_FOUND', 'Override not found');
  audit(req.user.orgId, req.user.email, 'override.clear', `${flag.key} for user ${req.params.userId}`);
  res.status(204).end();
});

// ── End User: evaluation ──────────────────────────────────────────────────

// GET /api/flags/check?key=... — effective state of one flag for the caller.
router.get('/check', requireAuth, requireRole('end_user'), (req, res) => {
  const key = requireString(req.query?.key, 'key', { max: 120 });
  const row = db
    .prepare(
      `SELECT f.enabled, o.enabled AS ov
       FROM feature_flags f
       LEFT JOIN flag_user_overrides o ON o.flag_id = f.id AND o.user_id = ?
       WHERE f.org_id = ? AND f.key = ?`
    )
    .get(req.user.userId, req.user.orgId, key);
  if (!row) return res.json({ key, enabled: false, exists: false, source: 'default' });
  const { enabled, source } = resolve(row.enabled, row.ov);
  res.json({ key, enabled, exists: true, source });
});

// GET /api/flags/me — every flag in the caller's org with its effective state.
router.get('/me', requireAuth, requireRole('end_user'), (req, res) => {
  const rows = db
    .prepare(
      `SELECT f.key, f.enabled, o.enabled AS ov
       FROM feature_flags f
       LEFT JOIN flag_user_overrides o ON o.flag_id = f.id AND o.user_id = ?
       WHERE f.org_id = ?
       ORDER BY f.key`
    )
    .all(req.user.userId, req.user.orgId);
  res.json(rows.map((r) => ({ key: r.key, ...resolve(r.enabled, r.ov) })));
});

export default router;
