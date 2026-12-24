import { Link } from "react-router-dom";
import { PageHeader } from "../_components/PageHeader.tsx";
import { ScopeBar } from "@labi/shared/components/admin/ScopeBar.tsx";
import {
  DocTable,
  StatusPill,
  docDate,
  docId,
  docMinorUnits,
} from "@labi/shared/components/admin/DocTable.tsx";
import { useAdminOrders, useStoreScope } from "@labi/shared/hooks/use-api.ts";

const STATUS_FILTERS = ["", "pending", "paid", "delivered", "cancelled"];

export default function AdminOrdersPage() {
  const { storeId, currency } = useStoreScope();
  const orders = useAdminOrders({
    storeId: storeId ?? undefined,
    limit: 100,
  });

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title="Orders"
        description="Every order in the selected store, straight from GET /orders."
      />
      <ScopeBar />
      <DocTable
        loading={orders.isLoading}
        rows={orders.data ?? []}
        columns={[
          {
            key: "orderNumber",
            label: "Order",
            render: (doc) => (
              <Link
                to={`/orders/${docId(doc)}`}
                className="text-primary hover:underline"
              >
                {docDate(doc, "createdAt")} · {String(doc.orderNumber ?? docId(doc))}
              </Link>
            ),
          },
          {
            key: "customer",
            label: "Customer",
            render: (doc) =>
              String(
                (doc.customerId as string | null) ??
                  (doc.guestEmail as string | null) ??
                  "—",
              ),
          },
          {
            key: "channel",
            label: "Channel",
            render: (doc) => <StatusPill value={doc.channel ?? "online"} />,
          },
          {
            key: "total",
            label: "Total",
            render: (doc) =>
              docMinorUnits(doc, "total", String(doc.currency ?? currency)),
          },
          {
            key: "status",
            label: "Status",
            render: (doc) => <StatusPill value={doc.status} />,
          },
          {
            key: "createdAt",
            label: "Placed",
            render: (doc) => docDate(doc, "createdAt"),
          },
        ]}
        actions={(doc) => (
          <Link
            to={`/orders/${docId(doc)}`}
            className="text-[10px] uppercase tracking-[0.15em] text-primary hover:underline"
          >
            Open
          </Link>
        )}
        empty="No orders for this store yet."
      />
      <p className="text-[10px] text-muted-foreground">
        Status filters supported by the API: {STATUS_FILTERS.join(", ")}
      </p>
    </div>
  );
}
