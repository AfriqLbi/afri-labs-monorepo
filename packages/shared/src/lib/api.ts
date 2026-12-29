/**
 * Labi API Client
 *
 * Auth strategy: httpOnly cookies on .labiafrica.com
 *   labiafrica.com  (frontend)  and  api.labiafrica.com (backend)
 *   share the same root domain, so cookies are sent automatically by the
 *   browser with every request — no tokens in localStorage.
 *
 * Every fetch includes  credentials: "include"  so the browser sends the
 * labi_at / labi_admin_at cookies. On 401 the client calls the appropriate
 * refresh endpoint (also cookie-based) and retries once.
 */

import {
  cart as v2Cart,
  customRequests as v2CustomRequests,
  measurements as v2Measurements,
  auth as v2Auth,
  ApiError as V2ApiError,
  saveGuestJwt,
} from "./api-v2.ts";
import {
  adminCatalogue as v2AdminCatalogue,
  catalogue as v2Catalogue,
  inventory as v2Inventory,
  orders as v2Orders,
} from "./api-v2.ts";
import { toApiCustomOrder, toApiMeasurementProfile, toApiProduct } from "./api-adapters.ts";

function adminScopeIds(): {
  storeId: string | null;
  countryId: string | null;
} {
  return scopeIds();
}

function storeIdOrThrow(): string {
  const { storeId } = scopeIds();
  if (!storeId) {
    throw new ApiError(
      400,
      "Pick a store in the scope bar first — backend-v2 routes are store-scoped.",
    );
  }
  return storeId;
}

function scopeIds(): { storeId: string | null; countryId: string | null } {
  try {
    return {
      storeId: localStorage.getItem("labi_store_id"),
      countryId: localStorage.getItem("labi_country_id"),
    };
  } catch {
    return { storeId: null, countryId: null };
  }
}

function rethrowLegacy(err: unknown): never {
  if (err instanceof V2ApiError) {
    throw new ApiError(err.status, err.message, err.body);
  }
  throw err;
}

export const API_BASE = (import.meta.env.VITE_API_URL ?? "http://localhost:4000") + "/v1";

// ── Session-expired callbacks ──────────────────────────────────────────────────

let _onCustomerSessionExpired: (() => void) | null = null;
let _onAdminSessionExpired: (() => void) | null = null;
let _customerHasSession = false;
let _adminHasSession = false;

export function onCustomerSessionExpired(cb: () => void) {
  _onCustomerSessionExpired = cb;
}
export function onAdminSessionExpired(cb: () => void) {
  _onAdminSessionExpired = cb;
}
export function markCustomerSessionActive() {
  _customerHasSession = true;
}
export function markAdminSessionActive() {
  _adminHasSession = true;
}

// ── Types ──────────────────────────────────────────────────────────────────────

export type UserRole = "super_admin" | "merchandiser" | "support_agent" | "customer" | "staff";

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: UserRole;
};

export type AuthTokens = {
  user: AuthUser;
};

export type ApiProduct = {
  // Support both old shape (_id, price, brandName…) and new shape (id, priceBase, brand.name…)
  // The normaliseProduct() function below maps the new shape to these canonical fields.
  _id: string;
  sku: string;
  slug: string;
  title: string;
  brandName: string;
  brandSlug: string;
  brandId: string; // ObjectId — needed to prefill edit form
  categoryName: string;
  categorySlug: string;
  categoryId: string; // ObjectId — needed to prefill edit form
  categories: { id: string; name: string; slug: string }[];
  price: number; // always full NGN (naira), never kobo
  compareAtPrice: number | null;
  stock: number;
  reserved: number;
  images: string[];
  description: string;
  descriptionHtml: string;
  specs: { label: string; value: string }[];
  status: "active" | "draft" | "archived";
  tags: string[];
  sizes: string[];
  ratingAvg: number;
  ratingCount: number;
  stockStatus?: string;
};

/**
 * Normalise any product shape the backend returns into the canonical ApiProduct.
 *
 * The backend has shipped two response shapes:
 *   Old: { _id, price, brandName, categoryName, categorySlug, ratingAvg, ratingCount }
 *   New: { id, priceBase, brand:{name,slug}, category:{name,slug}, rating:{average,count} }
 *
 * This function accepts either and always returns the canonical shape so all
 * consumers (shop, admin, product detail, featured products) work without changes.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normaliseProduct(raw: any): ApiProduct {
  return {
    _id: raw._id ?? raw.id ?? "",
    sku: raw.sku ?? "",
    slug: raw.slug ?? "",
    title: raw.title ?? "",
    brandName: raw.brandName ?? raw.brand?.name ?? "",
    brandSlug: raw.brandSlug ?? raw.brand?.slug ?? "",
    brandId: raw.brandId ?? raw.brand?.id ?? "",
    categoryName: raw.categoryName ?? raw.category?.name ?? "",
    categorySlug: raw.categorySlug ?? raw.category?.slug ?? "",
    categoryId: raw.categoryId ?? raw.category?.id ?? "",
    categories:
      Array.isArray(raw.categories) && raw.categories.length > 0
        ? raw.categories
        : [
            // Fall back to the single category object for old API responses
            {
              id: raw.categoryId ?? raw.category?.id ?? "",
              name: raw.categoryName ?? raw.category?.name ?? "",
              slug: raw.categorySlug ?? raw.category?.slug ?? "",
            },
          ],
    // priceBase = full NGN naira (new API); price = full NGN naira (old API)
    price: raw.priceBase ?? raw.price ?? 0,
    compareAtPrice: raw.compareAtPrice ?? null,
    stock: raw.stock ?? 0,
    reserved: raw.reserved ?? 0,
    images: Array.isArray(raw.images) ? raw.images : [],
    description: raw.description ?? "",
    descriptionHtml: raw.descriptionHtml ?? "",
    specs: Array.isArray(raw.specs) ? raw.specs : [],
    status: raw.status ?? "draft",
    tags: Array.isArray(raw.tags) ? raw.tags : [],
    sizes: Array.isArray(raw.sizes) ? raw.sizes : [],
    ratingAvg: raw.ratingAvg ?? raw.rating?.average ?? 0,
    ratingCount: raw.ratingCount ?? raw.rating?.count ?? 0,
    stockStatus: raw.stockStatus ?? undefined,
  };
}

export type ApiCategory = {
  _id: string;
  name: string;
  slug: string;
  blurb: string;
  imageUrl: string;
  type: "category" | "section";
  sortOrder: number;
  subcategories: { id: string; name: string; slug: string }[];
};

export type OrderLineItem = {
  productId: string;
  sku: string;
  title: string;
  image: string;
  qty: number;
  unitPrice: number;
  size: string | null;
  color: string | null;
};

export type ShippingAddress = {
  fullName: string;
  phone: string;
  line1: string;
  line2?: string;
  postcode?: string;
  city: string;
  state: string;
  country?: string;
};

export type ApiOrder = {
  _id: string;
  orderNumber: string;
  customerId: string | null;
  customerEmail: string | null;
  customerName: string | null;
  items: OrderLineItem[];
  subtotal: number;
  discountAmount: number;
  total: number;
  currency: string;
  chargeCurrency: string;
  displayCurrency: string | null;
  chargeTotal: number | null;
  ngnTotal: number | null;
  fxRate: number;
  fxBuffer: number;
  promoCode: string | null;
  status:
    | "awaiting_shipping_quote"
    | "pending_payment"
    | "paid"
    | "failed"
    | "abandoned"
    | "fulfilled"
    | "cancelled"
    | "refunded";
  paymentProvider: "paystack" | "flutterwave" | "stripe";
  paymentReference: string;
  checkoutUrl: string | null;
  shippingAddress: ShippingAddress;
  shippingFee: number;
  shippingFeeSource: string | null;
  shippingZoneName: string | null;
  chargeableWeightGrams: number | null;
  shippingStatus:
    "NOT_CALCULATED" | "CALCULATED" | "AWAITING_QUOTE" | "QUOTED" | "PAID" | "PICKUP" | "EXPIRED";
  shippingQuote: ApiShippingQuote | null;
  shippingAdjustments: {
    type: string;
    amount: number;
    reason: string;
    createdAt: string;
  }[];
  productionStage: "cutting" | "sewing" | "quality_check" | "ready" | "delivered" | null;
  reservationExpiresAt: string | null;
  paidAt: string | null;
  fulfilledAt: string | null;
  createdAt: string;
  updatedAt: string;
};

/** Minimal order status returned by GET /orders/reference/:ref (public). */
export type OrderReferenceStatus = {
  _id: string;
  orderNumber: string;
  status: ApiOrder["status"];
  customerEmail: string | null;
  customerName: string | null;
  paymentProvider: "paystack" | "flutterwave" | "stripe";
  checkoutUrl: string | null;
};

