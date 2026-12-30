/**
 * Admin — Reports
 * Request async CSV report runs; poll until complete; download.
 */
import { ChevronDown, FileBarChart, Download, RefreshCw, AlertTriangle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  useAdminRequestReport,
  useAdminReportRuns,
  useAdminCountries,
  useAdminStores,
} from "@labi/shared/hooks/use-api.ts";
import type { ApiReportRun } from "@labi/shared/lib/api.ts";
import { Spinner } from "@labi/shared/components/ui/spinner.tsx";
import { AdminTableSkeleton } from "@labi/shared/components/ui/skeleton.tsx";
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

const REPORT_TYPES: { value: ApiReportRun["reportType"]; label: string }[] = [
  { value: "sales_summary", label: "Sales Summary" },
  { value: "order_list", label: "Order List" },
  { value: "stock_value", label: "Stock Value" },
  { value: "margin_analysis", label: "Margin Analysis" },
  { value: "delivery_cost_vs_fee", label: "Delivery Cost vs Fee" },
  { value: "transfer_summary", label: "Transfer Summary" },
];

const STATUS_COLORS: Record<string, string> = {
  queued: "text-muted-foreground bg-muted/60",
  running: "text-primary bg-primary/10",
  complete: "text-emerald-400 bg-emerald-400/10",
  failed: "text-destructive bg-destructive/10",
};

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function AdminReportsPage() {
  const [reportType, setReportType] = useState<ApiReportRun["reportType"]>("sales_summary");
  const [scopeType, setScopeType] = useState<"store" | "country" | "company">("country");
  const [countryId, setCountryId] = useState("");
  const [storeId, setStoreId] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const { data: countries } = useAdminCountries();
  const { data: stores } = useAdminStores(countryId || undefined);
  const { data: runs, isLoading: runsLoading, refetch: refetchRuns } = useAdminReportRuns();
  const requestReport = useAdminRequestReport();

  const getScopeId = () => {
    if (scopeType === "store") return storeId;
    if (scopeType === "country") return countryId;
    return ""; // company scope — backend resolves from token
  };

  const handleRequest = (e: React.FormEvent) => {
    e.preventDefault();
    const scopeId = getScopeId();
    if (scopeType !== "company" && !scopeId) {
      toast.error("Select a scope (country or store)");
      return;
    }
    if (!dateFrom || !dateTo) {
      toast.error("Select a date range");
      return;
    }
    requestReport.mutate(
      { reportType, scopeType, scopeId: scopeId || "company", dateFrom, dateTo },
      {
        onSuccess: () => toast.success("Report queued — it will appear below shortly"),
        onError: (e: unknown) =>
          toast.error(e instanceof Error ? e.message : "Failed to request report"),
      },
    );
  };

  return (
    <div className="p-8 space-y-10">
      {/* Header */}
      <div>
        <p className="text-[10px] tracking-[0.3em] uppercase text-primary mb-1" style={FONT_SANS}>
          Admin
        </p>
        <h1 className="text-3xl font-light text-foreground" style={FONT_SERIF}>
          Reports
        </h1>
        <p className="text-xs text-muted-foreground mt-1" style={FONT_SANS}>
          Reports are generated asynchronously. Status updates every 10 s automatically.
        </p>
      </div>

      {/* Request form */}
      <div className="bg-card border border-border p-6">
        <p
          className="text-[10px] tracking-[0.3em] uppercase text-primary mb-5 font-semibold"
          style={FONT_SANS}
        >
          Request New Report
        </p>
        <form onSubmit={handleRequest} className="space-y-5">
          <div className="grid sm:grid-cols-2 gap-4">
            {/* Report type */}
            <div>
              <label
                className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                style={FONT_SANS}
              >
                Report Type
              </label>
              <div className="relative">
                <select
                  value={reportType}
                  onChange={(e) => setReportType(e.target.value as typeof reportType)}
                  className="checkout-input w-full text-sm appearance-none pr-8"
                >
                  {REPORT_TYPES.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={12}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
                />
              </div>
            </div>

            {/* Scope type */}
            <div>
              <label
                className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                style={FONT_SANS}
              >
                Scope
              </label>
              <div className="relative">
                <select
                  value={scopeType}
                  onChange={(e) => setScopeType(e.target.value as typeof scopeType)}
                  className="checkout-input w-full text-sm appearance-none pr-8"
                >
                  <option value="country">Country</option>
                  <option value="store">Store</option>
                  <option value="company">Company (all)</option>
                </select>
                <ChevronDown
                  size={12}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
                />
              </div>
            </div>

            {/* Country selector (always shown unless company scope) */}
            {scopeType !== "company" && (
              <div>
                <label
                  className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                  style={FONT_SANS}
                >
                  Country
                </label>
                <div className="relative">
                  <select
                    value={countryId}
                    onChange={(e) => {
                      setCountryId(e.target.value);
                      setStoreId("");
                    }}
                    className="checkout-input w-full text-sm appearance-none pr-8"
                  >
                    <option value="">Select country…</option>
                    {countries?.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    size={12}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
                  />
                </div>
              </div>
            )}

            {/* Store selector */}
            {scopeType === "store" && (
              <div>
                <label
                  className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                  style={FONT_SANS}
                >
                  Store
                </label>
                <div className="relative">
                  <select
                    value={storeId}
                    onChange={(e) => setStoreId(e.target.value)}
                    disabled={!countryId}
                    className="checkout-input w-full text-sm appearance-none pr-8 disabled:opacity-50"
                  >
                    <option value="">Select store…</option>
                    {stores?.map((s) => (
                      <option key={s._id} value={s._id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    size={12}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
                  />
                </div>
              </div>
            )}

            {/* Date from */}
            <div>
              <label
                className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                style={FONT_SANS}
              >
                Date From
              </label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="checkout-input w-full text-sm"
                required
              />
            </div>

            {/* Date to */}
            <div>
              <label
                className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                style={FONT_SANS}
              >
                Date To
              </label>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="checkout-input w-full text-sm"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={requestReport.isPending}
            className="flex items-center gap-2 bg-primary text-primary-foreground px-6 py-3 text-xs tracking-[0.2em] uppercase font-semibold hover:bg-primary/90 cursor-pointer disabled:opacity-60"
            style={FONT_SANS}
          >
            {requestReport.isPending ? <Spinner className="size-4" /> : <FileBarChart size={13} />}
            Request Report
          </button>
        </form>
      </div>

      {/* Report runs list */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <p
            className="text-[10px] tracking-[0.3em] uppercase text-primary font-semibold"
            style={FONT_SANS}
          >
            Report Runs
          </p>
          <button
            onClick={() => refetchRuns()}
            className="flex items-center gap-1.5 text-[10px] tracking-[0.1em] uppercase text-muted-foreground hover:text-primary cursor-pointer"
            style={FONT_SANS}
          >
            <RefreshCw size={11} /> Refresh
          </button>
        </div>

        {runsLoading ? (
          <div className="flex items-center gap-3 text-muted-foreground">
            <Spinner className="size-5" />
            <span className="text-sm" style={FONT_SANS}>
              Loading…
            </span>
          </div>
        ) : !runs?.length ? (
          <p className="text-muted-foreground text-sm py-6" style={FONT_SANS}>
            No reports yet. Request one above.
          </p>
        ) : (
          <div className="bg-card border border-border rounded overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead style={FONT_SANS}>Report Type</TableHead>
                  <TableHead style={FONT_SANS}>Scope</TableHead>
                  <TableHead style={FONT_SANS}>Period</TableHead>
                  <TableHead style={FONT_SANS}>Status</TableHead>
                  <TableHead style={FONT_SANS}>Requested</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {runs.map((run) => (
                  <TableRow key={run._id}>
                    <TableCell className="text-sm font-semibold" style={FONT_SANS}>
                      {REPORT_TYPES.find((r) => r.value === run.reportType)?.label ??
                        run.reportType}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground" style={FONT_SANS}>
                      {run.scopeType}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground" style={FONT_SANS}>
                      {fmtDate(run.dateFrom)} – {fmtDate(run.dateTo)}
                    </TableCell>
                    <TableCell>
                      <span
                        className={`text-[9px] tracking-[0.15em] uppercase px-2 py-0.5 font-semibold ${STATUS_COLORS[run.status] ?? ""}`}
                        style={FONT_SANS}
                      >
                        {run.status}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground" style={FONT_SANS}>
                      {fmtDate(run.createdAt)}
                    </TableCell>
                    <TableCell>
                      {run.status === "complete" && run.downloadUrl && (
                        <a
                          href={run.downloadUrl}
                          download
                          className="flex items-center gap-1.5 border border-primary/40 text-primary px-3 py-1.5 text-xs uppercase cursor-pointer"
                          style={FONT_SANS}
                        >
                          <Download size={11} /> Download CSV
                        </a>
                      )}
                      {run.status === "failed" && (
                        <span className="text-xs text-destructive" style={FONT_SANS}>
                          {run.errorMessage ?? "Failed"}
                        </span>
                      )}
                      {(run.status === "queued" || run.status === "running") && (
                        <Spinner className="size-4 text-primary" />
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </div>
  );
}
