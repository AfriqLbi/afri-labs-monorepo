import { useCart } from "@labi/shared/hooks/use-cart";
import { useCurrency } from "@labi/shared/components/providers/currency";
import { Button } from "@labi/shared/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@labi/shared/components/ui/sheet";
import { X } from "lucide-react";
import { useNavigate } from "react-router-dom";

/** Cart drawer bound to backend-v2's cart endpoints via useCart(). */
export default function CartDrawer() {
  const { lines, isOpen, closeCart, updateQty, removeLine, subtotalMinorUnits } =
    useCart();
  const { formatAmount, activeCurrency } = useCurrency();
  const navigate = useNavigate();

  return (
    <Sheet open={isOpen} onOpenChange={(open) => (open ? null : closeCart())}>
      <SheetContent side="right" className="w-full sm:max-w-md p-0 flex flex-col">
        <SheetHeader className="border-b border-border px-5 py-4">
          <SheetTitle
            className="text-sm uppercase tracking-[0.2em]"
            style={{ fontFamily: "'Montserrat', sans-serif" }}
          >
            Your Cart
          </SheetTitle>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {lines.length === 0 && (
            <p className="text-xs text-muted-foreground py-10 text-center">
              Your cart is empty.
            </p>
          )}
          {lines.map((line) => (
            <div
              key={line.variantId}
              className="flex gap-3 border-b border-border pb-3"
            >
              {line.image ? (
                <img
                  src={line.image}
                  alt={line.title}
                  className="w-16 h-20 object-cover"
                />
              ) : (
                <div className="w-16 h-20 bg-muted" />
              )}
              <div className="flex-1 min-w-0">
                <p className="text-xs truncate">{line.title}</p>
                <p className="text-[10px] text-muted-foreground">
                  {line.sku ?? line.variantId.slice(-6)}
                  {line.attributes?.size ? ` · ${line.attributes.size}` : ""}
                </p>
                <p className="text-xs mt-1">
                  {formatAmount(
                    (line.unitPriceMinorUnits ?? 0) * line.qty,
                    line.currency ?? activeCurrency,
                  )}
                </p>
                <div className="flex items-center gap-2 mt-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-6 px-2 text-[10px]"
                    onClick={() => void updateQty(line.variantId, line.qty - 1)}
                  >
                    −
                  </Button>
                  <span className="text-xs">{line.qty}</span>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-6 px-2 text-[10px]"
                    onClick={() => void updateQty(line.variantId, line.qty + 1)}
                  >
                    +
                  </Button>
                  <button
                    className="ml-auto text-muted-foreground hover:text-foreground"
                    onClick={() => void removeLine(line.variantId)}
                    aria-label="Remove"
                  >
                    <X size={12} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="border-t border-border px-5 py-4 space-y-3">
          <div className="flex justify-between text-xs">
            <span className="uppercase tracking-[0.15em] text-muted-foreground">
              Subtotal
            </span>
            <span>{formatAmount(subtotalMinorUnits, activeCurrency)}</span>
          </div>
          <Button
            className="w-full h-11 text-[10px] uppercase tracking-[0.2em]"
            disabled={lines.length === 0}
            onClick={() => {
              closeCart();
              navigate("/checkout");
            }}
          >
            Checkout
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
