import { useState } from "react";
import { PageHeader } from "../_components/PageHeader.tsx";
import {
  ActionButton,
  DocTable,
  StatusPill,
  docDate,
  docId,
  docMinorUnits,
} from "@labi/shared/components/admin/DocTable.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "@labi/shared/components/ui/card.tsx";
import { Input } from "@labi/shared/components/ui/input.tsx";
import { Label } from "@labi/shared/components/ui/label.tsx";
import {
  useAdminResolveSettlement,
  useAdminSettlements,
  useStoreScope,
} from "@labi/shared/hooks/use-api.ts";

/** Settlements screen — payment gateway reconciliation (settlements module). */
export default function AdminSettlementsPage() {
  const { currency } = useStoreScope();
  const [status, setStatus] = useState("");
  const [gateway, setGateway] = useState("");
  const settlements = useAdminSettlements({
    status: status || undefined,
    gateway: gateway || undefined,
  });
  const resolve = useAdminResolveSettlement();

  const [settlementId, setSettlementId] = useState("");
  const [notes, setNotes] = useState("");

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title="Settlements"
        description="Gateway settlement reconciliation and variance resolution."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            Filters
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Status</Label>
            <Input
              className="h-8 text-xs"
              placeholder="matched / variance"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Gateway</Label>
            <Input
              className="h-8 text-xs"
              placeholder="paystack / flutterwave / stripe"
              value={gateway}
              onChange={(e) => setGateway(e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      <DocTable
        loading={settlements.isLoading}
        rows={settlements.data ?? []}
        columns={[
          { key: "gateway", label: "Gateway" },
          { key: "settlementPeriod", label: "Period" },
          {
            key: "reportedTotal",
            label: "Reported",
            render: (doc) =>
              docMinorUnits(doc, "reportedTotal", String(doc.currency ?? currency)),
          },
          {
            key: "actualTotal",
            label: "Actual",
            render: (doc) =>
              docMinorUnits(doc, "actualTotal", String(doc.currency ?? currency)),
          },
          {
            key: "variance",
            label: "Variance",
            render: (doc) =>
              docMinorUnits(doc, "variance", String(doc.currency ?? currency)),
          },
          {
            key: "transactionCount",
            label: "Txns",
            render: (doc) => String(doc.transactionCount ?? 0),
          },
          {
            key: "status",
            label: "Status",
            render: (doc) => <StatusPill value={doc.status} />,
          },
          {
            key: "createdAt",
            label: "Created",
            render: (doc) => docDate(doc, "createdAt"),
          },
        ]}
        actions={(doc) => (
          <ActionButton label="Resolve" onClick={() => resolve.mutate({ id: docId(doc), notes })} />
        )}
        empty="No settlements matching the filters."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            Resolution notes
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Settlement id</Label>
            <Input className="h-8 text-xs" value={settlementId} onChange={(e) => setSettlementId(e.target.value)} />
          </div>
          <div className="space-y-1 lg:col-span-2">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Notes</Label>
            <Input className="h-8 text-xs" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <ActionButton
            label={resolve.isPending ? "Resolving…" : "Resolve with notes"}
            disabled={!settlementId || !notes}
            onClick={() => resolve.mutate({ id: settlementId, notes })}
          />
        </CardContent>
      </Card>
    </div>
  );
}
