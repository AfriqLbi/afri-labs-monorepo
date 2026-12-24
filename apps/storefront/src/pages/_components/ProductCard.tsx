import { Link } from "react-router-dom";
import { useCurrency } from "@labi/shared/components/providers/currency";
import type { ProductListItem } from "@labi/shared/lib/api";

export default function ProductCard({ product }: { product: ProductListItem }) {
  const { formatAmount, activeCurrency } = useCurrency();
  const image =
    product.imageUrls?.[0] ?? product.images?.[0] ?? undefined;
  const href = product.slug ? `/shop/${product.slug}` : "#";

  return (
    <Link to={href} className="group block">
      <div className="aspect-[3/4] bg-muted overflow-hidden">
        {image ? (
          <img
            src={image}
            alt={product.name}
            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
          />
        ) : null}
      </div>
      <p className="mt-3 text-xs">{product.name}</p>
      <p className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground mt-1">
        {product.fromPriceMinorUnits != null
          ? formatAmount(
              product.fromPriceMinorUnits,
              product.currency ?? activeCurrency,
            )
          : "Price on request"}
        {product.inStock ? "" : " · Sold out"}
      </p>
    </Link>
  );
}
