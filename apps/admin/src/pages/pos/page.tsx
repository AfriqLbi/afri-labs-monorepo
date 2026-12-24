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
  docMinorUnits,
  docText,
} from "@labi/shared/components/admin/DocTable.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "@labi/shared/components/ui/card.tsx";
import { Input } from "@labi/shared/components/ui/input.tsx";
import { Label } from "@labi/shared/components/ui/label.tsx";
import {
  useAdminCreatePosOrder,
  useAdminPosOrders,
  useAdminStoreProducts,
  useProductVariants,
  useStoreScope,
} from "@labi/shared/hooks/use-api.ts";

/** POS screen — walk-in sales via POST /pos/orders. */
export default function AdminPosPage() {
  const { storeId, countryId, currency } = useStoreScope();
  const orders = useAdminPosOrders({ storeId: storeId ?? undefined });
  const createOrder = useAdminCreatePosOrder();

  const products = useAdminStoreProducts(storeId, { limit: 100 });
  const [selectedProduct, setSelectedProduct] = useState<string | null>(null);
  const variants = useProductVariants(storeId, selectedProduct);

  const [lines, setLines] = useState("");
  const [method, setMethod] = useState("cash");
  const [paidAmount, setPaidAmount] = useState("");
  const [reference, setReference] = useState("");

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title="Point of Sale"
        description="Record walk-in sales with immediate stock commit (pos module)."
      />
      <ScopeBar />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            Catalogue picker
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {(products.data ?? []).map((p) => (
            <button
              key={String(p._id)}
              className="block text-xs text-left hover:text-primary"
              onClick={() => setSelectedProduct(String(p._id))}
            >
              {selectedProduct === String(p._id) ? "▸ " : ""}
              {String(p.name)}
            </button>
          ))}
          {selectedProduct && (
            <DocTable
              loading={variants.isLoading}
              rows={(variants.data ?? []) as unknown as Record<string, unknown>[]}
              columns={[
                { key: "sku", label: "SKU" },
                {
                  key: "priceMinorUnits",
                  label: "Price",
                  render: (doc) =>
                    docMinorUnits(doc, "priceMinorUnits", String(doc.currency ?? currency)),
                },
                {
                  key: "availableStock",
                  label: "Available",
                  render: (doc) => String(doc.availableStock ?? 0),
                },
              ]}
              actions={(doc) => (
                <ActionButton
                  label="Add line"
                  onClick={() =>
                    setLines((prev) => {
                      const current = prev ? `${prev};` : "";
                      return `${current}${docId(doc)},${selectedProduct},1`;
                    })
                  }
                />
              )}
              empty="No variants."
            />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            New POS sale
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end">
          <div className="space-y-1 lg:col-span-2">
            <Label className="text-[10px] uppercase tracking-[0.15em]">
              Lines (variantId,productId,qty; …)
            </Label>
            <Input
              className="h-8 text-xs"
              value={lines}
              onChange={(e) => setLines(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Method</Label>
            <select
              className="h-8 text-xs border border-border rounded px-2 bg-background"
              value={method}
              onChange={(e) => setMethod(e.target.value)}
            >
              {["cash", "card_terminal", "bank_transfer"].map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Paid (minor)</Label>
            <Input className="h-8 text-xs" value={paidAmount} onChange={(e) => setPaidAmount(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Reference</Label>
            <Input className="h-8 text-xs" value={reference} onChange={(e) => setReference(e.target.value)} />
          </div>
          <div className="lg:col-span-5">
            <ActionButton
              label={createOrder.isPending ? "Recording…" : "Record sale"}
              disabled={!storeId || !countryId || !lines || createOrder.isPending}
              onClick={() => {
                const parsed = lines
                  .split(";")
                  .map((chunk) => chunk.split(","))
                  .filter((parts) => parts.length === 3)
                  .map(([variantId, storeProductId, qty]) => ({
                    variantId: variantId.trim(),
                    storeProductId: storeProductId.trim(),
                    qty: Number(qty),
                  }));
                if (parsed.length === 0) {
                  toast.error("Add at least one line");
                  return;
                }
                createOrder.mutate({
                  storeId: storeId!,
                  countryId: countryId!,
                  lines: parsed,
                  posPayment: {
                    method: method as "cash" | "card_terminal" | "bank_transfer",
                    paidAmount: paidAmount ? Number(paidAmount) : undefined,
                    reference: reference || null,
                  },
                });
              }}
            />
          </div>
        </CardContent>
      </Card>

      <DocTable
        loading={orders.isLoading}
        rows={orders.data ?? []}
        columns={[
          { key: "orderNumber", label: "Sale" },
          {
            key: "posPayment",
            label: "Payment",
            render: (doc) => {
              const pay = doc.posPayment as { method?: string } | null;
              return pay?.method ?? "—";
            },
          },
          {
            key: "total",
            label: "Total",
            render: (doc) => docMinorUnits(doc, "total", String(doc.currency ?? currency)),
          },
          {
            key: "status",
            label: "Status",
            render: (doc) => <StatusPill value={doc.status} />,
          },
          {
            key: "createdAt",
            label: "Recorded",
            render: (doc) => docDate(doc, "createdAt"),
          },
        ]}
        actions={(doc) => (
          <span className="text-[10px] text-muted-foreground">
            {docText(doc, "channel")}
          </span>
        )}
        empty="No POS sales recorded."
      />
    </div>
  );
}
