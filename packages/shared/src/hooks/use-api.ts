/**
 * Thin wrappers over TanStack Query for each API resource.
 * Keeps page components clean — one import, one hook call.
 */
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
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
} from "../lib/api.ts";

// ── Catalog ───────────────────────────────────────────────────────────────────

export function useProducts(
  params?: Parameters<typeof catalog.listProducts>[0],
) {
  return useQuery({
    queryKey: ["products", params],
    queryFn: () => catalog.listProducts(params),
    staleTime: 5 * 60_000, // 5 minutes — product catalog changes infrequently
    gcTime: 24 * 60 * 60_000,
  });
}

export function useProduct(slug: string) {
  return useQuery({
    queryKey: ["product", slug],
    queryFn: () => catalog.getProduct(slug),
    staleTime: 5 * 60_000,
    gcTime: 24 * 60 * 60_000,
    enabled: !!slug,
  });
}

export function useCategories(type?: "category" | "section") {
  return useQuery({
    queryKey: ["categories", type],
    queryFn: () => catalog.listCategories(type),
    staleTime: 10 * 60_000, // 10 minutes — categories barely change
    gcTime: 24 * 60 * 60_000,
  });
}

// ── Orders ────────────────────────────────────────────────────────────────────

export function useMyOrders(page = 1) {
  return useQuery({
    queryKey: ["my-orders", page],
    queryFn: () => orders.mine(page),
    staleTime: 0,
    // Poll every 30s so production stage badges update without a manual refresh.
    refetchInterval: 30_000,
    meta: { persist: false }, // personal data — never write to localStorage
  });
}

export function useOrder(id: string, linkToken?: string) {
  return useQuery({
    queryKey: ["order", id, linkToken],
    queryFn: () => orders.get(id, linkToken),
    staleTime: 0,
    // Poll every 20s on the order detail / tracking page so stage changes
    // (set by admin) appear quickly for both guests and logged-in customers.
    // Stops polling once the order reaches a terminal state.
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      const TERMINAL = new Set([
        "fulfilled",
        "cancelled",
        "refunded",
        "failed",
        "abandoned",
      ]);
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
 * Used by the checkout confirmation page. Polls the public reference-lookup
 * endpoint until the order reaches a terminal status (payment confirmed by
 * the webhook) or ~45s elapse. Returns minimal status data only.
 */
export function useOrderByReference(ref: string | null) {
  const startRef = useRef(Date.now());
  return useQuery({
    queryKey: ["order-by-ref", ref],
    queryFn: () => orders.getByReference(ref!),
    enabled: !!ref,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (status && ORDER_STATUS_TERMINAL.has(status)) return false;
      if (Date.now() - startRef.current > 45_000) return false;
      return 2500;
    },
    staleTime: 0,
    retry: 1,
    meta: { persist: false },
  });
}

export function useOrderProductionHistory(orderId: string) {
  return useQuery({
    queryKey: ["production-history", orderId],
    queryFn: () => orders.getProductionHistory(orderId),
    staleTime: 0, // always considered stale so invalidation always re-fetches
    enabled: !!orderId,
  });
}

// ── Custom Orders ─────────────────────────────────────────────────────────────

export function useMyCustomOrders(page = 1) {
  return useQuery({
    queryKey: ["my-custom-orders", page],
    queryFn: () => customOrders.mine(page),
    staleTime: 0,
    // Poll every 30s so in_production status and stage changes are visible
    // without the customer needing to refresh.
    refetchInterval: 30_000,
  });
}

export function useCustomOrder(id: string) {
  return useQuery({
    queryKey: ["custom-order", id],
    queryFn: () => customOrders.get(id),
    staleTime: 30_000,
    enabled: !!id,
  });
}

// ── Measurements ──────────────────────────────────────────────────────────────

export function useMeasurementProfiles() {
  return useQuery({
    queryKey: ["measurement-profiles"],
    queryFn: () => measurements.list(),
    staleTime: 60_000,
  });
}

// ── Admin: Orders ─────────────────────────────────────────────────────────────

export function useAdminOrders(
  params?: Parameters<typeof adminOrders.list>[0],
) {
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

export function useAdminCustomOrders(
  params?: Parameters<typeof adminCustomOrders.list>[0],
) {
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
    queryFn: () => adminAnalytics.metrics(),
    staleTime: 60_000,
    meta: { persist: false },
  });
}

export function useAdminRevenueSeries(months = 6) {
  return useQuery({
    queryKey: ["admin-revenue-series", months],
    queryFn: () => adminAnalytics.revenueSeries(months),
    staleTime: 60_000,
    meta: { persist: false },
  });
}

export function useAdminCategoryMix() {
  return useQuery({
    queryKey: ["admin-category-mix"],
    queryFn: () => adminAnalytics.categoryMix(),
    staleTime: 60_000,
    meta: { persist: false },
  });
}

export function useAdminTopProducts() {
  return useQuery({
    queryKey: ["admin-top-products"],
    queryFn: () => adminAnalytics.topProducts(),
    staleTime: 60_000,
    meta: { persist: false },
  });
}

// ── Admin: Products ───────────────────────────────────────────────────────────

export function useAdminProducts(
  params?: Parameters<typeof adminCatalog.listProducts>[0],
) {
  return useQuery({
    queryKey: ["admin-products", params],
    queryFn: () => adminCatalog.listProducts(params),
    staleTime: 30_000,
    meta: { persist: false },
  });
}

export function useAdminLowStock() {
  return useQuery({
    queryKey: ["admin-low-stock"],
    queryFn: () => adminAnalytics.lowStock(),
    staleTime: 60_000,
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
    },
  });
}

