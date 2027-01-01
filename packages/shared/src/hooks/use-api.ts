/**
 * Thin wrappers over TanStack Query for each API resource.
 * Keeps page components clean — one import, one hook call.
 */
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  catalog,
  orders,
  customOrders,
  measurements,
  adminOrders,
  adminCustomOrders,
  adminAnalytics,
  adminCatalog,
  lookbook,
  adminLookbook,
  type Paginated,
  type ApiProduct,
} from "../lib/api.ts";
import {
  catalogue as v2Catalogue,
  customRequests as v2CustomRequests,
  delivery as v2Delivery,
  lookbooks as v2Lookbooks,
  measurements as v2Measurements,
  orders as v2Orders,
  type ProductListItem,
  type VariantView,
} from "../lib/api-v2.ts";
import {
  cachedVariants,
  emptyPage,
  readCartMeta,
  rememberVariants,
  seedCartMeta,
  toApiCategories,
  toApiCustomOrder,
  toApiMeasurementProfile,
  toApiOrder,
  toApiProduct,
} from "../lib/api-adapters.ts";
import { useStoreScope } from "../components/providers/scope.tsx";

// ── Catalog ───────────────────────────────────────────────────────────────────
// backend-v2 store-scoped catalogue with client-side filters that the API
// does not expose yet (price band, sort, pagination).

type ProductListParams = Parameters<typeof catalog.listProducts>[0];

function paginate<T>(items: T[], page = 1, limit = 24): Paginated<T> {
  const total = items.length;
  const pages = Math.max(1, Math.ceil(total / Math.max(1, limit)));
  const current = Math.min(Math.max(1, page), pages);
  return {
    items: items.slice((current - 1) * limit, current * limit),
    total,
    page: current,
    limit,
    pages,
  };
}

export function useProducts(params?: ProductListParams) {
  const { storeId } = useStoreScope();
  return useQuery({
    queryKey: ["products", storeId, params],
    queryFn: async (): Promise<Paginated<ApiProduct>> => {
      if (!storeId) return emptyPage<ApiProduct>();
      const items = await v2Catalogue.listAllProducts(storeId, {
        q: params?.q,
        category: params?.categorySlug,
      });

      const minMinor = params?.min != null ? params.min * 100 : Number.NEGATIVE_INFINITY;
      const maxMinor = params?.max != null ? params.max * 100 : Number.POSITIVE_INFINITY;

      const filtered = items.filter((item) => {
        const price = item.fromPriceMinorUnits ?? Number.POSITIVE_INFINITY;
        return price >= minMinor && price <= maxMinor;
      });

      const mapped = filtered.map((item) => toApiProduct(item));
      const sorted = [...mapped].sort((a, b) => {
        if (params?.sort === "price_asc") return a.price - b.price;
        if (params?.sort === "price_desc") return b.price - a.price;
        if (params?.sort === "name_asc") return a.title.localeCompare(b.title);
        return 0;
      });

      return paginate(sorted, params?.page ?? 1, params?.limit ?? 24);
    },
    staleTime: 5 * 60_000,
    gcTime: 24 * 60 * 60_000,
    enabled: Boolean(storeId),
  });
}

export function useProduct(slug: string) {
  const { storeId } = useStoreScope();
  return useQuery({
    queryKey: ["product", storeId, slug],
    queryFn: async (): Promise<{
      product: ApiProduct;
      similar: ApiProduct[];
      variants: VariantView[];
    }> => {
      const empty = { product: null, similar: [], variants: [] } as never;
      if (!storeId || !slug) return empty;

      let doc: Record<string, unknown> | null = null;
      try {
        const res = await v2Catalogue.getProductBySlug(storeId, slug);
        doc = res.data;
      } catch {
        doc = null;
      }

      let item: ProductListItem | null = null;
      if (!doc) {
        // Step 2: try by-ID lookup (slug param doubles as productId in the fallback)
        if (storeId) {
          try {
            const byId = await v2Catalogue.getProductById(storeId, slug);
            if (byId) {
              item = byId;
            }
          } catch {
            item = null;
          }
        }

        if (!item) {
          // Step 3: fall back to full listing scan
          const items = await v2Catalogue.listAllProducts(storeId);
          item =
            items.find((p) => p._id === slug || p.slug === slug) ??
            items.find((p) => p.slug?.endsWith(slug)) ??
            null;
        }
        if (!item) return empty;
      }

      const productId = item?._id ?? String(doc?.["_id"] ?? "");
      const variants = productId
        ? await v2Catalogue.listVariants(storeId, productId).catch(() => [] as VariantView[])
        : [];
      if (productId && variants.length > 0) {
        rememberVariants(productId, variants);
      }

      const list = item
        ? [item]
        : [
            {
              _id: productId,
              storeId,
              countryId: String(doc?.["countryId"] ?? ""),
              masterProductId: String(doc?.["masterProductId"] ?? ""),
              name: String(doc?.["name"] ?? ""),
              slug: (doc?.["slug"] as string | null) ?? slug,
              images: (doc?.["images"] as string[]) ?? [],
              imageUrls: (doc?.["imageUrls"] as string[]) ?? [],
              isActive: true,
              position: Number(doc?.["position"] ?? 0),
              fromPriceMinorUnits: (variants[0]?.priceMinorUnits as number | null) ?? null,
              currency: variants[0]?.currency ?? null,
              totalAvailableStock:
                variants.reduce((sum, v) => sum + (v.availableStock ?? 0), 0) ?? 0,
              inStock: variants.some((v) => v.inStock),
            } satisfies ProductListItem,
          ];

      const product = toApiProduct(list[0], variants);
      if (variants.length > 0) {
        product.sizes = product.sizes.length ? product.sizes : ["One Size"];
        // Record display data so the cart drawer can render this product's
        // lines straight after an add-to-cart.
        seedCartMeta({ _id: product._id, title: product.title, images: product.images }, variants);
      }

      const others = (await v2Catalogue.listProducts(storeId, { limit: 8 })).filter(
        (p) => p._id !== productId,
      );
      return {
        product,
        similar: others.slice(0, 4).map((p) => toApiProduct(p)),
        variants,
      };
    },
    staleTime: 5 * 60_000,
    gcTime: 24 * 60 * 60_000,
    enabled: Boolean(slug),
  });
}