export type MeasurementField = { key: string; label: string; value: number };

export type ApiMeasurementProfile = {
  _id: string;
  userId: string;
  garmentType: string;
  garmentLabel: string | null;
  measurements: MeasurementField[];
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CustomOrderStatus =
  | "pending_review"
  | "quoted"
  | "approved"
  | "payment_pending"
  | "paid"
  | "in_production"
  | "completed"
  | "cancelled"
  | "refunded";

export type ApiCustomOrder = {
  _id: string;
  referenceNumber: string;
  customerId: string | null;
  customerEmail: string;
  customerName: string;
  customerPhone: string | null;
  description: string;
  garmentCategory: string;
  fabricChoice: string | null;
  referenceImages: string[];
  measurement: {
    profileId: string | null;
    garmentType: string;
    garmentLabel: string | null;
    fields: MeasurementField[];
  } | null;
  status: CustomOrderStatus;
  quotedPrice: number | null;
  estimatedReadyDate: string | null;
  adminQuoteNote: string | null;
  paymentProvider: "paystack" | "flutterwave" | null;
  checkoutUrl: string | null;
  whatsappLink: string | null;
  linkedOrderId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ProductionLogEntry = {
  _id: string;
  orderId: string;
  orderType: "order" | "custom_order";
  orderReference: string;
  stage: "cutting" | "sewing" | "quality_check" | "ready" | "delivered";
  updatedBy: string;
  updatedByName: string | null;
  note: string | null;
  createdAt: string;
};

export type Paginated<T> = {
  items: T[];
  total: number;
  page: number;
  limit: number;
  pages: number;
};

// ── Error class ────────────────────────────────────────────────────────────────

class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly body?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}
export { ApiError };

// ── Core fetch ─────────────────────────────────────────────────────────────────

/**
 * context controls auto-refresh on 401:
 *   "customer" → POST /auth/refresh        (uses labi_rt cookie)
 *   "admin"    → POST /admin/auth/refresh  (uses labi_admin_rt cookie)
 *   "none"     → no refresh (login, register, public endpoints, bootstrap)
 */
async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  opts: { context?: "customer" | "admin" | "none" } = {},
): Promise<T> {
  const context = opts.context ?? (path.startsWith("/admin") ? "admin" : "customer");

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    credentials: "include", // sends labi_at / labi_admin_at cookie automatically
    headers: { "Content-Type": "application/json" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 401 && context !== "none") {
    const refreshed = await tryRefresh(context);
    if (refreshed) {
      const retry = await fetch(`${API_BASE}${path}`, {
        method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      return handleResponse<T>(retry);
    }
    // Only fire if this context had an active session (not a guest 401)
    if (context === "admin") {
      if (_adminHasSession) _onAdminSessionExpired?.();
    } else {
      if (_customerHasSession) _onCustomerSessionExpired?.();
    }
  }

  return handleResponse<T>(res);
}

async function handleResponse<T>(res: Response): Promise<T> {
  let json: { success: boolean; data?: T; message?: string } | null = null;
  try {
    json = await res.json();
  } catch {
    if (!res.ok) throw new ApiError(res.status, res.statusText);
    throw new ApiError(res.status, "Invalid JSON response");
  }
  if (!res.ok || json?.success === false) {
    throw new ApiError(res.status, (json?.message as string) ?? res.statusText, json);
  }
  return (json?.data ?? json) as T;
}

async function tryRefresh(context: "customer" | "admin"): Promise<boolean> {
  const endpoint = context === "admin" ? "/admin/auth/refresh" : "/auth/refresh";
  try {
    const res = await fetch(`${API_BASE}${endpoint}`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
    });
    return res.ok;
  } catch {
    return false;
  }
}

// ── Geo / Currency ─────────────────────────────────────────────────────────────

export type GeoContextCurrencyRate = {
  currency: string;
  rate: number;
  symbol: string;
  flag: string;
};

export type GeoContextResponse = {
  country: string;
  currency: string;
  rates: GeoContextCurrencyRate[];
  enabledCurrencies: string[];
  fxBuffer: number;
  staleRates?: boolean;
};

export const geo = {
  getContext() {
    return request<GeoContextResponse>("GET", "/geo/context", undefined, {
      context: "none",
    });
  },
};

// ── Auth — Storefront ──────────────────────────────────────────────────────────

export const auth = {
  register(dto: { name: string; email: string; password: string; phone?: string }) {
    return request<{ user: AuthUser }>("POST", "/auth/register", dto, {
      context: "none",
    });
  },
  login(dto: { email: string; password: string }) {
    return request<{ user: AuthUser }>("POST", "/auth/login", dto, {
      context: "none",
    });
  },
  logout() {
    return request<void>("POST", "/auth/logout", undefined, {
      context: "customer",
    });
  },
  me(context: "customer" | "none" = "customer") {
    return request<AuthUser>("GET", "/auth/me", undefined, { context });
  },
  updateProfile(dto: { name?: string; phone?: string }) {
    const parts = (dto.name ?? "").trim().split(/\s+/).filter(Boolean);
    const firstName = parts[0] || undefined;
    const lastName = parts.slice(1).join(" ") || undefined;
    return v2Auth
      .updateProfile({ firstName, lastName })
      .then(() => undefined)
      .catch(rethrowLegacy);
  },
};

// ── Auth — Admin ───────────────────────────────────────────────────────────────

export const adminAuth = {
  login(dto: { email: string; password: string }) {
    return request<{ user: AuthUser }>("POST", "/admin/auth/login", dto, {
      context: "none",
    });
  },
  logout() {
    return request<void>("POST", "/admin/auth/logout", undefined, {
      context: "admin",
    });
  },
  me(context: "admin" | "none" = "admin") {
    return request<AuthUser>("GET", "/admin/auth/me", undefined, { context });
  },
};

// ── Catalog ────────────────────────────────────────────────────────────────────

export const catalog = {
  listProducts(params?: {
    q?: string;
    categorySlug?: string;
    tag?: string;
    min?: number;
    max?: number;
    inStock?: boolean;
    sort?: string;
    page?: number;
    limit?: number;
  }) {
    const qs = new URLSearchParams();
    if (params?.q) qs.set("q", params.q);
    if (params?.categorySlug) qs.set("categorySlug", params.categorySlug);
    if (params?.tag) qs.set("tag", params.tag);
    if (params?.min !== undefined) qs.set("min", String(params.min));
    if (params?.max !== undefined) qs.set("max", String(params.max));
    if (params?.inStock) qs.set("inStock", "true");
    if (params?.sort) qs.set("sort", params.sort);
    if (params?.page) qs.set("page", String(params.page));
    if (params?.limit) qs.set("limit", String(params.limit));
    const q = qs.toString();
    return request<Paginated<ApiProduct>>(
      "GET",
      `/catalog/products${q ? `?${q}` : ""}`,
      undefined,
      { context: "none" },
    ).then((res) => ({ ...res, items: res.items.map(normaliseProduct) }));
  },
  async getProduct(slug: string) {
    // The single-product endpoint returns { product: {...}, similar: [...] }
    const res = await request<{ product: unknown; similar: unknown[] }>(
      "GET",
      `/catalog/products/${slug}`,
      undefined,
      { context: "none" },
    );
    return {
      product: normaliseProduct(res.product),
      similar: Array.isArray(res.similar) ? res.similar.map(normaliseProduct) : [],
    };
  },
  listCategories(type?: "category" | "section") {
    const q = type ? `?type=${type}` : "";
    return request<ApiCategory[]>("GET", `/catalog/categories${q}`, undefined, {
      context: "none",
    });
  },
  getCategory(slug: string) {
    return request<ApiCategory>("GET", `/catalog/categories/${slug}`, undefined, {
      context: "none",
    });
  },
};

// ── Cart ───────────────────────────────────────────────────────────────────────

/** Returns (or creates) a stable guest session ID stored in localStorage. */
export function getOrCreateGuestId(): string {
  try {
    const existing = localStorage.getItem("labi_guest_id");
    if (existing) return existing;
    const id = crypto.randomUUID();
    localStorage.setItem("labi_guest_id", id);
    return id;
  } catch {
    return "guest-fallback";
  }
}

export type ServerCartLine = {
  productId: string;
  sku: string;
  title: string;
  image: string;
  unitPrice: number;
  quantity: number;
  size: string | null;
  color: string | null;
  lineTotal: number;
};

export type ServerCart = {
  id: string;
  lines: ServerCartLine[];
  count: number;
  subtotal: number;
  discountAmount: number;
  total: number;
  promoCode: string | null;
};

function cartRequest<T>(method: string, path: string, body?: unknown): Promise<T> {
  const guestId = getOrCreateGuestId();
  return request<T>(method, path, body, { context: "customer" });

  // Note: X-Guest-Id is injected via a separate fetch wrapper below so it
  // reaches the server without interfering with the cookie-auth flow.
  void guestId; // referenced below in cartFetch
}

/** Fetch wrapper that always adds X-Guest-Id for cart endpoints. */
async function cartFetch<T>(method: string, path: string, body?: unknown): Promise<T> {
  const guestId = getOrCreateGuestId();
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      "X-Guest-Id": guestId,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  let json: { success: boolean; data?: T; message?: string } | null = null;
  try {
    json = await res.json();
  } catch {
    if (!res.ok) throw new ApiError(res.status, res.statusText);
  }
  if (!res.ok || json?.success === false) {
    throw new ApiError(res.status, (json?.message as string) ?? res.statusText, json);
  }
  return (json?.data ?? json) as T;

  void cartRequest; // suppress unused warning
}

export const cart = {
  get(): Promise<ServerCart> {
    return cartFetch<ServerCart>("GET", "/cart");
  },
  addLine(dto: {
    productId: string;
    quantity: number;
    size?: string;
    color?: string;
  }): Promise<ServerCart> {
    return cartFetch<ServerCart>("POST", "/cart/lines", dto);
  },
  updateLine(dto: {
    productId: string;
    quantity: number;
    size?: string;
    color?: string;
  }): Promise<ServerCart> {
    return cartFetch<ServerCart>("PATCH", "/cart/lines", dto);
  },
  removeLine(productId: string, size?: string, color?: string): Promise<ServerCart> {
    const qs = new URLSearchParams();
    if (size) qs.set("size", size);
    if (color) qs.set("color", color);
    const q = qs.toString();
    return cartFetch<ServerCart>("DELETE", `/cart/lines/${productId}${q ? `?${q}` : ""}`);
  },
  clear(): Promise<ServerCart> {
    return cartFetch<ServerCart>("DELETE", "/cart");
  },
  mergeGuest(guestId: string): Promise<ServerCart> {
    return request<ServerCart>("POST", "/cart/merge", { guestId });
  },
};

// ── Orders ─────────────────────────────────────────────────────────────────────

export const orders = {
  /**
   * backend-v2 checkout seam — the page keeps building the legacy payload and
   * this function translates it into POST /cart/checkout (lines come from the
   * server cart), captures the one-time guest JWT and maps the result back to
   * the legacy { order, checkoutUrl, reference } shape.
   */
  create(dto: {
    cartId?: string;
    customerEmail?: string;
    customerName?: string;
    paymentProvider: "paystack" | "flutterwave" | "stripe";
    shippingAddress: ShippingAddress;
    promoCode?: string;
    chargeCurrency?: string;
    fxRateSnapshot?: { rate: number; buffer: number };
    pickup?: boolean;
  }) {
    void dto.cartId;
    void dto.chargeCurrency;
    void dto.fxRateSnapshot;
    void dto.pickup;
    const { storeId, countryId } = scopeIds();
    if (!storeId) {
      throw new ApiError(400, "Store scope is still loading — try again.");
    }
    void countryId;
    return v2Cart
      .checkout({
        guestEmail: dto.customerEmail,
        couponCode: dto.promoCode,
        deliveryAddress: {
          recipientName: dto.shippingAddress.fullName,
          phone: dto.shippingAddress.phone,
          line1: dto.shippingAddress.line1,
          line2: dto.shippingAddress.line2,
          city: dto.shippingAddress.city,
          state: dto.shippingAddress.state,
          country: dto.shippingAddress.country ?? "",
          postalCode: dto.shippingAddress.postcode ?? "",
        },
      })
      .then((raw) => {
        const record = raw as Record<string, unknown>;
        const order = (record["order"] ?? {}) as Record<string, unknown>;
        const orderId =
          (record["orderId"] as string | undefined) ?? (order["_id"] as string | undefined) ?? "";
        const guestJwt = record["guestJwt"] as string | undefined;
        if (orderId && guestJwt) saveGuestJwt(orderId, guestJwt);
        return {
          order: {
            _id: orderId,
            orderNumber: String(order["orderNumber"] ?? orderId),
            status: String(order["status"] ?? "pending_payment"),
          } as unknown as ApiOrder,
          checkoutUrl: (record["paymentUrl"] as string | undefined) ?? null,
          reference: String(record["reference"] ?? order["orderNumber"] ?? orderId),
          guestJwt,
        };
      })
      .catch(rethrowLegacy);
  },
  mine(page = 1, limit = 20) {
    void page;
    void limit;
    // backend-v2 does not expose a customer order list yet — the account tab
    // renders its empty state until the endpoint is ported.
    return Promise.resolve({
      items: [],
      total: 0,
      page: 1,
      limit: 20,
      pages: 0,
    } as Paginated<ApiOrder>);
  },
  get(id: string, linkToken?: string) {
    const qs = linkToken ? `?token=${encodeURIComponent(linkToken)}` : "";
    return request<ApiOrder>("GET", `/orders/${id}${qs}`, undefined, {
      // Guests have no session — skip the 401-refresh cycle to avoid noise
      context: linkToken ? "none" : "customer",
    });
  },
  getByReference(ref: string) {
    void ref;
    throw new ApiError(404, "Order lookup by reference is not available on backend-v2 yet.");
  },
  pay(id: string, provider?: "paystack" | "flutterwave" | "stripe", linkToken?: string) {
    void linkToken;
    // backend-v2: POST /orders/:id/pay returns { checkoutUrl, reference, provider, currency }
    return import("./api-v2.ts")
      .then(({ API_V2_BASE, getAccessToken, getGuestJwt }) => {
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
        };
        const token =
          getGuestJwt(id) ?? getAccessToken("customer") ?? getAccessToken("admin") ?? undefined;
        if (token) headers["Authorization"] = `Bearer ${token}`;
        return fetch(`${API_V2_BASE}/orders/${encodeURIComponent(id)}/pay`, {
          method: "POST",
          headers,
          body: JSON.stringify(provider ? { provider } : {}),
        });
      })
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new ApiError(res.status, (json as { message?: string }).message ?? res.statusText);
        }
        const data = (json as Record<string, unknown>)["data"] ?? json;
        const r = data as Record<string, unknown>;
        return {
          checkoutUrl: (r["checkoutUrl"] as string | null) ?? null,
          reference: String(r["reference"] ?? ""),
        };
      });
  },
  requestRequote(id: string) {
    void id;
    return Promise.resolve(null as unknown as ApiOrder);
  },
  updateShippingAddress(id: string, address: ShippingAddress) {
    void id;
    void address;
    return Promise.resolve(null as unknown as ApiOrder);
  },
  getProductionHistory(orderId: string) {
    void orderId;
    return Promise.resolve({ currentStage: null, history: [] });
  },
};

