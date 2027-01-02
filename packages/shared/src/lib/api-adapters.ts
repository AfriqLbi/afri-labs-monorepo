/**
 * backend-v2 → legacy-API adapters.
 *
 * The original storefront pages render legacy shapes (ApiProduct, ApiOrder,
 * ApiCategory, ApiCustomOrder, ApiMeasurementProfile) and this module maps
 * backend-v2 payloads into exactly those shapes, so no page markup changes.
 * All money crossing this boundary is converted from backend-v2 minor units
 * into the major units the legacy UI expects (it multiplies by 100 before
 * calling formatAmount).
 */

import type {
  ApiCategory,
  ApiCustomOrder,
  ApiMeasurementProfile,
  ApiOrder,
  MeasurementField,
  OrderReferenceStatus,
  Paginated,
  ShippingAddress,
} from "./api.ts";
import {
  catalogue,
  type MeasurementProfileDoc,
  type OrgDoc,
  type ProductListItem,
  type VariantView,
} from "./api-v2.ts";

// ── Variant index (product ↔ variant resolution for the cart) ────────────────

const byKey = new Map<string, string>();
const byProduct = new Map<string, VariantView[]>();

// ── Cart display-metadata mirror ─────────────────────────────────────────────
// backend-v2 cart lines carry ids only; the product page records title/image/
// price per variant so the cart drawer can render without extra catalogue
// round-trips.

const CART_META_KEY = "labi_cart_meta";

export type CartMetaEntry = {
  productId: string;
  name: string;
  image: string;
  unitPrice: number; // minor units
  currency: string | null;
  size: string | null;
  color: string | null;
  weightGrams?: number;
};

export function readCartMeta(): Record<string, CartMetaEntry> {
  try {
    const raw = localStorage.getItem(CART_META_KEY);
    return raw ? (JSON.parse(raw) as Record<string, CartMetaEntry>) : {};
  } catch {
    return {};
  }
}

export function rememberCartMeta(variantId: string, entry: CartMetaEntry): void {
  const map = readCartMeta();
  map[variantId] = entry;
  try {
    localStorage.setItem(CART_META_KEY, JSON.stringify(map));
  } catch {
    /* ignore */
  }
}

export function seedCartMeta(
  product: { _id: string; title: string; images: string[] },
  variants: VariantView[],
): void {
  for (const variant of variants) {
    rememberCartMeta(variant._id, {
      productId: product._id,
      name: product.title,
      image: product.images[0] ?? "",
      unitPrice: variant.priceMinorUnits ?? 0,
      currency: variant.currency ?? null,
      size: variant.attributes?.["size"] ?? variant.attributes?.["Size"] ?? null,
      color:
        variant.attributes?.["color"] ??
        variant.attributes?.["colour"] ??
        variant.attributes?.["Color"] ??
        null,
      weightGrams: variant.weightGrams ?? undefined,
    });
  }
}

function variantKey(productId: string, size?: string, color?: string): string {
  return `${productId}|${(size ?? "").toLowerCase()}|${(color ?? "").toLowerCase()}`;
}

export function rememberVariants(storeProductId: string, variants: VariantView[]): void {
  byProduct.set(storeProductId, variants);
  for (const variant of variants) {
    const size = variant.attributes?.["size"] ?? variant.attributes?.["Size"];
    const color =
      variant.attributes?.["color"] ??
      variant.attributes?.["colour"] ??
      variant.attributes?.["Color"];
    byKey.set(variantKey(storeProductId, size, color), variant._id);
    byKey.set(variantKey(storeProductId, size), variant._id);
  }
}

export function cachedVariants(storeProductId: string): VariantView[] | null {
  return byProduct.get(storeProductId) ?? null;
}

export function cachedVariantId(
  storeProductId: string,
  size?: string,
  color?: string,
): string | null {
  return (
    byKey.get(variantKey(storeProductId, size, color)) ??
    byKey.get(variantKey(storeProductId, size)) ??
    null
  );
}

