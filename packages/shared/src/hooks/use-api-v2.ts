/**
 * backend-v2 query hooks — additive companion to the original hooks/use-api.ts.
 * New backend-v2 screens import from here so the original storefront/admin
 * pages and their hooks stay untouched.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  campaigns,
  catalogue,
  customRequests,
  delivery,
  giftCards,
  groupOrders,
  health,
  loyalty,
  lookbooks,
  measurements,
  orders,
  organisation,
  pos,
  productionJobs,
  reports,
  returnsApi,
  shipments,
  support,
  users,
  accounting,
  adminCatalogue,
  alterations,
  coupons,
  inventory,
  pricing,
  purchaseOrders,
  salesEvents,
  segments,
  settlements,
  stockCounts,
  storeCredit,
  suppliers,
  transfers,
  auth,
  notifications,
  type OrgDoc,
} from "../lib/api-v2.ts";

export { useStoreScope } from "../components/providers/scope.tsx";

const LIST_STALE = 30_000;
const PERSONAL = { meta: { persist: false } } as const;

function useList(key: string, fn: () => Promise<AnyDoc[]>) {
  return useQuery({
    queryKey: [key],
    queryFn: fn,
    staleTime: LIST_STALE,
    ...PERSONAL,
  });
}

type AnyDoc = OrgDoc;

function useMutation2<TArgs>(invalidate: string[], fn: (args: TArgs) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      for (const key of invalidate) {
        qc.invalidateQueries({ queryKey: [key] });
      }
    },
  });
}

// ── Storefront-facing hooks ─────────────────────────────────────────────────

export function useProducts(
  storeId: string | null,
  params?: { q?: string; category?: string; limit?: number; skip?: number },
) {
  return useQuery({
    queryKey: ["v2-store-products", storeId, params],
    queryFn: () => catalogue.listProducts(storeId!, params),
    enabled: Boolean(storeId),
    staleTime: 5 * 60_000,
  });
}

export function useProductBySlug(storeId: string | null, slug: string | null) {
  return useQuery({
    queryKey: ["v2-store-product-slug", storeId, slug],
    queryFn: () => catalogue.getProductBySlug(storeId!, slug!),
    enabled: Boolean(storeId && slug),
    staleTime: 5 * 60_000,
  });
}

export function useProductVariants(storeId: string | null, productId: string | null) {
  return useQuery({
    queryKey: ["v2-store-product-variants", storeId, productId],
    queryFn: () => catalogue.listVariants(storeId!, productId!),
    enabled: Boolean(storeId && productId),
    staleTime: 60_000,
  });
}

export function useSizeChart(countryId: string | null, category?: string) {
  return useQuery({
    queryKey: ["v2-size-chart", countryId, category],
    queryFn: () => catalogue.sizeChart(countryId!, category),
    enabled: Boolean(countryId),
    staleTime: 60 * 60_000,
  });
}

export function useLookbooks() {
  return useQuery({
    queryKey: ["v2-lookbooks"],
    queryFn: () => lookbooks.list(),
    staleTime: 10 * 60_000,
  });
}

export function useOrder(id: string | null, guestJwt?: string) {
  return useQuery({
    queryKey: ["v2-order", id, guestJwt],
    queryFn: () => orders.get(id!, guestJwt),
    enabled: Boolean(id),
    staleTime: 0,
    refetchInterval: (q) => {
      const status = (q.state.data as { status?: string } | undefined)?.status;
      if (status && ["delivered", "cancelled", "refunded"].includes(status)) return false;
      return 20_000;
    },
    ...PERSONAL,
  });
}

export function useCancelOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => orders.cancel(id),
    onSuccess: (_data, id) => {
      qc.invalidateQueries({ queryKey: ["v2-order", id] });
      qc.invalidateQueries({ queryKey: ["my-orders"] });
    },
  });
}

export function useMeasurementProfiles() {
  return useQuery({
    queryKey: ["v2-measurement-profiles"],
    queryFn: () => measurements.mine(),
    staleTime: 60_000,
    ...PERSONAL,
  });
}

export function useUpsertMeasurementProfile() {
  return useMutation2(
    ["v2-measurement-profiles"],
    (dto: Parameters<typeof measurements.upsertMine>[0]) => measurements.upsertMine(dto),
  );
}

export function useDeleteMeasurementProfile() {
  return useMutation2(["v2-measurement-profiles"], (id: string) => measurements.remove(id));
}

export function useMyLoyaltyAccount() {
  return useQuery({
    queryKey: ["v2-my-loyalty-account"],
    queryFn: () => loyalty.myAccount(),
    staleTime: 60_000,
    retry: 1,
    ...PERSONAL,
  });
}

export function useRedeemLoyaltyPoints() {
  return useMutation2(["v2-my-loyalty-account"], (dto: Parameters<typeof loyalty.redeem>[0]) =>
    loyalty.redeem(dto),
  );
}

export function useMyReferralCodes() {
  return useQuery({
    queryKey: ["v2-my-referral-codes"],
    queryFn: () => loyalty.myReferralCodes(),
    staleTime: 60_000,
    retry: 1,
    ...PERSONAL,
  });
}

export function useGenerateReferralCode() {
  return useMutation2(["v2-my-referral-codes"], () => loyalty.generateReferralCode());
}

export function useCreateSupportTicket() {
  return useMutation2(["v2-support-ticket"], (dto: Parameters<typeof support.create>[0]) =>
    support.create(dto),
  );
}

export function useSupportTicket(id: string | null) {
  return useQuery({
    queryKey: ["v2-support-ticket", id],
    queryFn: () => support.get(id!),
    enabled: Boolean(id),
    ...PERSONAL,
  });
}

export function useVisibleSupportTickets(params?: { storeId?: string; status?: string }) {
  return useQuery({
    queryKey: ["v2-support-tickets", params],
    queryFn: () => support.list(params),
    staleTime: LIST_STALE,
    retry: 1,
    ...PERSONAL,
  });
}

export function useGroupOrderByToken(token: string | null) {
  return useQuery({
    queryKey: ["v2-group-order-by-token", token],
    queryFn: () => groupOrders.getByToken(token!),
    enabled: Boolean(token),
    retry: 1,
    ...PERSONAL,
  });
}

export function useJoinGroupOrder() {
  return useMutation2(
    ["v2-group-order-by-token"],
    ({ id, dto }: { id: string; dto: { name: string; guestEmail?: string } }) =>
      groupOrders.join(id, dto),
  );
}

export function useUpdateProfile() {
  return useMutation2(["v2-profile"], (dto: Parameters<typeof auth.updateProfile>[0]) =>
    auth.updateProfile(dto),
  );
}

export function useMarketingConsent() {
  return useMutation2(["v2-profile"], (optIn: boolean) =>
    optIn ? notifications.optIn() : notifications.optOut(),
  );
}

export function useDeliveryMethods() {
  return useQuery({
    queryKey: ["v2-delivery-methods"],
    queryFn: () => delivery.listMethods(),
    staleTime: 5 * 60_000,
  });
}

export function useDeliveryFeeEstimate(
  dto: {
    deliveryMethodId: string;
    countryCode?: string;
    weightGrams: number;
    orderValueMinorUnits: number;
  } | null,
) {
  return useQuery({
    queryKey: ["v2-delivery-fee", dto],
    queryFn: () =>
      delivery.calculateFee({
        deliveryMethodId: dto!.deliveryMethodId,
        deliveryAddress: { countryCode: dto!.countryCode },
        weightGrams: dto!.weightGrams,
        orderValueMinorUnits: dto!.orderValueMinorUnits,
      }),
    enabled: Boolean(dto?.deliveryMethodId),
    staleTime: 60_000,
    retry: 1,
    ...PERSONAL,
  });
}

export function useBackendHealth() {
  const liveness = useQuery({
    queryKey: ["v2-backend-health"],
    queryFn: () => health.check(),
    refetchInterval: 60_000,
    retry: 1,
    meta: { persist: false },
  });
  const readiness = useQuery({
    queryKey: ["v2-backend-health-ready"],
    queryFn: () => health.ready(),
    refetchInterval: 60_000,
    retry: 1,
    meta: { persist: false },
  });
  return { liveness, readiness };
}

// ── Admin-facing hooks (for backend-v2 screens built later) ─────────────────

export function useAdminOrders(params?: { storeId?: string; status?: string; limit?: number }) {
  return useQuery({
    queryKey: ["v2-admin-orders", params],
    queryFn: () => orders.list(params),
    staleTime: LIST_STALE,
    ...PERSONAL,
  });
}

export function useAdminPosOrders(params?: { storeId?: string; status?: string }) {
  return useQuery({
    queryKey: ["v2-admin-pos-orders", params],
    queryFn: () => pos.listOrders(params),
    staleTime: LIST_STALE,
    ...PERSONAL,
  });
}

export function useAdminCustomRequests(params?: { status?: string; storeId?: string }) {
  return useQuery({
    queryKey: ["v2-admin-custom-requests", params],
    queryFn: () => customRequests.list(params),
    staleTime: LIST_STALE,
    ...PERSONAL,
  });
}

export function useAdminCustomRequestQuotes(id: string | null) {
  return useQuery({
    queryKey: ["v2-admin-custom-request-quotes", id],
    queryFn: () => customRequests.listQuotes(id!),
    enabled: Boolean(id),
    ...PERSONAL,
  });
}

export function useAdminCreateQuote() {
  return useMutation2(
    ["v2-admin-custom-requests", "v2-admin-custom-request-quotes"],
    (dto: Parameters<typeof customRequests.createQuote>[0]) => customRequests.createQuote(dto),
  );
}

export function useAdminSendQuote() {
  return useMutation2(
    ["v2-admin-custom-requests", "v2-admin-custom-request-quotes"],
    ({ crId, qId }: { crId: string; qId: string }) => customRequests.sendQuote(crId, qId),
  );
}

export function useAdminAssignCustomRequest() {
  return useMutation2(
    ["v2-admin-custom-requests"],
    ({ id, staffId }: { id: string; staffId: string }) => customRequests.assignStaff(id, staffId),
  );
}

export function useAdminCancelCustomRequest() {
  return useMutation2(["v2-admin-custom-requests"], (id: string) => customRequests.cancel(id));
}

export function useAdminUpdateCustomRequest() {
  return useMutation2(
    ["v2-admin-custom-requests", "v2-admin-custom-request"],
    ({ id, dto }: { id: string; dto: Record<string, unknown> }) => customRequests.update(id, dto),
  );
}

export function useAdminProductionJobs(params?: { storeId?: string; status?: string }) {
  return useQuery({
    queryKey: ["v2-admin-production-jobs", params],
    queryFn: () => productionJobs.list(params),
    staleTime: LIST_STALE,
    ...PERSONAL,
  });
}

export function useAdminUpdateProductionJob() {
  return useMutation2(
    ["v2-admin-production-jobs"],
    ({ id, dto }: { id: string; dto: Record<string, unknown> }) => productionJobs.update(id, dto),
  );
}

export function useAdminReturns(params?: { storeId?: string; status?: string }) {
  return useQuery({
    queryKey: ["v2-admin-returns", params],
    queryFn: () => returnsApi.list(params),
    staleTime: LIST_STALE,
    ...PERSONAL,
  });
}

export function useAdminReturnActions() {
  return useMutation2(
    ["v2-admin-returns"],
    ({
      action,
      id,
      dto,
    }: {
      action: "approve" | "receive" | "inspect" | "resolve";
      id: string;
      dto?: Record<string, unknown>;
    }) => {
      switch (action) {
        case "approve":
          return returnsApi.approve(id);
        case "receive":
          return returnsApi.receive(id);
        case "inspect":
          return returnsApi.inspect(id, dto as never);
        case "resolve":
          return returnsApi.resolve(id, dto as never);
      }
    },
  );
}

export function useAdminTransfers(params?: { storeId?: string; status?: string }) {
  return useQuery({
    queryKey: ["v2-admin-transfers", params],
    queryFn: () => transfers.list(params),
    staleTime: LIST_STALE,
    ...PERSONAL,
  });
}

export function useAdminTransferAction() {
  return useMutation2(
    ["v2-admin-transfers", "admin-products", "admin-low-stock", "admin-metrics"],
    ({
      action,
      id,
      dto,
    }: {
      action: "request" | "approve" | "reject" | "ship" | "receive" | "resolve-discrepancy";
      id: string;
      dto?: unknown;
    }) => {
      switch (action) {
        case "request":
          return transfers.request(id);
        case "approve":
          return transfers.approve(id);
        case "reject":
          return transfers.reject(id);
        case "ship":
          return transfers.ship(id, dto as never);
        case "receive":
          return transfers.receive(id, dto as never);
        case "resolve-discrepancy":
          return transfers.resolveDiscrepancy(id, dto as never);
      }
    },
  );
}

export function useAdminStockCounts(params?: { storeId?: string; status?: string }) {
  return useQuery({
    queryKey: ["v2-admin-stock-counts", params],
    queryFn: () => stockCounts.list(params),
    staleTime: LIST_STALE,
    ...PERSONAL,
  });
}

export function useAdminStockCountAction() {
  return useMutation2(
    ["v2-admin-stock-counts", "admin-products", "admin-low-stock", "admin-metrics"],
    ({
      action,
      id,
      entries,
    }: {
      action: "start" | "submit-lines" | "submit" | "approve";
      id: string;
      entries?: { variantId: string; countedQty: number }[];
    }) => {
      switch (action) {
        case "start":
          return stockCounts.start(id);
        case "submit-lines":
          return stockCounts.submitLines(id, entries ?? []);
        case "submit":
          return stockCounts.submit(id);
        case "approve":
          return stockCounts.approve(id);
      }
    },
  );
}

export function useAdminSuppliers() {
  return useList("v2-admin-suppliers", () => suppliers.list());
}

export function useAdminPurchaseOrders(params?: { storeId?: string; status?: string }) {
  return useQuery({
    queryKey: ["v2-admin-purchase-orders", params],
    queryFn: () => purchaseOrders.list(params),
    staleTime: LIST_STALE,
    ...PERSONAL,
  });
}

export function useAdminPurchaseOrderAction() {
  return useMutation2(
    ["v2-admin-purchase-orders", "admin-products", "admin-low-stock", "admin-metrics"],
    ({
      action,
      id,
      lines,
    }: {
      action: "cancel" | "receive";
      id: string;
      lines?: { variantId: string; qtyReceived: number }[];
    }) =>
      action === "cancel"
        ? purchaseOrders.cancel(id)
        : purchaseOrders.receive(id, { lines: lines ?? [] }),
  );
}

export function useAdminCoupons() {
  return useList("v2-admin-coupons", () => coupons.list());
}

export function useAdminSalesEvents(params?: { status?: string }) {
  return useQuery({
    queryKey: ["v2-admin-sales-events", params],
    queryFn: () => salesEvents.list(params),
    staleTime: LIST_STALE,
    ...PERSONAL,
  });
}

export function useGiftCardLookup(code: string | null) {
  return useQuery({
    queryKey: ["v2-gift-card-lookup", code],
    queryFn: () => giftCards.getByCode(code!),
    enabled: Boolean(code),
    retry: 1,
    ...PERSONAL,
  });
}

export function useAdminGroupOrders(params?: { storeId?: string; status?: string }) {
  return useQuery({
    queryKey: ["v2-admin-group-orders", params],
    queryFn: () => groupOrders.list(params),
    staleTime: LIST_STALE,
    ...PERSONAL,
  });
}

export function useAdminAlterations(params?: { storeId?: string; status?: string }) {
  return useQuery({
    queryKey: ["v2-admin-alterations", params],
    queryFn: () => alterations.list(params),
    staleTime: LIST_STALE,
    ...PERSONAL,
  });
}

export function useAdminEarnRules() {
  return useList("v2-admin-earn-rules", () => loyalty.listEarnRules());
}

export function useLoyaltyAccountLookup(customerId: string | null) {
  return useQuery({
    queryKey: ["v2-admin-loyalty-account", customerId],
    queryFn: () => loyalty.account(customerId!),
    enabled: Boolean(customerId),
    retry: 1,
    ...PERSONAL,
  });
}

export function useStoreCreditActions() {
  return useMutation2(
    ["v2-admin-loyalty-account"],
    ({
      action,
      customerId,
      dto,
    }: {
      action: "credit" | "redeem";
      customerId: string;
      dto: Record<string, unknown>;
    }) =>
      action === "credit"
        ? storeCredit.credit(customerId, dto as never)
        : storeCredit.redeem(customerId, dto as never),
  );
}

export function useAdminSupportTickets(params?: { storeId?: string; status?: string }) {
  return useQuery({
    queryKey: ["v2-admin-support-tickets", params],
    queryFn: () => support.list(params),
    staleTime: LIST_STALE,
    ...PERSONAL,
  });
}

export function useAdminUpdateSupportTicket() {
  return useMutation2(
    ["v2-admin-support-tickets", "v2-support-ticket"],
    ({ id, dto }: { id: string; dto: Parameters<typeof support.updateStatus>[1] }) =>
      support.updateStatus(id, dto),
  );
}

export function useAdminAssignSupportTicket() {
  return useMutation2(
    ["v2-admin-support-tickets", "v2-support-ticket"],
    ({ id, staffId }: { id: string; staffId: string }) => support.assign(id, staffId),
  );
}

export function useAdminUsers(params?: { role?: string; status?: string; limit?: number }) {
  return useQuery({
    queryKey: ["v2-admin-users", params],
    queryFn: () => users.list(params),
    staleTime: LIST_STALE,
    ...PERSONAL,
  });
}

export function useAdminStores(countryId: string | null) {
  return useQuery({
    queryKey: ["v2-admin-stores", countryId],
    queryFn: () => organisation.storesByCountry(countryId!),
    enabled: Boolean(countryId),
    staleTime: 60_000,
    ...PERSONAL,
  });
}

export function useAdminReportRuns() {
  return useList("v2-admin-report-runs", () => reports.list());
}

export function useAdminRequestReport() {
  return useMutation2(["v2-admin-report-runs"], (dto: Parameters<typeof reports.request>[0]) =>
    reports.request(dto),
  );
}

export function useAdminAccountingPeriods() {
  return useList("v2-admin-accounting-periods", () => accounting.listPeriods());
}

export function useAdminExpenses() {
  return useList("v2-admin-expenses", () => accounting.listExpenses());
}

export function useAdminSettlements(params?: { status?: string; gateway?: string }) {
  return useQuery({
    queryKey: ["v2-admin-settlements", params],
    queryFn: () => settlements.list(params),
    staleTime: LIST_STALE,
    ...PERSONAL,
  });
}

export function useAdminCampaigns() {
  return useList("v2-admin-campaigns", () => campaigns.list());
}

export function useAdminStoreProducts(
  storeId: string | null,
  params?: { q?: string; limit?: number; skip?: number },
) {
  return useQuery({
    queryKey: ["v2-admin-store-products", storeId, params],
    queryFn: () => catalogue.listProducts(storeId!, params),
    enabled: Boolean(storeId),
    staleTime: LIST_STALE,
    ...PERSONAL,
  });
}

export function useAdminPriceHistory(storeId: string | null, variantId: string | null) {
  return useQuery({
    queryKey: ["v2-admin-price-history", storeId, variantId],
    queryFn: () => pricing.listPrices(storeId!, variantId!),
    enabled: Boolean(storeId && variantId),
    ...PERSONAL,
  });
}

export function useAdminCreatePrice() {
  return useMutation2(
    ["v2-admin-price-history", "v2-store-product-variants"],
    ({ storeId, dto }: { storeId: string; dto: Parameters<typeof pricing.createPrice>[1] }) =>
      pricing.createPrice(storeId, dto),
  );
}

export function useAdminReceiveStock() {
  return useMutation2(
    ["v2-admin-store-products", "v2-store-product-variants"],
    ({ storeId, dto }: { storeId: string; dto: Parameters<typeof inventory.receiveStock>[1] }) =>
      inventory.receiveStock(storeId, dto),
  );
}

export function useAdminCreateShipment() {
  return useMutation2(["v2-admin-orders"], (dto: Parameters<typeof shipments.create>[0]) =>
    shipments.create(dto),
  );
}

export function useAdminUpdateShipmentStatus() {
  return useMutation2(
    ["v2-admin-orders"],
    ({ id, dto }: { id: string; dto: Parameters<typeof shipments.updateStatus>[1] }) =>
      shipments.updateStatus(id, dto),
  );
}

export function useAdminAddShipmentEvent() {
  return useMutation2(
    ["v2-admin-orders"],
    ({ id, dto }: { id: string; dto: Parameters<typeof shipments.addEvent>[1] }) =>
      shipments.addEvent(id, dto),
  );
}

export function useAdminMasterProducts(
  params?: Parameters<typeof adminCatalogue.listMasterProducts>[0],
) {
  return useQuery({
    queryKey: ["v2-admin-master-products", params],
    queryFn: () => adminCatalogue.listMasterProducts(params),
    staleTime: LIST_STALE,
    ...PERSONAL,
  });
}

export function useAdminMasterProductActions() {
  return useMutation2(
    ["v2-admin-master-products", "v2-admin-store-products", "v2-store-products"],
    ({
      action,
      dto,
      id,
      targetStoreId,
    }: {
      action: "create-master" | "update-master" | "delete-master" | "copy-to-store";
      dto?: Record<string, unknown>;
      id?: string;
      targetStoreId?: string;
    }) => {
      switch (action) {
        case "create-master":
          return adminCatalogue.createMasterProduct(dto as never);
        case "update-master":
          return adminCatalogue.updateMasterProduct(id!, dto ?? {});
        case "delete-master":
          return adminCatalogue.deleteMasterProduct(id!);
        case "copy-to-store":
          return adminCatalogue.copyToStore(id!, targetStoreId!);
      }
    },
  );
}

export function useAdminUpdateVariantStockSettings() {
  return useMutation2(
    ["v2-store-product-variants"],
    ({
      variantId,
      dto,
    }: {
      variantId: string;
      dto: { storeId: string; preorderEnabled?: boolean; preorderLeadDays?: number | null };
    }) => adminCatalogue.updateVariantStockSettings(variantId, dto),
  );
}

export function useAdminUpdateVariant() {
  return useMutation2(
    ["v2-store-product-variants"],
    ({ id, dto }: { id: string; dto: Record<string, unknown> }) =>
      adminCatalogue.updateVariant(id, dto),
  );
}

export function useAdminSegmentPreview() {
  return useMutation2(["v2-admin-campaigns"], (id: string) => segments.preview(id));
}

export function useAdminAssignUserRole() {
  return useMutation2(
    ["v2-admin-users"],
    ({ id, roles }: { id: string; roles: Parameters<typeof users.assignRoles>[1] }) =>
      users.assignRoles(id, roles),
  );
}

export function useAdminCreateUser() {
  return useMutation2(["v2-admin-users"], (dto: Parameters<typeof users.create>[0]) =>
    users.create(dto),
  );
}