export function useCategories(type?: "category" | "section") {
  const { storeId } = useStoreScope();
  void type;
  return useQuery({
    queryKey: ["categories", storeId],
    queryFn: async () => {
      if (!storeId) return [];
      const items = await v2Catalogue.listAllProducts(storeId);
      return toApiCategories(items);
    },
    staleTime: 10 * 60_000,
    gcTime: 24 * 60 * 60_000,
    enabled: Boolean(storeId),
  });
}

// ── Orders ────────────────────────────────────────────────────────────────────
// backend-v2 reads orders by id with a user or guest JWT; a customer-facing
// "my orders" list endpoint does not exist yet, so that hook resolves empty
// until it is ported.

export function useMyOrders(page = 1) {
  return useQuery({
    queryKey: ["my-orders", page],
    queryFn: async (): Promise<Paginated<import("../lib/api.ts").ApiOrder>> => {
      const { orders: v2Orders } = await import("../lib/api-v2.ts");
      const { toApiOrder } = await import("../lib/api-adapters.ts");
      const docs = await v2Orders.list({
        limit: 20,
        skip: (page - 1) * 20,
      });
      const mapped = docs.map((doc) => toApiOrder(doc as never));
      return {
        items: mapped,
        total: mapped.length,
        page,
        limit: 20,
        pages: Math.max(1, Math.ceil(mapped.length / 20)),
      };
    },
    staleTime: 0,
    meta: { persist: false },
  });
}

export function useOrder(id: string, linkToken?: string) {
  return useQuery({
    queryKey: ["order", id, linkToken],
    queryFn: async () => toApiOrder(await v2Orders.get(id, linkToken)),
    staleTime: 0,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      const TERMINAL = new Set(["fulfilled", "cancelled", "refunded", "failed", "abandoned"]);
      if (status && TERMINAL.has(status)) return false;
      return 20_000;
    },
    meta: { persist: false },
    enabled: !!id,
  });
}

// Statuses that should stop polling once observed on the confirm page.
const ORDER_STATUS_TERMINAL = new Set([
  "paid",
  "failed",
  "awaiting_shipping_quote",
  "cancelled",
  "fulfilled",
  "refunded",
  "abandoned",
]);

/**
 * Used by the checkout confirmation page. With webhooks as the payment
 * confirmation mechanism, the confirm page polls until the backend marks the
 * payment as succeeded (or failed). There is no timeout — webhook delivery
 * can be slow and the customer should not see a "failed" state just because
 * the webhook was delayed.
 *
 * Two cases:
 *   - Gateway redirect (Paystack/Flutterwave): ref = gateway payment reference.
 *     Poll GET /payments/:ref/status. The webhook will flip paymentStatus to
 *     "succeeded" and the order to "paid" once it arrives.
 *   - Quote flow: ref = order number passed by the checkout page.
 *     The payment status endpoint will 404 (no payment yet); fall back to
 *     GET /orders/reference/:ref to get order status.
 */
export function useOrderByReference(ref: string | null) {
  return useQuery({
    queryKey: ["order-by-ref", ref],
    queryFn: async (): Promise<import("../lib/api.ts").OrderReferenceStatus> => {
      const { payments: v2Pay, orders: v2Ord } = await import("../lib/api-v2.ts");
      const { toOrderReference, toApiOrder } = await import("../lib/api-adapters.ts");
      try {
        // Try payment-reference lookup first (post-gateway-redirect path)
        const result = await v2Pay.statusByReference(ref!);
        const mapped = toOrderReference(result as Record<string, unknown>);
        // If we got a status but no order _id (payment endpoint doesn't
        // return order data), load the order separately so the confirm page
        // can render the tracking link.
        if (!mapped._id && mapped.status === "paid") {
          try {
            const order = await v2Ord.get(ref!);
            const o = toApiOrder(order as never);
            mapped._id = o._id;
            mapped.orderNumber = mapped.orderNumber || o.orderNumber;
            mapped.customerEmail = mapped.customerEmail ?? o.customerEmail;
          } catch {
            /* order lookup failed — _id stays empty */
          }
        }
        return mapped;
      } catch {
        // Fall back to order-number lookup (quote-flow path or missing payment)
        const { toApiOrder } = await import("../lib/api-adapters.ts");
        const order = await v2Ord.get(ref!);
        const mapped = toApiOrder(order as never);
        return {
          _id: mapped._id,
          orderNumber: mapped.orderNumber,
          status: mapped.status as import("../lib/api.ts").OrderReferenceStatus["status"],
          customerEmail: mapped.customerEmail,
          customerName: mapped.customerName,
          paymentProvider: mapped.paymentProvider,
          checkoutUrl: mapped.checkoutUrl,
        };
      }
    },
    enabled: !!ref,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (status && ORDER_STATUS_TERMINAL.has(status)) return false;
      return 5_000;
    },
    staleTime: 0,
    retry: 2,
    meta: { persist: false },
  });
}

export function useOrderProductionHistory(orderId: string) {
  return useQuery({
    queryKey: ["production-history", orderId],
    queryFn: async (): Promise<{
      currentStage: string | null;
      history: import("../lib/api.ts").ProductionLogEntry[];
    }> => ({ currentStage: null, history: [] }),
    staleTime: 0,
    enabled: !!orderId,
  });
}

// ── Custom Orders ─────────────────────────────────────────────────────────────
// backend-v2 models these as custom requests + quotes. A customer-facing list
// route is not exposed yet; the detail read falls back to the staff token.

