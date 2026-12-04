import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { api, type AuthWithCode, type RegisterPayload, type RecoverPayload } from "../lib/api";
import { forgetActiveSession } from "../lib/activeSession";
import { rotateOwnerId } from "../lib/owner";
import type { AuthUser } from "../types/api";

interface AuthContextValue {
  /** Cuenta con sesión iniciada, o null. */
  user: AuthUser | null;
  /** true mientras se pregunta al servidor si ya hay una sesión (al abrir la página). */
  loading: boolean;
  login: (username: string, password: string) => Promise<AuthUser>;
  register: (payload: RegisterPayload) => Promise<AuthWithCode>;
  recover: (payload: RecoverPayload) => Promise<AuthWithCode>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  // Al abrir la página: ¿ya había una sesión iniciada (cookie)?
  useEffect(() => {
    let cancelled = false;
    api
      .me()
      .then(({ user }) => {
        if (!cancelled) setUser(user);
      })
      .catch(() => {
        /* sin conexión: se muestra como invitado */
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // No logout en pagehide/unload: el navegador lo dispara también al refrescar (F5)
  // y no se puede distinguir de forma fiable de cerrar la pestaña.
  // La sesión se cierra solo con "Cerrar sesión" o por timeout de inactividad.

  const login = useCallback(async (username: string, password: string) => {
    const { user } = await api.login(username, password);
    setUser(user);
    return user;
  }, []);

  const register = useCallback(async (payload: RegisterPayload) => {
    const result = await api.register(payload);
    setUser(result.user);
    return result;
  }, []);

  const recover = useCallback(async (payload: RecoverPayload) => {
    const result = await api.recover(payload);
    setUser(result.user);
    return result;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      /* aunque falle la red, se cierra en este navegador */
    }
    // Identificador nuevo: quien use este equipo después no ve lo de la cuenta anterior.
    rotateOwnerId();
    forgetActiveSession();
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, register, recover, logout }),
    [user, loading, login, register, recover, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
