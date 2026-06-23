import db from './db.js';

// Record one org-scoped audit entry. `actor` is the acting user's email.
export function audit(orgId, actor, action, detail = null) {
  db.prepare('INSERT INTO audit_log (org_id, actor, action, detail) VALUES (?, ?, ?, ?)').run(
    orgId,
    actor,
    action,
    detail
  );
}