export function useMyCustomOrders(page = 1) {
  return useQuery({
    queryKey: ["my-custom-orders", page],
    queryFn: async (): Promise<Paginated<import("../lib/api.ts").ApiCustomOrder>> => {
      const { customRequests } = await import("../lib/api-v2.ts");
      const docs = await customRequests.list({
        limit: 20,
        skip: (page - 1) * 20,
      });
      // toApiCustomOrder is sync — map each doc
      const { toApiCustomOrder } = await import("../lib/api-adapters.ts");
      const mapped = docs.map((doc) => toApiCustomOrder(doc as never));
      return {
        items: mapped,
        total: mapped.length,
        page,
        limit: 20,
        pages: Math.max(1, Math.ceil(mapped.length / 20)),
      };
    },
    staleTime: 0,
    refetchInterval: 30_000,
  });
}

export function useCustomOrder(id: string) {
  return useQuery({
    queryKey: ["custom-order", id],
    queryFn: async () => toApiCustomOrder((await v2CustomRequests.get(id)) as never),
    staleTime: 30_000,
    enabled: !!id,
  });
}

// ── Measurements ──────────────────────────────────────────────────────────────

export function useMeasurementProfiles() {
  return useQuery({
    queryKey: ["measurement-profiles"],
    queryFn: async () =>
      (await v2Measurements.mine()).map((profile) => toApiMeasurementProfile(profile as never)),
    staleTime: 60_000,
  });
}

// ── Admin: Orders ─────────────────────────────────────────────────────────────

export function useAdminOrders(params?: Parameters<typeof adminOrders.list>[0]) {
  return useQuery({
    queryKey: ["admin-orders", params],
    queryFn: () => adminOrders.list(params),
    staleTime: 20_000,
    meta: { persist: false },
  });
}

export function useAdminOrder(id: string) {
  return useQuery({
    queryKey: ["admin-order", id],
    queryFn: () => adminOrders.get(id),
    staleTime: 20_000,
    meta: { persist: false },
    enabled: !!id,
  });
}

export function useAdminCustomOrders(params?: Parameters<typeof adminCustomOrders.list>[0]) {
  return useQuery({
    queryKey: ["admin-custom-orders", params],
    queryFn: () => adminCustomOrders.list(params),
    staleTime: 0, // always refetch when invalidated; mutations happen frequently here
    meta: { persist: false },
  });
}

// ── Admin: Analytics ──────────────────────────────────────────────────────────

export function useAdminMetrics() {
  return useQuery({
    queryKey: ["admin-metrics"],
    queryFn: () =>
      import("../lib/api-v2.ts").then(({ adminAnalyticsV2 }) => adminAnalyticsV2.metrics()),
    staleTime: 60_000,
    meta: { persist: false },
  });
}

export function useAdminRevenueSeries(months = 6) {
  return useQuery({
    queryKey: ["admin-revenue-series", months],
    queryFn: () =>
      import("../lib/api-v2.ts").then(({ adminAnalyticsV2 }) =>
        adminAnalyticsV2.revenueSeries(months),
      ),
    staleTime: 60_000,
    meta: { persist: false },
  });
}

export function useAdminCategoryMix() {
  return useQuery({
    queryKey: ["admin-category-mix"],
    queryFn: () =>
      import("../lib/api-v2.ts").then(({ adminAnalyticsV2 }) => adminAnalyticsV2.categoryMix()),
    staleTime: 60_000,
    meta: { persist: false },
  });
}

export function useAdminTopProducts() {
  return useQuery({
    queryKey: ["admin-top-products"],
    queryFn: () =>
      import("../lib/api-v2.ts").then(({ adminAnalyticsV2 }) => adminAnalyticsV2.topProducts()),
    staleTime: 60_000,
    meta: { persist: false },
  });
}

// ── Admin: Products ───────────────────────────────────────────────────────────

export function useAdminProducts(params?: Parameters<typeof adminCatalog.listProducts>[0]) {
  const { storeId } = useStoreScope();
  return useQuery({
    queryKey: ["admin-products", storeId, params],
    queryFn: () => adminCatalog.listProducts(params),
    staleTime: 30_000,
    enabled: Boolean(storeId),
    meta: { persist: false },
  });
}

export function useAdminLowStock() {
  const { storeId } = useStoreScope();
  return useQuery({
    queryKey: ["admin-low-stock", storeId],
    queryFn: () =>
      import("../lib/api-v2.ts").then(({ adminAnalyticsV2 }) => adminAnalyticsV2.lowStock()),
    staleTime: 60_000,
    enabled: Boolean(storeId),
    meta: { persist: false },
  });
}

// ── Mutation helpers ──────────────────────────────────────────────────────────

export function useAdminSetStock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ productId, stock }: { productId: string; stock: number }) =>
      adminCatalog.setStock({ productId, stock }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-products"] });
      qc.invalidateQueries({ queryKey: ["admin-low-stock"] });
      qc.invalidateQueries({ queryKey: ["admin-metrics"] });
    },
  });
}

export function useAdminMasterProducts(
  params?: Parameters<typeof adminCatalog.listMasterProducts>[0],
) {
  return useQuery({
    queryKey: ["v2-admin-master-products", params],
    queryFn: () => adminCatalog.listMasterProducts(params),
    staleTime: 30_000,
    meta: { persist: false },
  });
}

export function useAdminCreateProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dto: Parameters<typeof adminCatalog.createProduct>[0]) =>
      adminCatalog.createProduct(dto),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-products"] });
      qc.invalidateQueries({ queryKey: ["admin-low-stock"] });
      qc.invalidateQueries({ queryKey: ["admin-metrics"] });
      qc.invalidateQueries({ queryKey: ["scope-selector"] });
      // Masters gain store listings whenever a product is created or a
      // listing is attached to an existing master — refresh the picker.
      qc.invalidateQueries({ queryKey: ["v2-admin-master-products"] });
    },
  });
}

export function useAdminUpdateProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: unknown }) => adminCatalog.updateProduct(id, dto),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-products"] });
      qc.invalidateQueries({ queryKey: ["admin-low-stock"] });
    },
  });
}

