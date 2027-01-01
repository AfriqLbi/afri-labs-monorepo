/**
 * Auth Providers — backend-v2 bearer-token auth.
 *
 * backend-v2 issues { accessToken, refreshToken } from POST /auth/login and
 * authenticates every protected route with an Authorization: Bearer header.
 * Customer and staff sessions live in separate first-party cookie namespaces
 * (labi_at / labi_admin_at — see lib/cookies.ts) so both can coexist in one
 * browser. Profile and role caches stay in localStorage (no consent banner is
 * shown for this internal data).
 *
 * The public surface matches the original provider exactly — user carries
 * { id, name, email, phone, role } — so no storefront or admin page changes.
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
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  auth as apiAuth,
  adminAuth as apiAdminAuth,
  cart as apiCart,
  isStaffUser,
  onCustomerSessionExpired,
  onAdminSessionExpired,
  clearTokens,
  getAccessToken,
  saveGuestJwt,
  setCompanyId,
  decodeJwtPayload,
  refreshIfExpiringSoon,
  userName as v2UserName,
  userRole as v2UserRole,
  type AuthUser as V2AuthUser,
} from "../../lib/api-v2.ts";
import { COOKIE_NAMES, readCookie } from "../../lib/cookies.ts";
import { queryClient } from "./query-client.tsx";

/** Store preference read order: functional cookie first, legacy localStorage second. */
function readStoredStoreId(): string | null {
  const fromCookie = readCookie(COOKIE_NAMES.storeId);
  if (fromCookie) return fromCookie;
  try {
    return localStorage.getItem(COOKIE_NAMES.storeId);
  } catch {
    return null;
  }
}

// ── localStorage profile cache ───────────────────────────────────────────────

const USER_KEY = "labi_user";
const ADMIN_USER_KEY = "labi_admin_user";

/** Legacy user shape consumed by every original page. */
export type AuthUser = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: string;
};

function toLegacyUser(user: V2AuthUser | null): AuthUser | null {
  if (!user) return null;
  const id = String(user._id ?? user.id ?? "");
  return {
    id,
    name: v2UserName(user),
    email: user.email,
    phone: null,
    role: v2UserRole(user),
  };
}

