import { useState } from "react";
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
  useAdminAlterationAction,
  useAdminAlterations,
  useAdminCreateAlteration,
  useAdminUsers,
  useStoreScope,
} from "@labi/shared/hooks/use-api.ts";

const STATUSES = [
  "requested",
  "accepted",
  "in_progress",
  "done",
  "rejected",
  "cancelled",
];

/** Alterations screen — post-delivery alteration requests. */
export default function AdminAlterationsPage() {
  const { storeId, countryId } = useStoreScope();
  const alterations = useAdminAlterations({ storeId: storeId ?? undefined });
  const create = useAdminCreateAlteration();
  const action = useAdminAlterationAction();
  const users = useAdminUsers({ limit: 100 });

  const [orderId, setOrderId] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [lineRef, setLineRef] = useState("");
  const [description, setDescription] = useState("");
  const [warrantyDays, setWarrantyDays] = useState("14");

  const [alterationId, setAlterationId] = useState("");
  const [staffId, setStaffId] = useState("");
  const [status, setStatus] = useState("accepted");

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title="Alterations"
        description="Customer alteration requests, assignment and status flow."
      />
      <ScopeBar />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            New alteration request
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Order id</Label>
            <Input className="h-8 text-xs" value={orderId} onChange={(e) => setOrderId(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Customer id</Label>
            <Input className="h-8 text-xs" value={customerId} onChange={(e) => setCustomerId(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Line ref</Label>
            <Input className="h-8 text-xs" value={lineRef} onChange={(e) => setLineRef(e.target.value)} />
          </div>
          <div className="space-y-1 lg:col-span-2">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Description</Label>
            <Input className="h-8 text-xs" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Warranty days</Label>
            <Input className="h-8 text-xs" value={warrantyDays} onChange={(e) => setWarrantyDays(e.target.value)} />
          </div>
          <div className="lg:col-span-6">
            <ActionButton
              label={create.isPending ? "Saving…" : "Create alteration"}
              disabled={!storeId || !countryId || !orderId || !customerId || !description}
              onClick={() =>
                create.mutate({
                  storeId,
                  countryId,
                  orderId,
                  customerId,
                  lineRef: lineRef || "0",
                  description,
                  measurements: null,
                  referenceImageUrls: [],
                  warrantyExpiresAt: new Date(
                    Date.now() + Number(warrantyDays || 14) * 86_400_000,
                  ).toISOString(),
                  status: "requested",
                })
              }
            />
          </div>
        </CardContent>
      </Card>

      <DocTable
        loading={alterations.isLoading}
        rows={alterations.data ?? []}
        columns={[
          {
            key: "orderId",
            label: "Order",
            render: (doc) => String(doc.orderId ?? "").slice(-6),
          },
          {
            key: "description",
            label: "Description",
            render: (doc) => String(doc.description ?? "—").slice(0, 40),
          },
          {
            key: "status",
            label: "Status",
            render: (doc) => <StatusPill value={doc.status} />,
          },
          {
            key: "assignedStaffId",
            label: "Assigned",
            render: (doc) => String(doc.assignedStaffId ?? "—").slice(-6),
          },
          {
            key: "createdAt",
            label: "Created",
            render: (doc) => docDate(doc, "createdAt"),
          },
        ]}
        actions={(doc) => (
          <ActionButton
            label="Advance"
            onClick={() => {
              const idx = STATUSES.indexOf(String(doc.status ?? ""));
              const next = STATUSES[Math.min(idx + 1, STATUSES.length - 1)];
              action.mutate({ action: "status", id: docId(doc), status: next });
            }}
          />
        )}
        empty="No alteration requests yet."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            Assign / set status
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Alteration id</Label>
            <Input className="h-8 text-xs" value={alterationId} onChange={(e) => setAlterationId(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Staff user</Label>
            <select
              className="h-8 text-xs border border-border rounded px-2 bg-background"
              value={staffId}
              onChange={(e) => setStaffId(e.target.value)}
            >
              <option value="">Select…</option>
              {(users.data ?? []).map((u) => (
                <option key={u._id ?? u.email} value={String(u._id ?? "")}>
                  {String(u.email ?? "")}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Status</Label>
            <select
              className="h-8 text-xs border border-border rounded px-2 bg-background"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <ActionButton
            label={action.isPending ? "Applying…" : "Apply"}
            disabled={!alterationId}
            onClick={() => {
              if (staffId) action.mutate({ action: "assign", id: alterationId, staffId });
              action.mutate({ action: "status", id: alterationId, status });
            }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
