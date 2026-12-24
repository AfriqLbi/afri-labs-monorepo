import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { PageHeader } from "../../_components/PageHeader.tsx";
import {
  ActionButton,
  StatusPill,
  docDate,
  docId,
  docMinorUnits,
  docText,
} from "@labi/shared/components/admin/DocTable.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "@labi/shared/components/ui/card.tsx";
import { Input } from "@labi/shared/components/ui/input.tsx";
import { Label } from "@labi/shared/components/ui/label.tsx";
import {
  useAdminAddShipmentEvent,
  useAdminCreateShipment,
  useAdminUpdateShipmentStatus,
  useOrder,
  useRefundPayment,
  useStoreScope,
} from "@labi/shared/hooks/use-api.ts";
import { deliveryMethodsHook } from "../../_lib/delivery-methods.ts";

type OrderLine = {
  variantId?: string;
  sku?: string;
  name?: string;
  qty?: number;
  unitPrice?: number;
  currency?: string;
  attributes?: Record<string, unknown>;
};

export default function AdminOrderDetailPage() {
  const { id = "" } = useParams();
  const { currency } = useStoreScope();
  const order = useOrder(id);
  const refund = useRefundPayment();
  const createShipment = useAdminCreateShipment();
  const updateShipmentStatus = useAdminUpdateShipmentStatus();
  const addShipmentEvent = useAdminAddShipmentEvent();
  const deliveryMethods = deliveryMethodsHook();

  const [refundAmount, setRefundAmount] = useState("");
  const [shipmentMethod, setShipmentMethod] = useState("");
  const [trackingRef, setTrackingRef] = useState("");
  const [shipmentId, setShipmentId] = useState("");
  const [eventNote, setEventNote] = useState("");
  const [shipmentStatus, setShipmentStatus] = useState("in_transit");

  const doc = (order.data ?? {}) as Record<string, unknown>;
  const lines = (doc["lines"] as OrderLine[] | undefined) ?? [];

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title={`Order ${docText(doc, "orderNumber")}`}
        description={`Placed ${docDate(doc, "createdAt")} · channel ${docText(doc, "channel")}`}
        action={
          <Link
            to="/orders"
            className="text-[10px] uppercase tracking-[0.15em] text-primary hover:underline"
          >
            Back
          </Link>
        }
      />

      {order.isLoading && <p className="text-xs">Loading order…</p>}
      {order.error && (
        <p className="text-xs text-destructive">
          Could not load this order:{" "}
          {order.error instanceof Error ? order.error.message : "unknown error"}
        </p>
      )}

      {order.data && (
        <>
          <div className="grid gap-4 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
                  Status
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <StatusPill value={doc["status"]} />
                <p className="text-xs text-muted-foreground">
                  Total{" "}
                  {docMinorUnits(doc, "total", String(doc["currency"] ?? currency))}
                </p>
                <p className="text-xs text-muted-foreground">
                  Subtotal{" "}
                  {docMinorUnits(doc, "subtotal", String(doc["currency"] ?? currency))}
                </p>
                <p className="text-xs text-muted-foreground">
                  Delivery fee{" "}
                  {docMinorUnits(doc, "deliveryFee", String(doc["currency"] ?? currency))}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
                  Customer
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-xs">
                <p>Customer id: {docText(doc, "customerId")}</p>
                <p>Guest email: {docText(doc, "guestEmail")}</p>
                <p>
                  Delivery method:{" "}
                  {docText(doc, "deliveryMethod")}
                </p>
                <p>Notes: {docText(doc, "notes")}</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
                  Fulfilment
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <p>Fulfilling store: {docText(doc, "fulfillingStoreId")}</p>
                <p>Delivered at: {docDate(doc, "deliveredAt")}</p>
                <div className="space-y-2 pt-2">
                  <Label className="text-[10px] uppercase tracking-[0.15em]">
                    Refund (minor units)
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      className="h-8 text-xs"
                      value={refundAmount}
                      onChange={(e) => setRefundAmount(e.target.value)}
                      placeholder="e.g. 250000"
                    />
                    <ActionButton
                      label={refund.isPending ? "Refunding…" : "Refund"}
                      disabled={!refundAmount || refund.isPending}
                      onClick={() =>
                        refund.mutate({
                          id,
                          amountMinorUnits: Number(refundAmount),
                        })
                      }
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
                Lines
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-1">
              {lines.length === 0 && (
                <p className="text-xs text-muted-foreground">No line data.</p>
              )}
              {lines.map((line, i) => (
                <div
                  key={String(line.variantId ?? i)}
                  className="flex justify-between text-xs border-b border-border pb-1"
                >
                  <span>
                    {line.name ?? line.sku ?? line.variantId} × {line.qty ?? 1}
                  </span>
                  <span className="text-muted-foreground">
                    {((line.unitPrice ?? 0) / 100).toLocaleString()}{" "}
                    {line.currency ?? ""}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
                Shipment
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap items-end gap-3">
                <div className="space-y-1">
                  <Label className="text-[10px] uppercase tracking-[0.15em]">
                    Delivery method
                  </Label>
                  <select
                    className="h-8 text-xs border border-border rounded px-2 bg-background"
                    value={shipmentMethod}
                    onChange={(e) => setShipmentMethod(e.target.value)}
                  >
                    <option value="">Select method…</option>
                    {(deliveryMethods.data ?? []).map((m: Record<string, unknown>) => (
                      <option key={docId(m)} value={docId(m)}>
                        {String(m.name ?? docId(m))}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] uppercase tracking-[0.15em]">
                    Tracking ref
                  </Label>
                  <Input
                    className="h-8 text-xs w-44"
                    value={trackingRef}
                    onChange={(e) => setTrackingRef(e.target.value)}
                  />
                </div>
                <ActionButton
                  label={createShipment.isPending ? "Creating…" : "Create shipment"}
                  disabled={!shipmentMethod || createShipment.isPending}
                  onClick={() =>
                    createShipment.mutate({
                      orderId: id,
                      deliveryMethodId: shipmentMethod,
                      trackingReference: trackingRef || null,
                    })
                  }
                />
              </div>

              <div className="flex flex-wrap items-end gap-3">
                <div className="space-y-1">
                  <Label className="text-[10px] uppercase tracking-[0.15em]">
                    Shipment status
                  </Label>
                  <select
                    className="h-8 text-xs border border-border rounded px-2 bg-background"
                    value={shipmentStatus}
                    onChange={(e) => setShipmentStatus(e.target.value)}
                  >
                    {["pending", "in_transit", "delivered", "failed"].map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] uppercase tracking-[0.15em]">
                    Event description
                  </Label>
                  <Input
                    className="h-8 text-xs w-56"
                    value={eventNote}
                    onChange={(e) => setEventNote(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] uppercase tracking-[0.15em]">
                    Shipment id
                  </Label>
                  <Input
                    className="h-8 text-xs w-56"
                    value={shipmentId}
                    onChange={(e) => setShipmentId(e.target.value)}
                    placeholder="From delivery screen"
                  />
                </div>
                <div className="flex items-end gap-2">
                  <ActionButton
                    label={
                      addShipmentEvent.isPending ? "Appending…" : "Add event"
                    }
                    disabled={!shipmentId || !eventNote}
                    onClick={() =>
                      addShipmentEvent.mutate({
                        id: shipmentId,
                        dto: {
                          status: shipmentStatus,
                          description: eventNote,
                          timestamp: new Date().toISOString(),
                        },
                      })
                    }
                  />
                  <ActionButton
                    label={
                      updateShipmentStatus.isPending ? "Updating…" : "Set status"
                    }
                    disabled={!shipmentId || updateShipmentStatus.isPending}
                    onClick={() =>
                      updateShipmentStatus.mutate({
                        id: shipmentId,
                        dto: { status: shipmentStatus },
                      })
                    }
                  />
                </div>
              </div>
              <p className="text-[10px] text-muted-foreground">
                Events append a tracking entry (POST /shipments/:id/events);
                "Set status" advances the shipment itself.
              </p>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
