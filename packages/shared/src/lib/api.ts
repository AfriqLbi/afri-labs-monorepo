/**
 * Labi API Client
 *
 * Auth strategy: httpOnly cookies on .labiafrica.com
 *   labiafrica.com  (frontend)  and  api.labiafrica.com (backend)
 *   share the same root domain, so cookies are sent automatically by the
 *   browser with every request â€” no tokens in localStorage.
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
  API_V2_BASE,
  adminCatalogue as v2AdminCatalogue,
  catalogue as v2Catalogue,
  coupons as v2CouponsUnused,
  currencyConfig as v2CurrencyConfig,
  delivery as v2Delivery,
  geo as v2Geo,
  getCompanyId as v2GetCompanyId,
  inventory as v2Inventory,
  lookbooks as v2Lookbooks,
  type MasterProductView as V2MasterProductView,
  media as v2Media,
  orders as v2Orders,
  organisation as v2Organisation,
  payments as v2Payments,
  pos as v2Pos,
  reports as v2Reports,
  returnsApi as v2Returns,
  stockCounts as v2StockCounts,
  transfers as v2Transfers,
  userRole as v2UserRole,
  userName as v2UserName,
} from "./api-v2.ts";
void v2CouponsUnused;
import {
  readCartMeta,
  rememberVariants,
  resolveVariantId,
  toApiCategories,
  toApiCustomOrder,
  toApiMeasurementProfile,
  toApiOrder,
  toApiProduct,
} from "./api-adapters.ts";
import { readCookie } from "./cookies.ts";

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
      "Pick a store in the scope bar first â€” backend-v2 routes are store-scoped.",
    );
  }
  return storeId;
}

function scopeIds(): { storeId: string | null; countryId: string | null } {
  // Scope preferences live in functional cookies (lib/cookies.ts); the
  // localStorage read stays as a legacy fallback for pre-migration browsers.
  const readScope = (name: string): string | null => {
    const fromCookie = readCookie(name);
    if (fromCookie) return fromCookie;
    try {
      return localStorage.getItem(name);
    } catch {
      return null;
    }
  };
  return {
    storeId: readScope("labi_store_id"),
    countryId: readScope("labi_country_id"),
  };
}

function rethrowLegacy(err: unknown): never {
  if (err instanceof V2ApiError) {
    throw new ApiError(err.status, err.message, err.body);
  }
  throw err;
}

/** Coerce a backend-v2 document into a legacy row with a guaranteed string _id. */
function withId<T>(doc: unknown): T {
  const record = (doc ?? {}) as { _id?: unknown; id?: unknown };
  const id = String(record._id ?? record.id ?? "");
  return { ...(doc as object), _id: id } as T;
}

/** Map a backend-v2 auth user onto the legacy AuthUser shape. */
type V2AuthUserLike = { email: string } & Record<string, unknown>;
function toLegacyAuthUser(raw: V2AuthUserLike): AuthUser {
  const record = raw as { _id?: unknown; id?: unknown };
  return {
    id: String(record._id ?? record.id ?? ""),
    name: v2UserName(raw as never),
    email: raw.email,
    phone: null,
    role: v2UserRole(raw as never) as AuthUser["role"],
  };
}

/** Fetch a public backend-v2 compat route (no auth, optional company header). */
async function compatFetch<T>(path: string): Promise<T> {
  const headers: Record<string, string> = {};
  const companyId = v2GetCompanyId();
  if (companyId) headers["X-Company-Id"] = companyId;
  const res = await fetch(`${API_V2_BASE}${path}`, { headers });
  const json = (await res.json().catch(() => null)) as {
    success?: boolean;
    data?: unknown;
    message?: string;
  } | null;
  if (!res.ok) {
    throw new ApiError(res.status, json?.message ?? res.statusText, json ?? undefined);
  }
  return json && json.data !== undefined ? (json.data as T) : (json as T);
}

/** backend-v2 server-cart shape needed for the legacy ServerCart mapping. */
type V2CartShape = {
  _id?: string;
  items?: { variantId: string; qty: number }[];
  couponCode?: string | null;
};

function serverCartFromV2(sc: V2CartShape | null): ServerCart {
  const meta = readCartMeta();
  const lines: ServerCartLine[] = (sc?.items ?? []).map((item) => {
    const entry = meta[item.variantId];
    const unitMajor = (entry?.unitPrice ?? 0) / 100;
    return {
      productId: item.variantId,
      sku: entry?.size ?? "",
      title: entry?.name ?? "Item",
      image: entry?.image ?? "",
      unitPrice: unitMajor,
      quantity: item.qty,
      size: entry?.size ?? null,
      color: entry?.color ?? null,
      lineTotal: unitMajor * item.qty,
    };
  });
  const subtotal = lines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0);
  return {
    id: String(sc?._id ?? ""),
    lines,
    count: lines.reduce((sum, l) => sum + l.quantity, 0),
    subtotal,
    discountAmount: 0,
    total: subtotal,
    promoCode: sc?.couponCode ?? null,
  };
}

export const API_BASE = (import.meta.env.VITE_API_URL ?? "http://localhost:4000") + "/v1";

// â”€â”€ Session-expired callbacks â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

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

// â”€â”€ Types â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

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
  // Support both old shape (_id, price, brandNameâ€¦) and new shape (id, priceBase, brand.nameâ€¦)
  // The normaliseProduct() function below maps the new shape to these canonical fields.
  _id: string;
  sku: string;
  slug: string;
  title: string;
  brandName: string;
  brandSlug: string;
  brandId: string; // ObjectId â€” needed to prefill edit form
  categoryName: string;
  categorySlug: string;
  categoryId: string; // ObjectId â€” needed to prefill edit form
  categories: { id: string; name: string; slug: string }[];
  currency: string; // ISO 4217 code for the store this product belongs to
  price: number; // full major units (naira / GBP / etc.), never kobo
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
    // priceBase = full naira/major-units (new API); price = full NGN (old API)
    price: raw.priceBase ?? raw.price ?? 0,
    currency: raw.currency ?? "NGN",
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

// â”€â”€ Error class â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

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

// â”€â”€ Core fetch â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

