import ProductCard from "./ProductCard.tsx";
import { useProducts } from "@labi/shared/hooks/use-api";
import { useStoreScope } from "@labi/shared/components/providers/scope";

export default function FeaturedProducts() {
  const { storeId } = useStoreScope();
  const products = useProducts(storeId, { limit: 8 });

  return (
    <section className="max-w-6xl mx-auto px-4 py-14">
      <p
        className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground"
        style={{ fontFamily: "'Montserrat', sans-serif" }}
      >
        Featured
      </p>
      <h2
        className="text-3xl font-light mt-1 mb-6"
        style={{ fontFamily: "'Cormorant Garamond', serif" }}
      >
        Latest pieces
      </h2>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
        {(products.data ?? []).slice(0, 8).map((p) => (
          <ProductCard key={p._id} product={p} />
        ))}
      </div>
      {products.data?.length === 0 && (
        <p className="text-xs text-muted-foreground">
          No products published for this store yet.
        </p>
      )}
    </section>
  );
}