export function useAdminCreateProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dto: unknown) => adminCatalog.createProduct(dto),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-products"] }),
  });
}

export function useAdminUpdateProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: unknown }) =>
      adminCatalog.updateProduct(id, dto),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-products"] }),
  });
}

export function useAdminDeleteProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => adminCatalog.deleteProduct(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-products"] }),
  });
}

export function useAdminToggleTag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, tag }: { id: string; tag: string }) =>
      adminCatalog.toggleTag(id, tag),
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
    mutationFn: ({ id, dto }: { id: string; dto: unknown }) =>
      adminCatalog.updateCategory(id, dto),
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
    mutationFn: (id: string) => adminOrders.fulfil(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-orders"] }),
  });
}

export function useAdminCancelOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => adminOrders.cancel(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-orders"] }),
  });
}

export function useAdminUpdateProductionStage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      stage,
      note,
    }: {
      id: string;
      stage: string;
      note?: string;
    }) => adminOrders.updateProductionStage(id, stage, note),
    onSuccess: (_data, variables) => {
      // Force-refetch all admin-orders queries (includes the production queue)
      qc.invalidateQueries({
        queryKey: ["admin-orders"],
        refetchType: "all",
      });
      // Force refetch of the specific order's production history immediately
      qc.invalidateQueries({
        queryKey: ["production-history", variables.id],
        refetchType: "all",
      });
      // Also invalidate the broad key in case other components watch it
      qc.invalidateQueries({
        queryKey: ["production-history"],
        refetchType: "all",
      });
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
      qc.invalidateQueries({
        queryKey: ["admin-custom-orders"],
        refetchType: "all",
      });
    },
  });
}

export function useAdminMoveCustomOrderToProduction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => adminCustomOrders.moveToProduction(id),
    onSuccess: (_data, id) => {
      qc.invalidateQueries({ queryKey: ["admin-custom-orders"] });
      // Moving to production initialises a new production stage record,
      // so force-refetch the history for this order immediately.
      qc.invalidateQueries({
        queryKey: ["production-history", id],
        refetchType: "all",
      });
      qc.invalidateQueries({
        queryKey: ["production-history"],
        refetchType: "all",
      });
    },
  });
}

export function useAdminUpdateCustomOrderProductionStage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      stage,
      note,
    }: {
      id: string;
      stage: "cutting" | "sewing" | "quality_check" | "ready" | "delivered";
      note?: string;
    }) => adminCustomOrders.updateProductionStage(id, stage, note),
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: ["admin-custom-orders"] });
      qc.invalidateQueries({ queryKey: ["admin-custom-orders-production"] });
      // Force-refetch the specific order's production history immediately
      qc.invalidateQueries({
        queryKey: ["production-history", variables.id],
        refetchType: "all",
      });
      qc.invalidateQueries({
        queryKey: ["production-history"],
        refetchType: "all",
      });
    },
  });
}

