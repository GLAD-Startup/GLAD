import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import {
  ApiHttpError,
  AppUser,
  getApiBaseUrl,
  gladApi,
  setApiBaseUrlOverride,
} from '@/lib/api';

interface StoredSession {
  token: string;
  user: AppUser;
  apiBaseUrl?: string;
}

interface AuthContextValue {
  user: AppUser | null;
  token: string | null;
  accounts: AppUser[];
  isReady: boolean;
  isConnected: boolean;
  apiBaseUrl: string;
  error: string | null;
  signIn: (email: string) => Promise<void>;
  signOut: () => void;
  refreshAccounts: () => Promise<boolean>;
  updateApiUrl: (url: string | null) => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const STORAGE_KEY = 'glad_app_session_v1';
const SESSION_FILE_NAME = 'glad-session-v1.json';

function readStoredSession(): StoredSession | null {
  try {
    const expectedUrl = getApiBaseUrl();
    let parsed: StoredSession | null = null;
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw) return null;
        parsed = JSON.parse(raw) as StoredSession;
      }
    } else {
      const file = new File(Paths.document, SESSION_FILE_NAME);
      if (!file.exists) return null;
      const raw = file.textSync().trim();
      if (!raw) return null;
      parsed = JSON.parse(raw) as StoredSession;
    }
    if (!parsed?.token || !parsed?.user?.email || parsed.user.role !== 'founder') {
      writeStoredSession(null);
      return null;
    }
    // Discard sessions created against another server/environment (e.g. local dev vs deployed preview).
    if (!parsed.apiBaseUrl || parsed.apiBaseUrl !== expectedUrl) {
      writeStoredSession(null);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeStoredSession(data: StoredSession | null) {
  try {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.localStorage) {
        if (data) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
        else window.localStorage.removeItem(STORAGE_KEY);
      }
      return;
    }
    const file = new File(Paths.document, SESSION_FILE_NAME);
    if (data) {
      if (!file.exists) {
        file.create({ intermediates: true, overwrite: true });
      }
      file.writeSync(JSON.stringify(data));
    } else if (file.exists) {
      file.delete();
    }
  } catch {
    // Ignore filesystem errors
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [initialSession] = useState<StoredSession | null>(() => readStoredSession());
  const [user, setUser] = useState<AppUser | null>(() => initialSession?.user ?? null);
  const [token, setToken] = useState<string | null>(() => initialSession?.token ?? null);
  const [accounts, setAccounts] = useState<AppUser[]>([]);
  const [isReady, setIsReady] = useState(() => initialSession === null);
  const [isConnected, setIsConnected] = useState(false);
  const [apiBaseUrl, setApiBaseUrl] = useState(() => getApiBaseUrl());
  const [error, setError] = useState<string | null>(null);

  const refreshAccounts = useCallback(async (): Promise<boolean> => {
    const currentUrl = getApiBaseUrl();
    try {
      const res = await gladApi.getAccounts();
      setApiBaseUrl(currentUrl);
      setAccounts(res.accounts.filter((a) => a.role === 'founder'));
      setIsConnected(true);
      setError(null);
      return true;
    } catch (err) {
      setApiBaseUrl(currentUrl);
      setIsConnected(false);
      setError(err instanceof Error ? err.message : 'Unable to reach GLAD API');
      return false;
    }
  }, []);

  const updateApiUrl = useCallback(
    async (url: string | null): Promise<boolean> => {
      setApiBaseUrlOverride(url);
      return refreshAccounts();
    },
    [refreshAccounts]
  );

  useEffect(() => {
    let active = true;
    const currentUrl = getApiBaseUrl();

    gladApi
      .getAccounts()
      .then(async (res) => {
        if (!active) return;
        setApiBaseUrl(currentUrl);
        setAccounts(res.accounts.filter((a) => a.role === 'founder'));
        setIsConnected(true);
        setError(null);

        // If a stored session exists, ensure the token is still valid or silently renew it
        if (initialSession) {
          try {
            await gladApi.me(initialSession.token);
          } catch (meErr) {
            if (meErr instanceof ApiHttpError && (meErr.status === 401 || meErr.status === 403)) {
              try {
                const renewed = await gladApi.login(initialSession.user.email);
                if (!active) return;
                setUser(renewed.user);
                setToken(renewed.token);
                writeStoredSession({
                  token: renewed.token,
                  user: renewed.user,
                  apiBaseUrl: currentUrl,
                });
              } catch {
                if (!active) return;
                setUser(null);
                setToken(null);
                writeStoredSession(null);
              }
            }
          }
        }
      })
      .catch((err) => {
        if (!active) return;
        setApiBaseUrl(currentUrl);
        setIsConnected(false);
        setError(err instanceof Error ? err.message : 'Unable to reach GLAD API');
      })
      .finally(() => {
        if (active) setIsReady(true);
      });

    return () => {
      active = false;
    };
  }, [initialSession]);

  const signIn = useCallback(async (email: string) => {
    const res = await gladApi.login(email);
    if (res.user.role !== 'founder') {
      throw new Error('Founder access only. Client login is disabled.');
    }
    const activeUrl = getApiBaseUrl();
    setApiBaseUrl(activeUrl);
    setUser(res.user);
    setToken(res.token);
    setIsConnected(true);
    setError(null);
    writeStoredSession({ token: res.token, user: res.user, apiBaseUrl: activeUrl });
  }, []);

  const signOut = useCallback(() => {
    setUser(null);
    setToken(null);
    writeStoredSession(null);
  }, []);

  const lastResumeCheckRef = useRef(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') return;
      const now = Date.now();
      if (now - lastResumeCheckRef.current < 4000) return;
      lastResumeCheckRef.current = now;

      if (!token || !user) {
        void refreshAccounts();
        return;
      }

      const activeUrl = getApiBaseUrl();
      gladApi
        .me(token)
        .then(() => {
          setApiBaseUrl(activeUrl);
          setIsConnected(true);
          setError(null);
        })
        .catch(async (err) => {
          if (err instanceof ApiHttpError && (err.status === 401 || err.status === 403)) {
            try {
              const renewed = await gladApi.login(user.email);
              setUser(renewed.user);
              setToken(renewed.token);
              setIsConnected(true);
              setError(null);
              writeStoredSession({
                token: renewed.token,
                user: renewed.user,
                apiBaseUrl: activeUrl,
              });
            } catch {
              setUser(null);
              setToken(null);
              writeStoredSession(null);
            }
          }
        });
    });
    return () => sub.remove();
  }, [token, user, refreshAccounts]);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        accounts,
        isReady,
        isConnected,
        apiBaseUrl,
        error,
        signIn,
        signOut,
        refreshAccounts,
        updateApiUrl,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}

export function useOptionalAuth(): AuthContextValue | null {
  return useContext(AuthContext);
}
