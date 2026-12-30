/**
 * Admin — Purchase Orders
 * List, create and receive stock purchase orders.
 */
import { useState } from "react";
import { Plus, ChevronDown, PackageCheck, X, AlertTriangle, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import {
  useAdminPurchaseOrders,
  useAdminPurchaseOrderAction,
} from "@labi/shared/hooks/use-api-v2.ts";
import { Spinner } from "@labi/shared/components/ui/spinner.tsx";
import { PageHeader } from "../_components/PageHeader.tsx";
import { useRbac } from "@labi/shared/hooks/use-rbac.ts";
import { formatPrice } from "@labi/shared/lib/products.ts";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@labi/shared/components/ui/table.tsx";

const FONT_SANS = { fontFamily: "'Montserrat', sans-serif" } as const;
const FONT_SERIF = { fontFamily: "'Cormorant Garamond', serif" } as const;

type PODoc = {
  _id?: string;
  reference?: string;
  status?: string;
  storeId?: string;
  supplierId?: string;
  total?: number;
  currency?: string;
  createdAt?: string;
};

const STATUS_COLORS: Record<string, string> = {
  draft: "text-muted-foreground bg-muted/60",
  submitted: "text-yellow-400 bg-yellow-400/10",
  partially_received: "text-blue-400 bg-blue-400/10",
  received: "text-emerald-400 bg-emerald-400/10",
  cancelled: "text-destructive bg-destructive/10",
};

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function AdminPurchaseOrdersPage() {
  const { canManageInventory } = useRbac();
  const [statusFilter, setStatusFilter] = useState("");
  const {
    data: pos,
    isLoading,
    isError,
  } = useAdminPurchaseOrders(statusFilter ? { status: statusFilter } : undefined);
  const action = useAdminPurchaseOrderAction();

  const handleCancel = (id: string) => {
    if (!window.confirm("Cancel this purchase order?")) return;
    action.mutate(
      { action: "cancel", id },
      {
        onSuccess: () => toast.success("Purchase order cancelled"),
        onError: (e: unknown) => toast.error((e as Error).message ?? "Failed"),
      },
    );
  };

  const list = (pos ?? []) as PODoc[];

  return (
    <div className="flex flex-col gap-6 p-6">
      <PageHeader
        title="Purchase Orders"
        description="Inbound stock procurement"
        action={
          <div className="flex items-center gap-3">
            <div className="relative">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="checkout-input appearance-none pr-8 text-xs w-44"
                style={FONT_SANS}
              >
                <option value="">All Status</option>
                <option value="draft">Draft</option>
                <option value="submitted">Submitted</option>
                <option value="partially_received">Partial</option>
                <option value="received">Received</option>
                <option value="cancelled">Cancelled</option>
              </select>
              <ChevronDown
                size={12}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
              />
            </div>
          </div>
        }
      />

      {isLoading ? (
        <div className="flex items-center gap-3 py-12 text-muted-foreground">
          <Spinner className="size-5" />
          <span className="text-sm" style={FONT_SANS}>
            Loading…
          </span>
        </div>
      ) : isError ? (
        <div className="flex flex-col items-center gap-3 py-16 text-muted-foreground">
          <AlertTriangle size={28} className="text-destructive" />
          <p className="text-sm" style={FONT_SANS}>
            Could not load purchase orders.
          </p>
        </div>
      ) : list.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-16 text-muted-foreground">
          <ShoppingBag size={28} />
          <p className="text-sm" style={FONT_SANS}>
            No purchase orders yet.
          </p>
        </div>
      ) : (
        <div className="bg-card border border-border rounded overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead style={FONT_SANS}>Reference</TableHead>
                <TableHead style={FONT_SANS}>Status</TableHead>
                <TableHead style={FONT_SANS}>Total</TableHead>
                <TableHead style={FONT_SANS}>Date</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((po) => {
                const id = po._id ?? "";
                return (
                  <TableRow key={id}>
                    <TableCell style={FONT_SERIF} className="text-sm">
                      {po.reference ?? id.slice(-8)}
                    </TableCell>
                    <TableCell>
                      <span
                        className={`text-[9px] tracking-[0.1em] uppercase px-2 py-0.5 font-semibold ${STATUS_COLORS[po.status ?? "draft"] ?? ""}`}
                        style={FONT_SANS}
                      >
                        {po.status?.replace(/_/g, " ")}
                      </span>
                    </TableCell>
                    <TableCell className="text-sm font-semibold text-primary" style={FONT_SANS}>
                      {po.total != null ? formatPrice(po.total) : "—"}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground" style={FONT_SANS}>
                      {po.createdAt ? fmtDate(po.createdAt) : "—"}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        {canManageInventory && po.status === "submitted" && (
                          <button
                            onClick={() =>
                              action.mutate(
                                { action: "receive", id, lines: [] },
                                {
                                  onSuccess: () => toast.success("PO received"),
                                  onError: (e: unknown) =>
                                    toast.error((e as Error).message ?? "Failed"),
                                },
                              )
                            }
                            className="flex items-center gap-1 text-[10px] uppercase text-emerald-400 hover:underline cursor-pointer"
                            style={FONT_SANS}
                          >
                            <PackageCheck size={11} /> Receive
                          </button>
                        )}
                        {canManageInventory && ["draft", "submitted"].includes(po.status ?? "") && (
                          <button
                            onClick={() => handleCancel(id)}
                            className="flex items-center gap-1 text-[10px] uppercase text-muted-foreground hover:text-destructive cursor-pointer"
                            style={FONT_SANS}
                          >
                            <X size={11} /> Cancel
                          </button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
