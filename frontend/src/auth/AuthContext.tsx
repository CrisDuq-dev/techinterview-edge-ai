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
import {
  anotherTabIsAlive,
  clearTabAuth,
  hasTabAuth,
  listenForTabPings,
  markTabAuth,
} from "../lib/tabSession";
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
  // Esta pestaña contesta a otras pestañas nuevas que preguntan si hay una sesión viva.
  useEffect(() => listenForTabPings(), []);

  // Al abrir la página: ¿ya había una sesión iniciada (cookie)?
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { user: found } = await api.me();
        let current = found;
        // Hay cookie pero esta pestaña nunca inició sesión (se cerró la pestaña sin salir).
        // Si otra pestaña sigue abierta con la sesión, se continúa; si no, se cierra la sesión
        // y se pide usuario y contraseña otra vez.
        if (current && !hasTabAuth()) {
          if (await anotherTabIsAlive()) {
            markTabAuth();
          } else {
            try {
              await api.logout();
            } catch {
              /* aunque falle la red, se cierra en este navegador */
            }
            rotateOwnerId();
            forgetActiveSession();
            current = null;
          }
        }
        if (!cancelled) setUser(current);
      } catch {
        /* sin conexión: se muestra como invitado */
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // No se usa pagehide/unload: el navegador lo dispara también al refrescar (F5) y no se puede
  // distinguir de cerrar la pestaña. Por eso se usa la marca de sessionStorage (ver lib/tabSession.ts).

  const login = useCallback(async (username: string, password: string) => {
    const { user } = await api.login(username, password);
    markTabAuth();
    setUser(user);
    return user;
  }, []);

  const register = useCallback(async (payload: RegisterPayload) => {
    const result = await api.register(payload);
    markTabAuth();
    setUser(result.user);
    return result;
  }, []);

  const recover = useCallback(async (payload: RecoverPayload) => {
    const result = await api.recover(payload);
    markTabAuth();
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
    clearTabAuth();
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