// ── Lookbook ──────────────────────────────────────────────────────────────────

export function useLookbook() {
  return useQuery({
    queryKey: ["lookbook"],
    queryFn: () => lookbook.list(),
    staleTime: 10 * 60_000,
    gcTime: 24 * 60 * 60_000,
  });
}

export function useAdminLookbook() {
  return useQuery({
    queryKey: ["admin-lookbook"],
    queryFn: () => adminLookbook.list(),
    staleTime: 30_000,
  });
}

export function useAdminCreateLookbookItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dto: Parameters<typeof adminLookbook.create>[0]) =>
      adminLookbook.create(dto),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-lookbook"] });
      qc.invalidateQueries({ queryKey: ["lookbook"] });
    },
  });
}

export function useAdminUpdateLookbookItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      dto,
    }: {
      id: string;
      dto: Parameters<typeof adminLookbook.update>[1];
    }) => adminLookbook.update(id, dto),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-lookbook"] });
      qc.invalidateQueries({ queryKey: ["lookbook"] });
    },
  });
}

export function useAdminDeleteLookbookItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => adminLookbook.remove(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-lookbook"] });
      qc.invalidateQueries({ queryKey: ["lookbook"] });
    },
  });
}

export function useAdminReorderLookbook() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (items: { id: string; sortOrder: number }[]) =>
      adminLookbook.reorder(items),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-lookbook"] }),
  });
}

// ── Shipping estimate ─────────────────────────────────────────────────────────

import { adminShipping, shipping } from "../lib/api.ts";

export function useShippingEstimate(
  address: { country: string; state?: string } | null,
  cartId?: string,
  pickup?: boolean,
) {
  return useQuery({
    queryKey: ["shipping-estimate", address, cartId, pickup],
    queryFn: () =>
      shipping.estimate({
        address: address!,
        cartId,
        pickup,
      }),
    enabled: !!address?.country,
    staleTime: 60_000,
    retry: 1,
    meta: { persist: false },
  });
}

// ── Admin: Shipping ───────────────────────────────────────────────────────────

export function useAdminShippingZones() {
  return useQuery({
    queryKey: ["admin-shipping-zones"],
    queryFn: () => adminShipping.listZones(),
    staleTime: 5 * 60_000,
    gcTime: 24 * 60 * 60_000,
  });
}

export function useAdminShippingQuotes() {
  return useQuery({
    queryKey: ["admin-shipping-quotes"],
    queryFn: () => adminShipping.listQuotes(),
    staleTime: 15_000,
    refetchInterval: 60_000,
    meta: { persist: false },
  });
}
export function useAdminShippingSettings() {
  return useQuery({
    queryKey: ["admin-shipping-settings"],
    queryFn: () => adminShipping.getSettings(),
    staleTime: 5 * 60_000,
    gcTime: 24 * 60 * 60_000,
  });
}

export function useAdminCreateShippingZone() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dto: Parameters<typeof adminShipping.createZone>[0]) =>
      adminShipping.createZone(dto),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ["admin-shipping-zones"] }),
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
    }) => adminShipping.updateZone(id, dto),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ["admin-shipping-zones"] }),
  });
}

export function useAdminDeleteShippingZone() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => adminShipping.deleteZone(id),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ["admin-shipping-zones"] }),
  });
}

export function useAdminSubmitShippingQuote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      dto,
    }: {
      orderId: string;
      dto: Parameters<typeof adminShipping.submitQuote>[1];
    }) => adminShipping.submitQuote(orderId, dto),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-shipping-quotes"] });
      qc.invalidateQueries({ queryKey: ["admin-orders"] });
    },
  });
}

export function useAdminOverrideShippingFee() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      dto,
    }: {
      orderId: string;
      dto: Parameters<typeof adminShipping.overrideFee>[1];
    }) => adminShipping.overrideFee(orderId, dto),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-orders"] }),
  });
}

export function useAdminCreateShippingAdjustment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      dto,
    }: {
      orderId: string;
      dto: Parameters<typeof adminShipping.createAdjustment>[1];
    }) => adminShipping.createAdjustment(orderId, dto),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-orders"] }),
  });
}

