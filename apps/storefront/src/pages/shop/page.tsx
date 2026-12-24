import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Header from "../_components/Header.tsx";
import Footer from "../_components/Footer.tsx";
import ProductCard from "../_components/ProductCard.tsx";
import { useProducts } from "@labi/shared/hooks/use-api";
import { useStoreScope } from "@labi/shared/components/providers/scope";
import { Input } from "@labi/shared/components/ui/input";
import { Skeleton } from "@labi/shared/components/ui/skeleton";

export default function ShopPage() {
  const [params, setParams] = useSearchParams();
  const { storeId } = useStoreScope();
  const [q, setQ] = useState(params.get("q") ?? "");
  const category = params.get("category") ?? undefined;

  const products = useProducts(storeId, {
    q: q || undefined,
    category,
    limit: 100,
  });

  const items = useMemo(() => products.data ?? [], [products.data]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="pt-[65px] max-w-6xl mx-auto px-4 py-10">
        <p
          className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground"
          style={{ fontFamily: "'Montserrat', sans-serif" }}
        >
          Shop
        </p>
        <h1
          className="text-4xl font-light mt-1"
          style={{ fontFamily: "'Cormorant Garamond', serif" }}
        >
          The collection
        </h1>

        <div className="flex flex-wrap items-center gap-3 mt-6">
          <Input
            className="h-9 text-xs w-64"
            placeholder="Search pieces…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          {category && (
            <button
              className="text-[10px] uppercase tracking-[0.2em] text-primary"
              onClick={() => {
                params.delete("category");
                setParams(params, { replace: true });
              }}
            >
              Clear category: {category} ✕
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 mt-8">
          {products.isLoading &&
            [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <div key={i} className="space-y-2">
                <Skeleton className="aspect-[3/4] w-full" />
                <Skeleton className="h-3 w-2/3" />
              </div>
            ))}
          {!products.isLoading &&
            items.map((p) => <ProductCard key={p._id} product={p} />)}
        </div>
        {!products.isLoading && items.length === 0 && (
          <p className="text-xs text-muted-foreground mt-10">
            Nothing matches this search yet.
          </p>
        )}
      </main>
      <Footer />
    </div>
  );
}
