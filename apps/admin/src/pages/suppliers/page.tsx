import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "../_components/PageHeader.tsx";
import { ScopeBar } from "@labi/shared/components/admin/ScopeBar.tsx";
import {
  ActionButton,
  DocTable,
  StatusPill,
  docId,
  docText,
} from "@labi/shared/components/admin/DocTable.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "@labi/shared/components/ui/card.tsx";
import { Input } from "@labi/shared/components/ui/input.tsx";
import { Label } from "@labi/shared/components/ui/label.tsx";
import {
  useAdminCreateSupplier,
  useAdminDeleteSupplier,
  useAdminSuppliers,
  useAdminUpdateSupplier,
  useStoreScope,
} from "@labi/shared/hooks/use-api.ts";

/** Suppliers screen (suppliers module). */
export default function AdminSuppliersPage() {
  const { companyId, currency } = useStoreScope();
  const suppliers = useAdminSuppliers();
  const create = useAdminCreateSupplier();
  const update = useAdminUpdateSupplier();
  const remove = useAdminDeleteSupplier();

  const [name, setName] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [countryCode, setCountryCode] = useState("NG");
  const [notes, setNotes] = useState("");

  const [editId, setEditId] = useState("");
  const [editStatus, setEditStatus] = useState("active");

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title="Suppliers"
        description="Fabric and material suppliers used by purchase orders."
      />
      <ScopeBar showStore={false} />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            New supplier
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Name</Label>
            <Input className="h-8 text-xs" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Contact name</Label>
            <Input className="h-8 text-xs" value={contactName} onChange={(e) => setContactName(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Contact email</Label>
            <Input className="h-8 text-xs" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Contact phone</Label>
            <Input className="h-8 text-xs" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Country code</Label>
            <Input className="h-8 text-xs" value={countryCode} onChange={(e) => setCountryCode(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Notes</Label>
            <Input className="h-8 text-xs" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <div className="lg:col-span-6">
            <ActionButton
              label={create.isPending ? "Saving…" : "Create supplier"}
              disabled={!companyId || !name}
              onClick={() => {
                create.mutate({
                  companyId: companyId!,
                  name,
                  contactName: contactName || null,
                  contactEmail: contactEmail || null,
                  contactPhone: contactPhone || null,
                  countryCode,
                  currency,
                  notes: notes || null,
                });
                toast.success("Supplier created");
              }}
            />
          </div>
        </CardContent>
      </Card>

      <DocTable
        loading={suppliers.isLoading}
        rows={suppliers.data ?? []}
        columns={[
          { key: "name", label: "Supplier" },
          {
            key: "contact",
            label: "Contact",
            render: (doc) =>
              docText(doc, "contactEmail") !== "—"
                ? docText(doc, "contactEmail")
                : docText(doc, "contactPhone"),
          },
          { key: "countryCode", label: "Country" },
          { key: "currency", label: "Currency" },
          {
            key: "status",
            label: "Status",
            render: (doc) => <StatusPill value={doc.status ?? "active"} />,
          },
        ]}
        actions={(doc) => (
          <div className="flex justify-end gap-1">
            <ActionButton
              label={doc.status === "active" ? "Deactivate" : "Activate"}
              onClick={() =>
                update.mutate({
                  id: docId(doc),
                  dto: { status: doc.status === "active" ? "inactive" : "active" },
                })
              }
            />
            <ActionButton label="Delete" onClick={() => remove.mutate(docId(doc))} />
          </div>
        )}
        empty="No suppliers yet."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            Update status directly
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Supplier id</Label>
            <Input className="h-8 text-xs" value={editId} onChange={(e) => setEditId(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Status</Label>
            <select
              className="h-8 text-xs border border-border rounded px-2 bg-background"
              value={editStatus}
              onChange={(e) => setEditStatus(e.target.value)}
            >
              {["active", "inactive", "blacklisted"].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <ActionButton
            label={update.isPending ? "Updating…" : "Update"}
            disabled={!editId}
            onClick={() => update.mutate({ id: editId, dto: { status: editStatus } })}
          />
        </CardContent>
      </Card>
    </div>
  );
}
