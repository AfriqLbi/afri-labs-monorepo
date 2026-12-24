import { useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import Header from "../../_components/Header.tsx";
import Footer from "../../_components/Footer.tsx";
import { Button } from "@labi/shared/components/ui/button";
import { Skeleton } from "@labi/shared/components/ui/skeleton";
import SizeGuideModal from "@/components/SizeGuideModal.tsx";
import { useCart } from "@labi/shared/hooks/use-cart";
import {
  useProductBySlug,
  useProductVariants,
} from "@labi/shared/hooks/use-api";
import { useStoreScope } from "@labi/shared/components/providers/scope";
import { useCurrency } from "@labi/shared/components/providers/currency";
import type { VariantView } from "@labi/shared/lib/api";

export default function ProductDetailPage() {
  const { id = "" } = useParams();
  const { storeId } = useStoreScope();
  const { formatAmount, activeCurrency } = useCurrency();
  const product = useProductBySlug(storeId, id);
  const [variantId, setVariantId] = useState("");
  const [qty, setQty] = useState(1);
  const [guideOpen, setGuideOpen] = useState(false);
  const { addLine } = useCart();

  const doc = (product.data?.data ?? {}) as Record<string, unknown>;
  const productId = String(doc["_id"] ?? "");
  const name = String(doc["name"] ?? "Piece");
  const slug = String(doc["slug"] ?? id);
  const images = (doc["imageUrls"] as string[] | undefined) ?? [];
  const description = String(doc["description"] ?? "");
  const variants = useProductVariants(storeId, productId || null);
  const variantRows = useMemo(
    () => (variants.data ?? []) as VariantView[],
    [variants.data],
  );
  const selected =
    variantRows.find((v) => v._id === variantId) ?? variantRows[0] ?? null;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="pt-[65px] max-w-6xl mx-auto px-4 py-10">
        {product.isLoading && <Skeleton className="h-96 w-full" />}
        {product.error && (
          <p className="text-xs text-destructive">
            Could not load this product.
          </p>
        )}

        {product.data && (
          <div className="grid gap-8 lg:grid-cols-2">
            <div className="space-y-3">
              <div className="aspect-[3/4] bg-muted">
                {images[0] ? (
                  <img
                    src={images[0]}
                    alt={name}
                    className="w-full h-full object-cover"
                  />
                ) : null}
              </div>
              {images.length > 1 && (
                <div className="grid grid-cols-4 gap-2">
                  {images.slice(1, 5).map((src) => (
                    <img key={src} src={src} alt={name} className="aspect-square object-cover" />
                  ))}
                </div>
              )}
            </div>

            <div>
              <h1
                className="text-3xl font-light"
                style={{ fontFamily: "'Cormorant Garamond', serif" }}
              >
                {name}
              </h1>
              <p className="text-sm mt-2">
                {selected?.priceMinorUnits != null
                  ? formatAmount(
                      selected.priceMinorUnits,
                      selected.currency ?? activeCurrency,
                    )
                  : "Price on request"}
              </p>
              <p className="text-xs text-muted-foreground mt-4 whitespace-pre-line">
                {description}
              </p>

              <div className="mt-6 space-y-3">
                <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                  Variant
                </p>
                <div className="flex flex-wrap gap-2">
                  {variantRows.map((v) => (
                    <button
                      key={v._id}
                      className={`border px-3 py-2 text-xs ${
                        (selected?._id ?? "") === v._id
                          ? "border-primary"
                          : "border-border"
                      } ${v.inStock ? "" : "opacity-40"}`}
                      onClick={() => setVariantId(v._id)}
                    >
                      {Object.values(v.attributes ?? {}).join(" / ") || v.sku}
                    </button>
                  ))}
                </div>
                {variantRows.length === 0 && (
                  <p className="text-[11px] text-muted-foreground">
                    No purchasable variants yet.
                  </p>
                )}
              </div>

              <div className="flex items-center gap-3 mt-6">
                <Button
                  variant="outline"
                  className="h-10 px-4"
                  onClick={() => setQty((n) => Math.max(1, n - 1))}
                >
                  −
                </Button>
                <span className="text-xs">{qty}</span>
                <Button
                  variant="outline"
                  className="h-10 px-4"
                  onClick={() => setQty((n) => n + 1)}
                >
                  +
                </Button>
              </div>

              <Button
                className="mt-6 h-11 px-8 text-[10px] uppercase tracking-[0.2em]"
                disabled={!selected || !storeId}
                onClick={() => {
                  if (!selected) return;
                  void addLine(
                    {
                      productId,
                      title: name,
                      image: images[0] ?? null,
                      unitPriceMinorUnits: selected.priceMinorUnits ?? 0,
                      currency: selected.currency ?? activeCurrency,
                      sku: selected.sku,
                      attributes: selected.attributes,
                      slug,
                    },
                    selected._id,
                    qty,
                  );
                  toast.success("Added to cart");
                }}
              >
                Add to cart
              </Button>

              <button
                className="block mt-4 text-[10px] uppercase tracking-[0.2em] text-muted-foreground hover:text-primary"
                onClick={() => setGuideOpen(true)}
              >
                Size guide
              </button>
            </div>
          </div>
        )}
      </main>
      <SizeGuideModal open={guideOpen} onOpenChange={setGuideOpen} />
      <Footer />
    </div>
  );
}
