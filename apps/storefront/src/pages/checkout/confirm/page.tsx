import { useEffect, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import Header from "../../_components/Header.tsx";
import Footer from "../../_components/Footer.tsx";
import { Button } from "@labi/shared/components/ui/button";
import { useOrder } from "@labi/shared/hooks/use-api";
import { saveGuestJwt } from "@labi/shared/lib/api";

/** Checkout confirmation — polls the order until payment is confirmed. */
export default function CheckoutConfirmPage() {
  const [params] = useSearchParams();
  const orderId = params.get("order") ?? "";
  const guestJwt = params.get("guest") ?? undefined;
  const savedGuest = useRef(false);

  useEffect(() => {
    if (guestJwt && orderId && !savedGuest.current) {
      savedGuest.current = true;
      saveGuestJwt(orderId, guestJwt);
    }
  }, [guestJwt, orderId]);

  const order = useOrder(orderId || null, guestJwt);
  const doc = (order.data ?? {}) as Record<string, unknown>;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="pt-[65px] max-w-2xl mx-auto px-4 py-16 text-center space-y-4">
        <p
          className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground"
          style={{ fontFamily: "'Montserrat', sans-serif" }}
        >
          Thank you
        </p>
        <h1
          className="text-4xl font-light"
          style={{ fontFamily: "'Cormorant Garamond', serif" }}
        >
          Order received
        </h1>
        <p className="text-xs text-muted-foreground">
          Reference {String(doc.orderNumber ?? orderId)} · status{" "}
          {String(doc.status ?? "processing")}
        </p>
        <p className="text-xs text-muted-foreground">
          Payment confirmation arrives from the gateway webhook; this page
          refreshes the order automatically.
        </p>
        <div className="flex justify-center gap-3 pt-4">
          <Button asChild variant="outline" className="h-10 text-[10px] uppercase tracking-[0.2em]">
            <Link to={`/orders/${orderId}`}>Track this order</Link>
          </Button>
          <Button asChild className="h-10 text-[10px] uppercase tracking-[0.2em]">
            <Link to="/shop">Keep shopping</Link>
          </Button>
        </div>
      </main>
      <Footer />
    </div>
  );
}
