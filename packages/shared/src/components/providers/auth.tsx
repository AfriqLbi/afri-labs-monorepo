/**
 * Auth Providers — backend-v2 bearer-token auth.
 *
 * backend-v2 issues `{ accessToken, refreshToken }` from POST /auth/login and
 * authenticates every protected route with `Authorization: Bearer <jwt>`.
 * The admin panel and storefront keep separate token namespaces in
 * localStorage (labi_admin_at / labi_at) so both sessions can coexist in one
 * browser. The user profile is cached so the shell renders instantly on
 * refresh while GET /auth/me verifies the token in the background.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  forwardRef,
  useImperativeHandle,
  type ReactNode,
} from "react";
import {
  auth as apiAuth,
  adminAuth as apiAdminAuth,
  onCustomerSessionExpired,
  onAdminSessionExpired,
  cart as apiCart,
  isStaffUser,
  userName,
  userRole,
  clearTokens,
  getAccessToken,
  type AuthUser,
} from "../../lib/api.ts";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

const USER_KEY = "labi_user";
const ADMIN_USER_KEY = "labi_admin_user";

function readUser(key: string): AuthUser | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthUser;
    if (!getAccessToken(key === ADMIN_USER_KEY ? "admin" : "customer"))
      return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeUser(key: string, user: AuthUser): void {
  try {
    localStorage.setItem(key, JSON.stringify(user));
  } catch {
    /* quota */
  }
}

function clearUser(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

type AuthContextValue = {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string, totpCode?: string) => Promise<void>;
  register: (
    firstName: string,
    lastName: string,
    email: string,
    password: string,
  ) => Promise<void>;
  logout: () => Promise<void>;
  signinRedirect: () => void;
  signout: () => Promise<void>;
  profile: { name: string; email: string; avatar: string | null } | null;
};

type AdminAuthContextValue = {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string, totpCode?: string) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);
const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

const NavigateCapture = forwardRef<ReturnType<typeof useNavigate> | null>(
  (_props, ref) => {
    const navigate = useNavigate();
    useImperativeHandle(ref, () => navigate, [navigate]);
    return null;
  },
);
NavigateCapture.displayName = "NavigateCapture";

// ── Customer AuthProvider ──────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => readUser(USER_KEY));
  const [isLoading, setLoad] = useState(true);
  const navigateRef = useRef<ReturnType<typeof useNavigate> | null>(null);

  useEffect(() => {
    const cached = readUser(USER_KEY);
    if (!cached) {
      setLoad(false);
      return;
    }
    apiAuth
      .me("customer")
      .then((u) => {
        setUser(u);
        writeUser(USER_KEY, u);
      })
      .catch(() => {
        clearUser(USER_KEY);
        setUser(null);
      })
      .finally(() => setLoad(false));
  }, []);

  useEffect(() => {
    onCustomerSessionExpired(() => {
      clearUser(USER_KEY);
      setUser(null);
      toast.error("Your session has expired. Please sign in again.");
      try {
        navigateRef.current?.("/auth/signin");
      } catch {
        window.location.href = "/auth/signin";
      }
    });
  }, []);

  const login = useCallback(
    async (email: string, password: string, totpCode?: string) => {
      const { user: u } = await apiAuth.login({ email, password, totpCode });
      setUser(u);
      writeUser(USER_KEY, u);
      // Pull any guest cart built before signing in into the account cart.
      try {
        const storeId = localStorage.getItem("labi_store_id");
        if (storeId) await apiCart.merge(storeId);
      } catch {
        /* guest cart absent — fine */
      }
    },
    [],
  );

  const register = useCallback(
    async (
      firstName: string,
      lastName: string,
      email: string,
      password: string,
    ) => {
      const { user: u } = await apiAuth.register({
        email,
        firstName,
        lastName,
        password,
      });
      setUser(u);
      writeUser(USER_KEY, u);
    },
    [],
  );

  const logout = useCallback(async () => {
    await apiAuth.logout("customer");
    clearUser(USER_KEY);
    setUser(null);
    toast.success("Signed out");
  }, []);

  const signinRedirect = useCallback(() => {
    try {
      navigateRef.current?.("/auth/signin");
    } catch {
      window.location.href = "/auth/signin";
    }
  }, []);

  const profile = user
    ? { name: userName(user), email: user.email, avatar: null }
    : null;

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: user !== null,
      isLoading,
      login,
      register,
      logout,
      signinRedirect,
      signout: logout,
      profile,
    }),
    [user, isLoading, login, register, logout, signinRedirect, profile],
  );

  return (
    <AuthContext.Provider value={value}>
      <NavigateCapture ref={navigateRef} />
      {children}
    </AuthContext.Provider>
  );
}

