import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, X, ChevronDown, ShoppingBag, AlertTriangle } from "lucide-react";
import { PageHeader } from "../_components/PageHeader.tsx";
import {
  useAdminOrders,
  useAdminFulfilOrder,
  useAdminCancelOrder,
  useAdminUpdateProductionStage,
} from "@labi/shared/hooks/use-api.ts";
import { formatPrice } from "@labi/shared/lib/products.ts";
import { Spinner } from "@labi/shared/components/ui/spinner.tsx";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@labi/shared/components/ui/table.tsx";
import { toast } from "sonner";
import type { ApiOrder } from "@labi/shared/lib/api.ts";

const FONT_SANS = { fontFamily: "'Montserrat', sans-serif" } as const;
const FONT_SERIF = { fontFamily: "'Cormorant Garamond', serif" } as const;

const STATUS_OPTIONS = [
  { value: "", label: "All Statuses" },
  { value: "pending_payment", label: "Awaiting Payment" },
  { value: "paid", label: "Paid" },
  { value: "fulfilled", label: "Fulfilled" },
  { value: "cancelled", label: "Cancelled" },
  { value: "failed", label: "Failed" },
];

const STATUS_COLORS: Record<string, string> = {
  pending_payment: "text-yellow-400 bg-yellow-400/10 border-yellow-400/20",
  paid: "text-blue-400 bg-blue-400/10 border-blue-400/20",
  fulfilled: "text-emerald-400 bg-emerald-400/10 border-emerald-400/20",
  cancelled: "text-muted-foreground bg-muted/60 border-border",
  failed: "text-destructive bg-destructive/10 border-destructive/20",
  abandoned: "text-muted-foreground bg-muted/60 border-border",
  refunded: "text-muted-foreground bg-muted/60 border-border",
};