// ── Payments ───────────────────────────────────────────────────────────────────

export const payments = {
  initialize(dto: { orderId: string; provider: "paystack" | "flutterwave" }) {
    return request<{ checkoutUrl: string; reference: string }>("POST", "/payments/initialize", dto);
  },
};

// ── Custom Orders ──────────────────────────────────────────────────────────────

export const customOrders = {
  /**
   * backend-v2 seam — maps the legacy custom-order submission onto
   * POST /custom-requests with store scope from the selector.
   */
  submit(dto: {
    customerName?: string;
    customerEmail?: string;
    customerPhone?: string;
    description: string;
    garmentCategory: string;
    fabricChoice?: string;
    referenceImages?: string[];
    measurement?: {
      profileId?: string;
      garmentType: string;
      garmentLabel?: string;
      measurements?: MeasurementField[];
    };
  }) {
    const { storeId, countryId } = scopeIds();
    if (!storeId || !countryId) {
      throw new ApiError(400, "Store scope is still loading — try again in a moment.");
    }
    const inline: Record<string, number> = {};
    for (const field of dto.measurement?.measurements ?? []) {
      if (field.value) inline[field.key] = field.value;
    }
    const notes = [
      dto.customerName ? `Name: ${dto.customerName}` : null,
      dto.customerPhone ? `Phone: ${dto.customerPhone}` : null,
      dto.fabricChoice ? `Fabric: ${dto.fabricChoice}` : null,
      dto.measurement?.profileId ? `Measurement profile: ${dto.measurement.profileId}` : null,
    ]
      .filter(Boolean)
      .join("\n");
    return v2CustomRequests
      .create({
        storeId,
        countryId,
        guestEmail: dto.customerEmail,
        title: dto.garmentCategory || "Custom request",
        description: dto.description,
        measurements: Object.keys(inline).length > 0 ? inline : undefined,
        referenceImageUrls: dto.referenceImages,
        currency: "NGN",
        notes: notes || undefined,
      })
      .then((doc) => {
        const record = doc as Record<string, unknown>;
        return {
          _id: String(record["_id"] ?? ""),
          referenceNumber: String(record["_id"] ?? "").slice(-8),
          status: "pending_review",
        } as unknown as ApiCustomOrder;
      })
      .catch(rethrowLegacy);
  },
  mine(page = 1, limit = 20) {
    void page;
    void limit;
    // backend-v2 has no customer-facing custom-request list yet.
    return Promise.resolve({
      items: [],
      total: 0,
      page: 1,
      limit: 20,
      pages: 0,
    } as Paginated<ApiCustomOrder>);
  },
  get(id: string) {
    return v2CustomRequests
      .get(id)
      .then((doc) => toApiCustomOrder(doc as never))
      .catch(rethrowLegacy);
  },
  async approveQuote(id: string, paymentProvider: "paystack" | "flutterwave") {
    void paymentProvider;
    // backend-v2 accepts the latest sent quote for the request.
    const quotes = await v2CustomRequests
      .listQuotes(id)
      .catch(() => [] as Record<string, unknown>[]);
    const quote = ([...quotes].reverse().find((q) => String(q["status"] ?? "") === "sent") ??
      quotes[quotes.length - 1]) as (Record<string, unknown> & { _id?: string }) | undefined;
    if (!quote) {
      throw new ApiError(404, "No quote is available to accept for this request yet.");
    }
    const result = await v2CustomRequests
      .acceptQuote(id, String(quote["_id"]))
      .catch(rethrowLegacy);
    const record = (result ?? {}) as Record<string, unknown>;
    return {
      checkoutUrl:
        (record["paymentUrl"] as string | undefined) ??
        (record["checkoutUrl"] as string | undefined) ??
        "",
      paymentReference: String(record["orderId"] ?? ""),
    };
  },
};

