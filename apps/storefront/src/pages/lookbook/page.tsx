import Header from "../_components/Header.tsx";
import Footer from "../_components/Footer.tsx";
import { useLookbooks } from "@labi/shared/hooks/use-api";
import { Skeleton } from "@labi/shared/components/ui/skeleton";

/** Lookbook page backed by GET /lookbooks. */
export default function LookbookPage() {
  const lookbooks = useLookbooks();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="pt-[65px] max-w-6xl mx-auto px-4 py-10">
        <p
          className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground"
          style={{ fontFamily: "'Montserrat', sans-serif" }}
        >
          Lookbook
        </p>
        <h1
          className="text-4xl font-light mt-1"
          style={{ fontFamily: "'Cormorant Garamond', serif" }}
        >
          Collections in frame
        </h1>

        <div className="grid gap-6 mt-8 sm:grid-cols-2 lg:grid-cols-3">
          {lookbooks.isLoading &&
            [0, 1, 2].map((i) => (
              <Skeleton key={i} className="aspect-[4/5] w-full" />
            ))}
          {(lookbooks.data ?? []).map((item) => (
            <figure key={String(item._id)} className="space-y-2">
              <div className="aspect-[4/5] bg-muted overflow-hidden">
                {item.coverImageUrl ? (
                  <img
                    src={String(item.coverImageUrl)}
                    alt={String(item.title ?? "")}
                    className="w-full h-full object-cover"
                  />
                ) : null}
              </div>
              <figcaption className="text-xs">
                {String(item.title ?? "Lookbook")}
                {item.description ? (
                  <span className="block text-[10px] text-muted-foreground mt-1">
                    {String(item.description)}
                  </span>
                ) : null}
              </figcaption>
            </figure>
          ))}
        </div>
        {!lookbooks.isLoading && (lookbooks.data ?? []).length === 0 && (
          <p className="text-xs text-muted-foreground mt-8">
            No lookbooks published yet.
          </p>
        )}
      </main>
      <Footer />
    </div>
  );
}