export function useAdminDeleteProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => adminCatalog.deleteProduct(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-products"] });
      qc.invalidateQueries({ queryKey: ["admin-low-stock"] });
      qc.invalidateQueries({ queryKey: ["admin-metrics"] });
    },
  });
}

export function useAdminToggleTag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, tag }: { id: string; tag: string }) => adminCatalog.toggleTag(id, tag),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-products"] }),
  });
}

export function useAdminCatalogCategories() {
  return useQuery({
    queryKey: ["admin-catalog-categories"],
    queryFn: () => adminCatalog.listCategories(),
    staleTime: 300_000,
  });
}

export function useAdminCatalogBrands() {
  return useQuery({
    queryKey: ["admin-catalog-brands"],
    queryFn: () => adminCatalog.listBrands(),
    staleTime: 300_000,
  });
}

export function useAdminCreateCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dto: unknown) => adminCatalog.createCategory(dto),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-catalog-categories"] });
      qc.invalidateQueries({ queryKey: ["categories"] });
    },
  });
}

export function useAdminUpdateCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: unknown }) => adminCatalog.updateCategory(id, dto),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-catalog-categories"] });
      qc.invalidateQueries({ queryKey: ["categories"] });
    },
  });
}

export function useAdminDeleteCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => adminCatalog.deleteCategory(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-catalog-categories"] });
      qc.invalidateQueries({ queryKey: ["categories"] });
    },
  });
}

export function useAdminFulfilOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      import("../lib/api-v2.ts").then(({ adminOrdersV2 }) => adminOrdersV2.fulfil(id)),
    onSuccess: (_data, id) => {
      qc.invalidateQueries({ queryKey: ["admin-orders"] });
      qc.invalidateQueries({ queryKey: ["admin-order", id] });
      qc.invalidateQueries({ queryKey: ["admin-metrics"] });
      qc.invalidateQueries({ queryKey: ["my-orders"] });
    },
  });
}

export function useAdminCancelOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      import("../lib/api-v2.ts").then(({ adminOrdersV2 }) => adminOrdersV2.cancel(id)),
    onSuccess: (_data, id) => {
      qc.invalidateQueries({ queryKey: ["admin-orders"] });
      qc.invalidateQueries({ queryKey: ["admin-order", id] });
      qc.invalidateQueries({ queryKey: ["admin-metrics"] });
      qc.invalidateQueries({ queryKey: ["my-orders"] });
    },
  });
}

export function useAdminUpdateProductionStage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, stage, note }: { id: string; stage: string; note?: string }) =>
      import("../lib/api-v2.ts").then(({ productionJobs }) =>
        // Look up the production job whose orderId matches, then update it.
        // Fall back to treating `id` as a direct job id if no job is found.
        productionJobs.list().then((jobs) => {
          const job = jobs.find(
            (j) =>
              String((j as Record<string, unknown>)["orderId"] ?? "") === id ||
              String((j as Record<string, unknown>)["_id"] ?? "") === id,
          );
          const jobId = job ? String((job as Record<string, unknown>)["_id"] ?? id) : id;
          return productionJobs.update(jobId, { status: stage, note });
        }),
      ),
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: ["admin-orders"], refetchType: "all" });
      qc.invalidateQueries({ queryKey: ["production-history", variables.id], refetchType: "all" });
      qc.invalidateQueries({ queryKey: ["production-history"], refetchType: "all" });
      qc.invalidateQueries({ queryKey: ["v2-admin-production-jobs"], refetchType: "all" });
    },
  });
}

export function useAdminSetCustomOrderQuote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      dto,
    }: {
      id: string;
      dto: Parameters<typeof adminCustomOrders.setQuote>[1];
    }) => adminCustomOrders.setQuote(id, dto),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-custom-orders"], refetchType: "all" });
      qc.invalidateQueries({ queryKey: ["v2-admin-custom-requests"], refetchType: "all" });
    },
  });
}

export function useAdminMoveCustomOrderToProduction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => adminCustomOrders.moveToProduction(id),
    onSuccess: (_data, id) => {
      qc.invalidateQueries({ queryKey: ["admin-custom-orders"] });
      qc.invalidateQueries({ queryKey: ["v2-admin-custom-requests"] });
      qc.invalidateQueries({ queryKey: ["production-history", id], refetchType: "all" });
      qc.invalidateQueries({ queryKey: ["production-history"], refetchType: "all" });
      qc.invalidateQueries({ queryKey: ["v2-admin-production-jobs"], refetchType: "all" });
    },
  });
}

export function useAdminUpdateCustomOrderProductionStage() {
  const qc = useQueryClient();
  return useMutation({
    // v2: production stage updates go through production-jobs, not custom orders
    mutationFn: ({
      id,
      stage,
      note,
    }: {
      id: string;
      stage: "cutting" | "sewing" | "quality_check" | "ready" | "delivered";
      note?: string;
    }) =>
      import("../lib/api-v2.ts").then(({ productionJobs }) =>
        productionJobs.list().then((jobs) => {
          const job = jobs.find(
            (j) =>
              String((j as Record<string, unknown>)["customRequestId"] ?? "") === id ||
              String((j as Record<string, unknown>)["orderId"] ?? "") === id ||
              String((j as Record<string, unknown>)["_id"] ?? "") === id,
          );
          const jobId = job ? String((job as Record<string, unknown>)["_id"] ?? id) : id;
          return productionJobs.update(jobId, { status: stage, note });
        }),
      ),
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: ["admin-custom-orders"] });
      qc.invalidateQueries({ queryKey: ["admin-custom-orders-production"] });
      qc.invalidateQueries({ queryKey: ["v2-admin-custom-requests"] });
      qc.invalidateQueries({ queryKey: ["production-history", variables.id], refetchType: "all" });
      qc.invalidateQueries({ queryKey: ["production-history"], refetchType: "all" });
      qc.invalidateQueries({ queryKey: ["v2-admin-production-jobs"], refetchType: "all" });
    },
  });
}

// ── Lookbook ──────────────────────────────────────────────────────────────────