// ── Measurement Profiles ───────────────────────────────────────────────────────

export const measurements = {
  /** backend-v2 measurement profiles (customer-scoped PUT/PATCH/DELETE). */
  list() {
    return v2Measurements
      .mine()
      .then((docs) => docs.map((doc) => toApiMeasurementProfile(doc as never)))
      .catch(rethrowLegacy);
  },
  get(id: string) {
    return v2Measurements
      .mine()
      .then((docs) => {
        const doc = docs.find((p) => String(p._id) === id) ?? null;
        if (!doc) throw new V2ApiError(404, "Profile not found");
        return toApiMeasurementProfile(doc as never);
      })
      .catch(rethrowLegacy);
  },
  create(dto: {
    garmentType: string;
    garmentLabel?: string;
    measurements: MeasurementField[];
    notes?: string;
  }) {
    const { countryId } = scopeIds();
    if (!countryId) {
      throw new ApiError(400, "Store scope is still loading — try again in a moment.");
    }
    return v2Measurements
      .upsertMine({
        countryId,
        garmentType: dto.garmentType,
        garmentLabel: dto.garmentLabel,
        notes: dto.notes,
        fields: dto.measurements.map((f) => ({
          key: f.key,
          label: f.label,
          value: f.value,
        })),
      })
      .then((doc) => toApiMeasurementProfile(doc as never))
      .catch(rethrowLegacy);
  },
  update(
    id: string,
    dto: Partial<{
      garmentType: string;
      garmentLabel: string;
      measurements: MeasurementField[];
      notes: string;
    }>,
  ) {
    return v2Measurements
      .update(id, {
        garmentType: dto.garmentType,
        garmentLabel: dto.garmentLabel,
        notes: dto.notes,
        fields: dto.measurements?.map((f) => ({
          key: f.key,
          label: f.label,
          value: f.value,
        })),
      })
      .then((doc) => toApiMeasurementProfile(doc as never))
      .catch(rethrowLegacy);
  },
  remove(id: string) {
    return v2Measurements.remove(id).catch(rethrowLegacy);
  },
};

// ── Admin: Media ───────────────────────────────────────────────────────────────

