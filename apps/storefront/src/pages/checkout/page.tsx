import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import Header from "../_components/Header.tsx";
import Footer from "../_components/Footer.tsx";
import { Button } from "@labi/shared/components/ui/button";
import { Input } from "@labi/shared/components/ui/input";
import { Label } from "@labi/shared/components/ui/label";
import { useCart } from "@labi/shared/hooks/use-cart";
import { useAuth } from "@labi/shared/hooks/use-auth";
import {
  useDeliveryFeeEstimate,
  useDeliveryMethods,
} from "@labi/shared/hooks/use-api";
import { useStoreScope } from "@labi/shared/components/providers/scope";
import { useCurrency } from "@labi/shared/components/providers/currency";
import { payments } from "@labi/shared/lib/api";

const ADDRESS_FIELDS = [
  { name: "recipientName", label: "Full name" },
  { name: "line1", label: "Address line 1" },
  { name: "line2", label: "Address line 2 (optional)" },
  { name: "city", label: "City" },
  { name: "state", label: "State / region" },
  { name: "country", label: "Country code" },
  { name: "postalCode", label: "Postal code" },
  { name: "phone", label: "Phone" },
] as const;

export default function CheckoutPage() {
  const navigate = useNavigate();
  const { lines, subtotalMinorUnits, couponCode, applyCoupon, checkout } = useCart();
  const { isAuthenticated } = useAuth();
  const { storeId, countryId, country } = useStoreScope();
  const { formatAmount, activeCurrency } = useCurrency();

  const [guestEmail, setGuestEmail] = useState("");
  const [address, setAddress] = useState<Record<string, string>>({});
  const [deliveryMethodId, setDeliveryMethodId] = useState("");
  const [couponInput, setCouponInput] = useState("");
  const [loyaltyPoints, setLoyaltyPoints] = useState("");
  const [busy, setBusy] = useState(false);

  const methods = useDeliveryMethods();
  const fee = useDeliveryFeeEstimate(
    deliveryMethodId && subtotalMinorUnits
      ? {
          deliveryMethodId,
          countryCode: country?.isoCode,
          weightGrams: 1500,
          orderValueMinorUnits: subtotalMinorUnits,
        }
      : null,
  );
  const deliveryFee = Number(
    (fee.data as { feeMinorUnits?: number; deliveryFee?: number } | undefined)
      ?.feeMinorUnits ??
      (fee.data as { feeMinorUnits?: number } | undefined)?.feeMinorUnits ??
      0,
  );

  const submit = async () => {
    if (lines.length === 0) {
      toast.error("Your cart is empty");
      return;
    }
    if (!isAuthenticated && !guestEmail) {
      toast.error("Guest checkout needs an email for the order link");
      return;
    }
    setBusy(true);
    try {
      const result = await checkout({
        guestEmail: isAuthenticated ? undefined : guestEmail,
        deliveryMethod: deliveryMethodId || undefined,
        deliveryFee: deliveryFee || undefined,
        deliveryAddress: {
          recipientName: address.recipientName ?? "",
          line1: address.line1 ?? "",
          line2: address.line2,
          city: address.city ?? "",
          state: address.state ?? "",
          country: address.country ?? country?.isoCode ?? "",
          postalCode: address.postalCode ?? "",
          phone: address.phone ?? "",
        },
        loyaltyPointsToRedeem: loyaltyPoints ? Number(loyaltyPoints) : undefined,
      });
      const orderId =
        (result.orderId as string | undefined) ??
        ((result.order as { _id?: string } | undefined)?._id ?? "");
      navigate(
        `/checkout/confirm?order=${encodeURIComponent(orderId)}${
          (result as { guestJwt?: string }).guestJwt
            ? `&guest=${encodeURIComponent(String((result as { guestJwt?: string }).guestJwt))}`
            : ""
        }`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Checkout failed");
    } finally {
      setBusy(false);
    }
  };

  void payments;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="pt-[65px] max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div>
          <p
            className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground"
            style={{ fontFamily: "'Montserrat', sans-serif" }}
          >
            Checkout
          </p>
          <h1
            className="text-3xl font-light mt-1"
            style={{ fontFamily: "'Cormorant Garamond', serif" }}
          >
            Complete your order
          </h1>
        </div>

        <section className="space-y-2">
          {lines.map((line) => (
            <div
              key={line.variantId}
              className="flex justify-between text-xs border-b border-border pb-2"
            >
              <span>
                {line.title} × {line.qty}
              </span>
              <span>
                {formatAmount(
                  (line.unitPriceMinorUnits ?? 0) * line.qty,
                  line.currency ?? activeCurrency,
                )}
              </span>
            </div>
          ))}
          <div className="flex justify-between text-xs pt-2">
            <span className="text-muted-foreground uppercase tracking-[0.15em]">
              Subtotal
            </span>
            <span>{formatAmount(subtotalMinorUnits, activeCurrency)}</span>
          </div>
          {deliveryFee > 0 && (
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground uppercase tracking-[0.15em]">
                Delivery
              </span>
              <span>{formatAmount(deliveryFee, activeCurrency)}</span>
            </div>
          )}
        </section>

        {!isAuthenticated && (
          <section className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">
              Email (guest checkout)
            </Label>
            <Input
              type="email"
              className="h-9 text-xs"
              value={guestEmail}
              onChange={(e) => setGuestEmail(e.target.value)}
            />
          </section>
        )}

        <section className="space-y-3">
          <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            Delivery
          </p>
          <select
            className="h-9 text-xs border border-border rounded px-2 bg-background w-full"
            value={deliveryMethodId}
            onChange={(e) => setDeliveryMethodId(e.target.value)}
          >
            <option value="">Select delivery method…</option>
            {(methods.data ?? []).map((m) => (
              <option key={String(m._id)} value={String(m._id)}>
                {String(m.name ?? "")}
              </option>
            ))}
          </select>

          <div className="grid gap-3 sm:grid-cols-2">
            {ADDRESS_FIELDS.map((field) => (
              <div key={field.name} className="space-y-1">
                <Label className="text-[10px] uppercase tracking-[0.15em]">
                  {field.label}
                </Label>
                <Input
                  className="h-9 text-xs"
                  value={address[field.name] ?? ""}
                  onChange={(e) =>
                    setAddress((a) => ({ ...a, [field.name]: e.target.value }))
                  }
                />
              </div>
            ))}
          </div>
        </section>

        <section className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">
              Coupon code
            </Label>
            <div className="flex gap-2">
              <Input
                className="h-9 text-xs"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
              />
              <Button
                variant="outline"
                className="h-9 text-[10px] uppercase tracking-[0.15em]"
                disabled={!couponInput || !storeId}
                onClick={() => void applyCoupon(couponInput)}
              >
                Apply
              </Button>
            </div>
            {couponCode && (
              <p className="text-[10px] text-muted-foreground">
                Applied: {couponCode}
              </p>
            )}
          </div>
          {isAuthenticated && (
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">
                Loyalty points to redeem
              </Label>
              <Input
                className="h-9 text-xs"
                value={loyaltyPoints}
                onChange={(e) => setLoyaltyPoints(e.target.value)}
              />
            </div>
          )}
        </section>

        <Button
          className="h-11 w-full text-[10px] uppercase tracking-[0.2em]"
          disabled={busy || lines.length === 0 || !storeId || !countryId}
          onClick={() => void submit()}
        >
          {busy ? "Placing order…" : "Place order"}
        </Button>
      </main>
      <Footer />
    </div>
  );
}
