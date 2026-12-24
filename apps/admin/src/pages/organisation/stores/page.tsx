import { useState } from "react";
import { PageHeader } from "../../_components/PageHeader.tsx";
import { ActionButton, DocTable, StatusPill, docId, docText } from "@labi/shared/components/admin/DocTable.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "@labi/shared/components/ui/card.tsx";
import { Input } from "@labi/shared/components/ui/input.tsx";
import { Label } from "@labi/shared/components/ui/label.tsx";
import { useAdminUserActions } from "@labi/shared/hooks/use-api.ts";
import { useStoreScope } from "@labi/shared/components/providers/scope.tsx";

/** Stores screen — selector view plus create/update against /stores. */
export default function AdminStoresPage() {
  const { countries, countryId } = useStoreScope();
  const actions = useAdminUserActions();

  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [type, setType] = useState("retail");

  const [editId, setEditId] = useState("");
  const [editName, setEditName] = useState("");

  const rows = (countries.find((c) => c.id === countryId)?.stores ?? []) as unknown as Record<
    string,
    unknown
  >[];

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title="Stores"
        description="Stores for the selected country, from the selector payload."
      />

      <DocTable
        rows={rows}
        columns={[
          { key: "name", label: "Store" },
          { key: "code", label: "Code" },
          {
            key: "type",
            label: "Type",
            render: (doc) => <StatusPill value={docText(doc, "type")} />,
          },
        ]}
        empty="No stores for this country."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            New store
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Country id</Label>
            <Input className="h-8 text-xs" value={countryId ?? ""} readOnly />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Name</Label>
            <Input className="h-8 text-xs" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Code</Label>
            <Input className="h-8 text-xs" value={code} onChange={(e) => setCode(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Type</Label>
            <select
              className="h-8 text-xs border border-border rounded px-2 bg-background"
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              {["retail", "warehouse", "studio"].map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-4">
            <ActionButton
              label={actions.isPending ? "Saving…" : "Create store"}
              disabled={!countryId || !name || !code}
              onClick={() =>
                actions.mutate({
                  action: "create-store",
                  dto: {
                    countryId,
                    name,
                    code,
                    type,
                    status: "active",
                  },
                })
              }
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            Update store
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Store id</Label>
            <Input className="h-8 text-xs" value={editId} onChange={(e) => setEditId(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">New name</Label>
            <Input className="h-8 text-xs" value={editName} onChange={(e) => setEditName(e.target.value)} />
          </div>
          <ActionButton
            label={actions.isPending ? "Updating…" : "Update"}
            disabled={!editId}
            onClick={() =>
              actions.mutate({
                action: "update-store",
                dto: { id: editId, name: editName },
              })
            }
          />
        </CardContent>
      </Card>

      <p className="text-[10px] text-muted-foreground">
        Store ids visible here: {rows.map((r) => docId(r).slice(-6)).join(", ") || "—"}
      </p>
    </div>
  );
}
