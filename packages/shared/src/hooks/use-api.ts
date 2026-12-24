/**
 * TanStack Query wrappers over the backend-v2 API client.
 * One hook per resource keeps page components free of query plumbing.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  accounting,
  adminCatalogue,
  alterations,
  auth,
  campaigns,
  catalogue,
  coupons,
  customRequests,
  delivery,
  giftCards,
  groupOrders,
  health,
  inventory,
  lookbooks,
  loyalty,
  measurements,
  notifications,
  orders,
  organisation,
  pos,
  payments,
  pricing,
  productionJobs,
  purchaseOrders,
  reports,
  returnsApi,
  salesEvents,
  segments,
  settlements,
  shipments,
  stockCounts,
  storeCredit,
  suppliers,
  support,
  transfers,
  users,
  type OrgDoc,
} from "../lib/api.ts";

// Re-exported so pages can pull the scope hook from the same module as their
// data hooks.
export { useStoreScope } from "../components/providers/scope.tsx";

type AnyDoc = OrgDoc;

const LIST_STALE = 30_000;
const PERSONAL = { meta: { persist: false } } as const;

function useList<Q>(key: string, fn: () => Promise<AnyDoc[]>) {
  return useQuery({
    queryKey: [key],
    queryFn: fn,
    staleTime: LIST_STALE,
    ...PERSONAL,
  });
}

function useMutation2<TArgs>(
  invalidate: string[],
  fn: (args: TArgs) => Promise<unknown>,
) {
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

// ── Catalogue (storefront) ─────────────────────────────────────────────────────

export function useProducts(
  storeId: string | null,
  params?: { q?: string; category?: string; limit?: number; skip?: number },
) {
  return useQuery({
    queryKey: ["store-products", storeId, params],
    queryFn: () => catalogue.listProducts(storeId!, params),
    enabled: Boolean(storeId),
    staleTime: 5 * 60_000,
  });
}

export function useProductBySlug(storeId: string | null, slug: string | null) {
  return useQuery({
    queryKey: ["store-product-slug", storeId, slug],
    queryFn: () => catalogue.getProductBySlug(storeId!, slug!),
    enabled: Boolean(storeId && slug),
    staleTime: 5 * 60_000,
  });
}

export function useProductVariants(
  storeId: string | null,
  productId: string | null,
) {
  return useQuery({
    queryKey: ["store-product-variants", storeId, productId],
    queryFn: () => catalogue.listVariants(storeId!, productId!),
    enabled: Boolean(storeId && productId),
    staleTime: 60_000,
  });
}

export function useSizeChart(countryId: string | null, category?: string) {
  return useQuery({
    queryKey: ["size-chart", countryId, category],
    queryFn: () => catalogue.sizeChart(countryId!, category),
    enabled: Boolean(countryId),
    staleTime: 60 * 60_000,
  });
}

// ── Lookbooks ──────────────────────────────────────────────────────────────────

export function useLookbooks() {
  return useQuery({
    queryKey: ["lookbooks"],
    queryFn: () => lookbooks.list(),
    staleTime: 10 * 60_000,
  });
}

export function useAdminLookbooks() {
  return useList("admin-lookbooks", () => lookbooks.list());
}

export function useAdminCreateLookbook() {
  return useMutation2(
    ["admin-lookbooks", "lookbooks"],
    (dto: Parameters<typeof lookbooks.create>[0]) => lookbooks.create(dto),
  );
}

export function useAdminUpdateLookbook() {
  return useMutation2(
    ["admin-lookbooks", "lookbooks"],
    ({ id, dto }: { id: string; dto: Record<string, unknown> }) =>
      lookbooks.update(id, dto),
  );
}

export function useAdminDeleteLookbook() {
  return useMutation2(["admin-lookbooks", "lookbooks"], (id: string) =>
    lookbooks.remove(id),
  );
}

// ── Orders ─────────────────────────────────────────────────────────────────────

export function useAdminOrders(params?: {
  storeId?: string;
  status?: string;
  limit?: number;
}) {
  return useQuery({
    queryKey: ["admin-orders", params],
    queryFn: () => orders.list(params),
    staleTime: LIST_STALE,
    ...PERSONAL,
  });
}

export function useOrder(id: string | null, guestJwt?: string) {
  return useQuery({
    queryKey: ["order", id, guestJwt],
    queryFn: () => orders.get(id!, guestJwt),
    enabled: Boolean(id),
    staleTime: 0,
    refetchInterval: (q) => {
      const status = (q.state.data as { status?: string } | undefined)?.status;
      if (status && ["delivered", "cancelled", "refunded"].includes(status))
        return false;
      return 20_000;
    },
    ...PERSONAL,
  });
}

export function useCancelOrder() {
  return useMutation2(["order"], (id: string) => orders.cancel(id));
}

export function useRefundPayment() {
  return useMutation2(["admin-orders"], ({
    id,
    amountMinorUnits,
    reason,
  }: {
    id: string;
    amountMinorUnits: number;
    reason?: string;
  }) => payments.refund(id, { amountMinorUnits, reason }));
}

// ── POS ────────────────────────────────────────────────────────────────────────

export function useAdminPosOrders(params?: { storeId?: string; status?: string }) {
  return useQuery({
    queryKey: ["admin-pos-orders", params],
    queryFn: () => pos.listOrders(params),
    staleTime: LIST_STALE,
    ...PERSONAL,
  });
}

export function useAdminCreatePosOrder() {
  return useMutation2(
    ["admin-pos-orders", "admin-orders"],
    (dto: Parameters<typeof pos.createOrder>[0]) => pos.createOrder(dto),
  );
}

// ── Custom requests + quotes ───────────────────────────────────────────────────

export function useAdminCustomRequests(params?: {
  status?: string;
  storeId?: string;
}) {
  return useQuery({
    queryKey: ["admin-custom-requests", params],
    queryFn: () => customRequests.list(params),
    staleTime: LIST_STALE,
    ...PERSONAL,
  });
}

export function useAdminCustomRequest(id: string | null) {
  return useQuery({
    queryKey: ["admin-custom-request", id],
    queryFn: () => customRequests.get(id!),
    enabled: Boolean(id),
    ...PERSONAL,
  });
}

export function useAdminCustomRequestQuotes(id: string | null) {
  return useQuery({
    queryKey: ["admin-custom-request-quotes", id],
    queryFn: () => customRequests.listQuotes(id!),
    enabled: Boolean(id),
    ...PERSONAL,
  });
}

export function useAdminAssignCustomRequest() {
  return useMutation2(
    ["admin-custom-requests"],
    ({ id, staffId }: { id: string; staffId: string }) =>
      customRequests.assignStaff(id, staffId),
  );
}

export function useAdminCancelCustomRequest() {
  return useMutation2(["admin-custom-requests"], (id: string) =>
    customRequests.cancel(id),
  );
}

export function useAdminUpdateCustomRequest() {
  return useMutation2(
    ["admin-custom-requests", "admin-custom-request"],
    ({ id, dto }: { id: string; dto: Record<string, unknown> }) =>
      customRequests.update(id, dto),
  );
}

export function useAdminCreateQuote() {
  return useMutation2(
    ["admin-custom-requests", "admin-custom-request-quotes"],
    (dto: Parameters<typeof customRequests.createQuote>[0]) =>
      customRequests.createQuote(dto),
  );
}

export function useAdminSendQuote() {
  return useMutation2(
    ["admin-custom-requests", "admin-custom-request-quotes"],
    ({ crId, qId }: { crId: string; qId: string }) =>
      customRequests.sendQuote(crId, qId),
  );
}

// ── Measurement profiles ───────────────────────────────────────────────────────

export function useMeasurementProfiles() {
  return useQuery({
    queryKey: ["measurement-profiles"],
    queryFn: () => measurements.mine(),
    staleTime: 60_000,
    ...PERSONAL,
  });
}

export function useUpsertMeasurementProfile() {
  return useMutation2(
    ["measurement-profiles"],
    (dto: Parameters<typeof measurements.upsertMine>[0]) =>
      measurements.upsertMine(dto),
  );
}

export function useDeleteMeasurementProfile() {
  return useMutation2(["measurement-profiles"], (id: string) =>
    measurements.remove(id),
  );
}

export function useStaffMeasurementProfiles(customerId: string | null) {
  return useQuery({
    queryKey: ["staff-measurement-profiles", customerId],
    queryFn: () => measurements.forCustomer(customerId!),
    enabled: Boolean(customerId),
    ...PERSONAL,
  });
}

// ── Production jobs ─────────────────────────────────────────────────────────────

export function useAdminProductionJobs(params?: {
  storeId?: string;
  status?: string;
}) {
  return useQuery({
    queryKey: ["admin-production-jobs", params],
    queryFn: () => productionJobs.list(params),
    staleTime: LIST_STALE,
    ...PERSONAL,
  });
}

export function useAdminProductionJob(id: string | null) {
  return useQuery({
    queryKey: ["admin-production-job", id],
    queryFn: () => productionJobs.get(id!),
    enabled: Boolean(id),
    ...PERSONAL,
  });
}

export function useAdminUpdateProductionJob() {
  return useMutation2(
    ["admin-production-jobs", "admin-production-job"],
    ({ id, dto }: { id: string; dto: Record<string, unknown> }) =>
      productionJobs.update(id, dto),
  );
}

export function useAdminCancelProductionJob() {
  return useMutation2(["admin-production-jobs"], (id: string) =>
    productionJobs.cancel(id),
  );
}

// ── Returns ─────────────────────────────────────────────────────────────────────

export function useAdminReturns(params?: { storeId?: string; status?: string }) {
  return useQuery({
    queryKey: ["admin-returns", params],
    queryFn: () => returnsApi.list(params),
    staleTime: LIST_STALE,
    ...PERSONAL,
  });
}

export function useAdminReturn(id: string | null) {
  return useQuery({
    queryKey: ["admin-return", id],
    queryFn: () => returnsApi.get(id!),
    enabled: Boolean(id),
    ...PERSONAL,
  });
}

export function useAdminApproveReturn() {
  return useMutation2(["admin-returns", "admin-return"], (id: string) =>
    returnsApi.approve(id),
  );
}

export function useAdminReceiveReturn() {
  return useMutation2(["admin-returns", "admin-return"], (id: string) =>
    returnsApi.receive(id),
  );
}

export function useAdminInspectReturn() {
  return useMutation2(
    ["admin-returns", "admin-return"],
    ({ id, dto }: { id: string; dto: Parameters<typeof returnsApi.inspect>[1] }) =>
      returnsApi.inspect(id, dto),
  );
}

export function useAdminResolveReturn() {
  return useMutation2(
    ["admin-returns", "admin-return"],
    ({ id, dto }: { id: string; dto: Parameters<typeof returnsApi.resolve>[1] }) =>
      returnsApi.resolve(id, dto),
  );
}

// ── Transfers ──────────────────────────────────────────────────────────────────

export function useAdminTransfers(params?: {
  storeId?: string;
  status?: string;
}) {
  return useQuery({
    queryKey: ["admin-transfers", params],
    queryFn: () => transfers.list(params),
    staleTime: LIST_STALE,
    ...PERSONAL,
  });
}

export function useAdminTransfer(id: string | null) {
  return useQuery({
    queryKey: ["admin-transfer", id],
    queryFn: () => transfers.get(id!),
    enabled: Boolean(id),
    ...PERSONAL,
  });
}

export function useAdminCreateTransfer() {
  return useMutation2(
    ["admin-transfers"],
    (dto: Parameters<typeof transfers.create>[0]) => transfers.create(dto),
  );
}

export function useAdminTransferAction() {
  return useMutation2(
    ["admin-transfers", "admin-transfer"],
    ({
      action,
      id,
      dto,
    }: {
      action:
        | "request"
        | "approve"
        | "reject"
        | "ship"
        | "receive"
        | "resolve-discrepancy";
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
          return transfers.ship(
            id,
            dto as Parameters<typeof transfers.ship>[1],
          );
        case "receive":
          return transfers.receive(
            id,
            dto as Parameters<typeof transfers.receive>[1],
          );
        case "resolve-discrepancy":
          return transfers.resolveDiscrepancy(
            id,
            dto as Parameters<typeof transfers.resolveDiscrepancy>[1],
          );
      }
    },
  );
}

// ── Stock counts ───────────────────────────────────────────────────────────────

export function useAdminStockCounts(params?: {
  storeId?: string;
  status?: string;
}) {
  return useQuery({
    queryKey: ["admin-stock-counts", params],
    queryFn: () => stockCounts.list(params),
    staleTime: LIST_STALE,
    ...PERSONAL,
  });
}

export function useAdminStockCount(id: string | null) {
  return useQuery({
    queryKey: ["admin-stock-count", id],
    queryFn: () => stockCounts.get(id!),
    enabled: Boolean(id),
    ...PERSONAL,
  });
}

export function useAdminCreateStockCount() {
  return useMutation2(
    ["admin-stock-counts"],
    (dto: Parameters<typeof stockCounts.create>[0]) => stockCounts.create(dto),
  );
}

export function useAdminStockCountAction() {
  return useMutation2(
    ["admin-stock-counts", "admin-stock-count"],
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

// ── Suppliers / purchase orders ────────────────────────────────────────────────

export function useAdminSuppliers() {
  return useList("admin-suppliers", () => suppliers.list());
}

export function useAdminCreateSupplier() {
  return useMutation2(
    ["admin-suppliers"],
    (dto: Parameters<typeof suppliers.create>[0]) => suppliers.create(dto),
  );
}

export function useAdminUpdateSupplier() {
  return useMutation2(
    ["admin-suppliers"],
    ({ id, dto }: { id: string; dto: Record<string, unknown> }) =>
      suppliers.update(id, dto),
  );
}

export function useAdminDeleteSupplier() {
  return useMutation2(["admin-suppliers"], (id: string) =>
    suppliers.remove(id),
  );
}

export function useAdminPurchaseOrders(params?: {
  storeId?: string;
  status?: string;
}) {
  return useQuery({
    queryKey: ["admin-purchase-orders", params],
    queryFn: () => purchaseOrders.list(params),
    staleTime: LIST_STALE,
    ...PERSONAL,
  });
}

export function useAdminPurchaseOrder(id: string | null) {
  return useQuery({
    queryKey: ["admin-purchase-order", id],
    queryFn: () => purchaseOrders.get(id!),
    enabled: Boolean(id),
    ...PERSONAL,
  });
}

export function useAdminCreatePurchaseOrder() {
  return useMutation2(
    ["admin-purchase-orders"],
    (dto: Parameters<typeof purchaseOrders.create>[0]) =>
      purchaseOrders.create(dto),
  );
}

export function useAdminPurchaseOrderAction() {
  return useMutation2(
    ["admin-purchase-orders", "admin-purchase-order"],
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

// ── Coupons / sales events / gift cards ───────────────────────────────────────

export function useAdminCoupons() {
  return useList("admin-coupons", () => coupons.list());
}

export function useAdminCreateCoupon() {
  return useMutation2(
    ["admin-coupons"],
    (dto: Parameters<typeof coupons.create>[0]) => coupons.create(dto),
  );
}

export function useAdminUpdateCoupon() {
  return useMutation2(
    ["admin-coupons"],
    ({ id, dto }: { id: string; dto: Record<string, unknown> }) =>
      coupons.update(id, dto),
  );
}

export function useAdminDeleteCoupon() {
  return useMutation2(["admin-coupons"], (id: string) => coupons.remove(id));
}

export function useAdminSalesEvents(params?: { status?: string }) {
  return useQuery({
    queryKey: ["admin-sales-events", params],
    queryFn: () => salesEvents.list(params),
    staleTime: LIST_STALE,
    ...PERSONAL,
  });
}

export function useAdminCreateSalesEvent() {
  return useMutation2(
    ["admin-sales-events"],
    (dto: Parameters<typeof salesEvents.create>[0]) => salesEvents.create(dto),
  );
}

export function useAdminUpdateSalesEvent() {
  return useMutation2(
    ["admin-sales-events"],
    ({ id, dto }: { id: string; dto: Record<string, unknown> }) =>
      salesEvents.update(id, dto),
  );
}

export function useAdminCancelSalesEvent() {
  return useMutation2(["admin-sales-events"], (id: string) =>
    salesEvents.cancel(id),
  );
}

export function useIssueGiftCard() {
  return useMutation2(
    ["admin-gift-cards"],
    (dto: Parameters<typeof giftCards.issue>[0]) => giftCards.issue(dto),
  );
}

export function useRedeemGiftCard() {
  return useMutation2(
    ["admin-gift-cards"],
    ({
      code,
      appliedAmount,
      orderId,
    }: {
      code: string;
      appliedAmount: number;
      orderId: string;
    }) => giftCards.redeem(code, { appliedAmount, orderId }),
  );
}

export function useVoidGiftCard() {
  return useMutation2(["admin-gift-cards"], (code: string) =>
    giftCards.void(code),
  );
}

export function useGiftCardLookup(code: string | null) {
  return useQuery({
    queryKey: ["gift-card-lookup", code],
    queryFn: () => giftCards.getByCode(code!),
    enabled: Boolean(code),
    retry: 1,
    ...PERSONAL,
  });
}

// ── Group orders ───────────────────────────────────────────────────────────────

export function useAdminGroupOrders(params?: {
  storeId?: string;
  status?: string;
}) {
  return useQuery({
    queryKey: ["admin-group-orders", params],
    queryFn: () => groupOrders.list(params),
    staleTime: LIST_STALE,
    ...PERSONAL,
  });
}

export function useAdminCreateGroupOrder() {
  return useMutation2(
    ["admin-group-orders"],
    (dto: Record<string, unknown>) => groupOrders.create(dto),
  );
}

export function useAdminGroupOrderAction() {
  return useMutation2(
    ["admin-group-orders"],
    ({
      action,
      id,
      memberId,
      individualSpec,
    }: {
      action: "close" | "member-spec";
      id: string;
      memberId?: string;
      individualSpec?: string;
    }) =>
      action === "close"
        ? groupOrders.close(id)
        : groupOrders.updateMemberSpec(id, memberId!, individualSpec ?? ""),
  );
}

export function useGroupOrderByToken(token: string | null) {
  return useQuery({
    queryKey: ["group-order-by-token", token],
    queryFn: () => groupOrders.getByToken(token!),
    enabled: Boolean(token),
    retry: 1,
    ...PERSONAL,
  });
}

export function useJoinGroupOrder() {
  return useMutation2(
    ["group-order-by-token"],
    ({
      id,
      dto,
    }: {
      id: string;
      dto: { name: string; guestEmail?: string };
    }) => groupOrders.join(id, dto),
  );
}

// ── Alterations ───────────────────────────────────────────────────────────────

export function useAdminAlterations(params?: {
  storeId?: string;
  status?: string;
}) {
  return useQuery({
    queryKey: ["admin-alterations", params],
    queryFn: () => alterations.list(params),
    staleTime: LIST_STALE,
    ...PERSONAL,
  });
}

export function useAdminCreateAlteration() {
  return useMutation2(
    ["admin-alterations"],
    (dto: Record<string, unknown>) => alterations.create(dto),
  );
}

export function useAdminAlterationAction() {
  return useMutation2(
    ["admin-alterations"],
    ({
      action,
      id,
      staffId,
      status,
    }: {
      action: "assign" | "status";
      id: string;
      staffId?: string;
      status?: string;
    }) =>
      action === "assign"
        ? alterations.assign(id, staffId!)
        : alterations.updateStatus(id, status!),
  );
}

// ── Loyalty / store credit ─────────────────────────────────────────────────────

export function useMyLoyaltyAccount() {
  return useQuery({
    queryKey: ["my-loyalty-account"],
    queryFn: () => loyalty.myAccount(),
    staleTime: 60_000,
    retry: 1,
    ...PERSONAL,
  });
}

export function useRedeemLoyaltyPoints() {
  return useMutation2(
    ["my-loyalty-account"],
    (dto: Parameters<typeof loyalty.redeem>[0]) => loyalty.redeem(dto),
  );
}

export function useMyReferralCodes() {
  return useQuery({
    queryKey: ["my-referral-codes"],
    queryFn: () => loyalty.myReferralCodes(),
    staleTime: 60_000,
    retry: 1,
    ...PERSONAL,
  });
}

export function useGenerateReferralCode() {
  return useMutation2(["my-referral-codes"], () =>
    loyalty.generateReferralCode(),
  );
}

export function useAdminEarnRules() {
  return useList("admin-earn-rules", () => loyalty.listEarnRules());
}

export function useAdminCreateEarnRule() {
  return useMutation2(
    ["admin-earn-rules"],
    (dto: Parameters<typeof loyalty.createEarnRule>[0]) =>
      loyalty.createEarnRule(dto),
  );
}

export function useAdminUpdateEarnRule() {
  return useMutation2(
    ["admin-earn-rules"],
    ({ id, dto }: { id: string; dto: Record<string, unknown> }) =>
      loyalty.updateEarnRule(id, dto),
  );
}

export function useLoyaltyAccountLookup(customerId: string | null) {
  return useQuery({
    queryKey: ["admin-loyalty-account", customerId],
    queryFn: () => loyalty.account(customerId!),
    enabled: Boolean(customerId),
    retry: 1,
    ...PERSONAL,
  });
}

export function useStoreCreditActions() {
  return useMutation2(
    ["admin-loyalty-account"],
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

// ── Support tickets ─────────────────────────────────────────────────────────────

export function useAdminSupportTickets(params?: {
  storeId?: string;
  status?: string;
}) {
  return useQuery({
    queryKey: ["admin-support-tickets", params],
    queryFn: () => support.list(params),
    staleTime: LIST_STALE,
    ...PERSONAL,
  });
}

export function useSupportTicket(id: string | null) {
  return useQuery({
    queryKey: ["support-ticket", id],
    queryFn: () => support.get(id!),
    enabled: Boolean(id),
    ...PERSONAL,
  });
}

export function useAdminUpdateSupportTicket() {
  return useMutation2(
    ["admin-support-tickets", "support-ticket"],
    ({
      id,
      dto,
    }: {
      id: string;
      dto: Parameters<typeof support.updateStatus>[1];
    }) => support.updateStatus(id, dto),
  );
}

export function useAdminAssignSupportTicket() {
  return useMutation2(
    ["admin-support-tickets", "support-ticket"],
    ({ id, staffId }: { id: string; staffId: string }) =>
      support.assign(id, staffId),
  );
}

export function useCreateSupportTicket() {
  return useMutation2(
    ["support-ticket"],
    (dto: Parameters<typeof support.create>[0]) => support.create(dto),
  );
}

// ── Accounting / settlements ────────────────────────────────────────────────────

export function useAdminAccountingPeriods() {
  return useList("admin-accounting-periods", () =>
    accounting.listPeriods(),
  );
}

export function useAdminCreateAccountingPeriod() {
  return useMutation2(
    ["admin-accounting-periods"],
    (dto: Parameters<typeof accounting.createPeriod>[0]) =>
      accounting.createPeriod(dto),
  );
}

export function useAdminAccountingPeriodAction() {
  return useMutation2(
    ["admin-accounting-periods"],
    ({ action, id }: { action: "close" | "reopen" | "export"; id: string }) =>
      action === "close"
        ? accounting.closePeriod(id)
        : action === "reopen"
          ? accounting.reopenPeriod(id)
          : accounting.exportPeriod(id),
  );
}

export function useAdminExpenses() {
  return useList("admin-expenses", () => accounting.listExpenses());
}

export function useAdminCreateExpense() {
  return useMutation2(
    ["admin-expenses"],
    (dto: Parameters<typeof accounting.createExpense>[0]) =>
      accounting.createExpense(dto),
  );
}

export function useAdminExpenseAction() {
  return useMutation2(
    ["admin-expenses"],
    ({
      action,
      id,
      rejectionReason,
    }: {
      action: "submit" | "approve" | "reject";
      id: string;
      rejectionReason?: string;
    }) =>
      action === "submit"
        ? accounting.submitExpense(id)
        : action === "approve"
          ? accounting.approveExpense(id)
          : accounting.rejectExpense(id, rejectionReason ?? ""),
  );
}

export function useAdminSettlements(params?: {
  status?: string;
  gateway?: string;
}) {
  return useQuery({
    queryKey: ["admin-settlements", params],
    queryFn: () => settlements.list(params),
    staleTime: LIST_STALE,
    ...PERSONAL,
  });
}

export function useAdminResolveSettlement() {
  return useMutation2(
    ["admin-settlements"],
    ({ id, notes }: { id: string; notes: string }) =>
      settlements.resolve(id, notes),
  );
}

// ── Reports ────────────────────────────────────────────────────────────────────

export function useAdminReportRuns() {
  return useList("admin-report-runs", () => reports.list());
}

export function useAdminRequestReport() {
  return useMutation2(
    ["admin-report-runs"],
    (dto: Parameters<typeof reports.request>[0]) => reports.request(dto),
  );
}

// ── Newsletter campaigns / segments ─────────────────────────────────────────────

export function useAdminCampaigns() {
  return useList("admin-campaigns", () => campaigns.list());
}

export function useAdminCreateCampaign() {
  return useMutation2(
    ["admin-campaigns"],
    (dto: Record<string, unknown>) => campaigns.create(dto),
  );
}

export function useAdminCampaignAction() {
  return useMutation2(
    ["admin-campaigns"],
    ({
      action,
      id,
    }: {
      action: "send" | "cancel";
      id: string;
    }) => (action === "send" ? campaigns.send(id) : campaigns.cancel(id)),
  );
}

export function useAdminCreateSegment() {
  return useMutation2(
    ["admin-campaigns"],
    (dto: Record<string, unknown>) => segments.create(dto),
  );
}

export function useAdminSegmentPreview() {
  return useMutation2(
    ["admin-campaigns"],
    (id: string) => segments.preview(id),
  );
}

// ── Delivery methods / zones / shipments ──────────────────────────────────────

export function useDeliveryMethods() {
  return useQuery({
    queryKey: ["delivery-methods"],
    queryFn: () => delivery.listMethods(),
    staleTime: 5 * 60_000,
  });
}

export function useAdminCreateDeliveryMethod() {
  return useMutation2(
    ["delivery-methods"],
    (dto: Parameters<typeof delivery.createMethod>[0]) =>
      delivery.createMethod(dto),
  );
}

export function useAdminUpdateDeliveryMethod() {
  return useMutation2(
    ["delivery-methods"],
    ({ id, dto }: { id: string; dto: Record<string, unknown> }) =>
      delivery.updateMethod(id, dto),
  );
}

export function useAdminDeleteDeliveryMethod() {
  return useMutation2(["delivery-methods"], (id: string) =>
    delivery.removeMethod(id),
  );
}

export function useAdminAddDeliveryZone() {
  return useMutation2(
    ["delivery-methods"],
    (dto: Parameters<typeof delivery.addZone>[0]) => delivery.addZone(dto),
  );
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
    queryKey: ["delivery-fee", dto],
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

export function useAdminCreateShipment() {
  return useMutation2(
    ["admin-orders"],
    (dto: Parameters<typeof shipments.create>[0]) => shipments.create(dto),
  );
}

export function useAdminUpdateShipmentStatus() {
  return useMutation2(
    ["admin-orders"],
    ({
      id,
      dto,
    }: {
      id: string;
      dto: Parameters<typeof shipments.updateStatus>[1];
    }) => shipments.updateStatus(id, dto),
  );
}

export function useAdminAddShipmentEvent() {
  return useMutation2(
    ["admin-orders"],
    ({
      id,
      dto,
    }: {
      id: string;
      dto: Parameters<typeof shipments.addEvent>[1];
    }) => shipments.addEvent(id, dto),
  );
}

// ── Catalogue (admin) ──────────────────────────────────────────────────────────

export function useAdminStoreProducts(
  storeId: string | null,
  params?: { q?: string; limit?: number; skip?: number },
) {
  return useQuery({
    queryKey: ["admin-store-products", storeId, params],
    queryFn: () => catalogue.listProducts(storeId!, params),
    enabled: Boolean(storeId),
    staleTime: LIST_STALE,
    ...PERSONAL,
  });
}

export function useAdminStoreProductVariants(
  storeId: string | null,
  productId: string | null,
) {
  return useProductVariants(storeId, productId);
}

export function useAdminCreateStoreProduct() {
  return useMutation2(
    ["admin-store-products", "store-products"],
    (dto: Parameters<typeof adminCatalogue.createStoreProduct>[0]) =>
      adminCatalogue.createStoreProduct(dto),
  );
}

export function useAdminUpdateStoreProduct() {
  return useMutation2(
    ["admin-store-products", "store-products"],
    ({ id, dto }: { id: string; dto: Record<string, unknown> }) =>
      adminCatalogue.updateStoreProduct(id, dto),
  );
}

export function useAdminDeleteStoreProduct() {
  return useMutation2(
    ["admin-store-products", "store-products"],
    (id: string) => adminCatalogue.deleteStoreProduct(id),
  );
}

export function useAdminCreateVariant() {
  return useMutation2(
    ["admin-store-products", "store-products", "store-product-variants"],
    (dto: Parameters<typeof adminCatalogue.createVariant>[0]) =>
      adminCatalogue.createVariant(dto),
  );
}

export function useAdminUpdateVariant() {
  return useMutation2(
    ["admin-store-products", "store-product-variants"],
    ({ id, dto }: { id: string; dto: Record<string, unknown> }) =>
      adminCatalogue.updateVariant(id, dto),
  );
}

export function useAdminDeleteVariant() {
  return useMutation2(
    ["admin-store-products", "store-product-variants"],
    (id: string) => adminCatalogue.deleteVariant(id),
  );
}

export function useAdminMasterProductActions() {
  return useMutation2(
    ["admin-store-products", "store-products"],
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

// ── Pricing / inventory ────────────────────────────────────────────────────────

export function useAdminPriceHistory(storeId: string | null, variantId: string | null) {
  return useQuery({
    queryKey: ["admin-price-history", storeId, variantId],
    queryFn: () => pricing.listPrices(storeId!, variantId!),
    enabled: Boolean(storeId && variantId),
    ...PERSONAL,
  });
}

export function useAdminCreatePrice() {
  return useMutation2(
    ["admin-price-history", "store-product-variants", "store-products"],
    ({
      storeId,
      dto,
    }: {
      storeId: string;
      dto: Parameters<typeof pricing.createPrice>[1];
    }) => pricing.createPrice(storeId, dto),
  );
}

export function useAdminReceiveStock() {
  return useMutation2(
    ["admin-store-products", "store-product-variants", "admin-low-stock"],
    ({
      storeId,
      dto,
    }: {
      storeId: string;
      dto: Parameters<typeof inventory.receiveStock>[1];
    }) => inventory.receiveStock(storeId, dto),
  );
}

// ── Users / organisation ───────────────────────────────────────────────────────

export function useAdminUsers(params?: {
  role?: string;
  status?: string;
  limit?: number;
}) {
  return useQuery({
    queryKey: ["admin-users", params],
    queryFn: () => users.list(params),
    staleTime: LIST_STALE,
    ...PERSONAL,
  });
}

export function useAdminCreateUser() {
  return useMutation2(
    ["admin-users"],
    (dto: Parameters<typeof users.create>[0]) => users.create(dto),
  );
}

export function useAdminAssignRoles() {
  return useMutation2(
    ["admin-users"],
    ({ id, roles }: { id: string; roles: Parameters<typeof users.assignRoles>[1] }) =>
      users.assignRoles(id, roles),
  );
}

export function useAdminSetWholesale() {
  return useMutation2(
    ["admin-users"],
    ({ id, isWholesale }: { id: string; isWholesale: boolean }) =>
      users.setWholesale(id, isWholesale),
  );
}

export function useAdminUserActions() {
  return useMutation2(
    ["admin-users"],
    ({
      action,
      dto,
    }: {
      action: "create-company" | "update-company" | "create-country" |
        "update-country" | "create-store" | "update-store";
      dto: Record<string, unknown>;
    }) =>
      action === "create-company"
        ? organisation.createCompany(dto)
        : action === "update-company"
          ? organisation.updateCompany(String(dto["id"]), dto)
          : action === "create-country"
            ? organisation.createCountry(dto)
            : action === "update-country"
              ? organisation.updateCountry(String(dto["id"]), dto)
              : action === "create-store"
                ? organisation.createStore(dto)
                : organisation.updateStore(String(dto["id"]), dto),
  );
}

export function useAdminStores(countryId: string | null) {
  return useQuery({
    queryKey: ["admin-stores", countryId],
    queryFn: () => organisation.storesByCountry(countryId!),
    enabled: Boolean(countryId),
    staleTime: 60_000,
    ...PERSONAL,
  });
}

// ── Backend health ─────────────────────────────────────────────────────────────

/** Polls the backend-v2 liveness and readiness probes for status chips. */
export function useBackendHealth() {
  const liveness = useQuery({
    queryKey: ["backend-health"],
    queryFn: () => health.check(),
    refetchInterval: 60_000,
    retry: 1,
    meta: { persist: false },
  });
  const readiness = useQuery({
    queryKey: ["backend-health-ready"],
    queryFn: () => health.ready(),
    refetchInterval: 60_000,
    retry: 1,
    meta: { persist: false },
  });
  return { liveness, readiness };
}

// ── Profile / consent ──────────────────────────────────────────────────────────

export function useUpdateProfile() {
  return useMutation2(["profile"], (dto: Parameters<typeof auth.updateProfile>[0]) =>
    auth.updateProfile(dto),
  );
}

export function useMarketingConsent() {
  return useMutation2(["profile"], (optIn: boolean) =>
    optIn ? notifications.optIn() : notifications.optOut(),
  );
}