export function useAdminUpdateShippingSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dto: Parameters<typeof adminShipping.updateSettings>[0]) =>
      adminShipping.updateSettings(dto),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ["admin-shipping-settings"] }),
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
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ["admin-currency-config"] }),
  });
}

// ── Admin: Production Queue ───────────────────────────────────────────────────

export function useAdminProductionQueue() {
  const paidOrders = useQuery({
    queryKey: ["admin-orders-production"],
    queryFn: () => adminOrders.list({ status: "paid", limit: 50 }),
    staleTime: 20_000,
    meta: { persist: false },
  });
  const paidCustomOrders = useQuery({
    queryKey: ["admin-custom-orders-production"],
    queryFn: () =>
      adminCustomOrders.list({ status: "in_production", limit: 50 }),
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
    mutationFn: (dto: Parameters<typeof adminCountries.create>[0]) =>
      adminCountries.create(dto),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-countries"] }),
  });
}

export function useAdminUpdateCountry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      dto,
    }: {
      id: string;
      dto: Parameters<typeof adminCountries.update>[1];
    }) => adminCountries.update(id, dto),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-countries"] }),
  });
}

// ── Admin: Stores ──────────────────────────────────────────────────────────────

export function useAdminStores(countryId?: string) {
  return useQuery({
    queryKey: ["admin-stores", countryId],
    queryFn: () =>
      countryId
        ? adminStores.listByCountry(countryId)
        : Promise.resolve(
            [] as Awaited<ReturnType<typeof adminStores.listByCountry>>,
          ),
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
    mutationFn: (dto: Parameters<typeof adminStores.create>[0]) =>
      adminStores.create(dto),
    onSuccess: (_data, variables) =>
      qc.invalidateQueries({ queryKey: ["admin-stores", variables.countryId] }),
  });
}

export function useAdminUpdateStore() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      dto,
    }: {
      id: string;
      dto: Parameters<typeof adminStores.update>[1];
    }) => adminStores.update(id, dto),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-stores"] }),
  });
}

// ── Admin: POS ─────────────────────────────────────────────────────────────────

export function useAdminPosOrders(
  params?: Parameters<typeof adminPos.listOrders>[0],
) {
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
    mutationFn: (dto: Parameters<typeof adminPos.createOrder>[0]) =>
      adminPos.createOrder(dto),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-pos-orders"] }),
  });
}

// ── Admin: Returns ─────────────────────────────────────────────────────────────

export function useAdminReturns(
  params?: Parameters<typeof adminReturns.list>[0],
) {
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
    mutationFn: ({
      id,
      dto,
    }: {
      id: string;
      dto: Parameters<typeof adminReturns.inspect>[1];
    }) => adminReturns.inspect(id, dto),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-returns"] });
      qc.invalidateQueries({ queryKey: ["admin-return"] });
    },
  });
}

export function useAdminResolveReturn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      dto,
    }: {
      id: string;
      dto: Parameters<typeof adminReturns.resolve>[1];
    }) => adminReturns.resolve(id, dto),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-returns"] });
      qc.invalidateQueries({ queryKey: ["admin-return"] });
    },
  });
}

// ── Admin: Transfers ───────────────────────────────────────────────────────────

export function useAdminTransfers(
  params?: Parameters<typeof adminTransfers.list>[0],
) {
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
    mutationFn: (dto: Parameters<typeof adminTransfers.create>[0]) =>
      adminTransfers.create(dto),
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
    mutationFn: ({
      id,
      dto,
    }: {
      id: string;
      dto: Parameters<typeof adminTransfers.receive>[1];
    }) => adminTransfers.receive(id, dto),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-transfers"] }),
  });
}

// ── Admin: Stock Counts ────────────────────────────────────────────────────────

export function useAdminStockCounts(
  params?: Parameters<typeof adminStockCounts.list>[0],
) {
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
        const hasActive = runs.some(
          (r) => r.status === "queued" || r.status === "running",
        );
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
    mutationFn: (dto: Parameters<typeof adminReports.request>[0]) =>
      adminReports.request(dto),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-report-runs"] }),
  });
}
