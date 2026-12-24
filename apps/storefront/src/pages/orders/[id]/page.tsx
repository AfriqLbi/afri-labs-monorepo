import { useParams } from "react-router-dom";
import Header from "../../_components/Header.tsx";
import Footer from "../../_components/Footer.tsx";
import { Button } from "@labi/shared/components/ui/button";
import { Skeleton } from "@labi/shared/components/ui/skeleton";
import { useCancelOrder, useOrder } from "@labi/shared/hooks/use-api";
import { getGuestJwt } from "@labi/shared/lib/api";
import { useCurrency } from "@labi/shared/components/providers/currency";

type OrderLine = {
  name?: string;
  sku?: string;
  qty?: number;
  unitPrice?: number;
  currency?: string;
};

/** Order tracking — works for signed-in owners and guest JWT holders. */
export default function OrderTrackingPage() {
  const { id = "" } = useParams();
  const guestJwt = getGuestJwt(id) ?? undefined;
  const order = useOrder(id || null, guestJwt);
  const cancel = useCancelOrder();
  const { formatAmount, activeCurrency } = useCurrency();

  const doc = (order.data ?? {}) as Record<string, unknown>;
  const lines = (doc["lines"] as OrderLine[] | undefined) ?? [];
  const currency = String(doc["currency"] ?? activeCurrency);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="pt-[65px] max-w-2xl mx-auto px-4 py-10 space-y-6">
        <div>
          <p
            className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground"
            style={{ fontFamily: "'Montserrat', sans-serif" }}
          >
            Order tracking
          </p>
          <h1
            className="text-3xl font-light mt-1"
            style={{ fontFamily: "'Cormorant Garamond', serif" }}
          >
            {String(doc.orderNumber ?? "Your order")}
          </h1>
          <p className="text-xs text-muted-foreground mt-2">
            Status: {String(doc.status ?? "—")}
          </p>
        </div>

        {order.isLoading && <Skeleton className="h-40 w-full" />}
        {order.error && (
          <p className="text-xs text-destructive">
            We could not load this order. Guest links are single-order scoped —
            use the link from your confirmation page.
          </p>
        )}

        {order.data && (
          <>
            <section className="space-y-2">
              {lines.map((line, i) => (
                <div
                  key={String(line.sku ?? i)}
                  className="flex justify-between text-xs border-b border-border pb-2"
                >
                  <span>
                    {line.name ?? line.sku ?? "Item"} × {line.qty ?? 1}
                  </span>
                  <span>
                    {formatAmount((line.unitPrice ?? 0) * (line.qty ?? 1), line.currency ?? currency)}
                  </span>
                </div>
              ))}
            </section>

            <div className="flex justify-between text-xs">
              <span className="uppercase tracking-[0.15em] text-muted-foreground">
                Total
              </span>
              <span>{formatAmount(Number(doc.total ?? 0), currency)}</span>
            </div>

            <Button
              variant="outline"
              className="h-10 text-[10px] uppercase tracking-[0.2em]"
              disabled={cancel.isPending || doc.status === "delivered"}
              onClick={() => cancel.mutate(id)}
            >
              Cancel order
            </Button>
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
