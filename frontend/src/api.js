// Per-section session storage so a reviewer can be signed in as all three roles
// in three tabs without one clobbering another. A session is { token, role, orgId?, email? }.
const KEYS = {
  super_admin: 'sess_superadmin',
  org_admin: 'sess_admin',
  end_user: 'sess_user',
};

export function getSession(section) {
  try {
    return JSON.parse(localStorage.getItem(KEYS[section]));
  } catch {
    return null;
  }
}
export function setSession(section, session) {
  localStorage.setItem(KEYS[section], JSON.stringify(session));
}
export function clearSession(section) {
  localStorage.removeItem(KEYS[section]);
}

// Thin fetch wrapper. Pass `section` to attach that section's bearer token.
// Throws an Error (with .status) carrying the server's error message on non-2xx.
export async function api(path, { method = 'GET', body, section } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const token = section ? getSession(section)?.token : '';
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`/api${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  let data = null;
  if (res.status !== 204) {
    try {
      data = await res.json();
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    const err = new Error(data?.error?.message || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}