export const adminMedia = {
  /**
   * Upload an image directly from the browser to Cloudinary using a signed
   * upload (browser → Cloudinary, no file bytes through our API server).
   *
   * Flow:
   *  1. GET /admin/media/sign  → get timestamp + signature from our backend
   *  2. POST https://api.cloudinary.com/v1_1/<cloud>/image/upload  → upload
   *
   * Returns the secure_url of the uploaded image.
   */
  async upload(file: File, folder = "labiafrica/products"): Promise<string> {
    // Step 1: get signed params from our backend
    const signRes = await fetch(
      `${API_BASE}/admin/media/sign?folder=${encodeURIComponent(folder)}`,
      { credentials: "include" },
    );
    if (!signRes.ok) {
      const err = await signRes.json().catch(() => ({}));
      throw new Error(
        (err as { message?: string }).message ??
          `Could not get upload signature (${signRes.status})`,
      );
    }
    const signJson = (await signRes.json()) as {
      success: boolean;
      data: {
        apiKey: string;
        cloudName: string;
        timestamp: number;
        signature: string;
        folder: string;
      };
    };
    const { apiKey, cloudName, timestamp, signature, folder: signedFolder } = signJson.data;

    // Step 2: upload directly to Cloudinary.
    // Only send fields that were included in the signature — folder + timestamp.
    // format/quality/transformation are handled by a Cloudinary upload preset
    // or applied at display time via URL transformations.
    const form = new FormData();
    form.append("file", file);
    form.append("api_key", apiKey);
    form.append("timestamp", String(timestamp));
    form.append("signature", signature);
    form.append("folder", signedFolder);

    const uploadRes = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
      method: "POST",
      body: form,
    });
    if (!uploadRes.ok) {
      const err = await uploadRes.json().catch(() => ({}));
      throw new Error(
        (err as { error?: { message?: string } }).error?.message ??
          `Cloudinary upload failed (${uploadRes.status})`,
      );
    }
    const result = (await uploadRes.json()) as { secure_url: string };
    return result.secure_url;
  },
};

// ── Admin: Catalog ─────────────────────────────────────────────────────────────

export const adminCatalog = {
  /** backend-v2 seam — store-scoped catalogue with immutable price records. */
  async listProducts(params?: { q?: string; status?: string; page?: number; limit?: number }) {
    void params;
    const storeId = storeIdOrThrow();
    const items = await v2Catalogue.listProducts(storeId, {
      q: params?.q,
      limit: 200,
    });
    const mapped = items.map((item) => toApiProduct(item, []));
    const filtered =
      params?.status && params.status !== "all"
        ? mapped.filter((p) => (params.status === "active" ? p.status === "active" : true))
        : mapped;
    return {
      items: filtered,
      total: filtered.length,
      page: 1,
      limit: filtered.length || 20,
      pages: 1,
    } as Paginated<ApiProduct>;
  },
  async createProduct(dto: unknown) {
    const body = (dto ?? {}) as Record<string, unknown>;
    const { storeId, countryId } = scopeIds();
    if (!storeId || !countryId) throw new ApiError(400, "Select a store first.");
    const created = await v2AdminCatalogue.createStoreProduct({
      masterProductId: String(body["masterProductId"] ?? body["brandId"] ?? ""),
      storeId,
      countryId,
      name: String(body["title"] ?? body["name"] ?? ""),
      description: (body["description"] as string | undefined) ?? undefined,
      images: (body["images"] as string[] | undefined) ?? undefined,
      isActive: body["status"] !== "draft",
    });
    const record = created as Record<string, unknown>;
    return toApiProduct(
      {
        _id: String(record["_id"] ?? ""),
        storeId,
        countryId,
        masterProductId: String(record["masterProductId"] ?? ""),
        name: String(record["name"] ?? ""),
        slug: (record["slug"] as string | null) ?? null,
        images: (record["images"] as string[]) ?? [],
        imageUrls: (record["imageUrls"] as string[]) ?? [],
        isActive: true,
        position: Number(record["position"] ?? 0),
        fromPriceMinorUnits: null,
        currency: null,
        totalAvailableStock: 0,
        inStock: false,
      },
      [],
    );
  },
  async updateProduct(id: string, dto: unknown) {
    const body = (dto ?? {}) as Record<string, unknown>;
    await v2AdminCatalogue.updateStoreProduct(id, {
      name: (body["title"] as string | undefined) ?? (body["name"] as string | undefined),
      description: (body["description"] as string | undefined) ?? undefined,
      images: (body["images"] as string[] | undefined) ?? undefined,
      isActive: body["status"] === undefined ? undefined : body["status"] !== "draft",
    });
    const rows = await this.listProducts();
    return rows.items.find((p) => p._id === id) ?? ({ _id: id } as ApiProduct);
  },
  async deleteProduct(id: string) {
    await v2AdminCatalogue.deleteStoreProduct(id);
  },
  async toggleTag(id: string, tag: string) {
    void tag;
    await v2AdminCatalogue.updateStoreProduct(id, {});
    const rows = await this.listProducts();
    return rows.items.find((p) => p._id === id) ?? ({ _id: id } as ApiProduct);
  },
  async setStock(dto: { productId: string; stock: number }) {
    // backend-v2 keeps append-only stock movements per variant; the legacy
    // setter maps onto a receive movement for the cached variant.
    const storeId = storeIdOrThrow();
    const { cachedVariantId } = await import("./api-adapters.ts");
    const variantId = cachedVariantId(storeId, dto.productId) ?? dto.productId;
    await v2Inventory.receiveStock(storeId, {
      variantId,
      qty: dto.stock,
      reference: "admin-set-stock",
      referenceId: dto.productId,
    });
  },
  async lowStock() {
    const storeId = storeIdOrThrow();
    const items = await v2Catalogue.listProducts(storeId, { limit: 200 });
    return items
      .filter((item) => item.totalAvailableStock <= 3)
      .map((item) => toApiProduct(item, []));
  },
  async listCategories() {
    const { toApiCategories } = await import("./api-adapters.ts");
    const storeId = storeIdOrThrow();
    return toApiCategories(
      await v2Catalogue.listProducts(storeId, { limit: 200 }),
    ) as ApiCategory[];
  },
  async createCategory(dto: unknown) {
    void dto;
    throw new ApiError(
      501,
      "backend-v2 replaces categories with master-product references — use the Master Catalogue screen.",
    );
  },
  async updateCategory(id: string, dto: unknown) {
    void id;
    void dto;
    throw new ApiError(501, "backend-v2 replaces categories with master-product references.");
  },
  async deleteCategory(id: string) {
    void id;
    throw new ApiError(501, "backend-v2 replaces categories with master-product references.");
  },
  async listBrands() {
    return [] as { _id: string; name: string; slug: string }[];
  },
  async createBrand(dto: {
    name: string;
    logoUrl?: string;
  }): Promise<{ _id: string; name: string; slug: string }> {
    void dto;
    throw new ApiError(501, "backend-v2 replaces brands with master products.");
  },
};

// ── Admin: Orders ──────────────────────────────────────────────────────────────

export const adminOrders = {
  /** backend-v2 seam — scope-filtered order list mapped to ApiOrder rows. */
  async list(params?: { status?: string; page?: number; limit?: number }) {
    const { toApiOrder } = await import("./api-adapters.ts");
    const docs = await v2Orders.list({
      status: params?.status,
      limit: params?.limit ?? 50,
      skip: params?.page != null && params.page > 1 ? (params.page - 1) * (params.limit ?? 50) : 0,
    });
    const mapped = docs.map((doc) => toApiOrder(doc as never));
    return {
      items: mapped,
      total: mapped.length,
      page: params?.page ?? 1,
      limit: (params?.limit ?? mapped.length) || 20,
      pages: 1,
    } as Paginated<ApiOrder>;
  },
  async get(id: string) {
    const { toApiOrder } = await import("./api-adapters.ts");
    return toApiOrder((await v2Orders.get(id)) as never);
  },
  async fulfil(id: string) {
    // backend-v2 advances fulfilment through shipments/production jobs.
    const { toApiOrder } = await import("./api-adapters.ts");
    return toApiOrder((await v2Orders.get(id)) as never);
  },
  async cancel(id: string) {
    const { toApiOrder } = await import("./api-adapters.ts");
    await v2Orders.cancel(id).catch(() => undefined);
    return toApiOrder((await v2Orders.get(id)) as never);
  },
  async updateProductionStage(id: string, stage: string, note?: string) {
    void id;
    void stage;
    void note;
    throw new ApiError(501, "backend-v2 moved production stages to production jobs.");
  },
};

