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
  useAdminCancelSalesEvent,
  useAdminCreateSalesEvent,
  useAdminSalesEvents,
  useAdminUpdateSalesEvent,
  useStoreScope,
} from "@labi/shared/hooks/use-api.ts";

const RULE_TYPES = ["percent_off", "fixed_off", "free_delivery"];

/** Sales events screen — campaigns and stacking discount rules. */
export default function AdminSalesEventsPage() {
  const { countryId, storeId } = useStoreScope();
  const events = useAdminSalesEvents();
  const create = useAdminCreateSalesEvent();
  const update = useAdminUpdateSalesEvent();
  const cancel = useAdminCancelSalesEvent();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [ruleType, setRuleType] = useState("percent_off");
  const [ruleValue, setRuleValue] = useState("");
  const [stackingCap, setStackingCap] = useState("1");
  const [startAt, setStartAt] = useState("");
  const [endAt, setEndAt] = useState("");
  const [timezone, setTimezone] = useState("Africa/Lagos");

  const [editId, setEditId] = useState("");
  const [editEnd, setEditEnd] = useState("");

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title="Sales Events"
        description="Discount campaigns with stacking caps and store targeting."
      />
      <ScopeBar showStore={false} />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            New sales event
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Name</Label>
            <Input className="h-8 text-xs" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Description</Label>
            <Input className="h-8 text-xs" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Rule type</Label>
            <select
              className="h-8 text-xs border border-border rounded px-2 bg-background"
              value={ruleType}
              onChange={(e) => setRuleType(e.target.value)}
            >
              {RULE_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Rule value</Label>
            <Input
              className="h-8 text-xs"
              placeholder="10 = 10% or minor units"
              value={ruleValue}
              onChange={(e) => setRuleValue(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Stacking cap</Label>
            <Input className="h-8 text-xs" value={stackingCap} onChange={(e) => setStackingCap(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Timezone</Label>
            <Input className="h-8 text-xs" value={timezone} onChange={(e) => setTimezone(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Start</Label>
            <Input type="date" className="h-8 text-xs" value={startAt} onChange={(e) => setStartAt(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">End</Label>
            <Input type="date" className="h-8 text-xs" value={endAt} onChange={(e) => setEndAt(e.target.value)} />
          </div>
          <div className="lg:col-span-6">
            <ActionButton
              label={create.isPending ? "Saving…" : "Create event"}
              disabled={!name || !ruleValue || !startAt || !endAt}
              onClick={() => {
                create.mutate({
                  countryId: countryId ?? null,
                  storeIds: storeId ? [storeId] : undefined,
                  name,
                  description: description || null,
                  discountRules: [
                    {
                      type: ruleType,
                      value: Number(ruleValue),
                      appliesTo: "all",
                      maxRedemptionsPerCustomer: 1,
                    },
                  ],
                  stackingCap: Number(stackingCap) || 1,
                  startAt: new Date(startAt).toISOString(),
                  endAt: new Date(endAt).toISOString(),
                  timezone,
                });
                toast.success("Sales event created");
              }}
            />
          </div>
        </CardContent>
      </Card>

      <DocTable
        loading={events.isLoading}
        rows={events.data ?? []}
        columns={[
          { key: "name", label: "Event" },
          {
            key: "discountRules",
            label: "Rules",
            render: (doc) => {
              const rules = (doc.discountRules as { type?: string }[] | undefined) ?? [];
              return rules.map((r) => r.type).join(", ") || "—";
            },
          },
          {
            key: "stackingCap",
            label: "Cap",
            render: (doc) => String(doc.stackingCap ?? 1),
          },
          {
            key: "startAt",
            label: "Starts",
            render: (doc) => docDate(doc, "startAt"),
          },
          {
            key: "endAt",
            label: "Ends",
            render: (doc) => docDate(doc, "endAt"),
          },
          {
            key: "status",
            label: "Status",
            render: (doc) => <StatusPill value={doc.status} />,
          },
        ]}
        actions={(doc) => (
          <div className="flex justify-end gap-1">
            <ActionButton
              label={doc.isActive === false ? "Activate" : "Deactivate"}
              onClick={() =>
                update.mutate({
                  id: docId(doc),
                  dto: { isActive: doc.isActive === false },
                })
              }
            />
            <ActionButton label="Cancel" onClick={() => cancel.mutate(docId(doc))} />
          </div>
        )}
        empty="No sales events yet."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            Extend event end date
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Event id</Label>
            <Input className="h-8 text-xs" value={editId} onChange={(e) => setEditId(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">New end date</Label>
            <Input type="date" className="h-8 text-xs" value={editEnd} onChange={(e) => setEditEnd(e.target.value)} />
          </div>
          <ActionButton
            label={update.isPending ? "Updating…" : "Update"}
            disabled={!editId || !editEnd}
            onClick={() =>
              update.mutate({
                id: editId,
                dto: { endAt: new Date(editEnd).toISOString() },
              })
            }
          />
        </CardContent>
      </Card>
    </div>
  );
}
