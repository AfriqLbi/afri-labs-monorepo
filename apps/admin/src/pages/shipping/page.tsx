import { useState } from "react";
import { PageHeader } from "../_components/PageHeader.tsx";
import { ScopeBar } from "@labi/shared/components/admin/ScopeBar.tsx";
import {
  ActionButton,
  DocTable,
  StatusPill,
  docId,
  docText,
} from "@labi/shared/components/admin/DocTable.tsx";
import { CreatePanel } from "@labi/shared/components/admin/CreatePanel.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "@labi/shared/components/ui/card.tsx";
import { Input } from "@labi/shared/components/ui/input.tsx";
import { Label } from "@labi/shared/components/ui/label.tsx";
import {
  useAdminAddDeliveryZone,
  useAdminCreateDeliveryMethod,
  useAdminCreateShipment,
  useAdminDeleteDeliveryMethod,
  useAdminUpdateDeliveryMethod,
  useAdminUpdateShipmentStatus,
  useDeliveryMethods,
  useStoreScope,
} from "@labi/shared/hooks/use-api.ts";

/** Delivery screen — methods, zones and shipments (delivery module). */
export default function AdminDeliveryPage() {
  const { countryId, companyId, currency } = useStoreScope();
  const methods = useDeliveryMethods();
  const createMethod = useAdminCreateDeliveryMethod();
  const updateMethod = useAdminUpdateDeliveryMethod();
  const deleteMethod = useAdminDeleteDeliveryMethod();
  const addZone = useAdminAddDeliveryZone();

  const createShipment = useAdminCreateShipment();
  const updateShipmentStatus = useAdminUpdateShipmentStatus();

  const [methodName, setMethodName] = useState("");
  const [methodType, setMethodType] = useState("standard");
  const [carrier, setCarrier] = useState("");
  const [minDays, setMinDays] = useState("2");
  const [maxDays, setMaxDays] = useState("5");

  const [zoneMethodId, setZoneMethodId] = useState("");
  const [zoneName, setZoneName] = useState("");
  const [zoneMatchType, setZoneMatchType] = useState("country");
  const [zoneMatchValues, setZoneMatchValues] = useState("");
  const [zoneFeeType, setZoneFeeType] = useState("flat");
  const [zoneFlatFee, setZoneFlatFee] = useState("");

  const [orderId, setOrderId] = useState("");
  const [shipmentMethodId, setShipmentMethodId] = useState("");
  const [trackingRef, setTrackingRef] = useState("");
  const [shipmentId, setShipmentId] = useState("");
  const [shipmentStatus, setShipmentStatus] = useState("in_transit");
  const [eventNote, setEventNote] = useState("");

  const methodRows = methods.data ?? [];

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title="Delivery"
        description="Delivery methods, zone fee rules and shipment tracking."
      />
      <ScopeBar showStore={false} />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            New delivery method
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Name</Label>
            <Input className="h-8 text-xs" value={methodName} onChange={(e) => setMethodName(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Type</Label>
            <select
              className="h-8 text-xs border border-border rounded px-2 bg-background"
              value={methodType}
              onChange={(e) => setMethodType(e.target.value)}
            >
              {["standard", "express", "pickup", "courier"].map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Carrier</Label>
            <Input className="h-8 text-xs" value={carrier} onChange={(e) => setCarrier(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Min days</Label>
            <Input className="h-8 text-xs" value={minDays} onChange={(e) => setMinDays(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Max days</Label>
            <Input className="h-8 text-xs" value={maxDays} onChange={(e) => setMaxDays(e.target.value)} />
          </div>
          <ActionButton
            label={createMethod.isPending ? "Saving…" : "Create"}
            disabled={!countryId || !companyId || !methodName}
            onClick={() =>
              createMethod.mutate({
                countryId: countryId!,
                companyId: companyId!,
                name: methodName,
                type: methodType,
                carrier: carrier || null,
                estimatedDays: { min: Number(minDays), max: Number(maxDays) },
              })
            }
          />
        </CardContent>
      </Card>

      <DocTable
        loading={methods.isLoading}
        rows={methodRows}
        columns={[
          { key: "name", label: "Method" },
          { key: "type", label: "Type" },
          { key: "carrier", label: "Carrier" },
          {
            key: "estimatedDays",
            label: "Est. days",
            render: (doc) => {
              const d = doc.estimatedDays as { min?: number; max?: number } | undefined;
              return d ? `${d.min ?? "?"}–${d.max ?? "?"}` : "—";
            },
          },
          {
            key: "isActive",
            label: "Active",
            render: (doc) => (
              <StatusPill value={doc.isActive ? "active" : "inactive"} />
            ),
          },
          {
            key: "freeDeliveryThresholdMinorUnits",
            label: "Free over",
            render: (doc) =>
              doc.freeDeliveryThresholdMinorUnits != null
                ? `${(Number(doc.freeDeliveryThresholdMinorUnits) / 100).toLocaleString()} ${currency}`
                : "—",
          },
        ]}
        actions={(doc) => (
          <div className="flex justify-end gap-1">
            <ActionButton
              label={doc.isActive === false ? "Activate" : "Deactivate"}
              onClick={() =>
                updateMethod.mutate({
                  id: docId(doc),
                  dto: { isActive: doc.isActive === false },
                })
              }
            />
            <ActionButton label="Delete" onClick={() => deleteMethod.mutate(docId(doc))} />
          </div>
        )}
        empty="No delivery methods configured."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            Add fee zone
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Method id</Label>
            <Input className="h-8 text-xs" value={zoneMethodId} onChange={(e) => setZoneMethodId(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Zone name</Label>
            <Input className="h-8 text-xs" value={zoneName} onChange={(e) => setZoneName(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Match type</Label>
            <select
              className="h-8 text-xs border border-border rounded px-2 bg-background"
              value={zoneMatchType}
              onChange={(e) => setZoneMatchType(e.target.value)}
            >
              {["country", "region", "postal_code"].map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Match values</Label>
            <Input
              className="h-8 text-xs"
              placeholder="NG, GH"
              value={zoneMatchValues}
              onChange={(e) => setZoneMatchValues(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Flat fee (minor)</Label>
            <Input className="h-8 text-xs" value={zoneFlatFee} onChange={(e) => setZoneFlatFee(e.target.value)} />
          </div>
          <ActionButton
            label={addZone.isPending ? "Saving…" : "Add zone"}
            disabled={!zoneMethodId || !zoneName || !zoneFlatFee}
            onClick={() => {
              const feeTypeFinal = zoneFeeType;
              void feeTypeFinal;
              addZone.mutate({
                deliveryMethodId: zoneMethodId,
                countryId: countryId!,
                name: zoneName,
                matchType: zoneMatchType,
                matchValues: zoneMatchValues
                  .split(",")
                  .map((v) => v.trim())
                  .filter(Boolean),
                feeRule: { type: "flat", flatFee: Number(zoneFlatFee) },
              });
            }}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            Shipments
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end">
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">Order id</Label>
              <Input className="h-8 text-xs" value={orderId} onChange={(e) => setOrderId(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">Method</Label>
              <select
                className="h-8 text-xs border border-border rounded px-2 bg-background"
                value={shipmentMethodId}
                onChange={(e) => setShipmentMethodId(e.target.value)}
              >
                <option value="">Select…</option>
                {methodRows.map((m) => (
                  <option key={docId(m)} value={docId(m)}>
                    {docText(m, "name")}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">Tracking ref</Label>
              <Input className="h-8 text-xs" value={trackingRef} onChange={(e) => setTrackingRef(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">Carrier</Label>
              <Input className="h-8 text-xs" value={carrier} onChange={(e) => setCarrier(e.target.value)} />
            </div>
            <ActionButton
              label={createShipment.isPending ? "Creating…" : "Create shipment"}
              disabled={!orderId || !shipmentMethodId}
              onClick={() =>
                createShipment.mutate({
                  orderId,
                  deliveryMethodId: shipmentMethodId,
                  carrier: carrier || null,
                  trackingReference: trackingRef || null,
                })
              }
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">Shipment id</Label>
              <Input className="h-8 text-xs" value={shipmentId} onChange={(e) => setShipmentId(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">Status</Label>
              <select
                className="h-8 text-xs border border-border rounded px-2 bg-background"
                value={shipmentStatus}
                onChange={(e) => setShipmentStatus(e.target.value)}
              >
                {["pending", "in_transit", "delivered", "failed"].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">Event note</Label>
              <Input className="h-8 text-xs" value={eventNote} onChange={(e) => setEventNote(e.target.value)} />
            </div>
            <ActionButton
              label={updateShipmentStatus.isPending ? "Updating…" : "Update status"}
              disabled={!shipmentId}
              onClick={() =>
                updateShipmentStatus.mutate({
                  id: shipmentId,
                  dto: {
                    status: shipmentStatus,
                    eventDescription: eventNote || undefined,
                  },
                })
              }
            />
          </div>
        </CardContent>
      </Card>

      <CreatePanel
        title="Note"
        fields={[]}
        onSubmit={async () => undefined}
        extra={
          <p className="text-[10px] text-muted-foreground">
            Zone fee rules support flat, per-kg and percent-of-value types; this
            screen creates flat rules and the API accepts the full rule object.
          </p>
        }
      />
    </div>
  );
}
