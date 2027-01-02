/**
 * backend-v2 client — additive companion to the original lib/api.ts.
 *
 * backend-v2 (afri-labs_service_v2) contract:
 *   Base:   `${VITE_API_URL}/api/v1`  (global prefix set in its main.ts)
 *   Auth:   Bearer access JWTs; refresh via POST /auth/refresh { refreshToken }
 *   Errors:{ code, message, details, requestId }
 *   Bodies: raw JSON payloads; a legacy { success, data } envelope is still
 *           unwrapped defensively.
 *
 * The original storefront/admin screens keep using lib/api.ts untouched; new
 * backend-v2 screens import this module (and hooks/use-api-v2.ts) instead.
 */

import { readCookie, writeCookie, deleteCookie } from "./cookies.ts";

export const API_ORIGIN = import.meta.env.VITE_API_URL ?? "http://localhost:3000";
export const API_V2_BASE = `${API_ORIGIN}/api/v1`;

// ── Company header ───────────────────────────────────────────────────────────

const COMPANY_KEY = "labi_company_id";

export function getCompanyId(): string | null {
  const fromEnv = (import.meta.env.VITE_COMPANY_ID as string | undefined) ?? "";
  if (fromEnv) return fromEnv;
  // Middle fallback: company id cookie written by the admin session restore
  // (same name as the localStorage key, so both apps can share it on one
  // origin).
  const fromCookie = readCookie(COMPANY_KEY);
  if (fromCookie) return fromCookie;
  try {
    return localStorage.getItem(COMPANY_KEY);
  } catch {
    return null;
  }
}

export function setCompanyId(id: string | null): void {
  try {
    if (id) {
      writeCookie(COMPANY_KEY, id, { maxAgeDays: 365, category: "functional" });
      // Cookie is the persisted store now; drop the legacy localStorage twin.
      localStorage.removeItem(COMPANY_KEY);
    } else {
      deleteCookie(COMPANY_KEY);
      localStorage.removeItem(COMPANY_KEY);
    }
  } catch {
    /* ignore */
  }
}

// ── Token store ───────────────────────────────────────────────────────────────

type Namespace = "customer" | "admin";

const TOKEN_KEYS = {
  customer: { access: "labi_at", refresh: "labi_rt" },
  admin: { access: "labi_admin_at", refresh: "labi_admin_rt" },
} as const;

// Auth tokens live in essential first-party cookies (see lib/cookies.ts) —
// no consent check applies to them.
function readToken(key: string): string | null {
  return readCookie(key);
}

function writeToken(key: string, value: string | null): void {
  if (value) {
    writeCookie(key, value, {
      maxAgeDays: key.endsWith("_rt") ? 7 : 1,
      category: "essential",
    });
  } else {
    deleteCookie(key);
  }
}

export function getAccessToken(ns: Namespace): string | null {
  return readToken(TOKEN_KEYS[ns].access);
}

export function getRefreshToken(ns: Namespace): string | null {
  return readToken(TOKEN_KEYS[ns].refresh);
}

export function saveTokens(
  ns: Namespace,
  tokens: { accessToken?: string; refreshToken?: string },
): void {
  if (tokens.accessToken) writeToken(TOKEN_KEYS[ns].access, tokens.accessToken);
  if (tokens.refreshToken) writeToken(TOKEN_KEYS[ns].refresh, tokens.refreshToken);
}

export function clearTokens(ns: Namespace): void {
  writeToken(TOKEN_KEYS[ns].access, null);
  writeToken(TOKEN_KEYS[ns].refresh, null);
}

/**
 * Decode the payload of a JWT without verifying its signature.
 * Returns null if the token is absent or malformed.
 */
export function decodeJwtPayload(token: string | null): Record<string, unknown> | null {
  if (!token) return null;
  try {
    const parts = token.split(".");
    if (parts.length < 2) return null;
    // base64url → base64 → JSON
    const b64 = (parts[1] as string).replace(/-/g, "+").replace(/_/g, "/");
    const json = atob(b64.padEnd(b64.length + ((4 - (b64.length % 4)) % 4), "="));
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * Returns seconds until the access token expires, or 0 if it's already expired
 * or absent.
 */
export function tokenSecondsRemaining(ns: Namespace): number {
  const payload = decodeJwtPayload(getAccessToken(ns));
  if (!payload || typeof payload["exp"] !== "number") return 0;
  return Math.max(0, payload["exp"] - Math.floor(Date.now() / 1000));
}

/**
 * Attempt a token refresh if the access token has fewer than `thresholdSecs`
 * seconds left (default: 60).  Returns true if the token is now valid (either
 * it had time left or the refresh succeeded), false if refresh failed and the
 * caller should treat the session as expired.
 */
export async function refreshIfExpiringSoon(ns: Namespace, thresholdSecs = 60): Promise<boolean> {
  const remaining = tokenSecondsRemaining(ns);
  if (remaining > thresholdSecs) return true; // still fresh — nothing to do
  const refreshToken = getRefreshToken(ns);
  if (!refreshToken) return false;
  try {
    const res = await fetch(`${API_V2_BASE}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) return false;
    const tokens = (await res.json()) as Partial<Tokens>;
    saveTokens(ns, tokens);
    return Boolean(tokens.accessToken);
  } catch {
    return false;
  }
}

// ── Guest order tracking JWT ─────────────────────────────────────────────────

const GUEST_KEY = "labi_guest_jwt";

export function saveGuestJwt(orderId: string, jwt: string): void {
  try {
    localStorage.setItem(GUEST_KEY, JSON.stringify({ orderId, jwt }));
  } catch {
    /* ignore */
  }
}

export function getGuestJwt(orderId?: string): string | null {
  try {
    const raw = localStorage.getItem(GUEST_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { orderId: string; jwt: string };
    if (orderId && parsed.orderId !== orderId) return null;
    return parsed.jwt;
  } catch {
    return null;
  }
}

// ── Session-expired callbacks ────────────────────────────────────────────────

let _onCustomerSessionExpired: (() => void) | null = null;
let _onAdminSessionExpired: (() => void) | null = null;

export function onCustomerSessionExpired(cb: () => void) {
  _onCustomerSessionExpired = cb;
}
export function onAdminSessionExpired(cb: () => void) {
  _onAdminSessionExpired = cb;
}

// ── Shared types ─────────────────────────────────────────────────────────────

export type StaffRole =
  | "super_admin"
  | "country_manager"
  | "store_manager"
  | "store_staff"
  | "finance"
  | "tailor"
  | "customer";

export type RoleEntry = {
  role: StaffRole;
  scopeType: "company" | "country" | "store";
  scopeId?: string | null;
};

export type AuthUser = {
  _id?: string;
  id?: string;
  email: string;
  firstName: string;
  lastName: string;
  roles: RoleEntry[];
  status?: "active" | "disabled";
  isWholesale?: boolean;
  totpEnabled?: boolean;
  createdAt?: string;
};

export function userName(user: AuthUser | null): string {
  if (!user) return "";
  return `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim() || user.email;
}

export function userRole(user: AuthUser | null): string {
  return user?.roles?.[0]?.role ?? "customer";
}

export function isStaffUser(user: AuthUser | null): boolean {
  return (user?.roles ?? []).some((r) => r.role !== "customer");
}

export type Tokens = { accessToken: string; refreshToken: string };

export type SelectorStore = {
  id: string;
  name: string;
  code: string;
  type: string;
  address: Record<string, unknown>;
};

export type FeatureFlags = Record<string, boolean>;

export type SelectorCountry = {
  id: string;
  name: string;
  isoCode: string;
  currency: string;
  language: string;
  timeZone: string;
  minorUnit?: number;
  status?: "active" | "paused" | "archived";
  guestCheckoutEnabled?: boolean;
  returnWindowDays?: number;
  gatewayPriority?: string[];
  marketingConsentRequired?: boolean;
  featureFlags: FeatureFlags;
  stores: SelectorStore[];
};

export type VariantView = {
  _id: string;
  storeProductId: string;
  storeId: string;
  sku: string;
  attributes: Record<string, string>;
  isActive: boolean;
  priceMinorUnits: number | null;
  currency: string | null;
  availableStock: number | null;
  inStock: boolean;
  availabilityStatus: "in_stock" | "preorder" | "out_of_stock";
  preorderEnabled: boolean;
  preorderLeadDays: number | null;
  weightGrams?: number;
};

export type ProductListItem = {
  _id: string;
  storeId: string;
  countryId: string;
  masterProductId: string;
  name: string;
  slug: string | null;
  description?: string;
  images: string[];
  imageUrls: string[];
  isActive: boolean;
  position: number;
  metadata?: Record<string, unknown>;
  fromPriceMinorUnits: number | null;
  currency: string | null;
  totalAvailableStock: number;
  inStock: boolean;
  tags?: string[];
  categories?: string[];
  gender?: string | null;
  status?: string;
  createdAt?: string;
  updatedAt?: string;
};

/**
 * Master product row as returned by GET /master-products (admin listing).
 * Each row carries the master template plus per-store usage derived from the
 * storeproducts collection (storeProductCount + storeIds).
 */
export type MasterProductView = {
  id: string;
  name: string;
  description: string | null;
  category?: string | null;
  categories: string[];
  gender: string | null;
  stockMode?: string | null;
  tags: string[];
  storeProductCount: number;
  storeIds: string[];
};

export type CartItem = {
  variantId: string;
  storeProductId: string;
  qty: number;
};

export type ServerCart = {
  _id?: string;
  storeId: string;
  countryId: string;
  customerId?: string | null;
  sessionId?: string | null;
  items: CartItem[];
  couponCode?: string | null;
  createdAt?: string;
  updatedAt?: string;
};

export type DeliveryAddress = {
  recipientName: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  country: string;
  postalCode: string;
  phone: string;
};

export type CreateOrderResult = {
  order?: Record<string, unknown>;
  orderId?: string;
  guestToken?: string;
  guestJwt?: string;
  [k: string]: unknown;
};

export type ApiErrorShape = {
  code?: string;
  message?: string;
  details?: { field: string; message: string }[];
  requestId?: string;
};

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly body?: unknown,
    public readonly code?: string,
    public readonly details?: ApiErrorShape["details"],
  ) {
    super(message);
    this.name = "ApiError";
  }
}

// ── Coercion helpers ─────────────────────────────────────────────────────────

function unwrap<T>(json: unknown): T {
  if (
    json &&
    typeof json === "object" &&
    "data" in (json as Record<string, unknown>) &&
    "success" in (json as Record<string, unknown>)
  ) {
    return (json as { data: T }).data;
  }
  return json as T;
}

export function asArray<T>(x: unknown): T[] {
  if (Array.isArray(x)) return x as T[];
  if (x && typeof x === "object") {
    const rec = x as Record<string, unknown>;
    for (const key of ["items", "docs", "data", "results"]) {
      if (Array.isArray(rec[key])) return rec[key] as T[];
    }
  }
  return [];
}

export function idOf(doc: Record<string, unknown> | null | undefined): string {
  if (!doc) return "";
  return String(doc["_id"] ?? doc["id"] ?? "");
}

export function minorToMajor(units: number | null | undefined): number {
  if (units == null) return 0;
  return units / 100;
}

// ── Core fetch ───────────────────────────────────────────────────────────────

export type RequestOpts = {
  context?: "customer" | "admin" | "none";
  token?: string;
  noRefresh?: boolean;
};

async function rawRequest(
  method: string,
  path: string,
  body?: unknown,
  opts: RequestOpts = {},
): Promise<Response> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const companyId = getCompanyId();
  if (companyId) headers["X-Company-Id"] = companyId;

  const token =
    opts.token ?? (opts.context && opts.context !== "none" ? getAccessToken(opts.context) : null);
  if (token) headers["Authorization"] = `Bearer ${token}`;

  return fetch(`${API_V2_BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  opts: RequestOpts = {},
): Promise<T> {
  const context = opts.context ?? (path.startsWith("/users") ? "admin" : "customer");

  let res = await rawRequest(method, path, body, opts);

  if (
    res.status === 401 &&
    !opts.noRefresh &&
    !opts.token &&
    (context === "customer" || context === "admin")
  ) {
    const refreshed = await tryRefresh(context);
    if (refreshed) {
      res = await rawRequest(method, path, body, opts);
    } else {
      // Staff sessions live under the admin namespace, customers under the
      // customer namespace — fall back to the other token before giving up.
      const other: Namespace = context === "admin" ? "customer" : "admin";
      const otherToken = getAccessToken(other);
      if (otherToken) {
        const cross = await rawRequest(method, path, body, {
          ...opts,
          token: otherToken,
        });
        if (cross.ok || cross.status !== 401) res = cross;
      }
      if (res.status === 401) {
        clearTokens(context);
        if (context === "admin") _onAdminSessionExpired?.();
        else _onCustomerSessionExpired?.();
      }
    }
  }

  if (res.status === 204) return undefined as T;

  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    if (!res.ok) throw new ApiError(res.status, res.statusText);
    return undefined as T;
  }

  if (!res.ok) {
    const err = (json ?? {}) as ApiErrorShape;
    throw new ApiError(res.status, err.message ?? res.statusText, json, err.code, err.details);
  }

  return unwrap<T>(json);
}

async function tryRefresh(ns: Namespace): Promise<boolean> {
  const refreshToken = getRefreshToken(ns);
  if (!refreshToken) return false;
  try {
    const res = await fetch(`${API_V2_BASE}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) return false;
    const tokens = (await res.json()) as Partial<Tokens>;
    saveTokens(ns, tokens);
    return Boolean(tokens.accessToken);
  } catch {
    return false;
  }
}

