import { useState } from "react";
import { PageHeader } from "../_components/PageHeader.tsx";
import { ScopeBar } from "@labi/shared/components/admin/ScopeBar.tsx";
import {
  ActionButton,
  DocTable,
  StatusPill,
  docDate,
  docId,
  docText,
} from "@labi/shared/components/admin/DocTable.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "@labi/shared/components/ui/card.tsx";
import { Input } from "@labi/shared/components/ui/input.tsx";
import { Label } from "@labi/shared/components/ui/label.tsx";
import {
  useAdminReportRuns,
  useAdminRequestReport,
  useStoreScope,
} from "@labi/shared/hooks/use-api.ts";

const REPORT_TYPES = [
  "sales_summary",
  "inventory_valuation",
  "expenses",
  "loyalty_liability",
  "store_credit_liability",
];

/** Analytics screen — backend-v2's reports module (async report runs). */
export default function AdminAnalyticsPage() {
  const { storeId, countryId } = useStoreScope();
  const runs = useAdminReportRuns();
  const request = useAdminRequestReport();

  const [reportType, setReportType] = useState(REPORT_TYPES[0]);
  const [scopeType, setScopeType] = useState<"store" | "country" | "company">(
    "store",
  );
  const [scopeId, setScopeId] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const effectiveScopeId =
    scopeId ||
    (scopeType === "store"
      ? (storeId ?? "")
      : scopeType === "country"
        ? (countryId ?? "")
        : "");

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title="Reports"
        description="Queue backend report runs and watch their status and download links."
      />
      <ScopeBar />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            Request report
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Type</Label>
            <select
              className="h-8 text-xs border border-border rounded px-2 bg-background"
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
            >
              {REPORT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Scope</Label>
            <select
              className="h-8 text-xs border border-border rounded px-2 bg-background"
              value={scopeType}
              onChange={(e) =>
                setScopeType(e.target.value as "store" | "country" | "company")
              }
            >
              {["store", "country", "company"].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">
              Scope id (optional)
            </Label>
            <Input
              className="h-8 text-xs"
              value={scopeId}
              onChange={(e) => setScopeId(e.target.value)}
              placeholder={effectiveScopeId || "scope id"}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">From</Label>
            <Input
              type="date"
              className="h-8 text-xs"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">To</Label>
            <div className="flex gap-2">
              <Input
                type="date"
                className="h-8 text-xs"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
              />
            </div>
          </div>
          <div className="lg:col-span-5">
            <ActionButton
              label={request.isPending ? "Queueing…" : "Request report"}
              disabled={request.isPending || !effectiveScopeId || !dateFrom || !dateTo}
              onClick={() =>
                request.mutate({
                  reportType,
                  scopeType,
                  scopeId: effectiveScopeId,
                  dateFrom: new Date(dateFrom).toISOString(),
                  dateTo: new Date(dateTo).toISOString(),
                })
              }
            />
          </div>
        </CardContent>
      </Card>

      <DocTable
        loading={runs.isLoading}
        rows={runs.data ?? []}
        columns={[
          { key: "reportType", label: "Type" },
          {
            key: "scope",
            label: "Scope",
            render: (doc) =>
              `${docText(doc, "scopeType")} · ${String(doc.scopeId ?? "").slice(-6)}`,
          },
          {
            key: "status",
            label: "Status",
            render: (doc) => <StatusPill value={doc.status} />,
          },
          {
            key: "downloadUrl",
            label: "Download",
            render: (doc) =>
              doc.downloadUrl ? (
                <a
                  className="text-primary hover:underline"
                  href={String(doc.downloadUrl)}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open
                </a>
              ) : (
                "—"
              ),
          },
          {
            key: "createdAt",
            label: "Requested",
            render: (doc) => docDate(doc, "createdAt"),
          },
        ]}
        actions={(doc) => (
          <span className="text-[10px] text-muted-foreground">{docId(doc).slice(-6)}</span>
        )}
        empty="No report runs yet."
      />
    </div>
  );
}
