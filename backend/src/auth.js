import jwt from 'jsonwebtoken';
import { ApiError } from './errors.js';

const TOKEN_EXPIRY = '8h';

// Read the secret lazily so tests can set process.env before importing the app,
// and so the startup guard in index.js owns the "fail fast if unset" behavior.
function secret() {
  return process.env.JWT_SECRET;
}

// payload: { userId?, role, orgId? }  (super_admin tokens carry role only)
export function signToken(payload) {
  return jwt.sign(payload, secret(), { expiresIn: TOKEN_EXPIRY });
}

export function requireAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return next(new ApiError(401, 'UNAUTHENTICATED', 'Missing or malformed Authorization header'));
  }
  try {
    req.user = jwt.verify(token, secret());
    next();
  } catch {
    next(new ApiError(401, 'UNAUTHENTICATED', 'Invalid or expired token'));
  }
}

export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new ApiError(403, 'FORBIDDEN', 'Insufficient permissions for this action'));
    }
    next();
  };
}