function qs(params?: Record<string, string | number | boolean | undefined>) {
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params ?? {})) {
    if (v !== undefined && v !== null && v !== "") search.set(k, String(v));
  }
  const q = search.toString();
  return q ? `?${q}` : "";
}

// ── Auth ─────────────────────────────────────────────────────────────────────

export const auth = {
  async login(
    dto: { email: string; password: string; totpCode?: string },
    ns: Namespace = "customer",
  ): Promise<{ tokens: Tokens; user: AuthUser }> {
    const tokens = await request<Tokens>("POST", "/auth/login", dto, {
      context: "none",
    });
    saveTokens(ns, tokens);
    const user = await request<AuthUser>("GET", "/auth/me", undefined, {
      context: ns,
      noRefresh: true,
    });
    return { tokens, user };
  },
  async register(dto: {
    email: string;
    firstName: string;
    lastName: string;
    password: string;
  }): Promise<{ tokens: Tokens; user: AuthUser }> {
    await request<AuthUser>("POST", "/auth/register", dto, {
      context: "none",
    });
    return auth.login({ email: dto.email, password: dto.password });
  },
  async logout(ns: Namespace = "customer") {
    // Capture both tokens BEFORE any credential clearing: the logout route is
    // JWT-guarded, so the request must still carry the bearer access token
    // while the refresh token travels in the body for server-side revocation.
    const accessToken = getAccessToken(ns);
    const refreshToken = getRefreshToken(ns);
    if (!refreshToken) {
      clearTokens(ns);
      return;
    }
    try {
      await request<void>(
        "POST",
        "/auth/logout",
        { refreshToken },
        {
          context: ns,
          token: accessToken ?? undefined,
          noRefresh: true,
        },
      );
    } catch {
      /* backend unreachable — tear down the local session regardless */
    } finally {
      clearTokens(ns);
    }
  },
  me(ns: Namespace = "customer") {
    return request<AuthUser>("GET", "/auth/me", undefined, {
      context: ns,
      noRefresh: true,
    });
  },
  updateProfile(dto: {
    firstName?: string;
    lastName?: string;
    currentPassword?: string;
    newPassword?: string;
  }) {
    return request<AuthUser>("PATCH", "/auth/me", dto);
  },
  totpSetup() {
    return request<{ otpauth: string }>("POST", "/auth/totp/setup");
  },
  totpConfirm(code: string) {
    return request<{ totpEnabled: boolean }>(
      "POST",
      "/auth/totp/confirm",
      { code },
      { noRefresh: true },
    );
  },
};

export const adminAuth = {
  login(dto: { email: string; password: string; totpCode?: string }) {
    return auth.login(dto, "admin");
  },
  logout() {
    return auth.logout("admin");
  },
  me() {
    return auth.me("admin");
  },
};

// ── Geo context (public, v1-compatible shape) ───────────────────────────────

export const geo = {
  context() {
    return request<Record<string, unknown>>("GET", "/geo/context", undefined, {
      context: "none",
    });
  },
};

// ── Admin currency configuration ───────────────────────────────────────────

export const currencyConfig = {
  get() {
    return request<Record<string, unknown>>("GET", "/admin/currency-config", undefined, {
      context: "admin",
    });
  },
  update(dto: Record<string, unknown>) {
    return request<Record<string, unknown>>("PATCH", "/admin/currency-config", dto, {
      context: "admin",
    });
  },
};

// ── Users ────────────────────────────────────────────────────────────────────

export const users = {
  list(params?: { role?: string; status?: string; limit?: number; skip?: number }) {
    return request<unknown>("GET", `/users${qs(params)}`, undefined, {
      context: "admin",
    }).then((x) => asArray<AuthUser>(x));
  },
  get(id: string) {
    return request<AuthUser>("GET", `/users/${id}`, undefined, {
      context: "admin",
    });
  },
  create(dto: {
    email: string;
    firstName: string;
    lastName: string;
    password: string;
    roles: RoleEntry[];
  }) {
    return request<AuthUser>("POST", "/users", dto, { context: "admin" });
  },
  assignRoles(id: string, roles: RoleEntry[]) {
    return request<AuthUser>(
      "PATCH",
      `/users/${id}/roles`,
      { roles },
      {
        context: "admin",
      },
    );
  },
  setWholesale(id: string, isWholesale: boolean) {
    return request<AuthUser>(
      "PATCH",
      `/users/${id}/wholesale`,
      { isWholesale },
      { context: "admin" },
    );
  },
};

// ── Organisation ─────────────────────────────────────────────────────────────

export type OrgDoc = Record<string, unknown> & { _id?: string };

let selectorCompanyWarned = false;