export function useLookbook() {
  return useQuery({
    queryKey: ["lookbook"],
    queryFn: async () => {
      const items = await v2Lookbooks.list();
      return items.map((item) => {
        const record = item as unknown as Record<string, unknown>;
        const title = String(record["title"] ?? "");
        const cover = (record["coverImageUrl"] as string | null) ?? "";
        return {
          _id: String(record["_id"] ?? ""),
          title,
          description: (record["description"] as string | null) ?? null,
          coverImageUrl: (record["coverImageUrl"] as string | null) ?? null,
          // The original page reads imageUrl / season on every card.
          imageUrl: cover || (record["imageUrl"] as string | undefined) || "",
          season: (record["season"] as string | undefined) ?? title,
        };
      });
    },
    staleTime: 10 * 60_000,
    gcTime: 24 * 60 * 60_000,
  });
}

export function useAdminLookbook() {
  return useQuery({
    queryKey: ["admin-lookbook"],
    queryFn: () =>
      import("../lib/api-v2.ts")
        .then(({ adminLookbookV2 }) => adminLookbookV2.adminList())
        .then((data) => {
          const arr = data as Record<string, unknown>[];
          return arr.map((r) => ({
            _id: String(r["_id"] ?? ""),
            title: String(r["title"] ?? ""),
            caption: String(r["description"] ?? ""),
            imageUrl: String(r["coverImageUrl"] ?? ""),
            season: String(r["countryId"] ?? ""),
            sortOrder: 0,
            published: r["status"] === "published",
            createdAt: String(r["createdAt"] ?? ""),
            updatedAt: String(r["updatedAt"] ?? ""),
          }));
        }),
    staleTime: 30_000,
  });
}

export function useAdminCreateLookbookItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dto: Parameters<typeof adminLookbook.create>[0]) =>
      import("../lib/api-v2.ts").then(({ lookbooks: lb }) =>
        lb.create({
          companyId: ((dto as Record<string, unknown>)["companyId"] as string) ?? "",
          countryId: ((dto as Record<string, unknown>)["season"] as string) ?? "",
          title: dto.title,
          description: (dto as Record<string, unknown>)["caption"] as string | undefined,
          coverImageUrl: dto.imageUrl,
        }),
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-lookbook"] });
      qc.invalidateQueries({ queryKey: ["lookbook"] });
      qc.invalidateQueries({ queryKey: ["v2-lookbooks"] });
    },
  });
}

export function useAdminUpdateLookbookItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: Parameters<typeof adminLookbook.update>[1] }) =>
      import("../lib/api-v2.ts").then(({ lookbooks: lb }) =>
        lb.update(id, {
          title: (dto as Record<string, unknown>)["title"] as string | undefined,
          description: (dto as Record<string, unknown>)["caption"] as string | undefined,
          coverImageUrl: (dto as Record<string, unknown>)["imageUrl"] as string | undefined,
          status: (dto as Record<string, unknown>)["published"] === true ? "published" : "draft",
        }),
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-lookbook"] });
      qc.invalidateQueries({ queryKey: ["lookbook"] });
      qc.invalidateQueries({ queryKey: ["v2-lookbooks"] });
    },
  });
}

export function useAdminDeleteLookbookItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      import("../lib/api-v2.ts").then(({ lookbooks: lb }) => lb.remove(id)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-lookbook"] });
      qc.invalidateQueries({ queryKey: ["lookbook"] });
      qc.invalidateQueries({ queryKey: ["v2-lookbooks"] });
    },
  });
}

export function useAdminReorderLookbook() {
  const qc = useQueryClient();
  return useMutation({
    // v2 has no reorder endpoint — no-op, sort is by publishedAt/createdAt server-side
    mutationFn: (_items: { id: string; sortOrder: number }[]) => Promise.resolve(),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-lookbook"] }),
  });
}

// ── Shipping estimate ─────────────────────────────────────────────────────────
// backend-v2 delivery: pick the store country's first active method and price
// it through the public calculate-fee endpoint.

import { adminShipping, shipping } from "../lib/api.ts";

export function useShippingEstimate(
  address: { country: string; state?: string } | null,
  cartId?: string,
  pickup?: boolean,
) {
  void cartId;
  void pickup;
  return useQuery({
    queryKey: ["shipping-estimate", address],
    queryFn: async (): Promise<import("../lib/api.ts").ShippingEstimateResult> => {
      const methods = await v2Delivery.listMethods();
      const method = methods.find((m) => m["isActive"] !== false) ?? methods[0];
      if (!method) {
        return {
          status: "NO_ZONE",
          message: "Delivery is not configured for this destination yet.",
        };
      }
      try {
        const fee = await v2Delivery.calculateFee({
          deliveryMethodId: String(method["_id"]),
          deliveryAddress: { countryCode: address?.country },
          weightGrams: 1500,
          orderValueMinorUnits: 0,
        });
        const record = fee as Record<string, unknown>;
        const amount = Number(
          record["feeMinorUnits"] ?? record["deliveryFee"] ?? record["amount"] ?? 0,
        );
        return {
          status: "CALCULATED",
          zone: String(method["name"] ?? "Delivery"),
          fee: {
            currency: String(record["currency"] ?? method["currency"] ?? "NGN"),
            amount,
          },
          source: "delivery-method",
          chargeableWeightGrams: null,
          etaDays: null,
          customerNote: null,
        };
      } catch {
        return {
          status: "NO_ZONE",
          message: "Delivery is not configured for this destination yet.",
        };
      }
    },
    enabled: !!address?.country,
    staleTime: 60_000,
    retry: 1,
    meta: { persist: false },
  });
}

// ── Admin: Shipping ───────────────────────────────────────────────────────────
// v2 uses delivery-methods + delivery-zones (different shape from v1 zones).
// Map the old zone shape onto v2 concepts so the shipping page still renders.

