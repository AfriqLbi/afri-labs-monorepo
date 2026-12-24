import { PageHeader } from "./_components/PageHeader.tsx";
import { ScopeBar } from "@labi/shared/components/admin/ScopeBar.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "@labi/shared/components/ui/card.tsx";
import { Skeleton } from "@labi/shared/components/ui/skeleton.tsx";
import {
  useAdminOrders,
  useAdminPosOrders,
  useAdminCustomRequests,
  useAdminSupportTickets,
  useAdminProductionJobs,
  useAdminReportRuns,
  useBackendHealth,
} from "@labi/shared/hooks/use-api.ts";
import { useStoreScope } from "@labi/shared/components/providers/scope.tsx";
import { docDate, docText, StatusPill } from "@labi/shared/components/admin/DocTable.tsx";

function KpiCard({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardHeader className="pb-1">
        <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
          {label}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-2xl font-light">{value}</p>
      </CardContent>
    </Card>
  );
}

export default function AdminOverviewPage() {
  const { storeId } = useStoreScope();
  const orders = useAdminOrders({ storeId: storeId ?? undefined, limit: 100 });
  const pos = useAdminPosOrders({ storeId: storeId ?? undefined });
  const custom = useAdminCustomRequests({ storeId: storeId ?? undefined });
  const tickets = useAdminSupportTickets({ storeId: storeId ?? undefined });
  const jobs = useAdminProductionJobs({ storeId: storeId ?? undefined });
  const reportRuns = useAdminReportRuns();
  const { liveness, readiness } = useBackendHealth();

  const recent = (orders.data ?? []).slice(0, 6);

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title="Dashboard"
        description="Live counts from backend-v2 for the selected scope."
      />
      <ScopeBar />

      <Card>
        <CardHeader className="pb-1">
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            backend-v2 status
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-6 text-xs">
          <span className="flex items-center gap-2">
            <StatusPill
              value={
                liveness.data?.status === "ok" || liveness.data?.status === "healthy"
                  ? "live"
                  : String(liveness.data?.status ?? "checking")
              }
            />
            GET /health
          </span>
          <span className="flex items-center gap-2">
            <StatusPill value={readiness.data?.ok ? "ready" : "not ready"} />
            GET /health/ready
          </span>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <KpiCard
          label="Orders"
          value={orders.isLoading ? "…" : String(orders.data?.length ?? 0)}
        />
        <KpiCard
          label="POS sales"
          value={pos.isLoading ? "…" : String(pos.data?.length ?? 0)}
        />
        <KpiCard
          label="Custom requests"
          value={custom.isLoading ? "…" : String(custom.data?.length ?? 0)}
        />
        <KpiCard
          label="Open tickets"
          value={tickets.isLoading ? "…" : String(tickets.data?.length ?? 0)}
        />
        <KpiCard
          label="Production jobs"
          value={jobs.isLoading ? "…" : String(jobs.data?.length ?? 0)}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
              Recent orders
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {orders.isLoading &&
              [0, 1, 2].map((i) => <Skeleton key={i} className="h-5 w-full" />)}
            {!orders.isLoading && recent.length === 0 && (
              <p className="text-xs text-muted-foreground">
                No orders in this scope yet.
              </p>
            )}
            {recent.map((order) => (
              <div
                key={String(order._id)}
                className="flex justify-between text-xs border-b border-border pb-1"
              >
                <span>{docText(order, "orderNumber")}</span>
                <span className="text-muted-foreground">
                  {docText(order, "status")} · {docDate(order, "createdAt")}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
              Latest report runs
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {reportRuns.isLoading &&
              [0, 1, 2].map((i) => <Skeleton key={i} className="h-5 w-full" />)}
            {(reportRuns.data ?? []).slice(0, 6).map((run) => (
              <div
                key={String(run._id)}
                className="flex justify-between text-xs border-b border-border pb-1"
              >
                <span>{docText(run, "reportType")}</span>
                <span className="text-muted-foreground">
                  {docText(run, "status")} · {docDate(run, "createdAt")}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