export const organisation = {
  selectorCountries() {
    // Dev guard: without a company id the request goes out without the
    // X-Company-Id header and the backend returns an empty scope.
    if (!getCompanyId() && import.meta.env.DEV && !selectorCompanyWarned) {
      selectorCompanyWarned = true;
      console.warn(
        "[api-v2] VITE_COMPANY_ID (or labi_company_id) is not set - GET /selector/countries was sent without the X-Company-Id header, so no countries/stores will load.",
      );
    }
    return request<unknown>("GET", "/selector/countries", undefined, {
      context: "none",
    }).then((x) => {
      // The endpoint wraps the list: { countries: [...], suggestedCountryIso }
      const record = x as Record<string, unknown>;
      if (record && Array.isArray(record["countries"])) {
        return record["countries"] as SelectorCountry[];
      }
      return asArray<SelectorCountry>(x);
    });
  },
  countryFeatures(countryId: string) {
    return request<FeatureFlags>("GET", `/countries/${countryId}/features`, undefined, {
      context: "none",
    });
  },
  createCompany(dto: Record<string, unknown>) {
    return request<OrgDoc>("POST", "/companies", dto, { context: "admin" });
  },
  getCompany(id: string) {
    return request<OrgDoc>("GET", `/companies/${id}`, undefined, {
      context: "admin",
    });
  },
  updateCompany(id: string, dto: Record<string, unknown>) {
    return request<OrgDoc>("PATCH", `/companies/${id}`, dto, {
      context: "admin",
    });
  },
  deleteCompany(id: string) {
    return request<void>("DELETE", `/companies/${id}`, undefined, {
      context: "admin",
    });
  },
  createCountry(dto: Record<string, unknown>) {
    return request<OrgDoc>("POST", "/countries", dto, { context: "admin" });
  },
  getCountry(id: string) {
    return request<OrgDoc>("GET", `/countries/${id}`, undefined, {
      context: "none",
    });
  },
  updateCountry(id: string, dto: Record<string, unknown>) {
    return request<OrgDoc>("PATCH", `/countries/${id}`, dto, {
      context: "admin",
    });
  },
  deleteCountry(id: string) {
    return request<void>("DELETE", `/countries/${id}`, undefined, {
      context: "admin",
    });
  },
  createStore(dto: Record<string, unknown>) {
    return request<OrgDoc>("POST", "/stores", dto, { context: "admin" });
  },
  getStore(id: string) {
    return request<OrgDoc>("GET", `/stores/${id}`, undefined, {
      context: "none",
    });
  },
  updateStore(id: string, dto: Record<string, unknown>) {
    return request<OrgDoc>("PATCH", `/stores/${id}`, dto, {
      context: "admin",
    });
  },
  deleteStore(id: string) {
    return request<void>("DELETE", `/stores/${id}`, undefined, {
      context: "admin",
    });
  },
  storesByCountry(countryId: string) {
    return request<OrgDoc>("GET", `/countries/${countryId}/stores`, undefined, {
      context: "admin",
    }).then((x) => asArray<OrgDoc>(x));
  },
};

// ── Catalogue (public, store-scoped) ────────────────────────────────────────

export const catalogue = {
  listProducts(
    storeId: string,
    params?: {
      q?: string;
      category?: string;
      gender?: string;
      masterProductId?: string;
      isActive?: boolean;
      limit?: number;
      skip?: number;
    },
  ) {
    // backend-v2 caps limit at 100 — clamp so oversized callers 400 no more.
    const capped: typeof params = {
      ...params,
      limit: Math.min(params?.limit ?? 20, 100),
    };
    return request<unknown>("GET", `/stores/${storeId}/products${qs(capped)}`, undefined, {
      context: "none",
    }).then((x) => asArray<ProductListItem>(x));
  },
  /**
   * Fetch the ENTIRE store catalogue by paging listProducts at the backend's
   * 100-per-page ceiling. Use wherever a caller previously requested
   * `limit: 200` to "get everything" — that now returns HTTP 400.
   */
  async listAllProducts(
    storeId: string,
    params?: {
      q?: string;
      category?: string;
      masterProductId?: string;
      isActive?: boolean;
    },
  ): Promise<ProductListItem[]> {
    const out: ProductListItem[] = [];
    for (let page = 0; page < 10; page++) {
      const batch = await this.listProducts(storeId, {
        ...params,
        limit: 100,
        skip: page * 100,
      });
      out.push(...batch);
      if (batch.length < 100) break;
    }
    return out;
  },
  getProductBySlug(storeId: string, slug: string) {
    return request<{ data: Record<string, unknown>; cache: string }>(
      "GET",
      `/stores/${storeId}/products/slug/${encodeURIComponent(slug)}`,
      undefined,
      { context: "none" },
    );
  },
  getProductById(storeId: string, productId: string) {
    return request<ProductListItem>(
      "GET",
      `/stores/${storeId}/products/${encodeURIComponent(productId)}`,
      undefined,
      { context: "none" },
    );
  },
  listVariants(storeId: string, productId: string) {
    return request<unknown>("GET", `/stores/${storeId}/products/${productId}/variants`, undefined, {
      context: "none",
    }).then((x) => asArray<VariantView>(x));
  },
  sizeChart(countryId: string, category?: string) {
    return request<unknown>("GET", `/size-charts/${countryId}${qs({ category })}`, undefined, {
      context: "none",
    });
  },
};

// ── Catalogue (admin) ───────────────────────────────────────────────────────

export const adminCatalogue = {
  createMasterProduct(dto: {
    companyId: string;
    name: string;
    description?: string;
    category?: string;
    categories?: string[];
    gender?: string;
    tags?: string[];
    stockMode?: string;
  }) {
    return request<OrgDoc>("POST", "/master-products", dto, {
      context: "admin",
    });
  },
  /**
   * Paginated master product listing for the admin master-product picker.
   * The backend answers with an { items, total, limit, skip } envelope; the
   * envelope is unwrapped defensively (array payloads collapse too) like the
   * other list methods in this client.
   */
  listMasterProducts(params?: {
    q?: string;
    category?: string;
    gender?: string;
    limit?: number;
    skip?: number;
  }): Promise<{ items: MasterProductView[]; total: number }> {
    return request<unknown>("GET", `/master-products${qs(params)}`, undefined, {
      context: "admin",
    }).then((x) => {
      const rec = (x ?? {}) as Record<string, unknown>;
      const items = Array.isArray(rec["items"])
        ? (rec["items"] as MasterProductView[])
        : asArray<MasterProductView>(x);
      const total = typeof rec["total"] === "number" ? rec["total"] : items.length;
      return { items, total };
    });
  },
  getMasterProduct(id: string) {
    return request<OrgDoc>("GET", `/master-products/${id}`, undefined, {
      context: "admin",
    });
  },
  updateMasterProduct(id: string, dto: Record<string, unknown>) {
    return request<OrgDoc>("PATCH", `/master-products/${id}`, dto, {
      context: "admin",
    });
  },
  deleteMasterProduct(id: string) {
    return request<void>("DELETE", `/master-products/${id}`, undefined, {
      context: "admin",
    });
  },
  copyToStore(id: string, targetStoreId: string) {
    return request<{ storeProduct: OrgDoc; variants: OrgDoc[] }>(
      "POST",
      `/master-products/${id}/copy-to-store`,
      { targetStoreId },
      { context: "admin" },
    );
  },
  createStoreProduct(dto: {
    masterProductId: string;
    storeId: string;
    countryId: string;
    name: string;
    description?: string;
    images?: string[];
    isActive?: boolean;
    position?: number;
    metadata?: Record<string, unknown>;
  }) {
    return request<OrgDoc>("POST", "/products", dto, { context: "admin" });
  },
  getStoreProduct(id: string) {
    return request<OrgDoc>("GET", `/products/${id}`, undefined, {
      context: "admin",
    });
  },
  updateStoreProduct(id: string, dto: Record<string, unknown>) {
    return request<OrgDoc>("PATCH", `/products/${id}`, dto, {
      context: "admin",
    });
  },
  deleteStoreProduct(id: string) {
    return request<void>("DELETE", `/products/${id}`, undefined, {
      context: "admin",
    });
  },
  createVariant(dto: {
    storeProductId: string;
    storeId: string;
    sku: string;
    attributes?: Record<string, string>;
    isActive?: boolean;
    initialStock?: number;
    countryId?: string;
    preorderEnabled?: boolean;
    preorderLeadDays?: number;
    initialPrice?: number;
    initialCurrency?: string;
  }) {
    return request<OrgDoc>("POST", "/variants", dto, { context: "admin" });
  },
  updateVariantStockSettings(
    variantId: string,
    dto: { storeId: string; preorderEnabled?: boolean; preorderLeadDays?: number | null },
  ) {
    return request<OrgDoc>("PATCH", `/variants/${variantId}/stock-settings`, dto, {
      context: "admin",
    });
  },
  getVariant(id: string) {
    return request<OrgDoc>("GET", `/variants/${id}`, undefined, {
      context: "admin",
    });
  },
  updateVariant(id: string, dto: Record<string, unknown>) {
    return request<OrgDoc>("PATCH", `/variants/${id}`, dto, {
      context: "admin",
    });
  },
  deleteVariant(id: string) {
    return request<void>("DELETE", `/variants/${id}`, undefined, {
      context: "admin",
    });
  },
  uploadSignature(folder?: string) {
    const q = folder ? `?folder=${encodeURIComponent(folder)}` : "";
    return request<{
      apiKey: string;
      cloudName: string;
      timestamp: number;
      signature: string;
      folder: string;
    }>(`POST`, `/media/upload-signature${q}`, undefined, { context: "admin" });
  },
  upsertSizeChart(dto: Record<string, unknown>) {
    return request<OrgDoc>("PUT", "/size-charts", dto, { context: "admin" });
  },
};