export function useAdminShippingZones() {
  return useQuery({
    queryKey: ["admin-shipping-zones"],
    queryFn: () =>
      import("../lib/api-v2.ts")
        .then(({ delivery }) => delivery.listMethods())
        .then((methods: unknown) => {
          const arr = Array.isArray(methods) ? (methods as Record<string, unknown>[]) : [];
          return arr.map((m) => ({
            _id: String(m["_id"] ?? ""),
            name: String(m["name"] ?? ""),
            mode: "fixed" as const,
            countries: [] as string[],
            states: [] as string[],
            priority: 0,
            isFallback: false,
            isActive: Boolean(m["isActive"] ?? true),
            rates: [] as { minGrams: number; maxGrams: number; feeNgn: number }[],
            flatFeeNgn: undefined as number | undefined,
            freeOverNgn:
              m["freeDeliveryThresholdMinorUnits"] != null
                ? Number(m["freeDeliveryThresholdMinorUnits"])
                : (undefined as number | undefined),
            etaMinDays: (m["estimatedDays"] as Record<string, unknown> | undefined)?.["min"] as
              number | undefined,
            etaMaxDays: (m["estimatedDays"] as Record<string, unknown> | undefined)?.["max"] as
              number | undefined,
            pickupAvailable: String(m["type"] ?? "") === "store_pickup",
            estimateRange: undefined as { minNgn: number; maxNgn: number } | undefined,
            customerNote: undefined as string | undefined,
          }));
        }),
    staleTime: 5 * 60_000,
    gcTime: 24 * 60 * 60_000,
  });
}

export function useAdminShippingQuotes() {
  return useQuery({
    queryKey: ["admin-shipping-quotes"],
    queryFn: (): Promise<import("../lib/api.ts").ApiOrder[]> => Promise.resolve([]),
    staleTime: 15_000,
    refetchInterval: 60_000,
    meta: { persist: false },
  });
}

export function useAdminShippingSettings() {
  return useQuery({
    queryKey: ["admin-shipping-settings"],
    queryFn: (): Promise<import("../lib/api.ts").ApiShippingSettings> =>
      Promise.resolve({
        quoteSlaHours: 24,
        quoteValidDays: 7,
        adminAlertEmails: "",
        quoteAmountCapNgn: 0,
      }),
    staleTime: 5 * 60_000,
    gcTime: 24 * 60 * 60_000,
  });
}

export function useAdminCreateShippingZone() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dto: Parameters<typeof adminShipping.createZone>[0]) =>
      import("../lib/api-v2.ts").then(({ delivery }) =>
        delivery.createMethod({
          countryId: "",
          companyId: "",
          name: dto.name,
          type: dto.pickupAvailable ? "store_pickup" : "own_rider",
          estimatedDays: {
            min: dto.etaMinDays ?? 1,
            max: dto.etaMaxDays ?? 7,
          },
          isActive: dto.isActive ?? true,
          freeDeliveryThresholdMinorUnits: dto.freeOverNgn ?? null,
        }),
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-shipping-zones"] });
      qc.invalidateQueries({ queryKey: ["v2-delivery-methods"] });
    },
  });
}

export function useAdminUpdateShippingZone() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      dto,
    }: {
      id: string;
      dto: Parameters<typeof adminShipping.updateZone>[1];
    }) =>
      import("../lib/api-v2.ts").then(({ delivery }) =>
        delivery.updateMethod(id, {
          name: dto.name,
          isActive: dto.isActive,
          freeDeliveryThresholdMinorUnits: dto.freeOverNgn ?? null,
        }),
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-shipping-zones"] });
      qc.invalidateQueries({ queryKey: ["v2-delivery-methods"] });
    },
  });
}

export function useAdminDeleteShippingZone() {
  const qc = useQueryClient();
  return useMutation({
    // v2 returns HTTP 405 on DELETE — deactivate instead
    mutationFn: (id: string) =>
      import("../lib/api-v2.ts").then(({ delivery }) =>
        delivery.updateMethod(id, { isActive: false }),
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-shipping-zones"] });
      qc.invalidateQueries({ queryKey: ["v2-delivery-methods"] });
    },
  });
}

export function useAdminSubmitShippingQuote() {
  const qc = useQueryClient();
  return useMutation({
    // v2 has no manual quote submission endpoint
    mutationFn: (_: { orderId: string; dto: Parameters<typeof adminShipping.submitQuote>[1] }) =>
      Promise.resolve({} as import("../lib/api.ts").ApiOrder),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-shipping-quotes"] });
      qc.invalidateQueries({ queryKey: ["admin-orders"] });
    },
  });
}

export function useAdminOverrideShippingFee() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (_: { orderId: string; dto: Parameters<typeof adminShipping.overrideFee>[1] }) =>
      Promise.resolve({} as import("../lib/api.ts").ApiOrder),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-orders"] }),
  });
}

export function useAdminCreateShippingAdjustment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (_: {
      orderId: string;
      dto: Parameters<typeof adminShipping.createAdjustment>[1];
    }) => Promise.resolve({} as import("../lib/api.ts").ApiOrder),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-orders"] }),
  });
}

export function useAdminUpdateShippingSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (_dto: Parameters<typeof adminShipping.updateSettings>[0]) =>
      Promise.resolve({} as import("../lib/api.ts").ApiShippingSettings),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-shipping-settings"] }),
  });
}

// ── Admin: Currency Config ─────────────────────────────────────────────────────

import {
  adminCurrencyConfig,
  adminCountries,
  adminStores,
  adminPos,
  adminReturns,
  adminTransfers,
  adminStockCounts,
  adminReports,
} from "../lib/api.ts";

export function useAdminCurrencyConfig() {
  return useQuery({
    queryKey: ["admin-currency-config"],
    queryFn: () => adminCurrencyConfig.get(),
    staleTime: 5 * 60_000,
    meta: { persist: false },
  });
}

export function useAdminUpdateCurrencyConfig() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dto: Parameters<typeof adminCurrencyConfig.update>[0]) =>
      adminCurrencyConfig.update(dto),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-currency-config"] }),
  });
}