/** Resolve the variant id for a product + size/color, fetching when needed. */
export async function resolveVariantId(
  storeId: string | null,
  storeProductId: string,
  size?: string,
  color?: string,
): Promise<string | null> {
  const direct = cachedVariantId(storeProductId, size, color);
  if (direct) return direct;

  const cached = cachedVariants(storeProductId);
  const variants =
    cached ??
    (storeId ? await catalogue.listVariants(storeId, storeProductId).catch(() => []) : []);
  if (variants.length === 0) return null;
  rememberVariants(storeProductId, variants);

  const wantedSize = size?.toLowerCase();
  const wantedColor = color?.toLowerCase();
  const match = variants.find((v) => {
    const attrs = Object.fromEntries(
      Object.entries(v.attributes ?? {}).map(([k, val]) => [
        k.toLowerCase(),
        String(val).toLowerCase(),
      ]),
    );
    const sizeOk = !wantedSize || attrs["size"] === wantedSize || attrs["sizes"] === wantedSize;
    const colorOk =
      !wantedColor || attrs["color"] === wantedColor || attrs["colour"] === wantedColor;
    return sizeOk && colorOk;
  });
  return (match ?? variants[0])._id;
}

// ── Money / misc helpers ─────────────────────────────────────────────────────

function major(minor: unknown): number {
  const value = Number(minor ?? 0);
  return Number.isFinite(value) ? value / 100 : 0;
}

function text(doc: Record<string, unknown>, key: string): string {
  const value = doc[key];
  if (value == null) return "";
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    return String(obj["name"] ?? obj["title"] ?? obj["code"] ?? "");
  }
  return String(value);
}

function asRecordArray(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
}

function meta(item: ProductListItem | Record<string, unknown>): Record<string, unknown> {
  const record = item as Record<string, unknown>;
  const metadata = record["metadata"];
  return metadata && typeof metadata === "object" ? (metadata as Record<string, unknown>) : {};
}

function tagsOf(item: ProductListItem): string[] {
  const fromMeta = meta(item)["tags"];
  if (Array.isArray(fromMeta)) return fromMeta.map(String);
  return [];
}

function specsOf(item: ProductListItem): { label: string; value: string }[] {
  const fromMeta = meta(item)["specs"];
  if (Array.isArray(fromMeta)) {
    return (fromMeta as { label?: unknown; value?: unknown }[]).map((s) => ({
      label: String(s.label ?? ""),
      value: String(s.value ?? ""),
    }));
  }
  const description = item.description ?? "";
  return description ? [{ label: "About", value: description.slice(0, 240) }] : [];
}

function sizesFromVariants(variants: VariantView[]): string[] {
  const sizes = variants
    .map((v) => v.attributes?.["size"] ?? v.attributes?.["Size"] ?? v.attributes?.["sizes"])
    .filter((s): s is string => Boolean(s));
  return [...new Set(sizes)];
}

// ── Product adapters ─────────────────────────────────────────────────────────

export type ProductWithVariants = {
  product: import("./api.ts").ApiProduct;
  similar: import("./api.ts").ApiProduct[];
  variants: VariantView[];
};

export function toApiProduct(
  item: ProductListItem,
  variants: VariantView[] = [],
): import("./api.ts").ApiProduct {
  const m = meta(item);
  const categorySlug =
    (m["categorySlug"] as string | undefined) ?? (m["category"] as string | undefined) ?? "women";
  const categoryName =
    (m["categoryName"] as string | undefined) ?? String(categorySlug).replace(/[-_]/g, " ");
  const images = item.imageUrls?.length > 0 ? item.imageUrls : (item.images ?? []);
  const sizes = sizesFromVariants(variants);
  // Prefer the master-owned tags the enriched listing carries; fall back to
  // metadata-stored tags for older payloads that never set them.
  const tags = item.tags ?? tagsOf(item);
  const masterCategories = item.categories ?? [];

  return {
    _id: item._id,
    sku: variants[0]?.sku ?? "",
    slug: item.slug ?? "",
    title: item.name,
    brandName: (m["brandName"] as string | undefined) ?? "",
    brandSlug: (m["brandSlug"] as string | undefined) ?? "",
    brandId: (m["brandId"] as string | undefined) ?? "",
    categoryName,
    categorySlug,
    categoryId: item.masterProductId,
    categories: masterCategories.length
      ? masterCategories.map((c) => ({ id: c, name: c, slug: c }))
      : [{ id: item.masterProductId, name: categoryName, slug: categorySlug }],
    price: item.fromPriceMinorUnits != null ? major(item.fromPriceMinorUnits) : 0,
    currency: item.currency ?? "NGN",
    compareAtPrice: null,
    stock: item.totalAvailableStock ?? 0,
    reserved: 0,
    images,
    description: item.description ?? "",
    descriptionHtml: item.description ?? "",
    specs: specsOf(item),
    status: String(
      item.status ?? (item.isActive ? "active" : "draft"),
    ) as import("./api.ts").ApiProduct["status"],
    tags,
    sizes,
    ratingAvg: 0,
    ratingCount: 0,
  };
}

