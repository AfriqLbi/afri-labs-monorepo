import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "../_components/PageHeader.tsx";
import { ScopeBar } from "@labi/shared/components/admin/ScopeBar.tsx";
import {
  ActionButton,
  DocTable,
  StatusPill,
  docDate,
  docId,
} from "@labi/shared/components/admin/DocTable.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "@labi/shared/components/ui/card.tsx";
import { Input } from "@labi/shared/components/ui/input.tsx";
import { Label } from "@labi/shared/components/ui/label.tsx";
import {
  useAdminCreateStockCount,
  useAdminStockCountAction,
  useAdminStockCounts,
  useStoreScope,
} from "@labi/shared/hooks/use-api.ts";

const SCOPES = ["full", "cycle"];

/** Stock counts screen — create, start, submit lines, submit, approve. */
export default function AdminStockCountsPage() {
  const { storeId } = useStoreScope();
  const counts = useAdminStockCounts({ storeId: storeId ?? undefined });
  const create = useAdminCreateStockCount();
  const action = useAdminStockCountAction();

  const [scope, setScope] = useState("full");
  const [notes, setNotes] = useState("");

  const [countId, setCountId] = useState("");
  const [lines, setLines] = useState("");

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title="Stock Counts"
        description="Create counts, record counted quantities and approve adjustments."
      />
      <ScopeBar />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            New count
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Scope</Label>
            <select
              className="h-8 text-xs border border-border rounded px-2 bg-background"
              value={scope}
              onChange={(e) => setScope(e.target.value)}
            >
              {SCOPES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1 lg:col-span-2">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Notes</Label>
            <Input className="h-8 text-xs" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <ActionButton
            label={create.isPending ? "Creating…" : "Create count"}
            disabled={!storeId}
            onClick={() =>
              create.mutate({
                storeId: storeId!,
                scope,
                notes: notes || null,
              })
            }
          />
        </CardContent>
      </Card>

      <DocTable
        loading={counts.isLoading}
        rows={counts.data ?? []}
        columns={[
          {
            key: "scope",
            label: "Scope",
            render: (doc) => String(doc.scope ?? "—"),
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
          <div className="flex justify-end gap-1">
            <ActionButton
              label="Start"
              onClick={() => action.mutate({ action: "start", id: docId(doc) })}
            />
            <ActionButton
              label="Submit"
              onClick={() => action.mutate({ action: "submit", id: docId(doc) })}
            />
            <ActionButton
              label="Approve"
              onClick={() => action.mutate({ action: "approve", id: docId(doc) })}
            />
          </div>
        )}
        empty="No stock counts yet."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            Submit counted lines
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Count id</Label>
            <Input className="h-8 text-xs" value={countId} onChange={(e) => setCountId(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">
              Lines (variantId:qty; …)
            </Label>
            <Input
              className="h-8 text-xs"
              value={lines}
              onChange={(e) => setLines(e.target.value)}
            />
          </div>
          <ActionButton
            label={action.isPending ? "Saving…" : "Submit lines"}
            disabled={!countId || !lines}
            onClick={() => {
              const entries = lines
                .split(";")
                .map((chunk) => chunk.split(":"))
                .filter((parts) => parts.length === 2)
                .map(([variantId, qty]) => ({
                  variantId: variantId.trim(),
                  countedQty: Number(qty),
                }));
              if (entries.length === 0) {
                toast.error("Add at least one line");
                return;
              }
              action.mutate({ action: "submit-lines", id: countId, entries });
            }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