const STAGE_OPTIONS = ["cutting", "sewing", "quality_check", "ready", "delivered"];

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function AdminOrdersPage() {
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);

  const { data, isLoading, isError } = useAdminOrders({
    status: status || undefined,
    page,
    limit: 20,
  });

  const fulfil = useAdminFulfilOrder();
  const cancel = useAdminCancelOrder();
  const updateStage = useAdminUpdateProductionStage();

  const orders = data?.items ?? [];

  const handleFulfil = (id: string) => {
    fulfil.mutate(id, {
      onSuccess: () => toast.success("Order marked as fulfilled"),
      onError: (e: unknown) => toast.error((e as Error).message ?? "Could not fulfil order"),
    });
  };

  const handleCancel = (id: string) => {
    if (!window.confirm("Cancel this order? This will release reserved stock.")) return;
    cancel.mutate(id, {
      onSuccess: () => toast.success("Order cancelled"),
      onError: (e: unknown) => toast.error((e as Error).message ?? "Could not cancel order"),
    });
  };

  const handleStageUpdate = (id: string, stage: string) => {
    updateStage.mutate(
      { id, stage },
      {
        onSuccess: () => toast.success(`Stage updated to ${stage.replace(/_/g, " ")}`),
        onError: (e: unknown) => toast.error((e as Error).message ?? "Could not update stage"),
      },
    );
  };

  return (
    <div className="flex flex-col gap-6 p-6">
      <PageHeader
        title="Orders"
        action={
          <div className="relative">
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className="checkout-input appearance-none pr-8 text-xs w-44"
            >
              {STATUS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <ChevronDown
              size={12}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
            />
          </div>
        }
      />

      {isLoading ? (
        <div className="flex items-center gap-3 py-12 text-muted-foreground">
          <Spinner className="size-5" />
          <span className="text-sm" style={FONT_SANS}>
            Loading orders…
          </span>
        </div>
      ) : isError ? (
        <div className="flex items-center gap-3 py-12 text-destructive">
          <AlertTriangle className="size-5" />
          <span className="text-sm" style={FONT_SANS}>
            Could not load orders — is the backend running?
          </span>
        </div>
      ) : orders.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
          <ShoppingBag className="size-10 text-muted-foreground" />
          <p className="text-2xl font-light text-muted-foreground" style={FONT_SERIF}>
            No orders found
          </p>
          <p className="text-sm text-muted-foreground" style={FONT_SANS}>
            Try a different status filter.
          </p>
        </div>
      ) : (
        <>
          <div className="bg-card border border-border">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="text-[9px] tracking-[0.2em] uppercase" style={FONT_SANS}>
                    Order
                  </TableHead>
                  <TableHead className="text-[9px] tracking-[0.2em] uppercase" style={FONT_SANS}>
                    Customer
                  </TableHead>
                  <TableHead className="text-[9px] tracking-[0.2em] uppercase" style={FONT_SANS}>
                    Date
                  </TableHead>
                  <TableHead className="text-[9px] tracking-[0.2em] uppercase" style={FONT_SANS}>
                    Status
                  </TableHead>
                  <TableHead className="text-[9px] tracking-[0.2em] uppercase" style={FONT_SANS}>
                    Total
                  </TableHead>
                  <TableHead className="text-[9px] tracking-[0.2em] uppercase" style={FONT_SANS}>
                    Stage
                  </TableHead>
                  <TableHead
                    className="text-[9px] tracking-[0.2em] uppercase"
                    style={FONT_SANS}
                  ></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.map((order: ApiOrder) => {
                  const sc = STATUS_COLORS[order.status] ?? "";
                  return (
                    <TableRow key={order._id}>
                      <TableCell className="py-4">
                        <p className="text-sm font-semibold text-foreground" style={FONT_SANS}>
                          {order.orderNumber}
                        </p>
                        <p className="text-[10px] text-muted-foreground mt-0.5" style={FONT_SANS}>
                          {order.items.length} item{order.items.length !== 1 ? "s" : ""}
                        </p>
                      </TableCell>
                      <TableCell>
                        <span className="text-xs text-foreground" style={FONT_SANS}>
                          {order.customerName ?? order.customerEmail}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className="text-xs text-muted-foreground" style={FONT_SANS}>
                          {fmtDate(order.createdAt)}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span
                          className={`text-[9px] tracking-[0.15em] uppercase px-2 py-0.5 border font-semibold ${sc}`}
                          style={FONT_SANS}
                        >
                          {order.status.replace(/_/g, " ")}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className="text-sm font-semibold text-primary" style={FONT_SANS}>
                          {formatPrice(order.total)}
                        </span>
                      </TableCell>
                      <TableCell>
                        {order.status === "paid" && (
                          <div className="relative">
                            <select
                              defaultValue={order.productionStage ?? ""}
                              onChange={(e) => handleStageUpdate(order._id, e.target.value)}
                              className="checkout-input text-xs py-1.5 appearance-none pr-7 w-36"
                            >
                              <option value="" disabled>
                                Set stage…
                              </option>
                              {STAGE_OPTIONS.map((s) => (
                                <option key={s} value={s}>
                                  {s.replace(/_/g, " ")}
                                </option>
                              ))}
                            </select>
                            <ChevronDown
                              size={11}
                              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
                            />
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2 flex-wrap">
                          {order.status === "paid" && (
                            <button
                              onClick={() => handleFulfil(order._id)}
                              disabled={fulfil.isPending}
                              className="flex items-center gap-1 bg-primary text-primary-foreground px-2.5 py-1.5 text-[9px] tracking-[0.1em] uppercase font-semibold hover:bg-primary/90 cursor-pointer disabled:opacity-60"
                              style={FONT_SANS}
                            >
                              <Check size={10} /> Fulfil
                            </button>
                          )}
                          {["paid", "pending_payment"].includes(order.status) && (
                            <button
                              onClick={() => handleCancel(order._id)}
                              disabled={cancel.isPending}
                              className="flex items-center gap-1 border border-destructive/40 text-destructive px-2.5 py-1.5 text-[9px] tracking-[0.1em] uppercase hover:bg-destructive/10 cursor-pointer disabled:opacity-60"
                              style={FONT_SANS}
                            >
                              <X size={10} /> Cancel
                            </button>
                          )}
                          <Link
                            to={`/orders/${order._id}`}
                            className="text-[9px] tracking-[0.1em] uppercase text-muted-foreground hover:text-primary transition-colors underline underline-offset-2"
                            style={FONT_SANS}
                          >
                            View →
                          </Link>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          {/* Pagination */}
          {data && data.pages > 1 && (
            <div className="flex gap-2 justify-center">
              {Array.from({ length: data.pages }, (_, i) => i + 1).map((p) => (
                <button
                  key={p}
                  onClick={() => setPage(p)}
                  className={`w-9 h-9 text-xs border transition-all cursor-pointer ${p === page ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary"}`}
                  style={FONT_SANS}
                >
                  {p}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
