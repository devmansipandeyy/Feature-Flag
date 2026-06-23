import { ApiError } from './errors.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Trim + require non-empty, with an optional max length to keep inputs bounded.
export function requireString(value, field, { max = 200 } = {}) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ApiError(400, 'VALIDATION', `${field} is required`);
  }
  const trimmed = value.trim();
  if (trimmed.length > max) {
    throw new ApiError(400, 'VALIDATION', `${field} must be at most ${max} characters`);
  }
  return trimmed;
}

export function validateEmail(value) {
  const email = requireString(value, 'email', { max: 254 });
  if (!EMAIL_RE.test(email)) throw new ApiError(400, 'VALIDATION', 'Invalid email format');
  return email.toLowerCase();
}

export function validatePassword(value) {
  if (typeof value !== 'string' || value.length < 6) {
    throw new ApiError(400, 'VALIDATION', 'Password must be at least 6 characters');
  }
  if (value.length > 200) {
    throw new ApiError(400, 'VALIDATION', 'Password must be at most 200 characters');
  }
  return value;
}
