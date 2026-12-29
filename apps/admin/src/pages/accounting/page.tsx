/**
 * Admin — Accounting Periods
 * Manage accounting periods: open, close, reopen.
 * Visible to: super_admin, finance
 */
import { Plus, Lock, Unlock, FileDown } from "lucide-react";
import { toast } from "sonner";
import { useAdminAccountingPeriods } from "@labi/shared/hooks/use-api-v2.ts";
import { accounting as accountingApi } from "@labi/shared/lib/api-v2.ts";
import { useQueryClient } from "@tanstack/react-query";
import { Spinner } from "@labi/shared/components/ui/spinner.tsx";
import { PageHeader } from "../_components/PageHeader.tsx";
import { useRbac } from "@labi/shared/hooks/use-rbac.ts";

const FONT_SANS = { fontFamily: "'Montserrat', sans-serif" } as const;
const FONT_SERIF = { fontFamily: "'Cormorant Garamond', serif" } as const;

type PeriodDoc = {
  _id?: string;
  period?: string;
  status?: string;
  storeId?: string;
  openedAt?: string;
  closedAt?: string | null;
};

const STATUS_COLORS: Record<string, string> = {
  open: "text-emerald-400 bg-emerald-400/10",
  closed: "text-muted-foreground bg-muted/60",
};

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });
}

export default function AdminAccountingPage() {
  const { canManageFinance, isSuperAdmin } = useRbac();
  const qc = useQueryClient();
  const { data: periods, isLoading, isError } = useAdminAccountingPeriods();

  const handleClose = async (id: string) => {
    if (!window.confirm("Close this accounting period? Staff will not be able to post transactions to it.")) return;
    try {
      await accountingApi.closePeriod(id);
      toast.success("Period closed");
      void qc.invalidateQueries({ queryKey: ["v2-admin-accounting-periods"] });
    } catch (err: unknown) {
      toast.error((err as Error).message ?? "Failed");
    }
  };

  const handleReopen = async (id: string) => {
    if (!window.confirm("Reopen this period? Only do this if corrections are needed.")) return;
    try {
      await accountingApi.reopenPeriod(id);
      toast.success("Period reopened");
      void qc.invalidateQueries({ queryKey: ["v2-admin-accounting-periods"] });
    } catch (err: unknown) {
      toast.error((err as Error).message ?? "Failed");
    }
  };

  const handleExport = async (id: string) => {
    try {
      await accountingApi.exportPeriod(id);
      toast.success("Export downloaded");
    } catch (err: unknown) {
      toast.error((err as Error).message ?? "Export failed");
    }
  };

  const list = (periods ?? []) as PeriodDoc[];

  return (
    <div className="flex flex-col gap-6 p-6">
      <PageHeader
        title="Accounting"
        description="Financial periods and ledger management"
      />

      <div className="bg-card border border-border p-5 space-y-2">
        <p className="text-xs text-muted-foreground" style={FONT_SANS}>
          Accounting periods are created automatically when stock movements, orders, or expenses are posted.
          Close a period to prevent further modifications. Only <span className="text-primary">super_admin</span> can reopen a closed period.
        </p>
      </div>

      {isLoading ? (
        <div className="flex items-center gap-3 py-12 text-muted-foreground"><Spinner className="size-5" /><span className="text-sm" style={FONT_SANS}>Loading…</span></div>
      ) : isError ? (
        <p className="text-muted-foreground text-sm py-12" style={FONT_SANS}>Could not load periods.</p>
      ) : list.length === 0 ? (
        <p className="text-muted-foreground text-sm py-12" style={FONT_SANS}>No accounting periods yet — they will appear automatically when transactions are posted.</p>
      ) : (
        <div className="bg-card border border-border">
          <div className="hidden md:grid grid-cols-[2fr_1fr_1fr_1fr_auto] gap-4 px-5 py-3 border-b border-border">
            {["Period", "Status", "Opened", "Closed", "Actions"].map((h) => (
              <span key={h} className="text-[9px] tracking-[0.2em] uppercase text-muted-foreground" style={FONT_SANS}>{h}</span>
            ))}
          </div>
          <div className="divide-y divide-border">
            {list.map((p) => {
              const id = p._id ?? "";
              return (
                <div key={id} className="grid grid-cols-1 md:grid-cols-[2fr_1fr_1fr_1fr_auto] gap-4 px-5 py-4 items-center">
                  <p className="text-sm font-light text-foreground" style={FONT_SERIF}>{p.period ?? "—"}</p>
                  <span className={`text-[9px] tracking-[0.1em] uppercase px-2 py-0.5 w-fit font-semibold ${STATUS_COLORS[p.status ?? "open"] ?? ""}`} style={FONT_SANS}>{p.status}</span>
                  <span className="text-xs text-muted-foreground" style={FONT_SANS}>{p.openedAt ? fmtDate(p.openedAt) : "—"}</span>
                  <span className="text-xs text-muted-foreground" style={FONT_SANS}>{p.closedAt ? fmtDate(p.closedAt) : "—"}</span>
                  <div className="flex items-center gap-2">
                    {canManageFinance && p.status === "open" && (
                      <button onClick={() => handleClose(id)} className="flex items-center gap-1 text-[10px] tracking-[0.1em] uppercase text-muted-foreground hover:text-foreground transition-colors cursor-pointer" style={FONT_SANS}>
                        <Lock size={10} /> Close
                      </button>
                    )}
                    {isSuperAdmin && p.status === "closed" && (
                      <button onClick={() => handleReopen(id)} className="flex items-center gap-1 text-[10px] tracking-[0.1em] uppercase text-yellow-400 hover:underline cursor-pointer" style={FONT_SANS}>
                        <Unlock size={10} /> Reopen
                      </button>
                    )}
                    <button onClick={() => handleExport(id)} className="flex items-center gap-1 text-[10px] tracking-[0.1em] uppercase text-muted-foreground hover:text-primary transition-colors cursor-pointer" style={FONT_SANS}>
                      <FileDown size={10} /> Export
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