/**
 * context controls auto-refresh on 401:
 *   "customer" â†’ POST /auth/refresh        (uses labi_rt cookie)
 *   "admin"    â†’ POST /admin/auth/refresh  (uses labi_admin_rt cookie)
 *   "none"     â†’ no refresh (login, register, public endpoints, bootstrap)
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

// â”€â”€ Geo / Currency â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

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
    return v2Geo.context() as unknown as Promise<GeoContextResponse>;
  },
};

// â”€â”€ Auth â€” Storefront â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export const auth = {
  async register(dto: { name: string; email: string; password: string; phone?: string }) {
    const parts = dto.name.trim().split(/\s+/).filter(Boolean);
    await v2Auth.register({
      email: dto.email,
      password: dto.password,
      firstName: parts[0] ?? "",
      lastName: parts.slice(1).join(" ") || parts[0] || "",
    });
    const { user } = await v2Auth.login({ email: dto.email, password: dto.password }, "customer");
    return { user: toLegacyAuthUser(user as V2AuthUserLike) };
  },
  async login(dto: { email: string; password: string }) {
    const { user } = await v2Auth.login(dto, "customer");
    return { user: toLegacyAuthUser(user as V2AuthUserLike) };
  },
  logout() {
    return v2Auth
      .logout("customer")
      .then(() => undefined)
      .catch(() => undefined);
  },
  me(context: "customer" | "none" = "customer") {
    void context;
    return v2Auth
      .me("customer")
      .then((raw) => toLegacyAuthUser(raw as V2AuthUserLike))
      .catch(rethrowLegacy);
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

// â”€â”€ Auth â€” Admin â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export const adminAuth = {
  async login(dto: { email: string; password: string; totpCode?: string }) {
    const { user } = await v2Auth.login(dto, "admin");
    return { user: toLegacyAuthUser(user as V2AuthUserLike) };
  },
  logout() {
    return v2Auth
      .logout("admin")
      .then(() => undefined)
      .catch(() => undefined);
  },
  me(context: "admin" | "none" = "admin") {
    void context;
    return v2Auth
      .me("admin")
      .then((raw) => toLegacyAuthUser(raw as V2AuthUserLike))
      .catch(rethrowLegacy);
  },
};

// â”€â”€ Catalog â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export const catalog = {
  async listProducts(params?: {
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
    const res = await compatFetch<Paginated<unknown>>(`/catalog/products${q ? `?${q}` : ""}`);
    const items = Array.isArray((res as { items?: unknown[] }).items)
      ? ((res as { items: unknown[] }).items as unknown[])
      : [];
    return {
      ...res,
      items: items.map(normaliseProduct),
    } as Paginated<ApiProduct>;
  },
  async getProduct(slug: string) {
    // backend-v2 catalog compat returns { product, similar } in the v1 shape.
    const res = await compatFetch<{ product: unknown; similar: unknown[] }>(
      `/catalog/products/${encodeURIComponent(slug)}`,
    );
    return {
      product: normaliseProduct(res.product),
      similar: Array.isArray(res.similar) ? res.similar.map(normaliseProduct) : [],
    };
  },
  listCategories(type?: "category" | "section") {
    const q = type ? `?type=${type}` : "";
    return compatFetch<ApiCategory[]>(`/catalog/categories${q}`);
  },
  getCategory(slug: string) {
    return compatFetch<ApiCategory>(`/catalog/categories/${encodeURIComponent(slug)}`);
  },
};

// â”€â”€ Cart â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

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

export const cart = {
  async get(): Promise<ServerCart> {
    const { storeId, countryId } = scopeIds();
    if (!storeId || !countryId) {
      return serverCartFromV2(null);
    }
    const sc = await v2Cart.get(storeId, countryId);
    return serverCartFromV2(sc as unknown as V2CartShape);
  },
  async addLine(dto: {
    productId: string;
    quantity: number;
    size?: string;
    color?: string;
  }): Promise<ServerCart> {
    const { storeId, countryId } = scopeIds();
    if (!storeId || !countryId) {
      throw new ApiError(400, "Store scope is still loading â€” try again in a moment.");
    }
    const variantId = await resolveVariantId(storeId, dto.productId, dto.size, dto.color);
    if (!variantId) {
      throw new ApiError(400, "This product has no purchasable variant yet.");
    }
    await v2Cart.addItem({
      storeId,
      countryId,
      variantId,
      storeProductId: dto.productId,
      qty: dto.quantity,
    });
    return cart.get();
  },
  async updateLine(dto: {
    productId: string;
    quantity: number;
    size?: string;
    color?: string;
  }): Promise<ServerCart> {
    const { storeId, countryId } = scopeIds();
    if (!storeId || !countryId) {
      throw new ApiError(400, "Store scope is still loading â€” try again in a moment.");
    }
    const current = await v2Cart.get(storeId, countryId);
    const line = (current?.items ?? []).find((item) => item.storeProductId === dto.productId);
    const variantId =
      line?.variantId ?? (await resolveVariantId(storeId, dto.productId, dto.size, dto.color));
    if (!variantId) {
      throw new ApiError(400, "This product has no purchasable variant yet.");
    }
    if (dto.quantity <= 0) {
      await v2Cart.removeItem(storeId, variantId);
    } else {
      await v2Cart.addItem({
        storeId,
        countryId,
        variantId,
        storeProductId: dto.productId,
        qty: dto.quantity,
      });
    }
    return cart.get();
  },
  async removeLine(productId: string, size?: string, color?: string): Promise<ServerCart> {
    const { storeId } = scopeIds();
    if (!storeId) {
      throw new ApiError(400, "Store scope is still loading â€” try again in a moment.");
    }
    const variantId = await resolveVariantId(storeId, productId, size, color);
    if (variantId) {
      await v2Cart.removeItem(storeId, variantId);
    }
    return cart.get();
  },
  async clear(): Promise<ServerCart> {
    const { storeId, countryId } = scopeIds();
    if (storeId && countryId) {
      const current = await v2Cart.get(storeId, countryId);
      for (const item of current?.items ?? []) {
        await v2Cart.removeItem(storeId, item.variantId).catch(() => undefined);
      }
    }
    return serverCartFromV2(null);
  },
  mergeGuest(guestId: string): Promise<ServerCart> {
    void guestId; // backend-v2 merges by server-side session id
    const { storeId } = scopeIds();
    if (!storeId) return Promise.resolve(serverCartFromV2(null));
    return v2Cart
      .merge(storeId)
      .then(() => cart.get())
      .catch(() => serverCartFromV2(null));
  },
};

// â”€â”€ Orders â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export const orders = {
  /**
   * backend-v2 checkout seam â€” the page keeps building the legacy payload and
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
    /** Estimate-derived delivery marker: "quote_required" | "store_pickup" | method label. */
    deliveryMethod?: string;
    /** Estimate-derived fee in the store currency's minor units (NGN kobo). */
    deliveryFee?: number;
  }) {
    void dto.cartId;
    void dto.chargeCurrency;
    void dto.fxRateSnapshot;
    const { storeId, countryId } = scopeIds();
    if (!storeId) {
      throw new ApiError(400, "Store scope is still loading â€” try again.");
    }
    void countryId;
    return v2Cart
      .checkout({
        guestEmail: dto.customerEmail,
        couponCode: dto.promoCode,
        deliveryMethod: dto.deliveryMethod,
        deliveryFee: dto.deliveryFee,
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
        // Quote-needed orders persist status pending_payment with the
        // deliveryMethod "quote_required" marker — surface the legacy
        // awaiting_shipping_quote label so the confirm page and toast work.
        const orderDeliveryMethod = String(order["deliveryMethod"] ?? "");
        const orderQuote = (order["shippingQuote"] ?? null) as Record<string, unknown> | null;
        const awaitingQuote =
          orderDeliveryMethod === "quote_required" &&
          String(orderQuote?.["state"] ?? "") !== "QUOTED";
        return {
          order: {
            _id: orderId,
            orderNumber: String(order["orderNumber"] ?? orderId),
            status: awaitingQuote
              ? "awaiting_shipping_quote"
              : String(order["status"] ?? "pending_payment"),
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
    // backend-v2 does not expose a customer order list yet â€” the account tab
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
    void linkToken; // backend-v2 resolves guest access via the stored guest JWT
    return v2Orders
      .get(id)
      .then((doc) => toApiOrder(doc as never))
      .catch(rethrowLegacy);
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

// â”€â”€ Payments â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export const payments = {
  initialize(dto: { orderId: string; provider: "paystack" | "flutterwave" | "stripe" }) {
    return v2Payments
      .initialize(dto)
      .then((result) => ({
        checkoutUrl: result.checkoutUrl ?? null,
        reference: result.reference,
      }))
      .catch(rethrowLegacy);
  },
};

// â”€â”€ Custom Orders â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export const customOrders = {
  /**
   * backend-v2 seam â€” maps the legacy custom-order submission onto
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
      throw new ApiError(400, "Store scope is still loading â€” try again in a moment.");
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

// â”€â”€ Measurement Profiles â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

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
      throw new ApiError(400, "Store scope is still loading â€” try again in a moment.");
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

// â”€â”€ Admin: Media â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export const adminMedia = {
  /**
   * Upload an image straight to Cloudinary using a backend-v2 signed upload
   * (browser -> Cloudinary, no file bytes through the API server).
   * backend-v2 exposes POST /media/upload-signature; the shared client
   * performs the signed Cloudinary POST and returns the secure_url.
   */
  upload(file: File, folder = "labiafrica/products"): Promise<string> {
    return v2Media.upload(file, folder).catch((err: unknown) => {
      if (err instanceof V2ApiError) {
        throw new ApiError(err.status, err.message, err.body);
      }
      throw err;
    });
  },
};

// â”€â”€ Admin: Catalog â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export type AdminCreateProductInput = {
  /** Set to attach an existing master product instead of creating a new one. */
  masterProductId?: string;
  /** Step 1 (new-master mode only) — master template fields. */
  masterName?: string;
  masterDescription?: string;
  category?: string;
  categories?: string[];
  gender?: string;
  stockMode?: "ready_stock" | "made_to_order" | "hybrid";
  /** Step 2 — store product fields. */
  title?: string;
  name?: string;
  description?: string;
  images?: string[];
  status?: "draft" | "active" | "archived";
  /** Step 3 — variant fields. */
  sku?: string;
  sizes?: string[];
  price?: number;
  sizeStocks?: Record<string, number>;
  sizePrices?: Record<string, number>;
  sizePreorders?: Record<string, boolean>;
  sizeLeadDays?: Record<string, number | null>;
  preorderEnabled?: boolean;
  preorderLeadDays?: number;
};

export const adminCatalog = {
  /** backend-v2 seam â€” store-scoped catalogue with immutable price records. */
  async listProducts(params?: {
    q?: string;
    status?: string;
    masterProductId?: string;
    page?: number;
    limit?: number;
  }) {
    const storeId = storeIdOrThrow();
    // Fetch BOTH sides of the catalogue: archived/draft rows live on the
    // isActive=false side and must stay reachable under their table filters.
    const common = {
      q: params?.q,
      masterProductId: params?.masterProductId,
    };
    const [active, inactive] = await Promise.all([
      v2Catalogue.listAllProducts(storeId, { ...common, isActive: true }),
      v2Catalogue.listAllProducts(storeId, { ...common, isActive: false }),
    ]);
    const mapped = [...active, ...inactive].map((item) => toApiProduct(item, []));
    const wanted = params?.status ?? "";
    const filtered =
      wanted && wanted !== "all" ? mapped.filter((p) => p.status === wanted) : mapped;
    return {
      items: filtered,
      total: filtered.length,
      page: 1,
      limit: filtered.length || 20,
      pages: 1,
    } as Paginated<ApiProduct>;
  },
  /**
   * Master product listing for the Master Products screen and the
   * attach-existing-master picker — proxies backend-v2's admin endpoint and
   * keeps the { items, total } envelope shape callers already use.
   */
  listMasterProducts(params?: {
    q?: string;
    category?: string;
    gender?: string;
    limit?: number;
    skip?: number;
  }): Promise<{ items: V2MasterProductView[]; total: number }> {
    return v2AdminCatalogue.listMasterProducts(params).catch(rethrowLegacy);
  },
  /**
   * Three-step product creation matching the backend's catalogue model:
   *   1. Create or reuse a MasterProduct (company-level template).
   *   2. Create a StoreProduct attached to the master for this store/country.
   *   3. Create each Variant with SKU + size + initial price + initial stock.
   */
  async createProduct(dto: AdminCreateProductInput) {
    const body = (dto ?? {}) as Record<string, unknown>;
    const { storeId, countryId } = scopeIds();
    if (!storeId || !countryId) throw new ApiError(400, "Select a store first.");

    // ── Step 1: MasterProduct ───────────────────────────────────────────
    let masterProductId = body["masterProductId"] as string | undefined;
    if (!masterProductId) {
      const companyId = v2GetCompanyId() ?? "";
      if (!companyId) throw new ApiError(400, "Company scope is required to create products.");
      const master = await v2AdminCatalogue.createMasterProduct({
        companyId,
        // Honour the dedicated master name/description when the caller sent one
        // (new-master mode); otherwise fall back to the store listing's.
        name: String(body["masterName"] ?? body["title"] ?? body["name"] ?? ""),
        description:
          ((body["masterDescription"] ?? body["description"]) as string | undefined) ?? undefined,
        category: (body["category"] as string | undefined) ?? undefined,
        categories: (body["categories"] as string[] | undefined) ?? undefined,
        gender: (body["gender"] as string | undefined) ?? undefined,
        tags: (body["tags"] as string[] | undefined) ?? undefined,
        stockMode:
          (body["stockMode"] as "ready_stock" | "made_to_order" | "hybrid" | undefined) ??
          "ready_stock",
      });
      masterProductId = String((master as Record<string, unknown>)["_id"] ?? "");
    } else if (Array.isArray(body["tags"])) {
      // Attach-mode creation still persists tags — they live on the master
      // template, so patch the selected master instead of dropping them.
      await v2AdminCatalogue.updateMasterProduct(masterProductId as string, {
        tags: body["tags"] as string[],
      });
    }

    // ── Step 2: StoreProduct ────────────────────────────────────────────
    const created = await v2AdminCatalogue.createStoreProduct({
      masterProductId,
      storeId,
      countryId,
      name: String(body["title"] ?? body["name"] ?? ""),
      description: (body["description"] as string | undefined) ?? undefined,
      images: (body["images"] as string[] | undefined) ?? undefined,
      isActive: body["status"] !== "draft" && body["status"] !== "archived",
      metadata: { status: String(body["status"] ?? "active") },
    });
    const storeProduct = created as Record<string, unknown>;
    const storeProductId = String(storeProduct["_id"] ?? "");

    // ── Step 3: Variants (one per size, or one default variant) ────────
    const sizes = (body["sizes"] as string[] | undefined) ?? [];
    const price = body["price"] as number | undefined;
    const priceMinor = price != null ? Math.round(price * 100) : undefined;
    const sizeStocks = (body["sizeStocks"] as Record<string, number> | undefined) ?? {};
    const sizePricesMap = (body["sizePrices"] as Record<string, number> | undefined) ?? {};
    const currency = (body["currency"] as string | undefined) ?? "NGN";
    const sizePreorders = (body["sizePreorders"] as Record<string, boolean> | undefined) ?? {};
    const sizeLeadDaysMap =
      (body["sizeLeadDays"] as Record<string, number | null> | undefined) ?? {};
    const sizeWeightsMap = (body["sizeWeights"] as Record<string, number> | undefined) ?? {};
    const preorderEnabled = body["preorderEnabled"] as boolean | undefined;
    const preorderLeadDays = body["preorderLeadDays"] as number | undefined;
    const baseSku = (body["sku"] as string | undefined) ?? "";
    const masterSku =
      baseSku ||
      (storeProduct["name"] as string | "PRODUCT")
        .replace(/[^A-Z0-9]/gi, "")
        .toUpperCase()
        .slice(0, 10) ||
      "PROD";

    const variantDefs = sizes.length > 0 ? sizes : [null];
    const createdVariants: Record<string, unknown>[] = [];
    for (let i = 0; i < variantDefs.length; i++) {
      const size = variantDefs[i];
      const sku = size ? `${masterSku}-${size.toUpperCase()}` : `${masterSku}-01`;
      const stockKey = size ?? "default";
      const initialStock = sizeStocks[stockKey] ?? sizeStocks["default"] ?? 0;
      // Per-size preorder wins over global fallback
      const variantPreorderEnabled = sizePreorders[stockKey] ?? preorderEnabled ?? false;
      const variantLeadDays =
        sizeLeadDaysMap[stockKey] ?? (preorderLeadDays !== undefined ? preorderLeadDays : null);
      // Per-size price wins over global price; sizePricesMap values are already in minor units
      const variantPriceMinor = sizePricesMap[stockKey] ?? priceMinor;
      const variantWeightGrams =
        sizeWeightsMap[stockKey] != null ? sizeWeightsMap[stockKey] : undefined;
      const variant = await v2AdminCatalogue.createVariant({
        storeProductId,
        storeId,
        sku,
        attributes: size ? { size } : {},
        isActive: true,
        ...(variantPriceMinor != null
          ? { initialPrice: variantPriceMinor, initialCurrency: currency }
          : {}),
        ...(initialStock > 0 ? { initialStock, countryId } : {}),
        ...(variantPreorderEnabled ? { preorderEnabled: true } : {}),
        ...(variantLeadDays != null ? { preorderLeadDays: variantLeadDays } : {}),
        ...(variantWeightGrams != null ? { weightGrams: variantWeightGrams } : {}),
      });
      createdVariants.push(variant as Record<string, unknown>);
    }

    const rows = await this.listProducts();
    const result = rows.items.find((p) => p._id === storeProductId);
    return (
      result ??
      toApiProduct(
        {
          _id: storeProductId,
          storeId,
          countryId,
          masterProductId,
          name: String(storeProduct["name"] ?? ""),
          slug: (storeProduct["slug"] as string | null) ?? null,
          images: (storeProduct["images"] as string[]) ?? [],
          imageUrls: (storeProduct["imageUrls"] as string[]) ?? [],
          isActive: body["status"] !== "draft" && body["status"] !== "archived",
          position: Number(storeProduct["position"] ?? 0),
          metadata: { status: String(body["status"] ?? "active") },
          tags: (body["tags"] as string[] | undefined) ?? [],
          fromPriceMinorUnits: priceMinor ?? null,
          currency: priceMinor != null ? "NGN" : null,
          totalAvailableStock: Object.values(sizeStocks).reduce((s, v) => s + v, 0),
          inStock: Object.values(sizeStocks).some((v) => v > 0),
        },
        [],
      )
    );
  },
  async updateProduct(id: string, dto: unknown) {
    const body = (dto ?? {}) as Record<string, unknown>;
    const record = (await v2AdminCatalogue.getStoreProduct(id)) as Record<string, unknown>;
    const status = body["status"] as string | undefined;
    const existingMetadata = (record["metadata"] as Record<string, unknown> | undefined) ?? {};

    // Store-owned fields — metadata is merged so partial patches never wipe
    // unrelated keys, and status persists both as isActive and as a marker the
    // listings read back ('archived' stays visible under its own filter).
    await v2AdminCatalogue.updateStoreProduct(id, {
      name:
        (body["title"] as string | undefined) ?? (body["name"] as string | undefined) ?? undefined,
      description: (body["description"] as string | undefined) ?? undefined,
      images: (body["images"] as string[] | undefined) ?? undefined,
      ...(status !== undefined ? { isActive: status !== "draft" && status !== "archived" } : {}),
      metadata: {
        ...existingMetadata,
        ...(status !== undefined ? { status: String(status) } : {}),
      },
    });

    // Master-owned fields (name/description/categories/gender/stockMode/tags)
    // round-trip through PATCH /master-products/:id on the parent template.
    const masterDto: Record<string, unknown> = {};
    const masterName =
      (body["title"] as string | undefined) ?? (body["name"] as string | undefined);
    if (masterName) masterDto["name"] = masterName;
    const description = body["description"] as string | undefined;
    if (description !== undefined) masterDto["description"] = description;
    const categories = body["categories"] as string[] | undefined;
    if (categories !== undefined) masterDto["categories"] = categories;
    const gender = body["gender"] as string | undefined;
    if (gender !== undefined) masterDto["gender"] = gender;
    const stockMode = body["stockMode"] as string | undefined;
    if (stockMode !== undefined) masterDto["stockMode"] = stockMode;
    const tags = body["tags"] as string[] | undefined;
    if (tags !== undefined) masterDto["tags"] = tags;
    const masterProductId = String(record["masterProductId"] ?? "");
    if (masterProductId && Object.keys(masterDto).length > 0) {
      await v2AdminCatalogue.updateMasterProduct(masterProductId, masterDto);
    }

    const rows = await this.listProducts();
    return rows.items.find((p) => p._id === id) ?? ({ _id: id } as ApiProduct);
  },
  async deleteProduct(id: string) {
    // backend-v2 answers DELETE /products/:id with 405 (the catalogue is
    // append-only), so the admin table's "archive" action maps onto a status
    // patch instead of a destructive call.
    await this.updateProduct(id, { status: "archived" });
  },
  async toggleTag(id: string, tag: string) {
    const record = (await v2AdminCatalogue.getStoreProduct(id)) as Record<string, unknown>;
    const masterProductId = String(record["masterProductId"] ?? "");
    if (!masterProductId) {
      throw new ApiError(404, "Product has no master template to store tags on.");
    }
    const master = (await v2AdminCatalogue.getMasterProduct(masterProductId)) as Record<
      string,
      unknown
    >;
    const current = Array.isArray(master["tags"]) ? (master["tags"] as unknown[]).map(String) : [];
    const next = current.includes(tag) ? current.filter((t) => t !== tag) : [...current, tag];
    await v2AdminCatalogue.updateMasterProduct(masterProductId, { tags: next });
    const rows = await this.listProducts();
    return rows.items.find((p) => p._id === id) ?? ({ _id: id } as ApiProduct);
  },
  async setStock(dto: { productId: string; stock: number }) {
    // backend-v2 keeps an append-only stock ledger per variant; the legacy
    // absolute setter maps onto an inbound receive movement sized by the
    // DELTA from the variant's current available stock — never the target
    // itself, and never with the product id standing in for a variant id.
    const storeId = storeIdOrThrow();
    const variants = await v2Catalogue.listVariants(storeId, dto.productId).catch(() => []);
    if (variants.length > 0) rememberVariants(dto.productId, variants);
    const variantId = await resolveVariantId(storeId, dto.productId);
    if (!variantId) {
      throw new ApiError(404, "No variant found for this product.");
    }
    const current = variants.find((v) => v._id === variantId)?.availableStock ?? 0;
    const delta = dto.stock - (current ?? 0);
    if (delta === 0) return;
    if (delta < 0) {
      throw new ApiError(
        501,
        "backend-v2 stock ledger only supports inbound receipts — record a damage/loss movement instead",
      );
    }
    await v2Inventory.receiveStock(storeId, {
      variantId,
      qty: delta,
      reference: "admin-set-stock",
      referenceId: dto.productId,
    });
  },
  async updateVariantStockSettings(
    variantId: string,
    dto: { storeId: string; preorderEnabled?: boolean; preorderLeadDays?: number | null },
  ) {
    return v2AdminCatalogue.updateVariantStockSettings(variantId, dto);
  },
  async lowStock() {
    const storeId = storeIdOrThrow();
    const items = await v2Catalogue.listAllProducts(storeId);
    return items
      .filter((item) => item.totalAvailableStock <= 3)
      .map((item) => toApiProduct(item, []));
  },
  async listCategories() {
    const { toApiCategories } = await import("./api-adapters.ts");
    const storeId = storeIdOrThrow();
    return toApiCategories(await v2Catalogue.listAllProducts(storeId)) as ApiCategory[];
  },
  async createCategory(dto: unknown) {
    void dto;
    throw new ApiError(
      501,
      "backend-v2 replaces categories with master-product references â€” use the Master Catalogue screen.",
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

// â”€â”€ Admin: Orders â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export const adminOrders = {
  /** backend-v2 seam â€” scope-filtered order list mapped to ApiOrder rows. */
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

// â”€â”€ Admin: Custom Orders â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export const adminCustomOrders = {
  /** backend-v2 seam â€” custom requests, latest quote folded into each row. */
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

// â”€â”€ Admin: Analytics â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export const adminAnalytics = {
  /** backend-v2 seam â€” dashboard KPIs derived from scoped orders + catalogue. */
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
      ? (await v2Catalogue.listAllProducts(storeId)).filter((item) => item.totalAvailableStock <= 3)
          .length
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
    const items = await v2Catalogue.listAllProducts(storeId);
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
    const items = await v2Catalogue.listAllProducts(storeId);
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
    return (await v2Catalogue.listAllProducts(storeId))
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

// â”€â”€ Shipping â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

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
  | { status: "NO_ZONE"; message: string }
  /**
   * The estimate could not be obtained or trusted: network failure, non-2xx
   * HTTP, or a malformed CALCULATED reply. Kept distinct from NO_ZONE so the
   * checkout can offer a retry instead of the "destination not configured"
   * dead end.
   */
  | { status: "UNAVAILABLE"; message: string };

export const shipping = {
  async estimate(dto: {
    address: { country: string; state?: string; postalCode?: string };
    pickup?: boolean;
    cartId?: string;
    orderValue?: number;
    weightGrams?: number;
  }): Promise<ShippingEstimateResult> {
    // Call POST /api/v1/shipping/estimate directly (the canonical v1 endpoint).
    // cartId lets the backend resolve the cart weight from variant records —
    // authoritative over the client-side cart metadata — and orderValue is the
    // subtotal in minor units so free-delivery thresholds can apply.
    const unavailable: ShippingEstimateResult = {
      status: "UNAVAILABLE",
      message: "We couldn't reach shipping rates just now — please try again.",
    };
    try {
      const res = await fetch(`${API_V2_BASE}/shipping/estimate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          address: {
            country: dto.address.country,
            state: dto.address.state,
            postalCode: dto.address.postalCode,
          },
          pickup: dto.pickup,
          ...(dto.orderValue != null ? { orderValue: dto.orderValue } : {}),
          ...(dto.cartId ? { cartId: dto.cartId } : {}),
          ...(dto.weightGrams != null ? { weightGrams: dto.weightGrams } : {}),
        }),
      });

      if (!res.ok) {
        return unavailable;
      }

      const data = (await res.json()) as {
        type: "CALCULATED" | "QUOTE_REQUIRED" | "PICKUP" | "NO_ZONE";
        fee?: number;
        currency?: string;
        methodId?: string;
        methodName?: string;
        chargeableWeightGrams?: number;
      };

      if (data.type === "PICKUP") {
        return {
          status: "PICKUP",
          zone: "Pickup",
          fee: { currency: data.currency ?? "NGN", amount: 0 },
          source: "pickup",
          etaDays: null,
        };
      }

      // A CALCULATED response without a fee is a malformed reply, not a quote
      // situation — surface the retry message instead of the quote copy.
      if (data.type === "CALCULATED" && data.fee != null) {
        return {
          status: "CALCULATED",
          zone: data.methodName ?? "Delivery",
          fee: {
            currency: data.currency ?? "NGN",
            amount: data.fee,
          },
          source: "delivery-method",
          chargeableWeightGrams: data.chargeableWeightGrams ?? null,
          etaDays: null,
          customerNote: null,
        };
      }

      if (data.type === "NO_ZONE") {
        return {
          status: "NO_ZONE",
          message: "Delivery is not configured for this destination yet.",
        };
      }

      if (data.type === "CALCULATED") {
        return unavailable;
      }

      // QUOTE_REQUIRED
      if (data.type === "QUOTE_REQUIRED") {
        return {
          status: "QUOTE_REQUIRED",
          zone: "Quote",
          message: "A shipping quote is required for this destination.",
          estimateRange: null,
          etaDays: null,
          customerNote: null,
        };
      }

      // Unknown shape — treat as retryable, never as "not configured".
      return unavailable;
    } catch {
      return unavailable;
    }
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
  /** ISO 4217 currency code for fees returned by this delivery method (e.g. "NGN", "GBP"). */
  currency?: string;
  /** Carrier fulfilling this delivery method (backend DeliveryMethod.carrier). */
  carrier?: string | null;
  /** Backend DeliveryMethod.type as delivered to the zone row (own_rider | courier | store_pickup | international). */
  type?: string;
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

function mapDeliveryMethodToZone(m: Record<string, unknown>): ApiShippingZone {
  const estimatedDays = (m["estimatedDays"] ?? {}) as Record<string, unknown>;
  return {
    _id: String(m["_id"] ?? ""),
    name: String(m["name"] ?? ""),
    mode: "fixed" as const,
    countries: [],
    states: [],
    priority: 0,
    isFallback: false,
    isActive: Boolean(m["isActive"] ?? true),
    rates: [],
    flatFeeNgn: undefined,
    freeOverNgn:
      m["freeDeliveryThresholdMinorUnits"] != null
        ? Number(m["freeDeliveryThresholdMinorUnits"])
        : undefined,
    etaMinDays: Number(estimatedDays["min"] ?? 0) || undefined,
    etaMaxDays: Number(estimatedDays["max"] ?? 0) || undefined,
    pickupAvailable: String(m["type"] ?? "") === "store_pickup",
    estimateRange: undefined,
    customerNote: undefined,
    currency: m["currency"] ? String(m["currency"]) : undefined,
    carrier: (m["carrier"] as string | null | undefined) ?? null,
    type: String(m["type"] ?? "") || undefined,
  };
}

export const adminShipping = {
  async listZones(): Promise<ApiShippingZone[]> {
    const methods = await v2Delivery.listMethods();
    return (methods as unknown as Record<string, unknown>[]).map(mapDeliveryMethodToZone);
  },
  async createZone(dto: Omit<ApiShippingZone, "_id">): Promise<ApiShippingZone> {
    const created = await v2Delivery.createMethod({
      companyId: v2GetCompanyId() ?? "",
      countryId: "",
      name: dto.name,
      type: dto.type ?? (dto.pickupAvailable ? "store_pickup" : "own_rider"),
      carrier: dto.carrier ?? null,
      estimatedDays: { min: dto.etaMinDays ?? 1, max: dto.etaMaxDays ?? 7 },
      isActive: dto.isActive ?? true,
      freeDeliveryThresholdMinorUnits: dto.freeOverNgn ?? null,
      currency: dto.currency,
    });
    return mapDeliveryMethodToZone(created as Record<string, unknown>);
  },
  async updateZone(
    id: string,
    dto: Partial<Omit<ApiShippingZone, "_id">>,
  ): Promise<ApiShippingZone> {
    // Every editable field round-trips: ETA/type/carrier edits used to be
    // dropped here, so a saved zone silently reverted to its stored values.
    const payload: Record<string, unknown> = {
      name: dto.name,
      isActive: dto.isActive,
      freeDeliveryThresholdMinorUnits: dto.freeOverNgn ?? null,
      currency: dto.currency,
    };
    if (dto.type !== undefined) {
      payload["type"] = dto.type;
    } else if (dto.pickupAvailable !== undefined) {
      payload["type"] = dto.pickupAvailable ? "store_pickup" : "own_rider";
    }
    if (dto.carrier !== undefined) payload["carrier"] = dto.carrier ?? null;
    if (dto.etaMinDays != null || dto.etaMaxDays != null) {
      payload["estimatedDays"] = {
        min: dto.etaMinDays ?? 1,
        max: dto.etaMaxDays ?? dto.etaMinDays ?? 7,
      };
    }
    const updated = await v2Delivery.updateMethod(id, payload);
    return mapDeliveryMethodToZone(updated as Record<string, unknown>);
  },
  async deleteZone(id: string): Promise<void> {
    // backend-v2 deactivates rather than deletes delivery methods.
    await v2Delivery.updateMethod(id, { isActive: false });
  },
  async listQuotes(): Promise<ApiOrder[]> {
    // Real queue: quote-needed orders are pending_payment Orders persisted
    // with deliveryMethod "quote_required" and shippingQuote.state REQUESTED
    // (or QUOTED, still awaiting payment). Listing stays order-based — no
    // dedicated quote collection exists.
    const docs = await v2Orders
      .list({ status: "pending_payment", limit: 100 })
      .catch(rethrowLegacy);
    return docs
      .filter(
        (doc) =>
          String((doc as unknown as Record<string, unknown>)["deliveryMethod"] ?? "") ===
          "quote_required",
      )
      .map((doc) => toApiOrder(doc as never));
  },
  async submitQuote(
    orderId: string,
    dto: {
      amount: number;
      currency: string;
      carrier?: string;
      etaDays?: number;
      note?: string;
      validDays?: number;
    },
  ): Promise<ApiOrder> {
    // PATCH /orders/:id/shipping-quote takes minor units; the admin form
    // collects the fee in major units of the order currency.
    const updated = await v2Orders
      .submitShippingQuote(orderId, {
        amount: Math.round(dto.amount * 100),
        currency: dto.currency,
        carrier: dto.carrier ?? null,
        etaDays: dto.etaDays,
        note: dto.note ?? null,
        validDays: dto.validDays,
      })
      .catch(rethrowLegacy);
    return toApiOrder(updated as never);
  },
  async overrideFee(orderId: string, dto: { amount: number; reason: string }): Promise<ApiOrder> {
    void orderId;
    void dto;
    throw new ApiError(501, "backend-v2 has no shipping-fee override endpoint.");
  },
  async createAdjustment(
    orderId: string,
    dto: { type: "refund" | "extra_charge"; amount: number; reason: string },
  ): Promise<ApiOrder> {
    void orderId;
    void dto;
    throw new ApiError(501, "backend-v2 has no shipping-adjustment endpoint.");
  },
  async getSettings(): Promise<ApiShippingSettings> {
    // backend-v2 has no dedicated shipping-settings endpoint; the Store
    // document already carries a free-form `settings` object exposed via
    // GET/PATCH /stores/:id, so quote settings persist per scoped store.
    const storeId = storeIdOrThrow();
    const store = await v2Organisation.getStore(storeId).catch(rethrowLegacy);
    return settingsFromStoreDoc(store);
  },
  async updateSettings(dto: Partial<ApiShippingSettings>): Promise<ApiShippingSettings> {
    const storeId = storeIdOrThrow();
    const store = await v2Organisation.getStore(storeId).catch(rethrowLegacy);
    const existing = storeSettingsRecord(store);
    // PATCH /stores/:id $sets the whole `settings` object — merge so sibling
    // store settings keys always survive a quote-settings save.
    const merged: Record<string, unknown> = { ...existing };
    if (dto.quoteSlaHours !== undefined) merged["quoteSlaHours"] = dto.quoteSlaHours;
    if (dto.quoteValidDays !== undefined) merged["quoteValidDays"] = dto.quoteValidDays;
    if (dto.adminAlertEmails !== undefined) merged["adminAlertEmails"] = dto.adminAlertEmails;
    if (dto.quoteAmountCapNgn !== undefined)
      merged["quoteAmountCapMinorUnits"] = dto.quoteAmountCapNgn;
    const updated = await v2Organisation
      .updateStore(storeId, { settings: merged })
      .catch(rethrowLegacy);
    return settingsFromStoreDoc(updated);
  },
};

/** Read a backend-v2 Store doc's raw `settings` object. */
function storeSettingsRecord(doc: unknown): Record<string, unknown> {
  const record = (doc ?? {}) as Record<string, unknown>;
  const settings = record["settings"];
  return settings && typeof settings === "object" ? (settings as Record<string, unknown>) : {};
}

/** Map persisted Store.settings quote keys onto the Settings-tab shape. */
function settingsFromStoreDoc(doc: unknown): ApiShippingSettings {
  const settings = storeSettingsRecord(doc);
  const capMinor = settings["quoteAmountCapMinorUnits"];
  return {
    quoteSlaHours: Number(settings["quoteSlaHours"] ?? 24) || 24,
    quoteValidDays: Number(settings["quoteValidDays"] ?? 7) || 7,
    adminAlertEmails: String(settings["adminAlertEmails"] ?? ""),
    quoteAmountCapNgn: capMinor != null ? Number(capMinor) : 0,
  };
}

// â”€â”€ Admin: Currency Config â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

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
    return v2CurrencyConfig.get() as unknown as Promise<ApiCurrencyConfig>;
  },
  update(dto: Partial<Omit<ApiCurrencyConfig, "configKey" | "updatedAt">>) {
    return v2CurrencyConfig.update(
      dto as unknown as Record<string, unknown>,
    ) as unknown as Promise<ApiCurrencyConfig>;
  },
};

// â”€â”€ Lookbook â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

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

function mapLookbookDoc(doc: Record<string, unknown>): ApiLookbookItem {
  const title = String(doc["title"] ?? "");
  const cover = String(doc["coverImageUrl"] ?? "");
  return {
    _id: String(doc["_id"] ?? ""),
    title,
    caption: String(doc["description"] ?? ""),
    imageUrl: cover || String(doc["imageUrl"] ?? ""),
    season: String(doc["countryId"] ?? title),
    sortOrder: 0,
    published: String(doc["status"] ?? "") === "published",
    createdAt: String(doc["createdAt"] ?? ""),
    updatedAt: String(doc["updatedAt"] ?? doc["createdAt"] ?? ""),
  };
}

export const lookbook = {
  list() {
    return v2Lookbooks
      .list()
      .then((docs) => (docs as unknown as Record<string, unknown>[]).map(mapLookbookDoc))
      .catch(rethrowLegacy);
  },
};

export const adminLookbook = {
  list() {
    return v2Lookbooks
      .list()
      .then((docs) => (docs as unknown as Record<string, unknown>[]).map(mapLookbookDoc))
      .catch(rethrowLegacy);
  },
  create(dto: {
    title: string;
    caption?: string;
    imageUrl: string;
    season?: string;
    sortOrder?: number;
    published?: boolean;
  }) {
    return v2Lookbooks
      .create({
        companyId: v2GetCompanyId() ?? "",
        countryId: dto.season ?? "",
        title: dto.title,
        description: dto.caption,
        coverImageUrl: dto.imageUrl,
      })
      .then((doc) => mapLookbookDoc(doc as unknown as Record<string, unknown>))
      .catch(rethrowLegacy);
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
    return v2Lookbooks
      .update(id, {
        title: dto.title,
        description: dto.caption,
        coverImageUrl: dto.imageUrl,
        status: dto.published === true ? "published" : "draft",
      })
      .then((doc) => mapLookbookDoc(doc as unknown as Record<string, unknown>))
      .catch(rethrowLegacy);
  },
  remove(id: string) {
    return v2Lookbooks.remove(id).catch(rethrowLegacy);
  },
  reorder(items: { id: string; sortOrder: number }[]) {
    void items; // backend-v2 sorts by createdAt; no reorder endpoint.
    return Promise.resolve();
  },
};

// â”€â”€ Public API â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export type ApiPublicCountry = {
  code: string;
  name: string;
};

export const publicApi = {
  listCountries() {
    return v2Organisation
      .selectorCountries()
      .then((countries) => countries.map((c) => ({ code: c.isoCode, name: c.name })))
      .catch(rethrowLegacy);
  },
};

// â”€â”€ Admin: Countries â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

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

function mapSelectorCountryToApiCountry(c: {
  id: string;
  name: string;
  isoCode: string;
  currency: string;
  language: string;
  timeZone: string;
  featureFlags: Record<string, boolean>;
  minorUnit?: number;
  status?: "active" | "paused" | "archived";
  returnWindowDays?: number;
  gatewayPriority?: string[];
  guestCheckoutEnabled?: boolean;
  marketingConsentRequired?: boolean;
}): ApiCountry {
  return {
    _id: c.id,
    name: c.name,
    isoCode: c.isoCode,
    currency: c.currency,
    minorUnit: c.minorUnit ?? 2,
    timeZone: c.timeZone,
    language: c.language,
    returnWindowDays: c.returnWindowDays ?? 14,
    gatewayPriority: c.gatewayPriority ?? [],
    guestCheckoutEnabled: c.guestCheckoutEnabled ?? c.featureFlags["guestCheckoutEnabled"] ?? true,
    marketingConsentRequired: c.marketingConsentRequired ?? false,
    featureFlags: c.featureFlags,
    status: c.status ?? "active",
  };
}

export const adminCountries = {
  list() {
    return v2Organisation
      .selectorCountries()
      .then((countries) => countries.map(mapSelectorCountryToApiCountry))
      .catch(rethrowLegacy);
  },
  get(id: string) {
    return v2Organisation
      .getCountry(id)
      .then((doc) => withId<ApiCountry>(doc))
      .catch(rethrowLegacy);
  },
  create(dto: Omit<ApiCountry, "_id" | "createdAt" | "updatedAt">) {
    const payload: Record<string, unknown> = {
      name: dto.name,
      isoCode: dto.isoCode,
      currency: dto.currency,
      minorUnit: dto.minorUnit,
      timeZone: dto.timeZone,
      language: dto.language,
      gatewayPriority: dto.gatewayPriority,
      guestCheckoutEnabled: dto.guestCheckoutEnabled,
      returnWindowDays: dto.returnWindowDays,
      marketingConsentRequired: dto.marketingConsentRequired,
      featureFlags: dto.featureFlags,
      status: dto.status,
    };
    const companyId = v2GetCompanyId();
    if (companyId) payload["companyId"] = companyId;
    return v2Organisation
      .createCountry(payload)
      .then((doc) => withId<ApiCountry>(doc))
      .catch(rethrowLegacy);
  },
  update(id: string, dto: Partial<Omit<ApiCountry, "_id" | "createdAt" | "updatedAt">>) {
    return v2Organisation
      .updateCountry(id, dto as unknown as Record<string, unknown>)
      .then((doc) => withId<ApiCountry>(doc))
      .catch(rethrowLegacy);
  },
};

// â”€â”€ Admin: Stores â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export type ApiStore = {
  _id: string;
  name: string;
  countryId: string;
  address?: string;
  phone?: string;
  email?: string;
  status: "active" | "paused" | "archived";
  /** Free-form store settings object (quote SLA/validity/alert keys live here). */
  settings?: Record<string, unknown>;
  createdAt?: string;
  updatedAt?: string;
};

function mapStoreDoc(doc: unknown): ApiStore {
  const record = (doc ?? {}) as Record<string, unknown>;
  const address = (record["address"] ?? {}) as Record<string, unknown>;
  const addressText =
    typeof record["address"] === "string"
      ? record["address"]
      : [address["line1"], address["line2"], address["city"], address["state"]]
          .filter((part) => Boolean(part))
          .join(", ");
  return {
    _id: String(record["_id"] ?? record["id"] ?? ""),
    name: String(record["name"] ?? ""),
    countryId: String(record["countryId"] ?? ""),
    address: addressText || undefined,
    phone: (record["phone"] as string | undefined) ?? undefined,
    email: (record["notificationEmail"] as string | undefined) ?? undefined,
    status: String(record["status"] ?? "active") as ApiStore["status"],
    settings:
      record["settings"] && typeof record["settings"] === "object"
        ? (record["settings"] as Record<string, unknown>)
        : {},
    createdAt: record["createdAt"] as string | undefined,
    updatedAt: record["updatedAt"] as string | undefined,
  };
}

export const adminStores = {
  listByCountry(countryId: string) {
    return v2Organisation
      .storesByCountry(countryId)
      .then((docs) => docs.map(mapStoreDoc))
      .catch(rethrowLegacy);
  },
  get(id: string) {
    return v2Organisation.getStore(id).then(mapStoreDoc).catch(rethrowLegacy);
  },
  create(dto: Omit<ApiStore, "_id" | "createdAt" | "updatedAt">) {
    const payload: Record<string, unknown> = {
      countryId: dto.countryId,
      name: dto.name,
      type: "physical",
      address: typeof dto.address === "string" ? { line1: dto.address } : dto.address,
      status: dto.status,
    };
    const dtoAny = dto as unknown as Record<string, unknown>;
    if (dtoAny["phone"]) payload["phone"] = dtoAny["phone"];
    const notifEmail = dtoAny["notificationEmail"] ?? dtoAny["email"];
    if (notifEmail) payload["notificationEmail"] = notifEmail;
    const companyId = v2GetCompanyId();
    if (companyId) payload["companyId"] = companyId;
    return v2Organisation.createStore(payload).then(mapStoreDoc).catch(rethrowLegacy);
  },
  async update(id: string, dto: Partial<Omit<ApiStore, "_id" | "createdAt" | "updatedAt">>) {
    const payload: Record<string, unknown> = {};
    const dtoAny = dto as unknown as Record<string, unknown>;
    if (dtoAny["name"] !== undefined) payload["name"] = dtoAny["name"];
    if (dtoAny["status"] !== undefined) payload["status"] = dtoAny["status"];
    if (dtoAny["address"] !== undefined) {
      payload["address"] =
        typeof dtoAny["address"] === "string" ? { line1: dtoAny["address"] } : dtoAny["address"];
    }
    if (dtoAny["notificationEmail"] !== undefined)
      payload["notificationEmail"] = dtoAny["notificationEmail"];
    else if (dtoAny["email"] !== undefined) payload["notificationEmail"] = dtoAny["email"];
    if (dtoAny["phone"] !== undefined) payload["phone"] = dtoAny["phone"];
    // Store.settings is $set as a whole object — merge over the persisted
    // settings so partial store updates never wipe sibling keys.
    if (dtoAny["settings"] !== undefined) {
      const current = await v2Organisation.getStore(id).catch(() => null);
      const existing = current && typeof current === "object" ? storeSettingsRecord(current) : {};
      payload["settings"] = { ...existing, ...(dtoAny["settings"] as Record<string, unknown>) };
    }
    return v2Organisation.updateStore(id, payload).then(mapStoreDoc).catch(rethrowLegacy);
  },
};

// â”€â”€ Admin: POS â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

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

function mapPosOrder(doc: Record<string, unknown>): ApiPosOrder {
  const payment = (doc["posPayment"] ?? {}) as Record<string, unknown>;
  return {
    _id: String(doc["_id"] ?? ""),
    storeId: String(doc["storeId"] ?? ""),
    countryId: String(doc["countryId"] ?? ""),
    items: [],
    total: Number(doc["total"] ?? 0) / 100,
    paymentMethod:
      String(payment["method"] ?? "cash") === "card_terminal"
        ? "card"
        : (String(payment["method"] ?? "cash") as ApiPosOrder["paymentMethod"]),
    status: String(doc["status"] ?? "paid"),
    createdAt: String(doc["createdAt"] ?? new Date().toISOString()),
    updatedAt: String(doc["updatedAt"] ?? ""),
  };
}

export const adminPos = {
  async createOrder(dto: {
    storeId: string;
    countryId: string;
    items: { productId: string; qty: number; unitPrice: number }[];
    paymentMethod: "cash" | "bank_transfer" | "card";
    total: number;
  }) {
    // Map legacy items (productId) onto backend-v2 lines (variantId +
    // storeProductId), resolving each product's first purchasable variant.
    const lines = await Promise.all(
      dto.items.map(async (item) => ({
        variantId: (await resolveVariantId(dto.storeId, item.productId)) ?? item.productId,
        storeProductId: item.productId,
        qty: item.qty,
      })),
    );
    const order = await v2Pos.createOrder({
      storeId: dto.storeId,
      countryId: dto.countryId,
      lines,
      posPayment: {
        method: dto.paymentMethod === "card" ? "card_terminal" : dto.paymentMethod,
        paidAmount: Math.round(dto.total * 100),
      },
    });
    return mapPosOrder(order as unknown as Record<string, unknown>);
  },
  listOrders(params?: { storeId?: string; status?: string }) {
    return v2Pos
      .listOrders(params)
      .then((docs) => (docs as unknown as Record<string, unknown>[]).map(mapPosOrder))
      .catch(rethrowLegacy);
  },
  getOrder(id: string) {
    return v2Pos
      .getOrder(id)
      .then((doc) => mapPosOrder(doc as unknown as Record<string, unknown>))
      .catch(rethrowLegacy);
  },
};

// â”€â”€ Admin: Returns â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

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
    void params?.orderId; // backend-v2 filters by storeId/status only
    return v2Returns
      .list({ storeId: params?.storeId, status: params?.status })
      .then((docs) => docs.map((doc) => withId<ApiReturn>(doc)))
      .catch(rethrowLegacy);
  },
  get(id: string) {
    return v2Returns
      .get(id)
      .then((doc) => withId<ApiReturn>(doc))
      .catch(rethrowLegacy);
  },
  create(dto: {
    orderId: string;
    items: { productId: string; qty: number; reason?: string }[];
    notes?: string;
  }) {
    // Legacy items carry store-product ids; backend-v2 wants order-line
    // variant ids, which resolve through the cached variant index.
    const storeId = scopeIds().storeId;
    return (async () => {
      const lines = await Promise.all(
        dto.items.map(async (item) => ({
          orderLineVariantId:
            (storeId ? await resolveVariantId(storeId, item.productId) : null) ?? item.productId,
          qty: item.qty,
          reason: item.reason ?? "not specified",
        })),
      );
      const doc = await v2Returns.create({
        orderId: dto.orderId,
        lines,
        requestedResolution: "refund",
        staffNotes: dto.notes ?? null,
      });
      return withId<ApiReturn>(doc);
    })().catch(rethrowLegacy);
  },
  approve(id: string) {
    return v2Returns
      .approve(id)
      .then((doc) => withId<ApiReturn>(doc))
      .catch(rethrowLegacy);
  },
  receive(id: string) {
    return v2Returns
      .receive(id)
      .then((doc) => withId<ApiReturn>(doc))
      .catch(rethrowLegacy);
  },
  inspect(id: string, dto: { items: { productId: string; condition: string }[] }) {
    const lines = dto.items.map((item) => ({
      orderLineVariantId: item.productId,
      conditionOnReceipt: item.condition as "resaleable" | "damaged" | "missing_parts",
    }));
    return v2Returns
      .inspect(id, { lines })
      .then((doc) => withId<ApiReturn>(doc))
      .catch(rethrowLegacy);
  },
  resolve(id: string, dto: { resolution: "restock" | "refund" | "exchange"; notes?: string }) {
    const resolvedAs = dto.resolution === "restock" ? "refund" : dto.resolution;
    return v2Returns
      .resolve(id, { resolvedAs, staffNotes: dto.notes ?? null })
      .then((doc) => withId<ApiReturn>(doc))
      .catch(rethrowLegacy);
  },
};

// â”€â”€ Admin: Transfers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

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
    void params; // backend-v2 lists by storeId/status scope of the caller
    return v2Transfers
      .list({ status: params?.status })
      .then((docs) => docs.map((doc) => withId<ApiTransfer>(doc)))
      .catch(rethrowLegacy);
  },
  get(id: string) {
    return v2Transfers
      .get(id)
      .then((doc) => withId<ApiTransfer>(doc))
      .catch(rethrowLegacy);
  },
  async create(dto: {
    fromStoreId: string;
    toStoreId: string;
    items: { productId: string; qty: number }[];
    notes?: string;
  }) {
    const lines = await Promise.all(
      dto.items.map(async (item) => ({
        variantId: (await resolveVariantId(dto.fromStoreId, item.productId)) ?? item.productId,
        qtyRequested: item.qty,
      })),
    );
    const doc = await v2Transfers.create({
      fromStoreId: dto.fromStoreId,
      toStoreId: dto.toStoreId,
      lines,
      notes: dto.notes ?? null,
    });
    return withId<ApiTransfer>(doc);
  },
  request(id: string) {
    return v2Transfers
      .request(id)
      .then((doc) => withId<ApiTransfer>(doc))
      .catch(rethrowLegacy);
  },
  approve(id: string) {
    return v2Transfers
      .approve(id)
      .then((doc) => withId<ApiTransfer>(doc))
      .catch(rethrowLegacy);
  },
  reject(id: string) {
    return v2Transfers
      .reject(id)
      .then((doc) => withId<ApiTransfer>(doc))
      .catch(rethrowLegacy);
  },
  ship(id: string, dto?: { trackingRef?: string }) {
    return v2Transfers
      .ship(id, dto ? { lines: [], notes: dto.trackingRef ?? null } : undefined)
      .then((doc) => withId<ApiTransfer>(doc))
      .catch(rethrowLegacy);
  },
  async receive(id: string, dto: { items: { productId: string; receivedQty: number }[] }) {
    const storeId = scopeIds().storeId;
    const lines = await Promise.all(
      dto.items.map(async (item) => ({
        variantId:
          (storeId ? await resolveVariantId(storeId, item.productId) : null) ?? item.productId,
        qtyReceived: item.receivedQty,
      })),
    );
    const doc = await v2Transfers.receive(id, { lines });
    return withId<ApiTransfer>(doc);
  },
};

// â”€â”€ Admin: Stock Counts â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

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
    return v2StockCounts
      .list({ storeId: params?.storeId, status: params?.status })
      .then((docs) => docs.map((doc) => withId<ApiStockCount>(doc)))
      .catch(rethrowLegacy);
  },
  get(id: string) {
    return v2StockCounts
      .get(id)
      .then((doc) => withId<ApiStockCount>(doc))
      .catch(rethrowLegacy);
  },
  create(dto: {
    storeId: string;
    countType: "full" | "spot";
    lines?: { productId: string }[];
    notes?: string;
  }) {
    void dto.lines; // backend-v2 derives count lines from live stock levels
    return v2StockCounts
      .create({
        storeId: dto.storeId,
        scope: dto.countType === "spot" ? "spot" : "full",
        notes: dto.notes ?? null,
      })
      .then((doc) => withId<ApiStockCount>(doc))
      .catch(rethrowLegacy);
  },
  start(id: string) {
    return v2StockCounts
      .start(id)
      .then((doc) => withId<ApiStockCount>(doc))
      .catch(rethrowLegacy);
  },
  async submitLines(id: string, dto: { lines: { productId: string; countedQty: number }[] }) {
    const storeId = scopeIds().storeId;
    const entries = await Promise.all(
      dto.lines.map(async (line) => ({
        variantId:
          (storeId ? await resolveVariantId(storeId, line.productId) : null) ?? line.productId,
        countedQty: line.countedQty,
      })),
    );
    const doc = await v2StockCounts.submitLines(id, entries);
    return withId<ApiStockCount>(doc);
  },
  submit(id: string) {
    return v2StockCounts
      .submit(id)
      .then((doc) => withId<ApiStockCount>(doc))
      .catch(rethrowLegacy);
  },
  approve(id: string) {
    return v2StockCounts
      .approve(id)
      .then((doc) => withId<ApiStockCount>(doc))
      .catch(rethrowLegacy);
  },
};

// â”€â”€ Admin: Reports â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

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
    return v2Reports
      .request(dto as never)
      .then((doc) => withId<ApiReportRun>(doc))
      .catch(rethrowLegacy);
  },
  list() {
    return v2Reports
      .list()
      .then((docs) => docs.map((doc) => withId<ApiReportRun>(doc)))
      .catch(rethrowLegacy);
  },
  get(id: string) {
    return v2Reports
      .list()
      .then((docs) => {
        const match = (docs as unknown as { _id?: string; id?: string }[]).find(
          (doc) => String(doc._id ?? doc.id ?? "") === id,
        );
        if (!match) throw new ApiError(404, "Report run not found.");
        return withId<ApiReportRun>(match);
      })
      .catch(rethrowLegacy);
  },
};
