import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "../_components/PageHeader.tsx";
import { ScopeBar } from "@labi/shared/components/admin/ScopeBar.tsx";
import {
  ActionButton,
  DocTable,
  StatusPill,
  docId,
  docMinorUnits,
  docText,
} from "@labi/shared/components/admin/DocTable.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "@labi/shared/components/ui/card.tsx";
import { Input } from "@labi/shared/components/ui/input.tsx";
import { Label } from "@labi/shared/components/ui/label.tsx";
import {
  useAdminCreateStoreProduct,
  useAdminCreateVariant,
  useAdminDeleteStoreProduct,
  useAdminReceiveStock,
  useAdminStoreProducts,
  useAdminUpdateStoreProduct,
  useProductVariants,
  useStoreScope,
} from "@labi/shared/hooks/use-api.ts";
import { media } from "@labi/shared/lib/api.ts";
import type { VariantView } from "@labi/shared/lib/api.ts";

export default function AdminProductsPage() {
  const { storeId, countryId, currency } = useStoreScope();
  const products = useAdminStoreProducts(storeId, { limit: 100 });
  const createProduct = useAdminCreateStoreProduct();
  const updateProduct = useAdminUpdateStoreProduct();
  const deleteProduct = useAdminDeleteStoreProduct();
  const createVariant = useAdminCreateVariant();
  const receiveStock = useAdminReceiveStock();

  const [selectedProduct, setSelectedProduct] = useState<string | null>(null);
  const variants = useProductVariants(storeId, selectedProduct);

  const [name, setName] = useState("");
  const [masterProductId, setMasterProductId] = useState("");
  const [imageUrl, setImageUrl] = useState("");

  const [variantSku, setVariantSku] = useState("");
  const [variantAttrs, setVariantAttrs] = useState("");

  const [stockVariantId, setStockVariantId] = useState("");
  const [stockQty, setStockQty] = useState("");
  const [stockRef, setStockRef] = useState("");

  const rows = products.data ?? [];

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title="Store Products"
        description="Store-scoped catalogue: products, variants, prices and stock intake."
      />
      <ScopeBar />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            New store product
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Name</Label>
            <Input className="h-8 text-xs" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">
              Master product id
            </Label>
            <Input
              className="h-8 text-xs"
              value={masterProductId}
              onChange={(e) => setMasterProductId(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Image URL</Label>
            <Input className="h-8 text-xs" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <ActionButton
              label={createProduct.isPending ? "Saving…" : "Create"}
              disabled={!storeId || !countryId || !masterProductId || !name}
              onClick={() =>
                createProduct.mutate({
                  masterProductId,
                  storeId: storeId!,
                  countryId: countryId!,
                  name,
                  images: imageUrl ? [imageUrl] : undefined,
                })
              }
            />
            <label className="text-[10px] uppercase tracking-[0.15em] text-primary cursor-pointer self-center">
              Upload
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    const url = await media.upload(file);
                    setImageUrl(url);
                    toast.success("Image uploaded");
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : "Upload failed");
                  }
                }}
              />
            </label>
          </div>
        </CardContent>
      </Card>

      <DocTable
        loading={products.isLoading}
        rows={rows}
        columns={[
          {
            key: "name",
            label: "Product",
            render: (doc) => (
              <button
                className="text-primary hover:underline text-left"
                onClick={() => setSelectedProduct(docId(doc))}
              >
                {docText(doc, "name")}
              </button>
            ),
          },
          {
            key: "fromPriceMinorUnits",
            label: "From price",
            render: (doc) =>
              docMinorUnits(doc, "fromPriceMinorUnits", String(doc.currency ?? currency)),
          },
          {
            key: "totalAvailableStock",
            label: "Stock",
            render: (doc) => String(doc.totalAvailableStock ?? 0),
          },
          {
            key: "isActive",
            label: "Active",
            render: (doc) => <StatusPill value={doc.isActive ? "active" : "inactive"} />,
          },
          { key: "position", label: "Position" },
        ]}
        actions={(doc) => (
          <div className="flex justify-end gap-1">
            <ActionButton
              label={doc.isActive === false ? "Activate" : "Deactivate"}
              onClick={() =>
                updateProduct.mutate({
                  id: docId(doc),
                  dto: { isActive: doc.isActive === false },
                })
              }
            />
            <ActionButton label="Delete" onClick={() => deleteProduct.mutate(docId(doc))} />
          </div>
        )}
        empty="No products in this store yet."
      />

      {selectedProduct && (
        <Card>
          <CardHeader>
            <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
              Variants
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
              <div className="space-y-1">
                <Label className="text-[10px] uppercase tracking-[0.15em]">SKU</Label>
                <Input
                  className="h-8 text-xs"
                  value={variantSku}
                  onChange={(e) => setVariantSku(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] uppercase tracking-[0.15em]">
                  Attributes (JSON)
                </Label>
                <Input
                  className="h-8 text-xs"
                  placeholder='{"size":"M"}'
                  value={variantAttrs}
                  onChange={(e) => setVariantAttrs(e.target.value)}
                />
              </div>
              <ActionButton
                label={createVariant.isPending ? "Saving…" : "Add variant"}
                disabled={!variantSku || createVariant.isPending}
                onClick={() => {
                  let attrs: Record<string, string> | undefined;
                  try {
                    attrs = variantAttrs ? JSON.parse(variantAttrs) : undefined;
                  } catch {
                    toast.error("Attributes must be valid JSON");
                    return;
                  }
                  createVariant.mutate({
                    storeProductId: selectedProduct,
                    storeId: storeId!,
                    sku: variantSku,
                    attributes: attrs,
                  });
                }}
              />
            </div>

            <DocTable
              loading={variants.isLoading}
              rows={(variants.data ?? []) as unknown as Record<string, unknown>[]}
              columns={[
                { key: "sku", label: "SKU" },
                {
                  key: "attributes",
                  label: "Attributes",
                  render: (doc) =>
                    JSON.stringify(doc.attributes ?? {}).slice(0, 60),
                },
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
                {
                  key: "isActive",
                  label: "Active",
                  render: (doc) => (
                    <StatusPill value={doc.isActive ? "active" : "inactive"} />
                  ),
                },
              ]}
              empty="No variants yet."
            />

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
              <div className="space-y-1">
                <Label className="text-[10px] uppercase tracking-[0.15em]">
                  Variant id
                </Label>
                <Input
                  className="h-8 text-xs"
                  value={stockVariantId}
                  onChange={(e) => setStockVariantId(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] uppercase tracking-[0.15em]">Qty</Label>
                <Input
                  className="h-8 text-xs"
                  value={stockQty}
                  onChange={(e) => setStockQty(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] uppercase tracking-[0.15em]">
                  Reference
                </Label>
                <Input
                  className="h-8 text-xs"
                  placeholder="PO-123 / manual"
                  value={stockRef}
                  onChange={(e) => setStockRef(e.target.value)}
                />
              </div>
              <ActionButton
                label={receiveStock.isPending ? "Receiving…" : "Receive stock"}
                disabled={!stockVariantId || !stockQty || !stockRef}
                onClick={() =>
                  receiveStock.mutate({
                    storeId: storeId!,
                    dto: {
                      variantId: stockVariantId,
                      qty: Number(stockQty),
                      reference: "manual",
                      referenceId: stockRef,
                    },
                  })
                }
              />
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