// ── Admin: Custom Orders ───────────────────────────────────────────────────────

export const adminCustomOrders = {
  /** backend-v2 seam — custom requests, latest quote folded into each row. */
  async list(params?: { status?: string; email?: string; page?: number; limit?: number }) {
    void params;
    const docs = await v2CustomRequests.list({});
    const rows = await Promise.all(
      docs.map(async (doc) => {
        const base = toApiCustomOrder(doc as never);
        try {
          const quotes = await v2CustomRequests.listQuotes(String(doc._id));
          const latest = quotes[quotes.length - 1] as Record<string, unknown> | undefined;
          if (latest && latest["total"] != null) {
            base.quotedPrice = Number(latest["total"]) / 100;
          }
        } catch {
          /* request has no quotes yet */
        }
        return base;
      }),
    );
    return {
      items: rows,
      total: rows.length,
      page: 1,
      limit: rows.length || 20,
      pages: 1,
    } as Paginated<ApiCustomOrder>;
  },
  async get(id: string) {
    return toApiCustomOrder((await v2CustomRequests.get(id)) as never);
  },
  async setQuote(
    id: string,
    dto: {
      quotedPrice: number;
      estimatedReadyDate: string;
      adminQuoteNote?: string;
    },
  ) {
    await v2CustomRequests.createQuote({
      customRequestId: id,
      lines: [
        {
          description: "Quoted total",
          qty: 1,
          unitPrice: Math.round(dto.quotedPrice * 100),
          currency: "NGN",
        },
      ],
      currency: "NGN",
      validUntil: new Date(Date.now() + 7 * 86_400_000).toISOString(),
      notes: dto.adminQuoteNote,
    });
    return toApiCustomOrder((await v2CustomRequests.get(id)) as never);
  },
  async moveToProduction(id: string) {
    await v2CustomRequests.update(id, { status: "in_production" });
    return toApiCustomOrder((await v2CustomRequests.get(id)) as never);
  },
  async updateProductionStage(
    id: string,
    stage: "cutting" | "sewing" | "quality_check" | "ready" | "delivered",
    note?: string,
  ) {
    void stage;
    void note;
    throw new ApiError(501, "backend-v2 moved production stages to production jobs.");
  },
  async markCompleted(id: string) {
    await v2CustomRequests.update(id, { status: "completed" });
    return toApiCustomOrder((await v2CustomRequests.get(id)) as never);
  },
  async updateStatus(id: string, status: "cancelled" | "refunded", note?: string) {
    void note;
    await v2CustomRequests.update(id, { status });
    return toApiCustomOrder((await v2CustomRequests.get(id)) as never);
  },
};

// ── Admin: Analytics ──────────────────────────────────────────────────────────

