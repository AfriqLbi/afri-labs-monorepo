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
  useAdminCreateTransfer,
  useAdminTransferAction,
  useAdminTransfers,
  useStoreScope,
} from "@labi/shared/hooks/use-api.ts";

/** Transfers screen — inter-store stock movements. */
export default function AdminTransfersPage() {
  const { storeId, countries } = useStoreScope();
  const transfers = useAdminTransfers({ storeId: storeId ?? undefined });
  const create = useAdminCreateTransfer();
  const action = useAdminTransferAction();

  const [toStoreId, setToStoreId] = useState("");
  const [lines, setLines] = useState("");
  const [notes, setNotes] = useState("");

  const [transferId, setTransferId] = useState("");
  const [receiveLines, setReceiveLines] = useState("");

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title="Transfers"
        description="Inter-store transfers with request / approve / ship / receive flow."
      />
      <ScopeBar />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            New transfer
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">To store</Label>
            <select
              className="h-8 text-xs border border-border rounded px-2 bg-background"
              value={toStoreId}
              onChange={(e) => setToStoreId(e.target.value)}
            >
              <option value="">Select…</option>
              {countries
                .flatMap((c) => c.stores)
                .filter((s) => s.id !== storeId)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
            </select>
          </div>
          <div className="space-y-1 lg:col-span-2">
            <Label className="text-[10px] uppercase tracking-[0.15em]">
              Lines (variantId:qty; …)
            </Label>
            <Input
              className="h-8 text-xs"
              placeholder="665f...:4;665e...:2"
              value={lines}
              onChange={(e) => setLines(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Notes</Label>
            <Input className="h-8 text-xs" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <div className="lg:col-span-4">
            <ActionButton
              label={create.isPending ? "Creating…" : "Create transfer"}
              disabled={!storeId || !toStoreId || !lines}
              onClick={() => {
                const parsed = lines
                  .split(";")
                  .map((chunk) => chunk.split(":"))
                  .filter((parts) => parts.length === 2)
                  .map(([variantId, qty]) => ({
                    variantId: variantId.trim(),
                    qtyRequested: Number(qty),
                  }));
                if (parsed.length === 0) {
                  toast.error("Add at least one line");
                  return;
                }
                create.mutate({
                  fromStoreId: storeId!,
                  toStoreId,
                  lines: parsed,
                  notes: notes || null,
                });
              }}
            />
          </div>
        </CardContent>
      </Card>

      <DocTable
        loading={transfers.isLoading}
        rows={transfers.data ?? []}
        columns={[
          {
            key: "stores",
            label: "Transfer",
            render: (doc) =>
              `${String(doc.fromStoreId ?? "").slice(-4)} → ${String(doc.toStoreId ?? "").slice(-4)}`,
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
              label="Approve"
              onClick={() => action.mutate({ action: "approve", id: docId(doc) })}
            />
            <ActionButton
              label="Reject"
              onClick={() => action.mutate({ action: "reject", id: docId(doc) })}
            />
            <ActionButton
              label="Ship"
              onClick={() =>
                action.mutate({
                  action: "ship",
                  id: docId(doc),
                  dto: {
                    lines: ((doc.lines as { variantId?: string; qtyRequested?: number }[] | undefined) ?? []).map(
                      (l) => ({
                        variantId: String(l.variantId),
                        qtyShipped: Number(l.qtyRequested ?? 0),
                      }),
                    ),
                  },
                })
              }
            />
            <ActionButton
              label="Receive"
              onClick={() =>
                action.mutate({
                  action: "receive",
                  id: docId(doc),
                  dto: {
                    lines: ((doc.lines as { variantId?: string; qtyRequested?: number }[] | undefined) ?? []).map(
                      (l) => ({
                        variantId: String(l.variantId),
                        qtyReceived: Number(l.qtyRequested ?? 0),
                      }),
                    ),
                  },
                })
              }
            />
          </div>
        )}
        empty="No transfers in this scope."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            Receive with corrections
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Transfer id</Label>
            <Input className="h-8 text-xs" value={transferId} onChange={(e) => setTransferId(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">
              Lines (variantId:qty; …)
            </Label>
            <Input
              className="h-8 text-xs"
              value={receiveLines}
              onChange={(e) => setReceiveLines(e.target.value)}
            />
          </div>
          <ActionButton
            label={action.isPending ? "Receiving…" : "Receive"}
            disabled={!transferId || !receiveLines}
            onClick={() =>
              action.mutate({
                action: "receive",
                id: transferId,
                dto: {
                  lines: receiveLines
                    .split(";")
                    .map((chunk) => chunk.split(":"))
                    .filter((parts) => parts.length === 2)
                    .map(([variantId, qty]) => ({
                      variantId: variantId.trim(),
                      qtyReceived: Number(qty),
                    })),
                },
              })
            }
          />
        </CardContent>
      </Card>
    </div>
  );
}
