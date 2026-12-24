import { Link } from "react-router-dom";
import { useLookbooks } from "@labi/shared/hooks/use-api";

export default function Lookbook() {
  const lookbooks = useLookbooks();
  const items = lookbooks.data ?? [];
  if (items.length === 0) return null;

  return (
    <section className="max-w-6xl mx-auto px-4 py-12">
      <p
        className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground"
        style={{ fontFamily: "'Montserrat', sans-serif" }}
      >
        Lookbook
      </p>
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 mt-5">
        {items.slice(0, 3).map((item) => (
          <Link
            key={String(item._id)}
            to="/lookbook"
            className="aspect-[4/5] bg-muted relative overflow-hidden group"
          >
            {item.coverImageUrl ? (
              <img
                src={String(item.coverImageUrl)}
                alt={String(item.title ?? "")}
                className="w-full h-full object-cover"
              />
            ) : null}
            <span className="absolute inset-x-0 bottom-0 bg-background/80 text-[10px] uppercase tracking-[0.2em] py-2 text-center">
              {String(item.title ?? "Lookbook")}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
