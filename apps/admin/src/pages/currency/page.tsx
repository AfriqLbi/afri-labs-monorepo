import { useState } from "react";
import { PageHeader } from "../_components/PageHeader.tsx";
import { ScopeBar } from "@labi/shared/components/admin/ScopeBar.tsx";
import {
  ActionButton,
  DocTable,
  docDate,
  docId,
  docMinorUnits,
} from "@labi/shared/components/admin/DocTable.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "@labi/shared/components/ui/card.tsx";
import { Input } from "@labi/shared/components/ui/input.tsx";
import { Label } from "@labi/shared/components/ui/label.tsx";
import {
  useAdminCreatePrice,
  useAdminPriceHistory,
  useAdminStoreProducts,
  useProductVariants,
  useStoreScope,
} from "@labi/shared/hooks/use-api.ts";

/**
 * Pricing screen. backend-v2 keeps immutable StockItemPrice records per store
 * and variant, so this page lists history and creates new price records.
 */
export default function AdminPricesPage() {
  const { storeId, currency } = useStoreScope();
  const products = useAdminStoreProducts(storeId, { limit: 100 });
  const [selectedProduct, setSelectedProduct] = useState<string | null>(null);
  const variants = useProductVariants(storeId, selectedProduct);
  const [selectedVariant, setSelectedVariant] = useState("");
  const history = useAdminPriceHistory(storeId, selectedVariant || null);
  const createPrice = useAdminCreatePrice();

  const [priceValue, setPriceValue] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState("");

  const variantRows = (variants.data ?? []) as unknown as Record<
    string,
    unknown
  >[];

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title="Prices"
        description="Per-store variant price records (immutable history)."
      />
      <ScopeBar />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            Products in scope
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {(products.data ?? []).map((p) => (
            <button
              key={String(p._id)}
              className="block text-xs text-left hover:text-primary"
              onClick={() => {
                setSelectedProduct(String(p._id));
                setSelectedVariant("");
              }}
            >
              {selectedProduct === String(p._id) ? "▸ " : ""}
              {String(p.name)}
            </button>
          ))}
          {products.data?.length === 0 && (
            <p className="text-xs text-muted-foreground">No products.</p>
          )}
        </CardContent>
      </Card>

      {selectedProduct && (
        <Card>
          <CardHeader>
            <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
              Variants
            </CardTitle>
          </CardHeader>
          <CardContent>
            <DocTable
              loading={variants.isLoading}
              rows={variantRows}
              columns={[
                { key: "sku", label: "SKU" },
                {
                  key: "priceMinorUnits",
                  label: "Current price",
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
                  label="Select"
                  onClick={() => setSelectedVariant(docId(doc))}
                />
              )}
              empty="No variants."
            />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            New price record
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">
              Variant id
            </Label>
            <Input
              className="h-8 text-xs"
              value={selectedVariant}
              onChange={(e) => setSelectedVariant(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">
              Price (minor units)
            </Label>
            <Input
              className="h-8 text-xs"
              value={priceValue}
              onChange={(e) => setPriceValue(e.target.value)}
              placeholder="4500000"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">
              Effective from
            </Label>
            <Input
              type="date"
              className="h-8 text-xs"
              value={effectiveFrom}
              onChange={(e) => setEffectiveFrom(e.target.value)}
            />
          </div>
          <ActionButton
            label={createPrice.isPending ? "Saving…" : "Create price"}
            disabled={!storeId || !selectedVariant || !priceValue}
            onClick={() =>
              createPrice.mutate({
                storeId: storeId!,
                dto: {
                  variantId: selectedVariant,
                  price: Number(priceValue),
                  currency,
                  effectiveFrom: effectiveFrom || undefined,
                },
              })
            }
          />
        </CardContent>
      </Card>

      {selectedVariant && (
        <DocTable
          loading={history.isLoading}
          rows={history.data ?? []}
          columns={[
            { key: "price", label: "Price (minor)" },
            { key: "currency", label: "Currency" },
            {
              key: "effectiveFrom",
              label: "From",
              render: (doc) => docDate(doc, "effectiveFrom"),
            },
            {
              key: "effectiveTo",
              label: "To",
              render: (doc) => docDate(doc, "effectiveTo"),
            },
          ]}
          empty="No price history yet."
        />
      )}
    </div>
  );
}
