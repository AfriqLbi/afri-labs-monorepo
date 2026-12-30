/**
 * Admin — Returns
 * List returns and manage their lifecycle (approve → receive → inspect → resolve).
 */
import { useState } from "react";
import { ChevronDown, X, Check, Package, RotateCcw, RotateCw, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import {
  useAdminReturns,
  useAdminApproveReturn,
  useAdminReceiveReturn,
  useAdminInspectReturn,
  useAdminResolveReturn,
} from "@labi/shared/hooks/use-api.ts";
import type { ApiReturn } from "@labi/shared/lib/api.ts";
import { Spinner } from "@labi/shared/components/ui/spinner.tsx";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@labi/shared/components/ui/table.tsx";
import { PageHeader } from "../_components/PageHeader.tsx";

const FONT_SANS = { fontFamily: "'Montserrat', sans-serif" } as const;
const FONT_SERIF = { fontFamily: "'Cormorant Garamond', serif" } as const;

const STATUS_COLORS: Record<string, string> = {
  pending: "text-yellow-400 bg-yellow-400/10 border-yellow-400/20",
  approved: "text-blue-400 bg-blue-400/10 border-blue-400/20",
  received: "text-primary bg-primary/10 border-primary/20",
  inspected: "text-orange-400 bg-orange-400/10 border-orange-400/20",
  resolved: "text-emerald-400 bg-emerald-400/10 border-emerald-400/20",
  rejected: "text-destructive bg-destructive/10 border-destructive/20",
};

const STATUS_OPTIONS = [
  { value: "", label: "All Statuses" },
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "received", label: "Received" },
  { value: "inspected", label: "Inspected" },
  { value: "resolved", label: "Resolved" },
  { value: "rejected", label: "Rejected" },
];

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function AdminReturnsPage() {
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState<ApiReturn | null>(null);
  const [inspectConditions, setInspectConditions] = useState<Record<string, string>>({});
  const [resolution, setResolution] = useState<"restock" | "refund" | "exchange">("refund");

  const {
    data: returns,
    isLoading,
    isError,
  } = useAdminReturns({
    status: status || undefined,
  });

  const approve = useAdminApproveReturn();
  const receive = useAdminReceiveReturn();
  const inspect = useAdminInspectReturn();
  const resolve = useAdminResolveReturn();

  const handleApprove = (id: string) => {
    approve.mutate(id, {
      onSuccess: () => {
        toast.success("Return approved");
        setSelected(null);
      },
      onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Error"),
    });
  };

  const handleReceive = (id: string) => {
    receive.mutate(id, {
      onSuccess: () => {
        toast.success("Items received");
        setSelected(null);
      },
      onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Error"),
    });
  };

  const handleInspect = (id: string, items: ApiReturn["items"]) => {
    const dto = {
      items: items.map((item) => ({
        productId: item.productId,
        condition: inspectConditions[item.productId] ?? "good",
      })),
    };
    inspect.mutate(
      { id, dto },
      {
        onSuccess: () => {
          toast.success("Inspection recorded");
          setSelected(null);
        },
        onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Error"),
      },
    );
  };

  const handleResolve = (id: string) => {
    resolve.mutate(
      { id, dto: { resolution } },
      {
        onSuccess: () => {
          toast.success("Return resolved");
          setSelected(null);
        },
        onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Error"),
      },
    );
  };

  const isMutating =
    approve.isPending || receive.isPending || inspect.isPending || resolve.isPending;

  return (
    <div className="flex flex-col gap-6 p-6">
      {/* Header */}
      <PageHeader
        title="Returns"
        action={
          <div className="relative">
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="checkout-input text-xs appearance-none pr-8 w-44"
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

      {/* List */}
      {isLoading ? (
        <div className="flex items-center gap-3 py-12 text-muted-foreground">
          <Spinner className="size-5" />
          <span className="text-sm" style={FONT_SANS}>
            Loading returns…
          </span>
        </div>
      ) : isError ? (
        <div className="flex items-center gap-3 py-12 text-destructive">
          <AlertTriangle className="size-5" />
          <span className="text-sm" style={FONT_SANS}>
            Could not load returns.
          </span>
        </div>
      ) : !returns?.length ? (
        <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
          <RotateCw className="size-10 text-muted-foreground" />
          <p className="text-2xl font-light text-muted-foreground" style={FONT_SERIF}>
            No returns found
          </p>
          <p className="text-sm text-muted-foreground" style={FONT_SANS}>
            Try a different status filter.
          </p>
        </div>
      ) : (
        <div className="bg-card border border-border">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="text-[9px] tracking-[0.2em] uppercase" style={FONT_SANS}>
                  Return ID
                </TableHead>
                <TableHead className="text-[9px] tracking-[0.2em] uppercase" style={FONT_SANS}>
                  Order
                </TableHead>
                <TableHead className="text-[9px] tracking-[0.2em] uppercase" style={FONT_SANS}>
                  Items
                </TableHead>
                <TableHead className="text-[9px] tracking-[0.2em] uppercase" style={FONT_SANS}>
                  Date
                </TableHead>
                <TableHead className="text-[9px] tracking-[0.2em] uppercase" style={FONT_SANS}>
                  Status
                </TableHead>
                <TableHead
                  className="text-[9px] tracking-[0.2em] uppercase"
                  style={FONT_SANS}
                ></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {returns.map((r) => (
                <TableRow key={r._id}>
                  <TableCell className="py-4">
                    <p className="text-sm font-semibold text-foreground" style={FONT_SANS}>
                      {r._id.slice(-8).toUpperCase()}
                    </p>
                  </TableCell>
                  <TableCell>
                    <span className="text-xs text-muted-foreground" style={FONT_SANS}>
                      {r.orderId.slice(-8).toUpperCase()}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span className="text-xs text-muted-foreground" style={FONT_SANS}>
                      {r.items.length} item{r.items.length !== 1 ? "s" : ""}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span className="text-xs text-muted-foreground" style={FONT_SANS}>
                      {fmtDate(r.createdAt)}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span
                      className={`text-[9px] tracking-[0.15em] uppercase px-2 py-0.5 border font-semibold ${STATUS_COLORS[r.status] ?? ""}`}
                      style={FONT_SANS}
                    >
                      {r.status}
                    </span>
                  </TableCell>
                  <TableCell>
                    <button
                      onClick={() => setSelected(r)}
                      className="text-xs tracking-[0.1em] uppercase text-muted-foreground hover:text-primary transition-colors cursor-pointer underline underline-offset-2"
                      style={FONT_SANS}
                    >
                      View →
                    </button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Detail dialog */}
      {selected && (
        <>
          <div className="fixed inset-0 bg-black/60 z-40" onClick={() => setSelected(null)} />
          <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-lg bg-background border border-border z-50 overflow-y-auto max-h-[90vh] p-6 space-y-5">
            <div className="flex items-start justify-between">
              <div>
                <p
                  className="text-[9px] tracking-[0.3em] uppercase text-primary mb-1"
                  style={FONT_SANS}
                >
                  Return Detail
                </p>
                <h2 className="text-xl font-light text-foreground" style={FONT_SERIF}>
                  {selected._id.slice(-8).toUpperCase()}
                </h2>
              </div>
              <button
                onClick={() => setSelected(null)}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Items */}
            <div className="border border-border divide-y divide-border">
              <p
                className="px-4 py-2 text-[9px] tracking-[0.2em] uppercase text-muted-foreground"
                style={FONT_SANS}
              >
                Items
              </p>
              {selected.items.map((item, i) => (
                <div key={i} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-foreground" style={FONT_SANS}>
                      {item.title ?? item.productId.slice(-8)}
                    </p>
                    <p className="text-[10px] text-muted-foreground" style={FONT_SANS}>
                      Qty: {item.qty} · {item.reason ?? "No reason given"}
                    </p>
                  </div>
                  {/* Inspect condition input */}
                  {selected.status === "received" && (
                    <div className="relative w-32 shrink-0">
                      <select
                        value={inspectConditions[item.productId] ?? "good"}
                        onChange={(e) =>
                          setInspectConditions((p) => ({
                            ...p,
                            [item.productId]: e.target.value,
                          }))
                        }
                        className="checkout-input text-xs appearance-none pr-6 w-full"
                      >
                        <option value="good">Good</option>
                        <option value="damaged">Damaged</option>
                        <option value="unusable">Unusable</option>
                      </select>
                      <ChevronDown
                        size={10}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Resolution selector (inspected state) */}
            {selected.status === "inspected" && (
              <div>
                <p
                  className="text-[9px] tracking-[0.2em] uppercase text-muted-foreground mb-2"
                  style={FONT_SANS}
                >
                  Resolution
                </p>
                <div className="relative">
                  <select
                    value={resolution}
                    onChange={(e) => setResolution(e.target.value as typeof resolution)}
                    className="checkout-input text-xs appearance-none pr-8 w-full"
                  >
                    <option value="restock">Restock</option>
                    <option value="refund">Refund</option>
                    <option value="exchange">Exchange</option>
                  </select>
                  <ChevronDown
                    size={12}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
                  />
                </div>
              </div>
            )}

            {/* Action buttons */}
            <div className="flex gap-3 flex-wrap pt-2">
              {selected.status === "pending" && (
                <button
                  onClick={() => handleApprove(selected._id)}
                  disabled={isMutating}
                  className="flex items-center gap-1.5 bg-primary text-primary-foreground px-4 py-2.5 text-xs tracking-[0.1em] uppercase font-semibold hover:bg-primary/90 cursor-pointer disabled:opacity-60"
                  style={FONT_SANS}
                >
                  <Check size={12} /> Approve
                </button>
              )}
              {selected.status === "approved" && (
                <button
                  onClick={() => handleReceive(selected._id)}
                  disabled={isMutating}
                  className="flex items-center gap-1.5 bg-primary text-primary-foreground px-4 py-2.5 text-xs tracking-[0.1em] uppercase font-semibold hover:bg-primary/90 cursor-pointer disabled:opacity-60"
                  style={FONT_SANS}
                >
                  <Package size={12} /> Mark Received
                </button>
              )}
              {selected.status === "received" && (
                <button
                  onClick={() => handleInspect(selected._id, selected.items)}
                  disabled={isMutating}
                  className="flex items-center gap-1.5 bg-primary text-primary-foreground px-4 py-2.5 text-xs tracking-[0.1em] uppercase font-semibold hover:bg-primary/90 cursor-pointer disabled:opacity-60"
                  style={FONT_SANS}
                >
                  {isMutating ? <Spinner className="size-3" /> : null}
                  Save Inspection
                </button>
              )}
              {selected.status === "inspected" && (
                <button
                  onClick={() => handleResolve(selected._id)}
                  disabled={isMutating}
                  className="flex items-center gap-1.5 bg-primary text-primary-foreground px-4 py-2.5 text-xs tracking-[0.1em] uppercase font-semibold hover:bg-primary/90 cursor-pointer disabled:opacity-60"
                  style={FONT_SANS}
                >
                  <RotateCcw size={12} /> Resolve
                </button>
              )}
              <button
                onClick={() => setSelected(null)}
                className="px-4 py-2.5 border border-border text-xs tracking-[0.1em] uppercase text-muted-foreground hover:text-foreground cursor-pointer"
                style={FONT_SANS}
              >
                Close
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