// ── Admin: Production Queue ───────────────────────────────────────────────────

export function useAdminProductionQueue() {
  const paidOrders = useQuery({
    queryKey: ["admin-orders-production"],
    // v2: GET /orders?status=paid
    queryFn: () => adminOrders.list({ status: "paid", limit: 50 }),
    staleTime: 20_000,
    meta: { persist: false },
  });
  const paidCustomOrders = useQuery({
    queryKey: ["admin-custom-orders-production"],
    // v2: GET /custom-requests?status=in_production via v2 adapter
    queryFn: () => adminCustomOrders.list({ status: "in_production", limit: 50 }),
    staleTime: 20_000,
    meta: { persist: false },
  });
  return { paidOrders, paidCustomOrders };
}

// ── Admin: Countries ───────────────────────────────────────────────────────────

export function useAdminCountries() {
  return useQuery({
    queryKey: ["admin-countries"],
    queryFn: () => adminCountries.list(),
    staleTime: 60_000,
    meta: { persist: false },
  });
}

export function useAdminCreateCountry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dto: Parameters<typeof adminCountries.create>[0]) => adminCountries.create(dto),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-countries"] });
      qc.invalidateQueries({ queryKey: ["scope-selector"] });
      qc.invalidateQueries({ queryKey: ["v2-admin-stores"] });
    },
  });
}

export function useAdminUpdateCountry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: Parameters<typeof adminCountries.update>[1] }) =>
      adminCountries.update(id, dto),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-countries"] });
      qc.invalidateQueries({ queryKey: ["scope-selector"] });
    },
  });
}

// ── Admin: Stores ──────────────────────────────────────────────────────────────

export function useAdminStores(countryId?: string) {
  return useQuery({
    queryKey: ["admin-stores", countryId],
    queryFn: () =>
      countryId
        ? adminStores.listByCountry(countryId)
        : Promise.resolve([] as Awaited<ReturnType<typeof adminStores.listByCountry>>),
    staleTime: 60_000,
    meta: { persist: false },
    enabled: !!countryId,
  });
}

export function useAdminAllStores() {
  // Fetches stores for all countries — used by POS, Transfers etc.
  // We can't list all stores without a countryId, so this returns an empty placeholder.
  // Consumers should select a country first and use useAdminStores(countryId).
  return {
    data: [] as Awaited<ReturnType<typeof adminStores.listByCountry>>,
    isLoading: false,
  };
}

export function useAdminCreateStore() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dto: Parameters<typeof adminStores.create>[0]) => adminStores.create(dto),
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: ["admin-stores", variables.countryId] });
      qc.invalidateQueries({ queryKey: ["admin-stores"] });
      qc.invalidateQueries({ queryKey: ["scope-selector"] });
      qc.invalidateQueries({ queryKey: ["v2-admin-stores"] });
    },
  });
}

export function useAdminUpdateStore() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: Parameters<typeof adminStores.update>[1] }) =>
      adminStores.update(id, dto),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-stores"] });
      qc.invalidateQueries({ queryKey: ["scope-selector"] });
      qc.invalidateQueries({ queryKey: ["v2-admin-stores"] });
    },
  });
}

// ── Admin: POS ─────────────────────────────────────────────────────────────────

export function useAdminPosOrders(params?: Parameters<typeof adminPos.listOrders>[0]) {
  return useQuery({
    queryKey: ["admin-pos-orders", params],
    queryFn: () => adminPos.listOrders(params),
    staleTime: 30_000,
    meta: { persist: false },
  });
}

export function useAdminCreatePosOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dto: {
      storeId: string;
      countryId: string;
      items: { productId: string; qty: number; unitPrice: number }[];
      paymentMethod: "cash" | "bank_transfer" | "card";
      total: number;
    }) =>
      import("../lib/api-v2.ts").then(async ({ pos, adminCatalogue }) => {
        const { storeId, countryId, items, paymentMethod, total } = dto;
        // Map legacy items (productId) to v2 lines (variantId + storeProductId).
        // For each product, fetch its variants and use the first active one.
        const lines = await Promise.all(
          items.map(async ({ productId, qty }) => {
            let variantId = productId; // fallback: treat productId as variantId
            try {
              const variant = await adminCatalogue.getVariant(productId).catch(() => null);
              if (variant) {
                variantId = String((variant as Record<string, unknown>)["_id"] ?? productId);
              } else {
                // productId is a storeProductId — list its variants
                const { catalogue } = await import("../lib/api-v2.ts");
                const variants = await catalogue.listVariants(storeId, productId).catch(() => []);
                if (variants.length > 0) variantId = variants[0]._id;
              }
            } catch {
              // keep fallback
            }
            return {
              variantId,
              storeProductId: productId,
              qty,
            };
          }),
        );
        const order = await pos.createOrder({
          storeId,
          countryId,
          lines,
          posPayment: {
            method:
              paymentMethod === "bank_transfer"
                ? "bank_transfer"
                : paymentMethod === "card"
                  ? "card_terminal"
                  : "cash",
            paidAmount: total,
          },
        });
        const r = order as Record<string, unknown>;
        // Return a minimal ApiPosOrder shape so the receipt renders
        return {
          _id: String(r["_id"] ?? ""),
          storeId,
          countryId,
          items: items.map((i) => ({
            productId: i.productId,
            sku: "",
            title: "",
            qty: i.qty,
            unitPrice: i.unitPrice,
          })),
          total,
          paymentMethod,
          status: String(r["status"] ?? "paid"),
          createdAt: String(r["createdAt"] ?? new Date().toISOString()),
        };
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-pos-orders"] });
      qc.invalidateQueries({ queryKey: ["admin-orders"] });
      qc.invalidateQueries({ queryKey: ["admin-metrics"] });
    },
  });
}

// ── Admin: Returns ─────────────────────────────────────────────────────────────

export function useAdminReturns(params?: Parameters<typeof adminReturns.list>[0]) {
  return useQuery({
    queryKey: ["admin-returns", params],
    queryFn: () => adminReturns.list(params),
    staleTime: 30_000,
    meta: { persist: false },
  });
}

