/**
 * Admin — Settlements (Reconciliation)
 * List payment settlements and resolve disputes.
 * Visible to: super_admin, finance
 */
import { useState } from "react";
import { CheckCircle, ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { useAdminSettlements } from "@labi/shared/hooks/use-api-v2.ts";
import { settlements as settlementsApi } from "@labi/shared/lib/api-v2.ts";
import { useQueryClient } from "@tanstack/react-query";
import { Spinner } from "@labi/shared/components/ui/spinner.tsx";
import { PageHeader } from "../_components/PageHeader.tsx";
import { useRbac } from "@labi/shared/hooks/use-rbac.ts";
import { formatPrice } from "@labi/shared/lib/products.ts";

const FONT_SANS = { fontFamily: "'Montserrat', sans-serif" } as const;
const FONT_SERIF = { fontFamily: "'Cormorant Garamond', serif" } as const;

type SettlementDoc = {
  _id?: string;
  gateway?: string;
  reference?: string;
  status?: string;
  amount?: number;
  currency?: string;
  createdAt?: string;
  resolvedAt?: string | null;
};

const STATUS_COLORS: Record<string, string> = {
  pending: "text-yellow-400 bg-yellow-400/10",
  resolved: "text-emerald-400 bg-emerald-400/10",
  disputed: "text-destructive bg-destructive/10",
};

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });
}

export default function AdminSettlementsPage() {
  const { canManageFinance } = useRbac();
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("");
  const [gatewayFilter, setGatewayFilter] = useState("");

  const { data: settlements, isLoading, isError } = useAdminSettlements({
    status: statusFilter || undefined,
    gateway: gatewayFilter || undefined,
  });

  const handleResolve = async (id: string) => {
    const notes = window.prompt("Resolution notes (optional):");
    if (notes === null) return;
    try {
      await settlementsApi.resolve(id, notes);
      toast.success("Settlement resolved");
      void qc.invalidateQueries({ queryKey: ["v2-admin-settlements"] });
    } catch (err: unknown) {
      toast.error((err as Error).message ?? "Failed");
    }
  };

  const list = (settlements ?? []) as SettlementDoc[];

  return (
    <div className="flex flex-col gap-6 p-6">
      <PageHeader
        title="Settlements"
        description="Payment gateway reconciliation"
        action={
          <div className="flex items-center gap-3">
            <div className="relative">
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="checkout-input appearance-none pr-8 text-xs w-36" style={FONT_SANS}>
                <option value="">All Status</option>
                <option value="pending">Pending</option>
                <option value="resolved">Resolved</option>
                <option value="disputed">Disputed</option>
              </select>
              <ChevronDown size={12} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
            </div>
            <div className="relative">
              <select value={gatewayFilter} onChange={(e) => setGatewayFilter(e.target.value)} className="checkout-input appearance-none pr-8 text-xs w-40" style={FONT_SANS}>
                <option value="">All Gateways</option>
                <option value="paystack">Paystack</option>
                <option value="flutterwave">Flutterwave</option>
                <option value="stripe">Stripe</option>
              </select>
              <ChevronDown size={12} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
            </div>
          </div>
        }
      />

      {isLoading ? (
        <div className="flex items-center gap-3 py-12 text-muted-foreground"><Spinner className="size-5" /><span className="text-sm" style={FONT_SANS}>Loading…</span></div>
      ) : isError ? (
        <p className="text-muted-foreground text-sm py-12" style={FONT_SANS}>Could not load settlements.</p>
      ) : list.length === 0 ? (
        <p className="text-muted-foreground text-sm py-12" style={FONT_SANS}>No settlements found.</p>
      ) : (
        <div className="bg-card border border-border">
          <div className="hidden md:grid grid-cols-[2fr_1fr_1fr_1fr_1fr_auto] gap-4 px-5 py-3 border-b border-border">
            {["Reference", "Gateway", "Amount", "Status", "Date", ""].map((h) => (
              <span key={h} className="text-[9px] tracking-[0.2em] uppercase text-muted-foreground" style={FONT_SANS}>{h}</span>
            ))}
          </div>
          <div className="divide-y divide-border">
            {list.map((s) => {
              const id = s._id ?? "";
              return (
                <div key={id} className="grid grid-cols-1 md:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto] gap-4 px-5 py-4 items-center">
                  <p className="text-xs font-mono text-muted-foreground truncate">{s.reference ?? "—"}</p>
                  <span className="text-xs text-foreground capitalize" style={FONT_SANS}>{s.gateway ?? "—"}</span>
                  <span className="text-sm font-semibold text-primary" style={FONT_SANS}>{formatPrice(s.amount ?? 0)}</span>
                  <span className={`text-[9px] tracking-[0.1em] uppercase px-2 py-0.5 w-fit font-semibold ${STATUS_COLORS[s.status ?? "pending"] ?? ""}`} style={FONT_SANS}>{s.status}</span>
                  <span className="text-xs text-muted-foreground" style={FONT_SANS}>{s.createdAt ? fmtDate(s.createdAt) : "—"}</span>
                  {canManageFinance && s.status === "pending" && (
                    <button onClick={() => handleResolve(id)} className="flex items-center gap-1.5 text-[10px] tracking-[0.1em] uppercase text-emerald-400 hover:underline cursor-pointer" style={FONT_SANS}>
                      <CheckCircle size={11} /> Resolve
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