function readUser(key: string, ns: "customer" | "admin"): AuthUser | null {
  try {
    if (!getAccessToken(ns)) return null;
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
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

// ── Context types (unchanged) ─────────────────────────────────────────────────

type AuthContextValue = {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string, totpCode?: string) => Promise<void>;
  register: (name: string, email: string, password: string, phone?: string) => Promise<void>;
  logout: () => Promise<void>;
  signinRedirect: () => void;
  signout: () => Promise<void>;
  profile: { name: string; email: string; avatar: string | null } | null;
};

type AdminAuthContextValue = {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  /** Primary role string for display (e.g. "super_admin", "store_manager"). */
  primaryRole: string;
  /** All role strings the admin user holds. */
  roles: string[];
  login: (email: string, password: string, totpCode?: string) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);
const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

const NavigateCapture = forwardRef<ReturnType<typeof useNavigate> | null>((_props, ref) => {
  const navigate = useNavigate();
  useImperativeHandle(ref, () => navigate, [navigate]);
  return null;
});
NavigateCapture.displayName = "NavigateCapture";

// ── Customer AuthProvider ──────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => readUser(USER_KEY, "customer"));
  const [isLoading, setLoad] = useState(true);
  const navigateRef = useRef<ReturnType<typeof useNavigate> | null>(null);

  useEffect(() => {
    const cached = readUser(USER_KEY, "customer");
    if (!cached) {
      setLoad(false);
      return;
    }
    apiAuth
      .me("customer")
      .then((raw) => {
        const next = toLegacyUser(raw);
        setUser(next);
        if (next) writeUser(USER_KEY, next);
        else clearUser(USER_KEY);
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

  const login = useCallback(async (email: string, password: string, totpCode?: string) => {
    const { user: raw } = await apiAuth.login({ email, password, totpCode }, "customer");
    const next = toLegacyUser(raw);
    if (!next) throw new Error("Signed in, but the profile was empty.");
    setUser(next);
    writeUser(USER_KEY, next);
    // Merge any guest cart built before signing in. Read the store preference
    // the same way the scope provider does — cookie first, legacy localStorage
    // second — so the merge works even without functional consent.
    try {
      const storeId = readStoredStoreId();
      if (storeId) await apiCart.merge(storeId);
    } catch {
      /* guest cart absent — fine */
    }
  }, []);

  const register = useCallback(
    async (name: string, email: string, password: string, _phone?: string) => {
      const parts = name.trim().split(/\s+/).filter(Boolean);
      const firstName = parts[0] ?? "";
      const lastName = parts.slice(1).join(" ") || firstName;
      const { user: raw } = await apiAuth.register({
        email,
        firstName,
        lastName,
        password,
      });
      const next = toLegacyUser(raw);
      if (next) {
        setUser(next);
        writeUser(USER_KEY, next);
      }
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

  const profile = user ? { name: user.name, email: user.email, avatar: null } : null;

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

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Best-effort extraction of companyId from the admin access token JWT payload
 * or the user's roles array. Super-admins have companyId = "global" in their
 * JWT and may have no company-scoped role entry at all, so we fall back to the
 * JWT field and skip "global" (not a real Mongo ObjectId).
 */
function extractCompanyId(raw: V2AuthUser): string | null {
  // 1. Try roles array first (most reliable for non-super-admin)
  const companyRole = (raw.roles ?? []).find((r) => r.scopeType === "company" && r.scopeId);
  if (companyRole?.scopeId) return String(companyRole.scopeId);
  // 2. Fall back to the JWT payload companyId field
  const token = getAccessToken("admin");
  const payload = decodeJwtPayload(token);
  if (payload && typeof payload["companyId"] === "string" && payload["companyId"] !== "global") {
    return payload["companyId"];
  }
  return null;
}

// ── Admin AdminAuthProvider ────────────────────────────────────────────────────

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => readUser(ADMIN_USER_KEY, "admin"));
  const [rawRoles, setRawRoles] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem("labi_admin_roles");
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [isLoading, setLoad] = useState(true);
  const navigateRef = useRef<ReturnType<typeof useNavigate> | null>(null);

  const saveRoles = (roles: string[]) => {
    setRawRoles(roles);
    try {
      localStorage.setItem("labi_admin_roles", JSON.stringify(roles));
    } catch {
      /* ignore */
    }
  };

  const clearRoles = () => {
    setRawRoles([]);
    try {
      localStorage.removeItem("labi_admin_roles");
    } catch {
      /* ignore */
    }
  };

  // Session restore: refresh the access token first if it's expired or close
  // to expiry, then validate with GET /auth/me. Without this step, an idle tab
  // that outlasts the 15-minute access token would always log the user out.
  useEffect(() => {
    const cached = readUser(ADMIN_USER_KEY, "admin");
    if (!cached) {
      setLoad(false);
      return;
    }
    refreshIfExpiringSoon("admin", /* thresholdSecs= */ 30)
      .then((ok) => {
        if (!ok) {
          // Refresh token missing or expired — session is truly gone
          clearUser(ADMIN_USER_KEY);
          clearRoles();
          setUser(null);
          return;
        }
        return apiAdminAuth
          .me()
          .then((raw) => {
            const next = toLegacyUser(raw);
            setUser(next);
            if (next) {
              writeUser(ADMIN_USER_KEY, next);
              saveRoles((raw.roles ?? []).map((r) => r.role));
              const companyId = extractCompanyId(raw);
              if (companyId) setCompanyId(companyId);
            } else {
              clearUser(ADMIN_USER_KEY);
              clearRoles();
            }
          })
          .catch(() => {
            clearUser(ADMIN_USER_KEY);
            clearRoles();
            setUser(null);
          });
      })
      .finally(() => setLoad(false));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Proactive refresh when the tab becomes visible again after idleness.
  // This catches the case where the tab was hidden for > 15 min and the
  // access token has since expired; we silently rotate before the next API
  // call gets a 401.
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState !== "visible") return;
      refreshIfExpiringSoon("admin", /* thresholdSecs= */ 120).catch(() => undefined);
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, []);

  useEffect(() => {
    onAdminSessionExpired(() => {
      clearUser(ADMIN_USER_KEY);
      clearRoles();
      setUser(null);
      toast.error("Admin session expired. Please sign in again.");
      try {
        navigateRef.current?.("/login");
      } catch {
        window.location.href = "/login";
      }
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const login = useCallback(async (email: string, password: string, totpCode?: string) => {
    const { user: raw } = await apiAdminAuth.login({
      email,
      password,
      totpCode,
    });
    if (!isStaffUser(raw)) {
      clearTokens("admin");
      throw new Error("This account has no staff roles.");
    }
    const next = toLegacyUser(raw);
    if (!next) throw new Error("Signed in, but the profile was empty.");
    setUser(next);
    writeUser(ADMIN_USER_KEY, next);
    saveRoles((raw.roles ?? []).map((r) => r.role));
    // Persist companyId — works for all role types including super_admin whose
    // JWT carries companyId directly (may be "global" if no company exists yet)
    const companyId = extractCompanyId(raw);
    if (companyId) setCompanyId(companyId);
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiAdminAuth.logout();
    } catch {
      /* backend unreachable — clear the local session regardless */
    }
    clearUser(ADMIN_USER_KEY);
    clearRoles();
    setCompanyId(null);
    setUser(null);
    // Drop cached admin screens so nothing from this session leaks into the
    // next one (the query cache outlives the auth state).
    try {
      queryClient.clear();
    } catch {
      /* ignore */
    }
    toast.success("Admin signed out");
  }, []);

  const value = useMemo<AdminAuthContextValue>(
    () => ({
      user,
      isAuthenticated: user !== null,
      isLoading,
      primaryRole: user?.role ?? "",
      roles: rawRoles,
      login,
      logout,
    }),
    [user, rawRoles, isLoading, login, logout],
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
  if (!ctx) throw new Error("useAdminAuth must be used inside AdminAuthProvider");
  return ctx;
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

// Re-exported for the legacy lib/api seam (guest JWT capture at checkout).
export { saveGuestJwt };