export function toApiProducts(items: ProductListItem[]): import("./api.ts").ApiProduct[] {
  return items.map((item) => toApiProduct(item));
}

export function emptyPage<T>(): Paginated<T> {
  return { items: [], total: 0, page: 1, limit: 20, pages: 0 };
}

// ── Category adapter (derived from the store catalogue metadata) ─────────────

export function toApiCategories(items: ProductListItem[]): ApiCategory[] {
  const seen = new Map<string, string>();
  for (const item of items) {
    const m = meta(item);
    const slug = (m["categorySlug"] as string | undefined) ?? (m["category"] as string | undefined);
    if (!slug) continue;
    if (!seen.has(slug)) {
      seen.set(
        slug,
        (m["categoryName"] as string | undefined) ?? String(slug).replace(/[-_]/g, " "),
      );
    }
  }
  return [...seen.entries()].map(([slug, name], index) => ({
    _id: slug,
    name,
    slug,
    blurb: "",
    imageUrl: "",
    type: "category" as const,
    sortOrder: index,
    subcategories: [],
  }));
}

// ── Order adapters ──────────────────────────────────────────────────────────

type LegacyStatus = ApiOrder["status"];

function mapOrderStatus(status: unknown): LegacyStatus {
  switch (String(status ?? "")) {
    case "pending_payment":
      return "pending_payment";
    case "paid":
    case "confirmed":
      return "paid";
    case "in_production":
      return "paid";
    case "ready":
    case "packed":
    case "shipped":
    case "delivered":
    case "completed":
      return "fulfilled";
    case "cancelled":
      return "cancelled";
    case "refund_requested":
      return "pending_payment";
    case "partially_refunded":
    case "refunded":
      return "refunded";
    case "returned":
      return "refunded";
    case "expired":
      return "abandoned";
    default:
      return "pending_payment";
  }
}

function mapLines(doc: Record<string, unknown>): ApiOrder["items"] {
  return asRecordArray(doc["lines"]).map((line) => {
    const attrs = (line["attributes"] ?? {}) as Record<string, unknown>;
    return {
      productId: String(line["storeProductId"] ?? line["variantId"] ?? ""),
      sku: String(line["sku"] ?? line["variantId"] ?? "").slice(-8),
      title: String(line["name"] ?? "Item"),
      image: String(line["image"] ?? ""),
      qty: Number(line["qty"] ?? 1),
      unitPrice: major(line["unitPrice"]),
      size: (attrs["size"] as string | undefined) ?? null,
      color: (attrs["color"] as string | undefined) ?? null,
    };
  });
}

function mapShippingAddress(doc: Record<string, unknown>): ShippingAddress {
  const addr = (doc["deliveryAddress"] ?? {}) as Record<string, unknown>;
  return {
    fullName: String(addr["recipientName"] ?? ""),
    phone: String(addr["phone"] ?? ""),
    line1: String(addr["line1"] ?? ""),
    line2: (addr["line2"] as string | undefined) ?? "",
    postcode: (addr["postalCode"] as string | undefined) ?? "",
    city: String(addr["city"] ?? ""),
    state: String(addr["state"] ?? ""),
    country: String(addr["country"] ?? ""),
  };
}

