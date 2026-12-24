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
  useAdminCreateCoupon,
  useAdminCoupons,
  useAdminDeleteCoupon,
  useAdminUpdateCoupon,
  useStoreScope,
} from "@labi/shared/hooks/use-api.ts";

const DISCOUNT_TYPES = ["percent", "fixed", "free_delivery"];

/** Coupons screen (coupons module, company-scoped). */
export default function AdminCouponsPage() {
  const { companyId, countryId, storeId } = useStoreScope();
  const coupons = useAdminCoupons();
  const create = useAdminCreateCoupon();
  const update = useAdminUpdateCoupon();
  const remove = useAdminDeleteCoupon();

  const [code, setCode] = useState("");
  const [discountType, setDiscountType] = useState("percent");
  const [value, setValue] = useState("");
  const [minimumOrderValue, setMinimumOrderValue] = useState("");
  const [maxUses, setMaxUses] = useState("");
  const [expiresAt, setExpiresAt] = useState("");

  const [editId, setEditId] = useState("");
  const [editValue, setEditValue] = useState("");

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title="Coupons"
        description="Company-level coupon codes applied at cart and checkout."
      />
      <ScopeBar showStore={false} />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            New coupon
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Code</Label>
            <Input className="h-8 text-xs" value={code} onChange={(e) => setCode(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Type</Label>
            <select
              className="h-8 text-xs border border-border rounded px-2 bg-background"
              value={discountType}
              onChange={(e) => setDiscountType(e.target.value)}
            >
              {DISCOUNT_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Value</Label>
            <Input
              className="h-8 text-xs"
              placeholder="10 = 10% or minor units"
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Min order (minor)</Label>
            <Input
              className="h-8 text-xs"
              value={minimumOrderValue}
              onChange={(e) => setMinimumOrderValue(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Max uses</Label>
            <Input className="h-8 text-xs" value={maxUses} onChange={(e) => setMaxUses(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Expires</Label>
            <Input
              type="date"
              className="h-8 text-xs"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
            />
          </div>
          <div className="lg:col-span-6">
            <ActionButton
              label={create.isPending ? "Saving…" : "Create coupon"}
              disabled={!companyId || !code || !value}
              onClick={() => {
                create.mutate({
                  companyId: companyId!,
                  countryId: countryId ?? null,
                  storeId: storeId ?? null,
                  code,
                  discountType,
                  value: Number(value),
                  minimumOrderValue: minimumOrderValue
                    ? Number(minimumOrderValue)
                    : 0,
                  maxUses: maxUses ? Number(maxUses) : null,
                  maxUsesPerCustomer: 1,
                  expiresAt: expiresAt
                    ? new Date(expiresAt).toISOString()
                    : null,
                  isActive: true,
                });
                toast.success("Coupon created");
              }}
            />
          </div>
        </CardContent>
      </Card>

      <DocTable
        loading={coupons.isLoading}
        rows={coupons.data ?? []}
        columns={[
          { key: "code", label: "Code" },
          {
            key: "discountType",
            label: "Type",
            render: (doc) => <StatusPill value={doc.discountType} />,
          },
          { key: "value", label: "Value" },
          {
            key: "usedCount",
            label: "Used",
            render: (doc) => String(doc.usedCount ?? 0),
          },
          {
            key: "expiresAt",
            label: "Expires",
            render: (doc) => docDate(doc, "expiresAt"),
          },
          {
            key: "isActive",
            label: "Active",
            render: (doc) => (
              <StatusPill value={doc.isActive ? "active" : "inactive"} />
            ),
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
            <ActionButton label="Delete" onClick={() => remove.mutate(docId(doc))} />
          </div>
        )}
        empty="No coupons yet (company scope required)."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            Update coupon value
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Coupon id</Label>
            <Input className="h-8 text-xs" value={editId} onChange={(e) => setEditId(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">New value</Label>
            <Input className="h-8 text-xs" value={editValue} onChange={(e) => setEditValue(e.target.value)} />
          </div>
          <ActionButton
            label={update.isPending ? "Updating…" : "Update"}
            disabled={!editId || !editValue}
            onClick={() => update.mutate({ id: editId, dto: { value: Number(editValue) } })}
          />
        </CardContent>
      </Card>
    </div>
  );
}
