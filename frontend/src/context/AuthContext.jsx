import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import apiClient, { TOKEN_STORAGE_KEY, USER_STORAGE_KEY } from '../api/client.js';

const AuthContext = createContext(null);

const DEMO_ROLE_CREDENTIALS = {
  employee: {
    email: 'employee@autosla.dev',
    password: 'Demo@AutoSLA2026',
  },
  manager: {
    email: 'manager@autosla.dev',
    password: 'Demo@AutoSLA2026',
  },
  admin: {
    email: 'emmadivashishta@gmail.com',
    password: 'Vashi@AutoSLA2026',
  },
};

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_STORAGE_KEY));
  const [user, setUser] = useState(() => {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    try {
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(Boolean(token));

  const persistSession = useCallback((nextToken, nextUser) => {
    localStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(nextUser));
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(USER_STORAGE_KEY);
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    let active = true;
    apiClient
      .get('/auth/me')
      .then((res) => {
        if (active && res.data?.user) {
          setUser(res.data.user);
          localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(res.data.user));
        }
      })
      .catch(() => {
        if (active) logout();
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token, logout]);

  const login = useCallback(
    async (email, password) => {
      const res = await apiClient.post('/auth/login', {
        email: String(email || '').trim(),
        password: String(password || ''),
      });
      persistSession(res.data.token, res.data.user);
      return res.data.user;
    },
    [persistSession]
  );

  const register = useCallback(
    async (name, email, password) => {
      const res = await apiClient.post('/auth/register', {
        name: String(name || '').trim(),
        email: String(email || '').trim(),
        password: String(password || ''),
      });
      persistSession(res.data.token, res.data.user);
      return res.data.user;
    },
    [persistSession]
  );

  const switchDemoRole = useCallback(
    async (role) => {
      const creds = DEMO_ROLE_CREDENTIALS[role];
      if (!creds) {
        throw new Error(`Unsupported demo role '${role}'.`);
      }
      return login(creds.email, creds.password);
    },
    [login]
  );

  const canApprove = user?.role === 'manager' || user?.role === 'admin';
  const isAdmin = user?.role === 'admin';

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        canApprove,
        isAdmin,
        login,
        register,
        switchDemoRole,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
