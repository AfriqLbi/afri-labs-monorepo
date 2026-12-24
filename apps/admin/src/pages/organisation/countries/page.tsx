import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "../../_components/PageHeader.tsx";
import { ActionButton, DocTable, StatusPill, docId } from "@labi/shared/components/admin/DocTable.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "@labi/shared/components/ui/card.tsx";
import { Input } from "@labi/shared/components/ui/input.tsx";
import { Label } from "@labi/shared/components/ui/label.tsx";
import { useAdminUserActions } from "@labi/shared/hooks/use-api.ts";
import { useStoreScope } from "@labi/shared/components/providers/scope.tsx";
import { setCompanyId } from "@labi/shared/lib/api.ts";

/** Countries screen — selector data plus create/update and feature flags. */
export default function AdminCountriesPage() {
  const { countries } = useStoreScope();
  const actions = useAdminUserActions();

  const [name, setName] = useState("");
  const [isoCode, setIsoCode] = useState("");
  const [currency, setCurrency] = useState("NGN");
  const [status, setStatus] = useState("active");

  const [editId, setEditId] = useState("");
  const [editStatus, setEditStatus] = useState("paused");

  const rows = countries as unknown as Record<string, unknown>[];

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title="Countries"
        description="Country records, currencies and feature flags from the selector endpoint."
      />

      <DocTable
        rows={rows}
        columns={[
          { key: "name", label: "Country" },
          { key: "isoCode", label: "ISO" },
          { key: "currency", label: "Currency" },
          { key: "timeZone", label: "Timezone" },
          {
            key: "stores",
            label: "Stores",
            render: (doc) => String(((doc.stores as unknown[]) ?? []).length),
          },
          {
            key: "featureFlags",
            label: "Features",
            render: (doc) => {
              const flags = Object.entries(
                (doc.featureFlags as Record<string, boolean>) ?? {},
              ).filter(([, v]) => v);
              return flags.length ? flags.map(([k]) => k).join(", ") : "—";
            },
          },
        ]}
        empty="No countries configured."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            New country
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Name</Label>
            <Input className="h-8 text-xs" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">ISO code</Label>
            <Input className="h-8 text-xs" value={isoCode} onChange={(e) => setIsoCode(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Currency</Label>
            <Input className="h-8 text-xs" value={currency} onChange={(e) => setCurrency(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Status</Label>
            <select
              className="h-8 text-xs border border-border rounded px-2 bg-background"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              {["active", "paused"].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <ActionButton
            label={actions.isPending ? "Saving…" : "Create country"}
            disabled={!name || !isoCode}
            onClick={() => {
              actions.mutate({
                action: "create-country",
                dto: {
                  name,
                  isoCode,
                  currency,
                  status,
                  featureFlags: {},
                },
              });
              toast.success("Country created");
            }}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            Update country
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Country id</Label>
            <Input className="h-8 text-xs" value={editId} onChange={(e) => setEditId(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Status</Label>
            <select
              className="h-8 text-xs border border-border rounded px-2 bg-background"
              value={editStatus}
              onChange={(e) => setEditStatus(e.target.value)}
            >
              {["active", "paused"].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <ActionButton
            label={actions.isPending ? "Updating…" : "Update"}
            disabled={!editId}
            onClick={() =>
              actions.mutate({
                action: "update-country",
                dto: { id: editId, status: editStatus },
              })
            }
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            Active company (X-Company-Id)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-xs">
          <p className="text-muted-foreground">
            Coupons and the country selector are company-scoped. Paste a company
            id to pin it for every request this browser sends.
          </p>
          <div className="flex items-end gap-2">
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">Company id</Label>
              <Input className="h-8 text-xs w-72" onChange={(e) => setEditId(e.target.value)} />
            </div>
            <ActionButton
              label="Pin company"
              onClick={() => {
                setCompanyId(editId);
                toast.success("Company pinned");
              }}
            />
          </div>
          <p>
            Current selection status:{" "}
            <StatusPill value={rows.length > 0 ? "selector loaded" : "loading"} />{" "}
            ids end with {rows.map((r) => docId(r).slice(-4)).join(", ") || "—"}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