// ── Admin AdminAuthProvider ────────────────────────────────────────────────────

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() =>
    readUser(ADMIN_USER_KEY),
  );
  const [isLoading, setLoad] = useState(true);
  const navigateRef = useRef<ReturnType<typeof useNavigate> | null>(null);

  useEffect(() => {
    const cached = readUser(ADMIN_USER_KEY);
    if (!cached) {
      setLoad(false);
      return;
    }
    apiAdminAuth
      .me()
      .then((u) => {
        setUser(u);
        writeUser(ADMIN_USER_KEY, u);
      })
      .catch(() => {
        clearUser(ADMIN_USER_KEY);
        setUser(null);
      })
      .finally(() => setLoad(false));
  }, []);

  useEffect(() => {
    onAdminSessionExpired(() => {
      clearUser(ADMIN_USER_KEY);
      setUser(null);
      toast.error("Admin session expired. Please sign in again.");
      try {
        navigateRef.current?.("/login");
      } catch {
        window.location.href = "/login";
      }
    });
  }, []);

  const login = useCallback(
    async (email: string, password: string, totpCode?: string) => {
      const { user: u } = await apiAdminAuth.login({
        email,
        password,
        totpCode,
      });
      if (!isStaffUser(u)) {
        clearTokens("admin");
        throw new Error("This account has no staff roles.");
      }
      setUser(u);
      writeUser(ADMIN_USER_KEY, u);
    },
    [],
  );

  const logout = useCallback(async () => {
    await apiAdminAuth.logout();
    clearUser(ADMIN_USER_KEY);
    setUser(null);
    toast.success("Admin signed out");
  }, []);

  const value = useMemo<AdminAuthContextValue>(
    () => ({
      user,
      isAuthenticated: user !== null && isStaffUser(user),
      isLoading,
      login,
      logout,
    }),
    [user, isLoading, login, logout],
  );

  return (
    <AdminAuthContext.Provider value={value}>
      <NavigateCapture ref={navigateRef} />
      {children}
    </AdminAuthContext.Provider>
  );
}

// ── Hooks ──────────────────────────────────────────────────────────────────────

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

export function useAuthUser(): AuthUser | null {
  return useAuth().user;
}

export function useIsAuthenticated(): boolean {
  return useAuth().isAuthenticated;
}

export function useAdminAuth(): AdminAuthContextValue {
  const ctx = useContext(AdminAuthContext);
  if (!ctx)
    throw new Error("useAdminAuth must be used inside AdminAuthProvider");
  return ctx;
}

export function useAdminRole(): string {
  const { user } = useAdminAuth();
  return userRole(user);
}

// ── Convex-compat render helpers ──────────────────────────────────────────────

export function Authenticated({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading || !isAuthenticated) return null;
  return <>{children}</>;
}

export function Unauthenticated({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading || isAuthenticated) return null;
  return <>{children}</>;
}

export function AuthLoading({ children }: { children: ReactNode }) {
  const { isLoading } = useAuth();
  if (!isLoading) return null;
  return <>{children}</>;
}
