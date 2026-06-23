// Uniform error contract. Every error response is:
//   { "error": { "code": "<MACHINE_CODE>", "message": "<human readable>" } }

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

// 404 fallthrough for unmatched routes.
export function notFound(req, res) {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Resource not found' } });
}

// Central error-handling middleware. Express forwards both thrown (synchronous)
// errors and next(err) here. better-sqlite3 is synchronous, so unique-constraint
// violations propagate automatically and are mapped to 409 rather than a 500.
export function errorHandler(err, req, res, _next) {
  if (err instanceof ApiError) {
    return res.status(err.status).json({ error: { code: err.code, message: err.message } });
  }
  // Malformed / oversized JSON bodies (thrown by express.json()).
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { code: 'VALIDATION', message: 'Invalid JSON body' } });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request body too large' } });
  }
  if (err && err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
    return res.status(409).json({ error: { code: 'CONFLICT', message: 'Resource already exists' } });
  }
  // Unexpected: log server-side, return a generic message (no stack traces leaked).
  if (process.env.NODE_ENV !== 'test') console.error('Unexpected error:', err);
  res.status(500).json({ error: { code: 'INTERNAL', message: 'Internal server error' } });
}