export const media = {
  async upload(file: File, folder = "labiafrica/products"): Promise<string> {
    // Pass the folder to uploadSignature so the backend includes it in the
    // HMAC — Cloudinary requires every posted param to appear in the signature.
    const sign = await adminCatalogue.uploadSignature(folder);
    const form = new FormData();
    form.append("file", file);
    form.append("api_key", sign.apiKey);
    form.append("timestamp", String(sign.timestamp));
    form.append("signature", sign.signature);
    form.append("folder", sign.folder);
    if ((sign as unknown as { uploadPreset?: string }).uploadPreset) {
      form.append("upload_preset", (sign as unknown as { uploadPreset: string }).uploadPreset);
    }
    const res = await fetch(`https://api.cloudinary.com/v1_1/${sign.cloudName}/image/upload`, {
      method: "POST",
      body: form,
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as {
        error?: { message?: string };
      };
      throw new Error(err.error?.message ?? `Cloudinary upload failed (${res.status})`);
    }
    const result = (await res.json()) as { secure_url: string };
    return result.secure_url;
  },
};

// ── Pricing / inventory ─────────────────────────────────────────────────────

export const pricing = {
  listPrices(storeId: string, variantId: string) {
    return request<unknown>("GET", `/stores/${storeId}/prices${qs({ variantId })}`, undefined, {
      context: "admin",
    }).then((x) => asArray<OrgDoc>(x));
  },
  createPrice(
    storeId: string,
    dto: {
      storeId?: string;
      variantId: string;
      price: number;
      currency: string;
      effectiveFrom?: string;
      effectiveTo?: string;
    },
  ) {
    return request<OrgDoc>("POST", `/stores/${storeId}/prices`, dto, {
      context: "admin",
    });
  },
};

export const inventory = {
  receiveStock(
    storeId: string,
    dto: {
      storeId?: string;
      variantId: string;
      qty: number;
      unitCost?: number;
      reference: string;
      referenceId: string;
      notes?: string;
    },
  ) {
    return request<OrgDoc>("POST", `/stores/${storeId}/stock-movements`, dto, {
      context: "admin",
    });
  },
};

// ── Cart ────────────────────────────────────────────────────────────────────

export function getOrCreateSessionId(): string {
  try {
    const existing = localStorage.getItem("labi_session_id");
    if (existing) return existing;
    const id = crypto.randomUUID();
    localStorage.setItem("labi_session_id", id);
    return id;
  } catch {
    return "guest-fallback";
  }
}

export const cart = {
  get(storeId: string, countryId: string) {
    return request<ServerCart>(
      "GET",
      `/cart${qs({
        storeId,
        countryId,
        sessionId: getOrCreateSessionId(),
      })}`,
      undefined,
      { context: "customer" },
    ).catch(() => null);
  },
  addItem(dto: {
    storeId: string;
    countryId: string;
    variantId: string;
    storeProductId: string;
    qty: number;
    sessionId?: string;
  }) {
    return request<ServerCart>("POST", "/cart/items", {
      ...dto,
      sessionId: dto.sessionId ?? getOrCreateSessionId(),
    });
  },
  removeItem(storeId: string, variantId: string) {
    return request<ServerCart>(
      "DELETE",
      `/cart/items/${variantId}${qs({
        storeId,
        sessionId: getOrCreateSessionId(),
      })}`,
      undefined,
      { context: "customer" },
    );
  },
  applyCoupon(storeId: string, code: string) {
    return request<ServerCart>("POST", "/cart/coupon", {
      storeId,
      code,
      sessionId: getOrCreateSessionId(),
    });
  },
  removeCoupon(storeId: string) {
    return request<ServerCart>(
      "DELETE",
      `/cart/coupon${qs({ storeId, sessionId: getOrCreateSessionId() })}`,
      undefined,
      { context: "customer" },
    );
  },
  merge(storeId: string) {
    return request<ServerCart>(
      "POST",
      "/cart/merge",
      { storeId, sessionId: getOrCreateSessionId() },
      { noRefresh: true },
    );
  },
  checkout(dto: {
    sessionId?: string;
    guestEmail?: string;
    deliveryFee?: number;
    deliveryMethod?: string;
    deliveryAddress?: DeliveryAddress;
    notes?: string;
    couponCode?: string;
    loyaltyPointsToRedeem?: number;
    loyaltyRedemptionRateMinorUnits?: number;
    gift?: Record<string, unknown>;
    /**
     * Legacy pickup hint — never forwarded: CartCheckoutDto is
     * whitelist-validated and has no `pickup` key; pickup orders instead send
     * deliveryMethod "store_pickup".
     */
    pickup?: boolean;
  }) {
    const { pickup: _pickup, ...body } = dto;
    void _pickup;
    return request<CreateOrderResult>("POST", "/cart/checkout", body);
  },
};

// ── Orders / payments ────────────────────────────────────────────────────────

export type OrderDoc = Record<string, unknown> & {
  _id?: string;
  orderNumber?: string;
  status?: string;
  lines?: Record<string, unknown>[];
  subtotal?: number;
  total?: number;
  currency?: string;
  createdAt?: string;
};

export const orders = {
  list(params?: {
    storeId?: string;
    countryId?: string;
    status?: string;
    limit?: number;
    skip?: number;
  }) {
    return request<unknown>("GET", `/orders${qs(params)}`, undefined, {
      context: "admin",
    }).then((x) => asArray<OrderDoc>(x));
  },
  create(dto: {
    storeId: string;
    countryId: string;
    customerId?: string;
    guestEmail?: string;
    lines: {
      variantId: string;
      storeProductId: string;
      qty: number;
      unitPrice: number;
      currency: string;
    }[];
    deliveryFee?: number;
    deliveryMethod?: string;
    deliveryAddress?: DeliveryAddress;
    notes?: string;
    gift?: Record<string, unknown>;
    loyaltyPointsToRedeem?: number;
    loyaltyRedemptionRateMinorUnits?: number;
    couponCode?: string;
  }) {
    return request<CreateOrderResult>("POST", "/orders", dto, {
      context: "none",
    });
  },
  get(id: string, guestJwt?: string) {
    const token = guestJwt ?? getGuestJwt(id) ?? undefined;
    return request<OrderDoc>("GET", `/orders/${id}`, undefined, {
      context: token ? "none" : "customer",
      token,
    });
  },
  cancel(id: string) {
    return request<OrderDoc>("PATCH", `/orders/${id}/cancel`, undefined, {
      context: "customer",
    });
  },
  /**
   * Submit an admin shipping quote for a quote-needed order
   * (`deliveryMethod = "quote_required"`). Amount is minor currency units.
   */
  submitShippingQuote(
    id: string,
    dto: {
      amount: number;
      currency?: string;
      carrier?: string | null;
      etaDays?: number;
      note?: string | null;
      validDays?: number;
    },
  ) {
    return request<OrderDoc>("PATCH", `/orders/${id}/shipping-quote`, dto, {
      context: "admin",
    });
  },
};

export const payments = {
  initialize(dto: { orderId: string; provider?: "paystack" | "flutterwave" | "stripe" }) {
    return request<{
      checkoutUrl?: string;
      clientSecret?: string;
      reference: string;
      provider: string;
      currency?: string;
    }>("POST", "/payments/initialize", dto, { context: "none" });
  },
  statusByReference(reference: string) {
    return request<Record<string, unknown>>(
      "GET",
      `/payments/${encodeURIComponent(reference)}/status`,
      undefined,
      { context: "none" },
    );
  },
  refund(id: string, dto: { amountMinorUnits: number; reason?: string }) {
    return request<OrgDoc>("POST", `/payments/${id}/refund`, dto, {
      context: "admin",
    });
  },
};

// ── Custom requests + quotes ─────────────────────────────────────────────────

export type CustomRequestDoc = Record<string, unknown> & {
  _id?: string;
  title?: string;
  status?: string;
  budget?: number | null;
  currency?: string;
  guestEmail?: string | null;
  createdAt?: string;
};

export const customRequests = {
  create(dto: {
    storeId: string;
    countryId: string;
    customerId?: string;
    guestEmail?: string;
    title: string;
    description: string;
    measurements?: Record<string, number>;
    referenceImageUrls?: string[];
    budget?: number;
    currency: string;
    notes?: string;
  }) {
    return request<CustomRequestDoc>("POST", "/custom-requests", dto, {
      context: "none",
    });
  },
  list(params?: { status?: string; storeId?: string; limit?: number; skip?: number }) {
    return request<unknown>("GET", `/custom-requests${qs(params)}`, undefined, {
      context: "admin",
    }).then((x) => asArray<CustomRequestDoc>(x));
  },
  get(id: string) {
    return request<CustomRequestDoc>("GET", `/custom-requests/${id}`, undefined, {
      context: "admin",
    });
  },
  update(id: string, dto: Record<string, unknown>) {
    return request<CustomRequestDoc>("PATCH", `/custom-requests/${id}`, dto, {
      context: "admin",
    });
  },
  assignStaff(id: string, staffId: string) {
    return request<CustomRequestDoc>(
      "PATCH",
      `/custom-requests/${id}/assign`,
      { staffId },
      { context: "admin" },
    );
  },
  cancel(id: string) {
    return request<CustomRequestDoc>("PATCH", `/custom-requests/${id}/cancel`, undefined, {
      context: "admin",
    });
  },
  createQuote(dto: {
    customRequestId: string;
    storeId?: string;
    countryId?: string;
    lines: {
      description: string;
      qty: number;
      unitPrice: number;
      currency: string;
    }[];
    deliveryFee?: number;
    currency: string;
    validUntil: string;
    notes?: string;
  }) {
    return request<OrgDoc>("POST", `/custom-requests/${dto.customRequestId}/quotes`, dto, {
      context: "admin",
    });
  },
  listQuotes(id: string) {
    return request<unknown>("GET", `/custom-requests/${id}/quotes`, undefined, {
      context: "admin",
    }).then((x) => asArray<OrgDoc>(x));
  },
  sendQuote(crId: string, qId: string) {
    return request<OrgDoc>("POST", `/custom-requests/${crId}/quotes/${qId}/send`, undefined, {
      context: "admin",
    });
  },
  acceptQuote(crId: string, qId: string) {
    return request<{ orderId: string; paymentUrl?: string }>(
      "POST",
      `/custom-requests/${crId}/quotes/${qId}/accept`,
      undefined,
      { context: "customer" },
    );
  },
  rejectQuote(crId: string, qId: string) {
    return request<OrgDoc>("POST", `/custom-requests/${crId}/quotes/${qId}/reject`, undefined, {
      context: "customer",
    });
  },
};

// ── Measurement profiles ─────────────────────────────────────────────────────

export type MeasurementProfileDoc = Record<string, unknown> & {
  _id?: string;
  garmentType?: string | null;
  garmentLabel?: string | null;
  fields?: { key: string; label: string; value: number }[];
  notes?: string | null;
  createdAt?: string;
};

export const measurements = {
  mine() {
    return request<unknown>("GET", "/customers/me/measurements/all", undefined, {
      context: "customer",
    }).then((x) => asArray<MeasurementProfileDoc>(x));
  },
  upsertMine(dto: {
    countryId: string;
    garmentLabel?: string;
    garmentType?: string;
    notes?: string;
    fields: { key: string; label: string; value: number }[];
  }) {
    return request<MeasurementProfileDoc>("PUT", "/customers/me/measurements", dto, {
      context: "customer",
    });
  },
  update(id: string, dto: Record<string, unknown>) {
    return request<MeasurementProfileDoc>("PATCH", `/measurements/${id}`, dto, {
      context: "customer",
    });
  },
  remove(id: string) {
    return request<void>("DELETE", `/measurements/${id}`, undefined, {
      context: "customer",
    });
  },
  forCustomer(customerId: string) {
    return request<unknown>("GET", `/customers/${customerId}/measurements/all`, undefined, {
      context: "admin",
    }).then((x) => asArray<MeasurementProfileDoc>(x));
  },
};

// ── Lookbooks ───────────────────────────────────────────────────────────────

export type LookbookDoc = Record<string, unknown> & {
  _id?: string;
  title?: string;
  description?: string | null;
  coverImageUrl?: string | null;
};

export const lookbooks = {
  list() {
    return request<unknown>("GET", "/lookbooks", undefined, {
      context: "none",
    }).then((x) => asArray<LookbookDoc>(x));
  },
  get(id: string) {
    return request<LookbookDoc>("GET", `/lookbooks/${id}`, undefined, {
      context: "none",
    });
  },
  create(dto: {
    companyId: string;
    countryId: string;
    title: string;
    description?: string;
    coverImageUrl?: string;
  }) {
    return request<LookbookDoc>("POST", "/lookbooks", dto, {
      context: "admin",
    });
  },
  update(id: string, dto: Record<string, unknown>) {
    return request<LookbookDoc>("PATCH", `/lookbooks/${id}`, dto, {
      context: "admin",
    });
  },
  remove(id: string) {
    return request<void>("DELETE", `/lookbooks/${id}`, undefined, {
      context: "admin",
    });
  },
};

// ── Production jobs ─────────────────────────────────────────────────────────

export const productionJobs = {
  list(params?: { storeId?: string; status?: string }) {
    return request<unknown>("GET", `/production-jobs${qs(params)}`, undefined, {
      context: "admin",
    }).then((x) => asArray<OrgDoc>(x));
  },
  get(id: string) {
    return request<OrgDoc>("GET", `/production-jobs/${id}`, undefined, {
      context: "admin",
    });
  },
  update(id: string, dto: Record<string, unknown>) {
    return request<OrgDoc>("PATCH", `/production-jobs/${id}`, dto, {
      context: "admin",
    });
  },
  recordQc(id: string, dto: Record<string, unknown>) {
    return request<OrgDoc>("POST", `/production-jobs/${id}/qc`, dto, {
      context: "admin",
    });
  },
  cancel(id: string) {
    return request<OrgDoc>("PATCH", `/production-jobs/${id}/cancel`, undefined, {
      context: "admin",
    });
  },
};

// ── POS ─────────────────────────────────────────────────────────────────────

export const pos = {
  listOrders(params?: { storeId?: string; status?: string }) {
    return request<unknown>("GET", `/pos/orders${qs(params)}`, undefined, {
      context: "admin",
    }).then((x) => asArray<OrderDoc>(x));
  },
  createOrder(dto: {
    storeId: string;
    countryId: string;
    lines: { variantId: string; storeProductId: string; qty: number }[];
    posPayment: {
      method: "cash" | "card_terminal" | "bank_transfer";
      paidAmount?: number;
      reference?: string | null;
    };
    deliveryFee?: number;
    deliveryAddress?: Record<string, unknown>;
    notes?: string | null;
    idempotencyKey?: string;
  }) {
    return request<OrderDoc>("POST", "/pos/orders", dto, {
      context: "admin",
    });
  },
  getOrder(id: string) {
    return request<OrderDoc>("GET", `/pos/orders/${id}`, undefined, {
      context: "admin",
    });
  },
};

// ── Returns ─────────────────────────────────────────────────────────────────

export const returnsApi = {
  create(dto: {
    orderId: string;
    lines: { orderLineVariantId: string; qty: number; reason: string }[];
    requestedResolution: "refund" | "exchange" | "store_credit" | "repair";
    staffNotes?: string | null;
  }) {
    return request<OrgDoc>("POST", "/returns", dto, { context: "customer" });
  },
  list(params?: { storeId?: string; status?: string }) {
    return request<unknown>("GET", `/returns${qs(params)}`, undefined, {
      context: "admin",
    }).then((x) => asArray<OrgDoc>(x));
  },
  get(id: string) {
    return request<OrgDoc>("GET", `/returns/${id}`, undefined, {
      context: "admin",
    });
  },
  approve(id: string) {
    return request<OrgDoc>("PATCH", `/returns/${id}/approve`, undefined, {
      context: "admin",
    });
  },
  receive(id: string) {
    return request<OrgDoc>("PATCH", `/returns/${id}/receive`, undefined, {
      context: "admin",
    });
  },
  inspect(
    id: string,
    dto: {
      lines: {
        orderLineVariantId: string;
        conditionOnReceipt: "resaleable" | "damaged" | "missing_parts";
      }[];
      staffNotes?: string | null;
    },
  ) {
    return request<OrgDoc>("PATCH", `/returns/${id}/inspect`, dto, {
      context: "admin",
    });
  },
  resolve(
    id: string,
    dto: {
      resolvedAs: "refund" | "exchange" | "store_credit" | "repair" | "reject";
      staffNotes?: string | null;
    },
  ) {
    return request<OrgDoc>("PATCH", `/returns/${id}/resolve`, dto, {
      context: "admin",
    });
  },
};

// ── Transfers / stock counts ────────────────────────────────────────────────

export const transfers = {
  create(dto: {
    fromStoreId: string;
    toStoreId: string;
    lines: { variantId: string; qtyRequested: number; unitCost?: number }[];
    landedCostTotal?: number;
    notes?: string | null;
  }) {
    return request<OrgDoc>("POST", "/transfers", dto, { context: "admin" });
  },
  list(params?: { storeId?: string; status?: string }) {
    return request<unknown>("GET", `/transfers${qs(params)}`, undefined, {
      context: "admin",
    }).then((x) => asArray<OrgDoc>(x));
  },
  get(id: string) {
    return request<OrgDoc>("GET", `/transfers/${id}`, undefined, {
      context: "admin",
    });
  },
  request(id: string) {
    return request<OrgDoc>("POST", `/transfers/${id}/request`, undefined, {
      context: "admin",
    });
  },
  approve(id: string) {
    return request<OrgDoc>("POST", `/transfers/${id}/approve`, undefined, {
      context: "admin",
    });
  },
  reject(id: string) {
    return request<OrgDoc>("POST", `/transfers/${id}/reject`, undefined, {
      context: "admin",
    });
  },
  ship(
    id: string,
    dto?: {
      lines: { variantId: string; qtyShipped: number; unitCost?: number }[];
      notes?: string | null;
    },
  ) {
    return request<OrgDoc>("POST", `/transfers/${id}/ship`, dto, {
      context: "admin",
    });
  },
  receive(
    id: string,
    dto: { lines: { variantId: string; qtyReceived: number }[]; notes?: string | null },
  ) {
    return request<OrgDoc>("POST", `/transfers/${id}/receive`, dto, {
      context: "admin",
    });
  },
  resolveDiscrepancy(
    id: string,
    dto: { resolution: "accept" | "write_off"; notes?: string | null },
  ) {
    return request<OrgDoc>("POST", `/transfers/${id}/resolve-discrepancy`, dto, {
      context: "admin",
    });
  },
};

export const stockCounts = {
  create(dto: {
    storeId: string;
    scope: string;
    cycleFilter?: { categoryTag?: string | null; variantIds?: string[] } | null;
    notes?: string | null;
  }) {
    return request<OrgDoc>("POST", "/stock-counts", dto, { context: "admin" });
  },
  list(params?: { storeId?: string; status?: string }) {
    return request<unknown>("GET", `/stock-counts${qs(params)}`, undefined, {
      context: "admin",
    }).then((x) => asArray<OrgDoc>(x));
  },
  get(id: string) {
    return request<OrgDoc>("GET", `/stock-counts/${id}`, undefined, {
      context: "admin",
    });
  },
  start(id: string) {
    return request<OrgDoc>("POST", `/stock-counts/${id}/start`, undefined, { context: "admin" });
  },
  submitLines(id: string, entries: { variantId: string; countedQty: number }[]) {
    return request<OrgDoc>(
      "POST",
      `/stock-counts/${id}/submit-lines`,
      { entries },
      { context: "admin" },
    );
  },
  submit(id: string) {
    return request<OrgDoc>("POST", `/stock-counts/${id}/submit`, undefined, { context: "admin" });
  },
  approve(id: string) {
    return request<OrgDoc>("POST", `/stock-counts/${id}/approve`, undefined, { context: "admin" });
  },
};

// ── Suppliers / purchase orders ─────────────────────────────────────────────

export const suppliers = {
  create(dto: {
    companyId: string;
    name: string;
    contactName?: string | null;
    contactEmail?: string | null;
    contactPhone?: string | null;
    countryCode: string;
    currency: string;
    address?: Record<string, string | undefined>;
    taxId?: string | null;
    notes?: string | null;
    status?: string;
  }) {
    return request<OrgDoc>("POST", "/suppliers", dto, { context: "admin" });
  },
  list() {
    return request<unknown>("GET", "/suppliers", undefined, {
      context: "admin",
    }).then((x) => asArray<OrgDoc>(x));
  },
  get(id: string) {
    return request<OrgDoc>("GET", `/suppliers/${id}`, undefined, {
      context: "admin",
    });
  },
  update(id: string, dto: Record<string, unknown>) {
    return request<OrgDoc>("PATCH", `/suppliers/${id}`, dto, {
      context: "admin",
    });
  },
  remove(id: string) {
    return request<void>("DELETE", `/suppliers/${id}`, undefined, {
      context: "admin",
    });
  },
};

export const purchaseOrders = {
  create(dto: {
    supplierId: string;
    storeId: string;
    countryId: string;
    lines: { variantId: string; orderedQty: number; unitCost: number }[];
    landedCosts?: { type: string; amount: number }[];
    currency: string;
    expectedDeliveryDate?: string | null;
    notes?: string | null;
  }) {
    return request<OrgDoc>("POST", "/purchase-orders", dto, {
      context: "admin",
    });
  },
  list(params?: { storeId?: string; status?: string }) {
    return request<unknown>("GET", `/purchase-orders${qs(params)}`, undefined, {
      context: "admin",
    }).then((x) => asArray<OrgDoc>(x));
  },
  get(id: string) {
    return request<OrgDoc>("GET", `/purchase-orders/${id}`, undefined, {
      context: "admin",
    });
  },
  cancel(id: string) {
    return request<OrgDoc>("POST", `/purchase-orders/${id}/cancel`, undefined, {
      context: "admin",
    });
  },
  receive(id: string, dto: { lines: { variantId: string; qtyReceived: number }[] }) {
    return request<OrgDoc>("POST", `/purchase-orders/${id}/receive`, dto, {
      context: "admin",
    });
  },
};

// ── Coupons / sales events / gift cards ─────────────────────────────────────

export const coupons = {
  create(dto: {
    companyId?: string;
    countryId?: string | null;
    storeId?: string | null;
    code: string;
    discountType: string;
    value: number;
    minimumOrderValue?: number;
    maxUses?: number | null;
    maxUsesPerCustomer?: number | null;
    startsAt?: string | null;
    expiresAt?: string | null;
    isActive?: boolean;
  }) {
    return request<OrgDoc>("POST", "/coupons", dto, { context: "admin" });
  },
  list() {
    const companyId = getCompanyId() ?? "";
    return request<unknown>("GET", `/coupons${qs({ companyId })}`, undefined, {
      context: "admin",
    }).then((x) => asArray<OrgDoc>(x));
  },
  update(id: string, dto: Record<string, unknown>) {
    return request<OrgDoc>("PATCH", `/coupons/${id}`, dto, {
      context: "admin",
    });
  },
  remove(id: string) {
    return request<void>("DELETE", `/coupons/${id}`, undefined, {
      context: "admin",
    });
  },
};

export const salesEvents = {
  create(dto: {
    countryId?: string | null;
    storeIds?: string[];
    name: string;
    description?: string | null;
    discountRules?: Record<string, unknown>[];
    stackingCap?: number;
    startAt: string;
    endAt: string;
    timezone: string;
  }) {
    return request<OrgDoc>("POST", "/sales-events", dto, {
      context: "admin",
    });
  },
  list(params?: { status?: string }) {
    return request<unknown>("GET", `/sales-events${qs(params)}`, undefined, {
      context: "admin",
    }).then((x) => asArray<OrgDoc>(x));
  },
  get(id: string) {
    return request<OrgDoc>("GET", `/sales-events/${id}`, undefined, {
      context: "admin",
    });
  },
  update(id: string, dto: Record<string, unknown>) {
    return request<OrgDoc>("PATCH", `/sales-events/${id}`, dto, {
      context: "admin",
    });
  },
  cancel(id: string) {
    return request<OrgDoc>("PATCH", `/sales-events/${id}/cancel`, undefined, { context: "admin" });
  },
};

export const giftCards = {
  issue(dto: {
    code: string;
    companyId: string;
    storeId?: string;
    countryId?: string;
    currency: string;
    initialValue: number;
    expiresAt?: string;
    issuedToCustomerId?: string;
  }) {
    return request<OrgDoc>("POST", "/gift-cards", dto, { context: "admin" });
  },
  getByCode(code: string) {
    return request<OrgDoc>("GET", `/gift-cards/${encodeURIComponent(code)}`, undefined, {
      context: "none",
    });
  },
  redeem(code: string, dto: { appliedAmount: number; orderId: string }) {
    return request<OrgDoc>("POST", `/gift-cards/${encodeURIComponent(code)}/redeem`, dto, {
      context: "admin",
    });
  },
  void(code: string) {
    return request<OrgDoc>("PATCH", `/gift-cards/${encodeURIComponent(code)}/void`, undefined, {
      context: "admin",
    });
  },
};

// ── Group orders / alterations ──────────────────────────────────────────────

export const groupOrders = {
  create(dto: Record<string, unknown>) {
    return request<OrgDoc & { joinUrl?: string }>("POST", "/group-orders", dto, {
      context: "admin",
    });
  },
  list(params?: { storeId?: string; status?: string }) {
    return request<unknown>("GET", `/group-orders${qs(params)}`, undefined, {
      context: "admin",
    }).then((x) => asArray<OrgDoc>(x));
  },
  getByToken(token: string) {
    return request<OrgDoc>("GET", `/group-orders/join/${encodeURIComponent(token)}`, undefined, {
      context: "none",
    });
  },
  get(id: string) {
    return request<OrgDoc>("GET", `/group-orders/${id}`, undefined, {
      context: "admin",
    });
  },
  join(id: string, dto: { name: string; userId?: string; guestEmail?: string }) {
    return request<OrgDoc>("POST", `/group-orders/${id}/join`, dto, {
      context: "none",
    });
  },
  updateMemberSpec(id: string, memberId: string, individualSpec: string) {
    return request<OrgDoc>(
      "PATCH",
      `/group-orders/${id}/member/${memberId}`,
      { individualSpec },
      { context: "admin" },
    );
  },
  close(id: string) {
    return request<OrgDoc>("POST", `/group-orders/${id}/close`, undefined, {
      context: "admin",
    });
  },
};

export const alterations = {
  create(dto: Record<string, unknown>) {
    return request<OrgDoc>("POST", "/alterations", dto, {
      context: "admin",
    });
  },
  list(params?: { storeId?: string; status?: string }) {
    return request<unknown>("GET", `/alterations${qs(params)}`, undefined, {
      context: "admin",
    }).then((x) => asArray<OrgDoc>(x));
  },
  get(id: string) {
    return request<OrgDoc>("GET", `/alterations/${id}`, undefined, {
      context: "admin",
    });
  },
  assign(id: string, staffId: string) {
    return request<OrgDoc>(
      "PATCH",
      `/alterations/${id}/assign`,
      { staffId },
      {
        context: "admin",
      },
    );
  },
  updateStatus(id: string, status: string) {
    return request<OrgDoc>(
      "PATCH",
      `/alterations/${id}/status`,
      { status },
      {
        context: "admin",
      },
    );
  },
};

// ── Loyalty / store credit / support ─────────────────────────────────────────

export const loyalty = {
  myAccount() {
    return request<OrgDoc>("GET", "/loyalty/accounts/me", undefined, {
      context: "customer",
    });
  },
  account(customerId: string) {
    return request<OrgDoc>("GET", `/loyalty/accounts/${customerId}`, undefined, {
      context: "admin",
    });
  },
  redeem(dto: {
    points: number;
    redemptionRateMinorUnits: number;
    storeId?: string;
    countryId?: string;
  }) {
    return request<OrgDoc>("POST", "/loyalty/redeem", dto, {
      context: "customer",
    });
  },
  createEarnRule(dto: {
    storeId?: string;
    countryId?: string;
    triggerEvent: "order_placed" | "referral_completed";
    pointsPerMinorUnit?: number | null;
    fixedPoints?: number | null;
    isActive?: boolean;
  }) {
    return request<OrgDoc>("POST", "/loyalty/earn-rules", dto, {
      context: "admin",
    });
  },
  listEarnRules() {
    return request<unknown>("GET", "/loyalty/earn-rules", undefined, {
      context: "admin",
    }).then((x) => asArray<OrgDoc>(x));
  },
  updateEarnRule(id: string, dto: Record<string, unknown>) {
    return request<OrgDoc>("PATCH", `/loyalty/earn-rules/${id}`, dto, {
      context: "admin",
    });
  },
  generateReferralCode() {
    return request<OrgDoc>("POST", "/loyalty/referral-codes", undefined, {
      context: "customer",
    });
  },
  myReferralCodes() {
    return request<unknown>("GET", "/loyalty/referral-codes/me", undefined, {
      context: "customer",
    }).then((x) => asArray<OrgDoc>(x));
  },
};

/**
 * Manual credit / debit mutations. The read endpoint
 * (GET /customers/:customerId/store-credit) requires a JSON body, which
 * browsers cannot send with GET — the backend needs a query-param variant
 * before a balance column can be wired up.
 */
export const storeCredit = {
  credit(
    customerId: string,
    dto: { storeId: string; countryId: string; amount: number; reason: string },
  ) {
    return request<OrgDoc>("POST", `/customers/${customerId}/store-credit/credit`, dto, {
      context: "admin",
    });
  },
  redeem(
    customerId: string,
    dto: {
      storeId: string;
      countryId: string;
      amount: number;
      reason: string;
      orderId: string | null;
    },
  ) {
    return request<OrgDoc>("POST", `/customers/${customerId}/store-credit/redeem`, dto, {
      context: "customer",
    });
  },
};

export const support = {
  create(dto: {
    storeId: string;
    countryId: string;
    customerId?: string | null;
    orderId?: string | null;
    subject: string;
    description: string;
    channel: "email" | "whatsapp" | "web";
  }) {
    return request<OrgDoc>("POST", "/support-tickets", dto, {
      context: "none",
    });
  },
  list(params?: { storeId?: string; status?: string }) {
    return request<unknown>("GET", `/support-tickets${qs(params)}`, undefined, {
      context: "customer",
    }).then((x) => asArray<OrgDoc>(x));
  },
  get(id: string) {
    return request<OrgDoc>("GET", `/support-tickets/${id}`, undefined, {
      context: "customer",
    });
  },
  updateStatus(
    id: string,
    dto: {
      status: "open" | "in_progress" | "resolved" | "closed";
      staffNotes?: string | null;
    },
  ) {
    return request<OrgDoc>("PATCH", `/support-tickets/${id}`, dto, {
      context: "admin",
    });
  },
  assign(id: string, staffId: string) {
    return request<OrgDoc>(
      "PATCH",
      `/support-tickets/${id}/assign`,
      { staffId },
      { context: "admin" },
    );
  },
};

// ── Accounting / settlements / reports ──────────────────────────────────────

export const accounting = {
  createPeriod(dto: { period: string; storeId?: string; countryId?: string }) {
    return request<OrgDoc>("POST", "/accounting/periods", dto, {
      context: "admin",
    });
  },
  listPeriods() {
    return request<unknown>("GET", "/accounting/periods", undefined, {
      context: "admin",
    }).then((x) => asArray<OrgDoc>(x));
  },
  getPeriod(id: string) {
    return request<OrgDoc>("GET", `/accounting/periods/${id}`, undefined, {
      context: "admin",
    });
  },
  closePeriod(id: string) {
    return request<OrgDoc>("PATCH", `/accounting/periods/${id}/close`, undefined, {
      context: "admin",
    });
  },
  reopenPeriod(id: string) {
    return request<OrgDoc>("PATCH", `/accounting/periods/${id}/reopen`, undefined, {
      context: "admin",
    });
  },
  exportPeriod(id: string) {
    return request<OrgDoc>("GET", `/accounting/periods/${id}/export`, undefined, {
      context: "admin",
    });
  },
  createExpense(dto: {
    storeId: string;
    countryId: string;
    category: string;
    amount: number;
    currency: string;
    supplier?: string;
    receiptUrl?: string;
    description?: string;
  }) {
    return request<OrgDoc>("POST", "/expenses", dto, { context: "admin" });
  },
  listExpenses() {
    return request<unknown>("GET", "/expenses", undefined, {
      context: "admin",
    }).then((x) => asArray<OrgDoc>(x));
  },
  getExpense(id: string) {
    return request<OrgDoc>("GET", `/expenses/${id}`, undefined, {
      context: "admin",
    });
  },
  submitExpense(id: string) {
    return request<OrgDoc>("PATCH", `/expenses/${id}/submit`, undefined, {
      context: "admin",
    });
  },
  approveExpense(id: string) {
    return request<OrgDoc>("PATCH", `/expenses/${id}/approve`, undefined, {
      context: "admin",
    });
  },
  rejectExpense(id: string, rejectionReason: string) {
    return request<OrgDoc>(
      "PATCH",
      `/expenses/${id}/reject`,
      { rejectionReason },
      { context: "admin" },
    );
  },
};

export const settlements = {
  list(params?: { status?: string; gateway?: string }) {
    return request<unknown>("GET", `/settlements${qs(params)}`, undefined, {
      context: "admin",
    }).then((x) => asArray<OrgDoc>(x));
  },
  get(id: string) {
    return request<OrgDoc>("GET", `/settlements/${id}`, undefined, {
      context: "admin",
    });
  },
  resolve(id: string, notes: string) {
    return request<OrgDoc>(
      "PATCH",
      `/settlements/${id}/resolve`,
      { notes },
      {
        context: "admin",
      },
    );
  },
};

export const reports = {
  request(dto: {
    reportType: string;
    scopeType: "store" | "country" | "company";
    scopeId: string;
    dateFrom: string;
    dateTo: string;
  }) {
    return request<OrgDoc>("POST", "/reports", dto, { context: "admin" });
  },
  list() {
    return request<unknown>("GET", "/reports", undefined, {
      context: "admin",
    }).then((x) => asArray<OrgDoc>(x));
  },
  get(id: string) {
    return request<OrgDoc>("GET", `/reports/${id}`, undefined, {
      context: "admin",
    });
  },
};

// ── Newsletters / notifications consent ─────────────────────────────────────

export const campaigns = {
  create(dto: Record<string, unknown>) {
    return request<OrgDoc>("POST", "/campaigns", dto, { context: "admin" });
  },
  list() {
    return request<unknown>("GET", "/campaigns", undefined, {
      context: "admin",
    }).then((x) => asArray<OrgDoc>(x));
  },
  get(id: string) {
    return request<OrgDoc>("GET", `/campaigns/${id}`, undefined, {
      context: "admin",
    });
  },
  update(id: string, dto: Record<string, unknown>) {
    return request<OrgDoc>("PATCH", `/campaigns/${id}`, dto, {
      context: "admin",
    });
  },
  send(id: string) {
    return request<OrgDoc>("POST", `/campaigns/${id}/send`, undefined, {
      context: "admin",
    });
  },
  cancel(id: string) {
    return request<OrgDoc>("POST", `/campaigns/${id}/cancel`, undefined, {
      context: "admin",
    });
  },
};

export const segments = {
  create(dto: Record<string, unknown>) {
    return request<OrgDoc>("POST", "/segments", dto, { context: "admin" });
  },
  get(id: string) {
    return request<OrgDoc>("GET", `/segments/${id}`, undefined, {
      context: "admin",
    });
  },
  update(id: string, dto: Record<string, unknown>) {
    return request<OrgDoc>("PATCH", `/segments/${id}`, dto, {
      context: "admin",
    });
  },
  preview(id: string) {
    return request<OrgDoc>("GET", `/segments/${id}/preview`, undefined, {
      context: "admin",
    });
  },
};

export const newsletters = {
  unsubscribe(token: string) {
    return request<unknown>("GET", `/unsubscribe${qs({ token })}`, undefined, { context: "none" });
  },
};

export const notifications = {
  optIn() {
    return request<{ status: "opted_in" | "opted_out"; email: string }>(
      "POST",
      "/notifications/consent",
      undefined,
      { context: "customer" },
    );
  },
  optOut() {
    return request<{ status: "opted_in" | "opted_out"; email: string }>(
      "DELETE",
      "/notifications/consent",
      undefined,
      { context: "customer" },
    );
  },
};

// ── Delivery / shipments / health ────────────────────────────────────────────

export const delivery = {
  createMethod(dto: {
    countryId: string;
    companyId: string;
    name: string;
    type: string;
    carrier?: string | null;
    estimatedDays: { min: number; max: number };
    isActive?: boolean;
    freeDeliveryThresholdMinorUnits?: number | null;
    currency?: string;
  }) {
    return request<OrgDoc>("POST", "/delivery-methods", dto, {
      context: "admin",
    });
  },
  listMethods() {
    return request<unknown>("GET", "/delivery-methods", undefined, {
      context: "none",
    }).then((x) => asArray<OrgDoc>(x));
  },
  updateMethod(id: string, dto: Record<string, unknown>) {
    return request<OrgDoc>("PATCH", `/delivery-methods/${id}`, dto, {
      context: "admin",
    });
  },
  removeMethod(id: string) {
    return request<void>("DELETE", `/delivery-methods/${id}`, undefined, {
      context: "admin",
    });
  },
  addZone(dto: {
    deliveryMethodId: string;
    countryId: string;
    name: string;
    matchType: string;
    matchValues: string[];
    feeRule: {
      type: string;
      flatFee?: number | null;
      perKgFee?: number | null;
      percentOfValue?: number | null;
    };
    sortOrder?: number;
  }) {
    return request<OrgDoc>("POST", `/delivery-methods/${dto.deliveryMethodId}/zones`, dto, {
      context: "admin",
    });
  },
  updateZone(methodId: string, zoneId: string, dto: Record<string, unknown>) {
    return request<OrgDoc>("PATCH", `/delivery-methods/${methodId}/zones/${zoneId}`, dto, {
      context: "admin",
    });
  },
  calculateFee(dto: {
    deliveryMethodId: string;
    deliveryAddress: { countryCode?: string; region?: string; postalCode?: string };
    weightGrams: number;
    orderValueMinorUnits: number;
  }) {
    return request<Record<string, unknown>>(
      "POST",
      `/delivery-methods/${dto.deliveryMethodId}/calculate-fee`,
      dto,
      { context: "none" },
    );
  },
};

export const shipments = {
  create(dto: {
    orderId: string;
    deliveryMethodId: string;
    carrier?: string | null;
    trackingReference?: string | null;
    trackingUrl?: string | null;
    estimatedDeliveryDate?: string | null;
  }) {
    return request<OrgDoc>("POST", "/shipments", dto, { context: "admin" });
  },
  get(id: string) {
    return request<OrgDoc>("GET", `/shipments/${id}`, undefined, {
      context: "admin",
    });
  },
  updateStatus(
    id: string,
    dto: {
      status: string;
      eventDescription?: string;
      eventLocation?: string | null;
      proofOfDelivery?: string | null;
    },
  ) {
    return request<OrgDoc>("PATCH", `/shipments/${id}/status`, dto, {
      context: "admin",
    });
  },
  addEvent(
    id: string,
    dto: {
      status: string;
      description: string;
      timestamp: string;
      location?: string | null;
    },
  ) {
    return request<OrgDoc>("POST", `/shipments/${id}/events`, dto, {
      context: "admin",
    });
  },
};

export type HealthStatus = {
  status?: string;
  uptime?: number;
  checks?: Record<string, unknown>;
  [key: string]: unknown;
};

export const health = {
  check() {
    return fetch(`${API_ORIGIN}/health`, {
      headers: { accept: "application/json" },
    })
      .then(async (res) => (await res.json().catch(() => ({}))) as HealthStatus)
      .catch(() => ({ status: "unreachable" }) as HealthStatus);
  },
  ready() {
    return fetch(`${API_ORIGIN}/health/ready`, {
      headers: { accept: "application/json" },
    })
      .then(async (res) => ({
        ok: res.ok,
        status: res.status,
        body: (await res.json().catch(() => ({}))) as HealthStatus,
      }))
      .catch(() => ({ ok: false, status: 0, body: {} as HealthStatus }));
  },
};

// ── Admin order actions (v2) ─────────────────────────────────────────────────

export const adminOrdersV2 = {
  fulfil(id: string) {
    return request<OrgDoc>("PATCH", `/admin/orders/${id}/fulfil`, undefined, {
      context: "admin",
    });
  },
  cancel(id: string) {
    return request<OrgDoc>("PATCH", `/admin/orders/${id}/cancel`, undefined, {
      context: "admin",
    });
  },
  toProduction(id: string) {
    return request<OrgDoc>("PATCH", `/admin/orders/${id}/production-stage`, undefined, {
      context: "admin",
    });
  },
};

// ── Admin lookbook (v2) ────────────────────────────────────────────────────────

export const adminLookbookV2 = {
  adminList() {
    return request<unknown>("GET", "/lookbooks", undefined, {
      context: "admin",
    }).then((x) => asArray<OrgDoc>(x));
  },
};

// export const adminOrdersV2 = {
//   fulfil(id: string) {
//     return request<OrgDoc>("PATCH", `/admin/orders/${id}/fulfil`, undefined, {
//       context: "admin",
//     });
//   },
//   cancel(id: string) {
//     return request<OrgDoc>("PATCH", `/admin/orders/${id}/cancel`, undefined, {
//       context: "admin",
//     });
//   },
//   toProduction(id: string) {
//     return request<OrgDoc>("PATCH", `/admin/orders/${id}/production-stage`, undefined, {
//       context: "admin",
//     });
//   },
// };

// Use this instead of the stub adminAnalytics in lib/api.ts.

export const adminAnalyticsV2 = {
  async metrics() {
    const data = await request<Record<string, unknown>>(
      "GET",
      "/admin/analytics/metrics",
      undefined,
      { context: "admin" },
    );
    return {
      totalRevenue: Number(data["revenueBase"] ?? data["totalRevenue"] ?? 0) / 100,
      totalOrders: Number(data["orderCount"] ?? data["totalOrders"] ?? 0),
      avgOrderValue: Number(data["averageOrderBase"] ?? data["avgOrderValue"] ?? 0) / 100,
      pendingOrders: Number(data["pendingCount"] ?? data["pendingOrders"] ?? 0),
      lowStockCount: Number(data["lowStockCount"] ?? 0),
      unitsSold: Number(data["unitsSold"] ?? 0),
    };
  },
  async revenueSeries(months = 7) {
    const data = await request<unknown>(
      "GET",
      `/admin/analytics/revenue-series${qs({ months })}`,
      undefined,
      { context: "admin" },
    );
    const arr = Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
    return arr.map((r) => ({
      month: String(r["month"] ?? ""),
      year: Number(r["year"] ?? 0),
      revenue: Number(r["revenue"] ?? 0) / 100,
      orders: Number(r["orders"] ?? 0),
    }));
  },
  async categoryMix() {
    const data = await request<unknown>("GET", "/admin/analytics/category-mix", undefined, {
      context: "admin",
    });
    const arr = Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
    return arr.map((r) => ({
      name: String(r["name"] ?? ""),
      value: Number(r["value"] ?? 0),
    }));
  },
  async topProducts() {
    const data = await request<unknown>("GET", "/admin/analytics/top-products", undefined, {
      context: "admin",
    });
    const arr = Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
    return arr.map((r) => ({
      productId: String(r["productId"] ?? r["_id"] ?? ""),
      title: String(r["title"] ?? ""),
      revenue: Number(r["revenue"] ?? 0) / 100,
      units: Number(r["units"] ?? 0),
    }));
  },
  async lowStock() {
    const data = await request<unknown>("GET", "/admin/analytics/low-stock", undefined, {
      context: "admin",
    });
    const arr = Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
    return arr.map((r) => ({
      _id: String(r["_id"] ?? ""),
      title: String(r["title"] ?? ""),
      sku: String(r["sku"] ?? ""),
      stock: Number(r["stock"] ?? r["onHand"] ?? 0),
      reserved: Number(r["reserved"] ?? 0),
      categoryName: String(r["storeName"] ?? r["categoryName"] ?? ""),
    }));
  },
};
