import { Link } from "react-router-dom";
import { useProducts } from "@labi/shared/hooks/use-api";
import { useStoreScope } from "@labi/shared/components/providers/scope";

/** Category tiles derived from the store catalogue's metadata categories. */
export default function FeaturedCategories() {
  const { storeId } = useStoreScope();
  const products = useProducts(storeId, { limit: 100 });

  const categories = [
    ...new Set(
      (products.data ?? [])
        .map((p) => String((p.metadata as Record<string, unknown>)?.category ?? ""))
        .filter(Boolean),
    ),
  ].slice(0, 4);

  if (categories.length === 0) return null;

  return (
    <section className="max-w-6xl mx-auto px-4 py-10">
      <p
        className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground"
        style={{ fontFamily: "'Montserrat', sans-serif" }}
      >
        Categories
      </p>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-5">
        {categories.map((category) => (
          <Link
            key={category}
            to={`/shop?category=${encodeURIComponent(category)}`}
            className="border border-border p-6 text-center text-xs uppercase tracking-[0.2em] hover:border-primary transition-colors"
          >
            {category}
          </Link>
        ))}
      </div>
    </section>
  );
}