export function useAdminReturn(id: string) {
  return useQuery({
    queryKey: ["admin-return", id],
    queryFn: () => adminReturns.get(id),
    staleTime: 20_000,
    enabled: !!id,
    meta: { persist: false },
  });
}

export function useAdminApproveReturn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => adminReturns.approve(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-returns"] });
      qc.invalidateQueries({ queryKey: ["admin-return"] });
    },
  });
}

export function useAdminReceiveReturn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => adminReturns.receive(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-returns"] });
      qc.invalidateQueries({ queryKey: ["admin-return"] });
    },
  });
}

export function useAdminInspectReturn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: Parameters<typeof adminReturns.inspect>[1] }) =>
      adminReturns.inspect(id, dto),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-returns"] });
      qc.invalidateQueries({ queryKey: ["admin-return"] });
    },
  });
}

export function useAdminResolveReturn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: Parameters<typeof adminReturns.resolve>[1] }) =>
      adminReturns.resolve(id, dto),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-returns"] });
      qc.invalidateQueries({ queryKey: ["admin-return"] });
    },
  });
}

// ── Admin: Transfers ───────────────────────────────────────────────────────────

export function useAdminTransfers(params?: Parameters<typeof adminTransfers.list>[0]) {
  return useQuery({
    queryKey: ["admin-transfers", params],
    queryFn: () => adminTransfers.list(params),
    staleTime: 30_000,
    meta: { persist: false },
  });
}

export function useAdminTransfer(id: string) {
  return useQuery({
    queryKey: ["admin-transfer", id],
    queryFn: () => adminTransfers.get(id),
    staleTime: 20_000,
    enabled: !!id,
    meta: { persist: false },
  });
}

export function useAdminCreateTransfer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dto: Parameters<typeof adminTransfers.create>[0]) => adminTransfers.create(dto),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-transfers"] }),
  });
}

export function useAdminApproveTransfer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => adminTransfers.approve(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-transfers"] }),
  });
}

export function useAdminRejectTransfer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => adminTransfers.reject(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-transfers"] }),
  });
}

export function useAdminShipTransfer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, dto }: { id: string; dto?: { trackingRef?: string } }) =>
      adminTransfers.ship(id, dto),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-transfers"] }),
  });
}

export function useAdminReceiveTransfer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: Parameters<typeof adminTransfers.receive>[1] }) =>
      adminTransfers.receive(id, dto),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-transfers"] });
      qc.invalidateQueries({ queryKey: ["admin-products"] });
      qc.invalidateQueries({ queryKey: ["admin-low-stock"] });
      qc.invalidateQueries({ queryKey: ["admin-metrics"] });
    },
  });
}

// ── Admin: Stock Counts ────────────────────────────────────────────────────────

export function useAdminStockCounts(params?: Parameters<typeof adminStockCounts.list>[0]) {
  return useQuery({
    queryKey: ["admin-stock-counts", params],
    queryFn: () => adminStockCounts.list(params),
    staleTime: 30_000,
    meta: { persist: false },
  });
}

export function useAdminStockCount(id: string) {
  return useQuery({
    queryKey: ["admin-stock-count", id],
    queryFn: () => adminStockCounts.get(id),
    staleTime: 20_000,
    enabled: !!id,
    meta: { persist: false },
  });
}

export function useAdminCreateStockCount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dto: Parameters<typeof adminStockCounts.create>[0]) =>
      adminStockCounts.create(dto),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-stock-counts"] }),
  });
}

export function useAdminStartStockCount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => adminStockCounts.start(id),
    onSuccess: (_data, id) => {
      qc.invalidateQueries({ queryKey: ["admin-stock-counts"] });
      qc.invalidateQueries({ queryKey: ["admin-stock-count", id] });
    },
  });
}

export function useAdminSubmitStockCountLines() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      dto,
    }: {
      id: string;
      dto: Parameters<typeof adminStockCounts.submitLines>[1];
    }) => adminStockCounts.submitLines(id, dto),
    onSuccess: (_data, variables) =>
      qc.invalidateQueries({ queryKey: ["admin-stock-count", variables.id] }),
  });
}

export function useAdminSubmitStockCount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => adminStockCounts.submit(id),
    onSuccess: (_data, id) => {
      qc.invalidateQueries({ queryKey: ["admin-stock-counts"] });
      qc.invalidateQueries({ queryKey: ["admin-stock-count", id] });
    },
  });
}

export function useAdminApproveStockCount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => adminStockCounts.approve(id),
    onSuccess: (_data, id) => {
      qc.invalidateQueries({ queryKey: ["admin-stock-counts"] });
      qc.invalidateQueries({ queryKey: ["admin-stock-count", id] });
      qc.invalidateQueries({ queryKey: ["admin-products"] });
      qc.invalidateQueries({ queryKey: ["admin-low-stock"] });
      qc.invalidateQueries({ queryKey: ["admin-metrics"] });
    },
  });
}

// ── Admin: Reports ─────────────────────────────────────────────────────────────

export function useAdminReportRuns() {
  return useQuery({
    queryKey: ["admin-report-runs"],
    queryFn: () => adminReports.list(),
    staleTime: 10_000,
    meta: { persist: false },
    refetchInterval: (query) => {
      const runs = query.state.data;
      if (Array.isArray(runs)) {
        const hasActive = runs.some((r) => r.status === "queued" || r.status === "running");
        if (hasActive) return 10_000;
      }
      return false;
    },
  });
}

export function useAdminReportRun(id: string) {
  return useQuery({
    queryKey: ["admin-report-run", id],
    queryFn: () => adminReports.get(id),
    staleTime: 10_000,
    enabled: !!id,
    meta: { persist: false },
  });
}

export function useAdminRequestReport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dto: Parameters<typeof adminReports.request>[0]) => adminReports.request(dto),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-report-runs"] }),
  });
}