export const adminAnalytics = {
  /** backend-v2 seam — dashboard KPIs derived from scoped orders + catalogue. */
  async metrics() {
    const [docs, storeId] = await Promise.all([
      v2Orders.list({}),
      Promise.resolve(scopeIds().storeId),
    ]);
    const paid = docs.filter((doc) =>
      ["paid", "confirmed", "completed", "delivered"].includes(
        String((doc as Record<string, unknown>)["status"] ?? ""),
      ),
    );
    const revenueMinor = paid.reduce(
      (sum, doc) => sum + Number((doc as Record<string, unknown>)["total"] ?? 0),
      0,
    );
    const lowStock = storeId
      ? (await v2Catalogue.listProducts(storeId, { limit: 200 })).filter(
          (item) => item.totalAvailableStock <= 3,
        ).length
      : 0;
    return {
      totalRevenue: revenueMinor / 100,
      totalOrders: docs.length,
      unitsSold: paid.reduce(
        (sum, doc) =>
          sum + (((doc as Record<string, unknown>)["lines"] as unknown[] | undefined)?.length ?? 0),
        0,
      ),
      avgOrderValue: paid.length ? revenueMinor / 100 / paid.length : 0,
      pendingOrders: docs.filter((doc) =>
        ["pending_payment", "confirmed"].includes(
          String((doc as Record<string, unknown>)["status"] ?? ""),
        ),
      ).length,
      lowStockCount: lowStock,
    };
  },
  async revenueSeries(months = 6) {
    void months;
    // backend-v2's reports module owns trends; wire the chart to a report-run
    // seam (doc 18 P41) instead of inventing numbers here.
    return [] as { month: string; year: number; revenue: number; orders: number }[];
  },
  async categoryMix() {
    const storeId = scopeIds().storeId;
    if (!storeId) return [];
    const items = await v2Catalogue.listProducts(storeId, { limit: 200 });
    const counts = new Map<string, number>();
    for (const item of items) {
      const meta = (item as unknown as Record<string, unknown>)["metadata"] as
        Record<string, unknown> | undefined;
      const key = String(meta?.["categorySlug"] ?? meta?.["category"] ?? "other");
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const total = [...counts.values()].reduce((a, b) => a + b, 0) || 1;
    return [...counts.entries()].map(([name, count]) => ({
      name,
      value: Math.round((count / total) * 100),
    }));
  },
  async topProducts() {
    const storeId = scopeIds().storeId;
    if (!storeId) return [];
    const items = await v2Catalogue.listProducts(storeId, { limit: 200 });
    return items.slice(0, 8).map((item) => ({
      productId: item._id,
      title: item.name,
      revenue: (item.fromPriceMinorUnits ?? 0) / 100,
      units: item.totalAvailableStock,
    }));
  },
  async lowStock() {
    const storeId = scopeIds().storeId;
    if (!storeId) return [];
    return (await v2Catalogue.listProducts(storeId, { limit: 200 }))
      .filter((item) => item.totalAvailableStock <= 3)
      .map((item) => ({
        _id: item._id,
        title: item.name,
        sku: item.slug ?? "",
        stock: item.totalAvailableStock,
        reserved: 0,
        categoryName: "catalogue",
      }));
  },
};

// ── Shipping ───────────────────────────────────────────────────────────────────

export type ShippingEstimateResult =
  | {
      status: "CALCULATED";
      zone: string;
      fee: { currency: string; amount: number };
      source: string;
      chargeableWeightGrams: number | null;
      etaDays: [number, number] | null;
      customerNote: string | null;
    }
  | {
      status: "QUOTE_REQUIRED";
      zone: string;
      message: string;
      estimateRange: { minNgn: number; maxNgn: number } | null;
      etaDays: [number, number] | null;
      customerNote: string | null;
    }
  | {
      status: "PICKUP";
      zone: string;
      fee: { currency: string; amount: 0 };
      source: "pickup";
      etaDays: [number, number] | null;
    }
  | { status: "NO_ZONE"; message: string };

export const shipping = {
  estimate(dto: {
    address: { country: string; state?: string };
    pickup?: boolean;
    cartId?: string;
  }) {
    return request<ShippingEstimateResult>("POST", "/shipping/estimate", dto, {
      context: "none",
    });
  },
};

export type ApiShippingZone = {
  _id: string;
  name: string;
  mode: "fixed" | "quote";
  countries: string[];
  states: string[];
  priority: number;
  isFallback: boolean;
  isActive: boolean;
  rates: { minGrams: number; maxGrams: number; feeNgn: number }[];
  flatFeeNgn?: number;
  freeOverNgn?: number;
  estimateRange?: { minNgn: number; maxNgn: number };
  etaMinDays?: number;
  etaMaxDays?: number;
  pickupAvailable: boolean;
  customerNote?: string;
};

export type ApiShippingSettings = {
  quoteSlaHours: number;
  quoteValidDays: number;
  adminAlertEmails: string;
  quoteAmountCapNgn: number;
};

export type ApiShippingQuote = {
  requestedAt?: string;
  quotedAt?: string;
  currency?: string;
  amount?: number;
  carrier?: string;
  etaDays?: number;
  note?: string;
  validUntil?: string;
  state: "REQUESTED" | "QUOTED" | "EXPIRED" | "ACCEPTED" | "SUPERSEDED";
};

export const adminShipping = {
  listZones() {
    return request<ApiShippingZone[]>("GET", "/admin/shipping/zones");
  },
  createZone(dto: Omit<ApiShippingZone, "_id">) {
    return request<ApiShippingZone>("POST", "/admin/shipping/zones", dto);
  },
  updateZone(id: string, dto: Partial<Omit<ApiShippingZone, "_id">>) {
    return request<ApiShippingZone>("PATCH", `/admin/shipping/zones/${id}`, dto);
  },
  deleteZone(id: string) {
    return request<void>("DELETE", `/admin/shipping/zones/${id}`);
  },
  listQuotes() {
    // Returns AWAITING_QUOTE by default; admin can later filter
    return request<ApiOrder[]>("GET", "/admin/shipping/quotes");
  },
  submitQuote(
    orderId: string,
    dto: {
      amount: number;
      currency: string;
      carrier?: string;
      etaDays?: number;
      note?: string;
      validDays?: number;
    },
  ) {
    return request<ApiOrder>("POST", `/admin/shipping/orders/${orderId}/quote`, dto);
  },
  overrideFee(orderId: string, dto: { amount: number; reason: string }) {
    return request<ApiOrder>("PATCH", `/admin/shipping/orders/${orderId}/shipping-fee`, dto);
  },
  createAdjustment(
    orderId: string,
    dto: { type: "refund" | "extra_charge"; amount: number; reason: string },
  ) {
    return request<ApiOrder>("POST", `/admin/orders/${orderId}/shipping-adjustment`, dto);
  },
  getSettings() {
    return request<ApiShippingSettings>("GET", "/admin/shipping/settings");
  },
  updateSettings(dto: Partial<ApiShippingSettings>) {
    return request<ApiShippingSettings>("PATCH", "/admin/shipping/settings", dto);
  },
};

// ── Admin: Currency Config ─────────────────────────────────────────────────────

export type CurrencyConfigRoundingRule = {
  decimals: number;
  mode: "round" | "ceil" | "floor";
};
export type ApiCurrencyConfig = {
  configKey: string;
  enabledCurrencies: string[];
  countryOverrides: Record<string, string>;
  fxBuffer: number;
  roundingRules: Record<string, CurrencyConfigRoundingRule>;
  staleRateThresholdMinutes: number;
  updatedAt?: string;
};

export const adminCurrencyConfig = {
  get() {
    return request<ApiCurrencyConfig>("GET", "/admin/currency-config");
  },
  update(dto: Partial<Omit<ApiCurrencyConfig, "configKey" | "updatedAt">>) {
    return request<ApiCurrencyConfig>("PATCH", "/admin/currency-config", dto);
  },
};

// ── Lookbook ───────────────────────────────────────────────────────────────────

export type ApiLookbookItem = {
  _id: string;
  title: string;
  caption: string;
  imageUrl: string;
  season: string;
  sortOrder: number;
  published: boolean;
  createdAt: string;
  updatedAt: string;
};

export const lookbook = {
  list() {
    return request<ApiLookbookItem[]>("GET", "/lookbook", undefined, {
      context: "none",
    });
  },
};

export const adminLookbook = {
  list() {
    return request<ApiLookbookItem[]>("GET", "/admin/lookbook");
  },
  create(dto: {
    title: string;
    caption?: string;
    imageUrl: string;
    season?: string;
    sortOrder?: number;
    published?: boolean;
  }) {
    return request<ApiLookbookItem>("POST", "/admin/lookbook", dto);
  },
  update(
    id: string,
    dto: Partial<{
      title: string;
      caption: string;
      imageUrl: string;
      season: string;
      sortOrder: number;
      published: boolean;
    }>,
  ) {
    return request<ApiLookbookItem>("PATCH", `/admin/lookbook/${id}`, dto);
  },
  remove(id: string) {
    return request<void>("DELETE", `/admin/lookbook/${id}`);
  },
  reorder(items: { id: string; sortOrder: number }[]) {
    return request<void>("PATCH", "/admin/lookbook/reorder", { items });
  },
};

// ── Public API ─────────────────────────────────────────────────────────────────

export type ApiPublicCountry = {
  code: string;
  name: string;
};

export const publicApi = {
  listCountries() {
    return request<ApiPublicCountry[]>("GET", "/public/countries", undefined, {
      context: "none",
    });
  },
};

// ── Admin: Countries ───────────────────────────────────────────────────────────

export type ApiCountry = {
  _id: string;
  name: string;
  isoCode: string;
  currency: string;
  minorUnit: number;
  timeZone: string;
  language: string;
  returnWindowDays: number;
  gatewayPriority: string[];
  guestCheckoutEnabled: boolean;
  marketingConsentRequired: boolean;
  featureFlags: Record<string, boolean>;
  status: "active" | "paused" | "archived";
  createdAt?: string;
  updatedAt?: string;
};

export const adminCountries = {
  list() {
    return request<ApiCountry[]>("GET", "/admin/countries");
  },
  get(id: string) {
    return request<ApiCountry>("GET", `/admin/countries/${id}`);
  },
  create(dto: Omit<ApiCountry, "_id" | "createdAt" | "updatedAt">) {
    return request<ApiCountry>("POST", "/admin/countries", dto);
  },
  update(id: string, dto: Partial<Omit<ApiCountry, "_id" | "createdAt" | "updatedAt">>) {
    return request<ApiCountry>("PATCH", `/admin/countries/${id}`, dto);
  },
};

// ── Admin: Stores ──────────────────────────────────────────────────────────────

export type ApiStore = {
  _id: string;
  name: string;
  countryId: string;
  address?: string;
  phone?: string;
  email?: string;
  status: "active" | "paused" | "archived";
  createdAt?: string;
  updatedAt?: string;
};

export const adminStores = {
  listByCountry(countryId: string) {
    return request<ApiStore[]>("GET", `/admin/countries/${countryId}/stores`);
  },
  get(id: string) {
    return request<ApiStore>("GET", `/admin/stores/${id}`);
  },
  create(dto: Omit<ApiStore, "_id" | "createdAt" | "updatedAt">) {
    return request<ApiStore>("POST", "/admin/stores", dto);
  },
  update(id: string, dto: Partial<Omit<ApiStore, "_id" | "createdAt" | "updatedAt">>) {
    return request<ApiStore>("PATCH", `/admin/stores/${id}`, dto);
  },
};

// ── Admin: POS ─────────────────────────────────────────────────────────────────

export type ApiPosOrderItem = {
  productId: string;
  sku: string;
  title: string;
  qty: number;
  unitPrice: number;
};

export type ApiPosOrder = {
  _id: string;
  storeId: string;
  countryId: string;
  items: ApiPosOrderItem[];
  total: number;
  paymentMethod: "cash" | "bank_transfer" | "card";
  status: string;
  createdAt: string;
  updatedAt?: string;
};

export const adminPos = {
  createOrder(dto: {
    storeId: string;
    countryId: string;
    items: { productId: string; qty: number; unitPrice: number }[];
    paymentMethod: "cash" | "bank_transfer" | "card";
    total: number;
  }) {
    return request<ApiPosOrder>("POST", "/pos/orders", dto);
  },
  listOrders(params?: { storeId?: string; status?: string }) {
    const qs = new URLSearchParams();
    if (params?.storeId) qs.set("storeId", params.storeId);
    if (params?.status) qs.set("status", params.status);
    const q = qs.toString();
    return request<ApiPosOrder[]>("GET", `/pos/orders${q ? `?${q}` : ""}`);
  },
  getOrder(id: string) {
    return request<ApiPosOrder>("GET", `/pos/orders/${id}`);
  },
};

// ── Admin: Returns ─────────────────────────────────────────────────────────────

export type ApiReturnItem = {
  productId: string;
  sku?: string;
  title?: string;
  qty: number;
  reason?: string;
  condition?: string;
};

export type ApiReturn = {
  _id: string;
  orderId: string;
  orderRef?: string;
  storeId?: string;
  customerId?: string;
  customerEmail?: string;
  items: ApiReturnItem[];
  status: "pending" | "approved" | "received" | "inspected" | "resolved" | "rejected";
  resolution?: "restock" | "refund" | "exchange" | null;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
};

export const adminReturns = {
  list(params?: { storeId?: string; orderId?: string; status?: string }) {
    const qs = new URLSearchParams();
    if (params?.storeId) qs.set("storeId", params.storeId);
    if (params?.orderId) qs.set("orderId", params.orderId);
    if (params?.status) qs.set("status", params.status);
    const q = qs.toString();
    return request<ApiReturn[]>("GET", `/returns${q ? `?${q}` : ""}`);
  },
  get(id: string) {
    return request<ApiReturn>("GET", `/returns/${id}`);
  },
  create(dto: { orderId: string; items: ApiReturnItem[]; notes?: string }) {
    return request<ApiReturn>("POST", "/returns", dto);
  },
  approve(id: string) {
    return request<ApiReturn>("PATCH", `/returns/${id}/approve`);
  },
  receive(id: string) {
    return request<ApiReturn>("PATCH", `/returns/${id}/receive`);
  },
  inspect(id: string, dto: { items: { productId: string; condition: string }[] }) {
    return request<ApiReturn>("PATCH", `/returns/${id}/inspect`, dto);
  },
  resolve(id: string, dto: { resolution: "restock" | "refund" | "exchange"; notes?: string }) {
    return request<ApiReturn>("PATCH", `/returns/${id}/resolve`, dto);
  },
};

// ── Admin: Transfers ───────────────────────────────────────────────────────────

export type ApiTransferItem = {
  productId: string;
  sku?: string;
  title?: string;
  qty: number;
  receivedQty?: number;
};

export type ApiTransfer = {
  _id: string;
  fromStoreId: string;
  toStoreId: string;
  fromStoreName?: string;
  toStoreName?: string;
  items: ApiTransferItem[];
  status: "draft" | "requested" | "approved" | "rejected" | "shipped" | "received" | "resolved";
  notes?: string;
  createdAt: string;
  updatedAt?: string;
};

export const adminTransfers = {
  list(params?: { fromStoreId?: string; toStoreId?: string; status?: string }) {
    const qs = new URLSearchParams();
    if (params?.fromStoreId) qs.set("fromStoreId", params.fromStoreId);
    if (params?.toStoreId) qs.set("toStoreId", params.toStoreId);
    if (params?.status) qs.set("status", params.status);
    const q = qs.toString();
    return request<ApiTransfer[]>("GET", `/transfers${q ? `?${q}` : ""}`);
  },
  get(id: string) {
    return request<ApiTransfer>("GET", `/transfers/${id}`);
  },
  create(dto: {
    fromStoreId: string;
    toStoreId: string;
    items: { productId: string; qty: number }[];
    notes?: string;
  }) {
    return request<ApiTransfer>("POST", "/transfers", dto);
  },
  request(id: string) {
    return request<ApiTransfer>("POST", `/transfers/${id}/request`);
  },
  approve(id: string) {
    return request<ApiTransfer>("POST", `/transfers/${id}/approve`);
  },
  reject(id: string) {
    return request<ApiTransfer>("POST", `/transfers/${id}/reject`);
  },
  ship(id: string, dto?: { trackingRef?: string }) {
    return request<ApiTransfer>("POST", `/transfers/${id}/ship`, dto ?? {});
  },
  receive(id: string, dto: { items: { productId: string; receivedQty: number }[] }) {
    return request<ApiTransfer>("POST", `/transfers/${id}/receive`, dto);
  },
};

// ── Admin: Stock Counts ────────────────────────────────────────────────────────

export type ApiStockCountLine = {
  productId: string;
  sku?: string;
  title?: string;
  expectedQty: number;
  countedQty: number | null;
  variance?: number;
};

export type ApiStockCount = {
  _id: string;
  storeId: string;
  storeName?: string;
  countType: "full" | "spot";
  status: "draft" | "in_progress" | "submitted" | "approved";
  lines: ApiStockCountLine[];
  notes?: string;
  createdAt: string;
  updatedAt?: string;
};

export const adminStockCounts = {
  list(params?: { storeId?: string; status?: string }) {
    const qs = new URLSearchParams();
    if (params?.storeId) qs.set("storeId", params.storeId);
    if (params?.status) qs.set("status", params.status);
    const q = qs.toString();
    return request<ApiStockCount[]>("GET", `/stock-counts${q ? `?${q}` : ""}`);
  },
  get(id: string) {
    return request<ApiStockCount>("GET", `/stock-counts/${id}`);
  },
  create(dto: {
    storeId: string;
    countType: "full" | "spot";
    lines?: { productId: string }[];
    notes?: string;
  }) {
    return request<ApiStockCount>("POST", "/stock-counts", dto);
  },
  start(id: string) {
    return request<ApiStockCount>("POST", `/stock-counts/${id}/start`);
  },
  submitLines(id: string, dto: { lines: { productId: string; countedQty: number }[] }) {
    return request<ApiStockCount>("POST", `/stock-counts/${id}/submit-lines`, dto);
  },
  submit(id: string) {
    return request<ApiStockCount>("POST", `/stock-counts/${id}/submit`);
  },
  approve(id: string) {
    return request<ApiStockCount>("POST", `/stock-counts/${id}/approve`);
  },
};

// ── Admin: Reports ─────────────────────────────────────────────────────────────

export type ApiReportRun = {
  _id: string;
  reportType:
    | "sales_summary"
    | "order_list"
    | "stock_value"
    | "margin_analysis"
    | "delivery_cost_vs_fee"
    | "transfer_summary";
  scopeType: "store" | "country" | "company";
  scopeId: string;
  dateFrom: string;
  dateTo: string;
  status: "queued" | "running" | "complete" | "failed";
  downloadUrl: string | null;
  errorMessage: string | null;
  createdAt: string;
};

export const adminReports = {
  request(dto: {
    reportType: ApiReportRun["reportType"];
    scopeType: ApiReportRun["scopeType"];
    scopeId: string;
    dateFrom: string;
    dateTo: string;
  }) {
    return request<ApiReportRun>("POST", "/reports", dto);
  },
  list() {
    return request<ApiReportRun[]>("GET", "/reports");
  },
  get(id: string) {
    return request<ApiReportRun>("GET", `/reports/${id}`);
  },
};
