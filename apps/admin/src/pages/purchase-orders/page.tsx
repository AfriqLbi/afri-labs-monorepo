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
  useAdminCreatePurchaseOrder,
  useAdminPurchaseOrderAction,
  useAdminPurchaseOrders,
  useAdminSuppliers,
  useStoreScope,
} from "@labi/shared/hooks/use-api.ts";

/** Purchase orders screen — buying stock from suppliers. */
export default function AdminPurchaseOrdersPage() {
  const { storeId, countryId, currency } = useStoreScope();
  const orders = useAdminPurchaseOrders({ storeId: storeId ?? undefined });
  const suppliers = useAdminSuppliers();
  const create = useAdminCreatePurchaseOrder();
  const action = useAdminPurchaseOrderAction();

  const [supplierId, setSupplierId] = useState("");
  const [lines, setLines] = useState("");
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState("");
  const [notes, setNotes] = useState("");

  const [orderId, setOrderId] = useState("");
  const [receiveLines, setReceiveLines] = useState("");

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title="Purchase Orders"
        description="Supplier orders with landed costs and stock receiving."
      />
      <ScopeBar />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            New purchase order
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Supplier</Label>
            <select
              className="h-8 text-xs border border-border rounded px-2 bg-background"
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
            >
              <option value="">Select…</option>
              {(suppliers.data ?? []).map((s) => (
                <option key={docId(s)} value={docId(s)}>
                  {String(s.name ?? docId(s))}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1 lg:col-span-2">
            <Label className="text-[10px] uppercase tracking-[0.15em]">
              Lines (variantId:qty:unitCostMinor; …)
            </Label>
            <Input
              className="h-8 text-xs"
              placeholder="665f...:10:4500000"
              value={lines}
              onChange={(e) => setLines(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">
              Expected delivery
            </Label>
            <Input
              type="date"
              className="h-8 text-xs"
              value={expectedDeliveryDate}
              onChange={(e) => setExpectedDeliveryDate(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Notes</Label>
            <Input className="h-8 text-xs" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <ActionButton
            label={create.isPending ? "Saving…" : "Create PO"}
            disabled={!supplierId || !storeId || !countryId || !lines}
            onClick={() => {
              const parsed = lines
                .split(";")
                .map((chunk) => chunk.split(":"))
                .filter((parts) => parts.length === 3)
                .map(([variantId, qty, unitCost]) => ({
                  variantId: variantId.trim(),
                  orderedQty: Number(qty),
                  unitCost: Number(unitCost),
                }));
              if (parsed.length === 0) {
                toast.error("Add at least one line");
                return;
              }
              create.mutate({
                supplierId,
                storeId: storeId!,
                countryId: countryId!,
                lines: parsed,
                currency,
                expectedDeliveryDate: expectedDeliveryDate
                  ? new Date(expectedDeliveryDate).toISOString()
                  : null,
                notes: notes || null,
              });
            }}
          />
        </CardContent>
      </Card>

      <DocTable
        loading={orders.isLoading}
        rows={orders.data ?? []}
        columns={[
          {
            key: "supplierId",
            label: "Supplier",
            render: (doc) => String(doc.supplierId ?? "").slice(-6),
          },
          {
            key: "status",
            label: "Status",
            render: (doc) => <StatusPill value={doc.status} />,
          },
          {
            key: "expectedDeliveryDate",
            label: "Expected",
            render: (doc) => docDate(doc, "expectedDeliveryDate"),
          },
          {
            key: "currency",
            label: "Currency",
            render: (doc) => String(doc.currency ?? currency),
          },
        ]}
        actions={(doc) => (
          <div className="flex justify-end gap-1">
            <ActionButton
              label="Receive"
              onClick={() =>
                action.mutate({
                  action: "receive",
                  id: docId(doc),
                  lines: ((doc.lines as { variantId?: string; orderedQty?: number }[] | undefined) ?? []).map(
                    (l) => ({
                      variantId: String(l.variantId),
                      qtyReceived: Number(l.orderedQty ?? 0),
                    }),
                  ),
                })
              }
            />
            <ActionButton
              label="Cancel"
              onClick={() => action.mutate({ action: "cancel", id: docId(doc) })}
            />
          </div>
        )}
        empty="No purchase orders yet."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            Receive with quantities
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">PO id</Label>
            <Input className="h-8 text-xs" value={orderId} onChange={(e) => setOrderId(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">
              Lines (variantId:qtyReceived; …)
            </Label>
            <Input
              className="h-8 text-xs"
              value={receiveLines}
              onChange={(e) => setReceiveLines(e.target.value)}
            />
          </div>
          <ActionButton
            label={action.isPending ? "Receiving…" : "Receive stock"}
            disabled={!orderId || !receiveLines}
            onClick={() =>
              action.mutate({
                action: "receive",
                id: orderId,
                lines: receiveLines
                  .split(";")
                  .map((chunk) => chunk.split(":"))
                  .filter((parts) => parts.length === 2)
                  .map(([variantId, qty]) => ({
                    variantId: variantId.trim(),
                    qtyReceived: Number(qty),
                  })),
              })
            }
          />
        </CardContent>
      </Card>
    </div>
  );
}