export function toApiOrder(doc: OrgDoc): ApiOrder {
  const record = doc as Record<string, unknown>;
  const deliveryMethod = String(record["deliveryMethod"] ?? "");
  const quote = (record["shippingQuote"] ?? null) as Record<string, unknown> | null;
  const quoteState = quote != null ? String(quote["state"] ?? "") : "";
  const isQuoteNeeded = deliveryMethod === "quote_required";
  const isQuoted = quoteState === "QUOTED";
  const mappedStatus = mapOrderStatus(record["status"]);
  const status: LegacyStatus =
    isQuoteNeeded && !isQuoted && mappedStatus === "pending_payment"
      ? "awaiting_shipping_quote"
      : mappedStatus;
  const deliveryFeeMinor = Number(record["deliveryFee"] ?? 0);
  const shippingStatus: ApiOrder["shippingStatus"] = isQuoted
    ? "QUOTED"
    : isQuoteNeeded
      ? "AWAITING_QUOTE"
      : deliveryMethod === "store_pickup"
        ? "PICKUP"
        : deliveryFeeMinor > 0
          ? "CALCULATED"
          : "NOT_CALCULATED";
  const shippingQuote: ApiOrder["shippingQuote"] = quote
    ? {
        state: quoteState as ApiOrder["shippingQuote"] extends null
          ? never
          : NonNullable<ApiOrder["shippingQuote"]>["state"],
        amount: quote["amount"] != null ? Number(quote["amount"]) : undefined,
        currency: (quote["currency"] as string | undefined) ?? String(record["currency"] ?? "NGN"),
        carrier: (quote["carrier"] as string | null) ?? undefined,
        etaDays: quote["etaDays"] != null ? Number(quote["etaDays"]) : undefined,
        note: (quote["note"] as string | null) ?? undefined,
        validUntil: (quote["validUntil"] as string | null) ?? undefined,
        requestedAt: (quote["requestedAt"] as string | null) ?? undefined,
        quotedAt: (quote["quotedAt"] as string | null) ?? undefined,
      }
    : null;
  return {
    _id: String(record["_id"] ?? record["id"] ?? ""),
    orderNumber: String(record["orderNumber"] ?? record["_id"] ?? ""),
    customerId: (record["customerId"] as string | null) ?? null,
    customerEmail: (record["guestEmail"] as string | null) ?? null,
    customerName: null,
    items: mapLines(record),
    subtotal: major(record["subtotal"]),
    discountAmount: 0,
    total: major(record["total"]),
    currency: String(record["currency"] ?? "NGN"),
    chargeCurrency: String(record["currency"] ?? "NGN"),
    displayCurrency: null,
    chargeTotal: null,
    ngnTotal: major(record["total"]),
    fxRate: 1,
    fxBuffer: 0,
    promoCode: null,
    status,
    paymentProvider: "paystack",
    paymentReference: String(record["paymentReference"] ?? record["orderNumber"] ?? ""),
    checkoutUrl: (record["paymentUrl"] as string | null) ?? null,
    shippingAddress: mapShippingAddress(record),
    shippingFee: major(record["deliveryFee"]),
    shippingFeeSource: isQuoted ? "quote" : deliveryFeeMinor > 0 ? "delivery-method" : null,
    shippingZoneName: deliveryMethod || null,
    chargeableWeightGrams: null,
    shippingStatus,
    shippingQuote,
    shippingAdjustments: [],
    productionStage:
      status === "fulfilled"
        ? "delivered"
        : record["status"] === "in_production"
          ? "cutting"
          : null,
    reservationExpiresAt: null,
    paidAt: (record["paidAt"] as string | null) ?? null,
    fulfilledAt: (record["deliveredAt"] as string | null) ?? null,
    createdAt: String(record["createdAt"] ?? new Date().toISOString()),
    updatedAt: String(record["updatedAt"] ?? record["createdAt"] ?? ""),
  };
}

export function toOrderReference(payment: Record<string, unknown>): OrderReferenceStatus {
  // The v2 payment status response shape is:
  //   { reference, status: "succeeded"|"failed"|"pending",
  //     amountMinorUnits, currency, paidAt?, paymentStatus }
  // Map gateway verify status → order status.
  // Also accept paymentStatus (the persisted Payment.status) as a secondary
  // signal for cases where the gateway verify call hasn't caught up yet.
  const gatewayStatus = String(payment["status"] ?? "");
  const persistedStatus = String(payment["paymentStatus"] ?? "");

  let status: OrderReferenceStatus["status"];
  // Prefer the persisted payment status when it's terminal, since the
  // gateway verify may still return "pending" briefly after a webhook fires.
  const resolvedStatus = persistedStatus || gatewayStatus;
  switch (resolvedStatus) {
    case "succeeded":
    case "paid":
      status = "paid";
      break;
    case "failed":
      status = "failed";
      break;
    case "abandoned":
    case "expired":
      status = "abandoned";
      break;
    case "refunded":
    case "partially_refunded":
      status = "refunded";
      break;
    case "cancelled":
      status = "cancelled";
      break;
    default:
      status = "pending_payment";
  }
  return {
    // The payment status endpoint doesn't return orderId/orderNumber;
    // use the reference as a fallback identifier so the confirm page can
    // render a tracking link. The order-reference fallback path in
    // useOrderByReference will fill in real _id/orderNumber values.
    _id: String(payment["orderId"] ?? payment["_id"] ?? ""),
    orderNumber: String(payment["orderNumber"] ?? payment["reference"] ?? ""),
    status,
    customerEmail: (payment["email"] as string | null) ?? null,
    customerName: null,
    paymentProvider: "paystack",
    checkoutUrl: (payment["checkoutUrl"] as string | null) ?? null,
  };
}

