import { useState, useCallback } from 'react';
import { getSession, setSession, clearSession } from '@/api';

// Section-scoped auth state. `section` is one of: super_admin | org_admin | end_user.
export function useAuth(section) {
  const [session, setS] = useState(() => getSession(section));

  const login = useCallback(
    (sess) => {
      setSession(section, sess);
      setS(sess);
    },
    [section]
  );

  const logout = useCallback(() => {
    clearSession(section);
    setS(null);
  }, [section]);

  return { session, isAuthed: !!session?.token, login, logout };
}
