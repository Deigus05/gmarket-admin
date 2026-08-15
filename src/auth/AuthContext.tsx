import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  API_BASE_URL,
  adminFetch,
  getAdminToken,
  onAdminUnauthorized,
  readApiBody,
  setAdminToken,
} from '../lib/adminApi';

export type AdminUser = {
  id?: string;
  email: string;
  name?: string;
  nome?: string;
  role?: string;
};

type AuthContextValue = {
  user: AdminUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function extractUser(value: unknown): AdminUser {
  const payload = value as { user?: AdminUser; admin?: AdminUser };
  return payload.user || payload.admin || value as AdminUser;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(true);

  const loadSession = useCallback(async () => {
    if (!getAdminToken()) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const response = await adminFetch(`${API_BASE_URL}/api/admin/auth/me`);
      const data = await readApiBody<unknown>(response);
      setUser(extractUser(data));
    } catch {
      setAdminToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSession();
    return onAdminUnauthorized(() => setUser(null));
  }, [loadSession]);

  const login = useCallback(async (email: string, password: string) => {
    const response = await adminFetch(`${API_BASE_URL}/api/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await readApiBody<unknown>(response);
    const payload = data as { token?: string; access_token?: string };
    const token = payload.token || payload.access_token;
    if (!token) throw new Error('O servidor não devolveu um token de acesso.');
    setAdminToken(token);

    const meResponse = await adminFetch(`${API_BASE_URL}/api/admin/auth/me`);
    const me = await readApiBody<unknown>(meResponse);
    setUser(extractUser(me));
  }, []);

  const logout = useCallback(async () => {
    try {
      await adminFetch(`${API_BASE_URL}/api/admin/auth/logout`, { method: 'POST' });
    } finally {
      setAdminToken(null);
      setUser(null);
    }
  }, []);

  const value = useMemo(() => ({ user, loading, login, logout }), [user, loading, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAdminAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAdminAuth deve ser usado dentro de AuthProvider.');
  return value;
}
