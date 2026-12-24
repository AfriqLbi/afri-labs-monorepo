import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "../_components/PageHeader.tsx";
import { ScopeBar } from "@labi/shared/components/admin/ScopeBar.tsx";
import {
  ActionButton,
  DocTable,
  StatusPill,
  docId,
} from "@labi/shared/components/admin/DocTable.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "@labi/shared/components/ui/card.tsx";
import { Input } from "@labi/shared/components/ui/input.tsx";
import { Label } from "@labi/shared/components/ui/label.tsx";
import {
  useAdminMasterProductActions,
  useAdminStoreProducts,
  useStoreScope,
} from "@labi/shared/hooks/use-api.ts";

/**
 * Master catalogue screen. backend-v2 replaces the old category/brand
 * endpoints with company-level master products that are copied into each
 * store's catalogue, so this page manages masters and the copy-to-store flow.
 */
export default function AdminMasterProductsPage() {
  const { storeId, companyId, countries } = useStoreScope();
  const actions = useAdminMasterProductActions();
  const storeProducts = useAdminStoreProducts(storeId, { limit: 100 });

  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");

  const [masterId, setMasterId] = useState("");
  const [targetStoreId, setTargetStoreId] = useState("");

  const rows = storeProducts.data ?? [];
  const masterRows = rows.filter((r) => r.masterProductId);
  const knownMasterIds = [...new Set(masterRows.map((r) => String(r.masterProductId)))];

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title="Master Catalogue"
        description="Company-level master products and copy-to-store distribution."
      />
      <ScopeBar showStore={false} />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            New master product
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Name</Label>
            <Input className="h-8 text-xs" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Category</Label>
            <Input className="h-8 text-xs" value={category} onChange={(e) => setCategory(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Description</Label>
            <Input
              className="h-8 text-xs"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <ActionButton
            label={actions.isPending ? "Saving…" : "Create master"}
            disabled={!companyId || !name}
            onClick={() => {
              actions.mutate({
                action: "create-master",
                dto: {
                  companyId,
                  name,
                  category: category || undefined,
                  description: description || undefined,
                },
              });
              toast.success("Master product created");
            }}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            Copy master to store
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Master id</Label>
            <Input
              className="h-8 text-xs"
              value={masterId}
              onChange={(e) => setMasterId(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Target store</Label>
            <select
              className="h-8 text-xs border border-border rounded px-2 bg-background"
              value={targetStoreId}
              onChange={(e) => setTargetStoreId(e.target.value)}
            >
              <option value="">Select store…</option>
              {countries.flatMap((c) =>
                c.stores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {c.name} · {s.name}
                  </option>
                )),
              )}
            </select>
          </div>
          <ActionButton
            label={actions.isPending ? "Copying…" : "Copy to store"}
            disabled={!masterId || !targetStoreId}
            onClick={() =>
              actions.mutate({
                action: "copy-to-store",
                id: masterId,
                targetStoreId,
              })
            }
          />
        </CardContent>
      </Card>

      <p className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
        Masters referenced by this store's catalogue
      </p>
      <DocTable
        loading={storeProducts.isLoading}
        rows={knownMasterIds.map((id) => ({ _id: id })) as Record<string, unknown>[]}
        columns={[
          { key: "_id", label: "Master product id" },
          {
            key: "count",
            label: "Store products",
            render: (doc) =>
              String(
                masterRows.filter(
                  (r) => String(r.masterProductId) === docId(doc),
                ).length,
              ),
          },
          {
            key: "status",
            label: "Status",
            render: () => <StatusPill value="in use" />,
          },
        ]}
        actions={(doc) => (
          <div className="flex justify-end gap-1">
            <ActionButton
              label="Delete master"
              onClick={() => actions.mutate({ action: "delete-master", id: docId(doc) })}
            />
          </div>
        )}
        empty="This store has no catalogue records yet."
      />
    </div>
  );
}