// ── Custom request adapter ───────────────────────────────────────────────────

function mapCustomStatus(status: unknown): ApiCustomOrder["status"] {
  switch (String(status ?? "")) {
    case "under_review":
    case "submitted":
      return "pending_review";
    case "quote_sent":
      return "quoted";
    case "accepted":
      return "approved";
    case "pending_payment":
      return "payment_pending";
    case "paid":
      return "paid";
    case "in_production":
      return "in_production";
    case "completed":
    case "ready":
    case "delivered":
      return "completed";
    case "cancelled":
    case "declined":
      return "cancelled";
    case "refunded":
      return "refunded";
    default:
      return "pending_review";
  }
}

export function toApiCustomOrder(doc: OrgDoc): ApiCustomOrder {
  const record = doc as Record<string, unknown>;
  return {
    _id: String(record["_id"] ?? record["id"] ?? ""),
    referenceNumber: String(record["referenceNumber"] ?? record["_id"] ?? "").slice(-8),
    customerId: (record["customerId"] as string | null) ?? null,
    customerEmail: (record["guestEmail"] as string | null) ?? "",
    customerName: "",
    customerPhone: null,
    description: String(record["description"] ?? ""),
    garmentCategory: String(record["garmentType"] ?? "custom"),
    fabricChoice: null,
    referenceImages: (record["referenceImageUrls"] as string[]) ?? [],
    measurement: null,
    status: mapCustomStatus(record["status"]),
    quotedPrice: record["quotedPrice"] != null ? major(record["quotedPrice"]) : null,
    estimatedReadyDate: (record["estimatedReadyDate"] as string | null) ?? null,
    adminQuoteNote: (record["notes"] as string | null) ?? null,
    paymentProvider: null,
    checkoutUrl: (record["paymentUrl"] as string | null) ?? null,
    whatsappLink: null,
    linkedOrderId: (record["orderId"] as string | null) ?? null,
    createdAt: String(record["createdAt"] ?? new Date().toISOString()),
    updatedAt: String(record["updatedAt"] ?? record["createdAt"] ?? ""),
  };
}

// ── Measurement profile adapter ─────────────────────────────────────────────

export function toApiMeasurementProfile(doc: MeasurementProfileDoc): ApiMeasurementProfile {
  const record = doc as Record<string, unknown>;
  const fields = (record["fields"] as MeasurementField[] | undefined) ?? [];
  const legacyFields: MeasurementField[] = fields.length
    ? fields.map((f) => ({
        key: String(f.key ?? ""),
        label: String(f.label ?? f.key ?? ""),
        value: Number(f.value ?? 0),
      }))
    : Object.entries((record["measurements"] as Record<string, number> | undefined) ?? {}).map(
        ([key, value]) => ({
          key,
          label: key.replace(/_/g, " "),
          value: Number(value),
        }),
      );
  return {
    _id: String(record["_id"] ?? record["id"] ?? ""),
    userId: String(record["customerId"] ?? ""),
    garmentType: String(record["garmentType"] ?? ""),
    garmentLabel: (record["garmentLabel"] as string | null) ?? null,
    measurements: legacyFields,
    notes: (record["notes"] as string | null) ?? null,
    createdAt: String(record["createdAt"] ?? new Date().toISOString()),
    updatedAt: String(record["updatedAt"] ?? record["createdAt"] ?? ""),
  };
}
