/**
 * Admin — Accounting Periods
 * Manage accounting periods: open, close, reopen.
 * Visible to: super_admin, finance
 */
import { FileText, Lock, Unlock, FileDown, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { useAdminAccountingPeriods } from "@labi/shared/hooks/use-api-v2.ts";
import { accounting as accountingApi } from "@labi/shared/lib/api-v2.ts";
import { useQueryClient } from "@tanstack/react-query";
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
  return new Date(iso).toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function AdminAccountingPage() {
  const { canManageFinance, isSuperAdmin } = useRbac();
  const qc = useQueryClient();
  const { data: periods, isLoading, isError } = useAdminAccountingPeriods();

  const handleClose = async (id: string) => {
    if (
      !window.confirm(
        "Close this accounting period? Staff will not be able to post transactions to it.",
      )
    )
      return;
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
      <PageHeader title="Accounting" description="Financial periods and ledger management" />

      <div className="bg-card border border-border p-5 space-y-2">
        <p className="text-xs text-muted-foreground" style={FONT_SANS}>
          Accounting periods are created automatically when stock movements, orders, or expenses are
          posted. Close a period to prevent further modifications. Only{" "}
          <span className="text-primary">super_admin</span> can reopen a closed period.
        </p>
      </div>

      {isLoading ? (
        <div className="flex items-center gap-3 py-12 text-muted-foreground">
          <Spinner className="size-5" />
          <span className="text-sm" style={FONT_SANS}>
            Loading…
          </span>
        </div>
      ) : isError ? (
        <div className="flex items-center gap-3 py-12 text-destructive">
          <AlertTriangle className="size-5" />
          <span className="text-sm" style={FONT_SANS}>
            Could not load periods.
          </span>
        </div>
      ) : list.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
          <FileText className="size-10 text-muted-foreground" />
          <p className="text-2xl font-light text-muted-foreground" style={FONT_SERIF}>
            No accounting periods yet
          </p>
          <p className="text-sm text-muted-foreground" style={FONT_SANS}>
            Periods will appear automatically when transactions are posted.
          </p>
        </div>
      ) : (
        <div className="bg-card border border-border">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="text-[9px] tracking-[0.2em] uppercase" style={FONT_SANS}>
                  Period
                </TableHead>
                <TableHead className="text-[9px] tracking-[0.2em] uppercase" style={FONT_SANS}>
                  Status
                </TableHead>
                <TableHead className="text-[9px] tracking-[0.2em] uppercase" style={FONT_SANS}>
                  Opened
                </TableHead>
                <TableHead className="text-[9px] tracking-[0.2em] uppercase" style={FONT_SANS}>
                  Closed
                </TableHead>
                <TableHead className="text-[9px] tracking-[0.2em] uppercase" style={FONT_SANS}>
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((p) => {
                const id = p._id ?? "";
                return (
                  <TableRow key={id}>
                    <TableCell className="py-4">
                      <p className="text-sm font-light text-foreground" style={FONT_SERIF}>
                        {p.period ?? "—"}
                      </p>
                    </TableCell>
                    <TableCell>
                      <span
                        className={`text-[9px] tracking-[0.1em] uppercase px-2 py-0.5 w-fit font-semibold ${STATUS_COLORS[p.status ?? "open"] ?? ""}`}
                        style={FONT_SANS}
                      >
                        {p.status}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className="text-xs text-muted-foreground" style={FONT_SANS}>
                        {p.openedAt ? fmtDate(p.openedAt) : "—"}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className="text-xs text-muted-foreground" style={FONT_SANS}>
                        {p.closedAt ? fmtDate(p.closedAt) : "—"}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        {canManageFinance && p.status === "open" && (
                          <button
                            onClick={() => handleClose(id)}
                            className="flex items-center gap-1 text-[10px] tracking-[0.1em] uppercase text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                            style={FONT_SANS}
                          >
                            <Lock size={10} /> Close
                          </button>
                        )}
                        {isSuperAdmin && p.status === "closed" && (
                          <button
                            onClick={() => handleReopen(id)}
                            className="flex items-center gap-1 text-[10px] tracking-[0.1em] uppercase text-yellow-400 hover:underline cursor-pointer"
                            style={FONT_SANS}
                          >
                            <Unlock size={10} /> Reopen
                          </button>
                        )}
                        <button
                          onClick={() => handleExport(id)}
                          className="flex items-center gap-1 text-[10px] tracking-[0.1em] uppercase text-muted-foreground hover:text-primary transition-colors cursor-pointer"
                          style={FONT_SANS}
                        >
                          <FileDown size={10} /> Export
                        </button>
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
