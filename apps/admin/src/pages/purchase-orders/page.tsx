/**
 * Admin — Purchase Orders
 * List, create and receive stock purchase orders.
 * Visible to: super_admin, country_manager, store_manager
 */
import { useState } from "react";
import { Plus, ChevronDown, PackageCheck, X } from "lucide-react";
import { toast } from "sonner";
import {
  useAdminPurchaseOrders,
  useAdminPurchaseOrderAction,
} from "@labi/shared/hooks/use-api-v2.ts";
import { Spinner } from "@labi/shared/components/ui/spinner.tsx";
import { PageHeader } from "../_components/PageHeader.tsx";
import { useRbac } from "@labi/shared/hooks/use-rbac.ts";
import { formatPrice } from "@labi/shared/lib/products.ts";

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
  return new Date(iso).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });
}

export default function AdminPurchaseOrdersPage() {
  const { canManageInventory } = useRbac();
  const [statusFilter, setStatusFilter] = useState("");
  const { data: pos, isLoading, isError } = useAdminPurchaseOrders(
    statusFilter ? { status: statusFilter } : undefined,
  );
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
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="checkout-input appearance-none pr-8 text-xs w-44" style={FONT_SANS}>
                <option value="">All Status</option>
                <option value="draft">Draft</option>
                <option value="submitted">Submitted</option>
                <option value="partially_received">Partial</option>
                <option value="received">Received</option>
                <option value="cancelled">Cancelled</option>
              </select>
              <ChevronDown size={12} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
            </div>
          </div>
        }
      />

      {isLoading ? (
        <div className="flex items-center gap-3 py-12 text-muted-foreground"><Spinner className="size-5" /><span className="text-sm" style={FONT_SANS}>Loading…</span></div>
      ) : isError ? (
        <p className="text-muted-foreground text-sm py-12" style={FONT_SANS}>Could not load purchase orders.</p>
      ) : list.length === 0 ? (
        <p className="text-muted-foreground text-sm py-12" style={FONT_SANS}>No purchase orders found.</p>
      ) : (
        <div className="bg-card border border-border divide-y divide-border">
          {list.map((po) => {
            const id = po._id ?? "";
            return (
              <div key={id} className="px-5 py-4 flex items-start justify-between gap-4 flex-wrap">
                <div>
                  <div className="flex items-center gap-3 mb-1">
                    <p className="text-sm font-light text-foreground" style={FONT_SERIF}>{po.reference ?? id.slice(-8)}</p>
                    <span className={`text-[9px] tracking-[0.1em] uppercase px-2 py-0.5 font-semibold ${STATUS_COLORS[po.status ?? "draft"] ?? ""}`} style={FONT_SANS}>{po.status?.replace(/_/g, " ")}</span>
                  </div>
                  <p className="text-xs text-muted-foreground" style={FONT_SANS}>{po.createdAt ? fmtDate(po.createdAt) : "—"}</p>
                </div>
                <div className="flex items-center gap-4">
                  {po.total != null && <p className="text-sm font-semibold text-primary" style={FONT_SANS}>{formatPrice(po.total)}</p>}
                  {canManageInventory && po.status === "submitted" && (
                    <button
                      onClick={() => action.mutate({ action: "receive", id, lines: [] }, {
                        onSuccess: () => toast.success("PO received"),
                        onError: (e: unknown) => toast.error((e as Error).message ?? "Failed"),
                      })}
                      className="flex items-center gap-1.5 text-[10px] tracking-[0.1em] uppercase text-emerald-400 hover:underline cursor-pointer"
                      style={FONT_SANS}
                    >
                      <PackageCheck size={11} /> Receive
                    </button>
                  )}
                  {canManageInventory && ["draft", "submitted"].includes(po.status ?? "") && (
                    <button onClick={() => handleCancel(id)} className="flex items-center gap-1.5 text-[10px] tracking-[0.1em] uppercase text-muted-foreground hover:text-destructive transition-colors cursor-pointer" style={FONT_SANS}>
                      <X size={11} /> Cancel
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
