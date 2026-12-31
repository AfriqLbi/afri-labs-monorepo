/**
 * Admin — Point of Sale
 * Product search → cart → payment → POST /pos/orders
 */
import { useState } from "react";
import {
  Search,
  Plus,
  Minus,
  Trash2,
  ShoppingCart,
  ChevronDown,
  Printer,
  Mail,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import {
  useAdminProducts,
  useAdminCountries,
  useAdminStores,
  useAdminCreatePosOrder,
} from "@labi/shared/hooks/use-api.ts";
import type { ApiProduct, ApiPosOrder } from "@labi/shared/lib/api.ts";
import { formatPrice } from "@labi/shared/lib/products.ts";
import { Skeleton } from "@labi/shared/components/ui/skeleton.tsx";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@labi/shared/components/ui/table.tsx";

const FONT_SANS = { fontFamily: "'Montserrat', sans-serif" } as const;
const FONT_SERIF = { fontFamily: "'Cormorant Garamond', serif" } as const;

type CartItem = {
  product: ApiProduct;
  qty: number;
};

type PaymentMethod = "cash" | "bank_transfer" | "card";

export default function AdminPosPage() {
  const [countryId, setCountryId] = useState("");
  const [storeId, setStoreId] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [receipt, setReceipt] = useState<ApiPosOrder | null>(null);

  const { data: countries } = useAdminCountries();
  const { data: stores } = useAdminStores(countryId || undefined);
  const { data: productSearch, isLoading: searchLoading } = useAdminProducts({
    q: searchQuery || undefined,
    limit: 10,
    status: "active",
  });
  const createPosOrder = useAdminCreatePosOrder();

  const addToCart = (product: ApiProduct) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.product._id === product._id);
      if (existing) {
        return prev.map((i) => (i.product._id === product._id ? { ...i, qty: i.qty + 1 } : i));
      }
      return [...prev, { product, qty: 1 }];
    });
  };

  const updateQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((i) => (i.product._id === productId ? { ...i, qty: i.qty + delta } : i))
        .filter((i) => i.qty > 0),
    );
  };

  const removeItem = (productId: string) => {
    setCart((prev) => prev.filter((i) => i.product._id !== productId));
  };

  const total = cart.reduce((s, i) => s + i.product.price * i.qty, 0);

  const handleConfirmSale = () => {
    if (!storeId) {
      toast.error("Select a store first");
      return;
    }
    if (!countryId) {
      toast.error("Select a country first");
      return;
    }
    if (!cart.length) {
      toast.error("Cart is empty");
      return;
    }

    createPosOrder.mutate(
      {
        storeId,
        countryId,
        items: cart.map((i) => ({
          productId: i.product._id,
          qty: i.qty,
          unitPrice: i.product.price,
        })),
        paymentMethod,
        total,
      },
      {
        onSuccess: (order) => {
          toast.success("Sale recorded");
          setReceipt(order);
          setCart([]);
        },
        onError: (e: unknown) =>
          toast.error(e instanceof Error ? e.message : "Could not process sale"),
      },
    );
  };

  return (
    <div className="p-8 space-y-6">
      {/* Header */}
      <div>
        <p className="text-[10px] tracking-[0.3em] uppercase text-primary mb-1" style={FONT_SANS}>
          Admin
        </p>
        <h1 className="text-3xl font-light text-foreground" style={FONT_SERIF}>
          Point of Sale
        </h1>
      </div>

      {/* Store selector */}
      <div className="flex gap-3 flex-wrap">
        <div className="relative">
          <select
            value={countryId}
            onChange={(e) => {
              setCountryId(e.target.value);
              setStoreId("");
            }}
            className="checkout-input text-xs appearance-none pr-8 w-44"
          >
            <option value="">Select Country…</option>
            {countries?.map((c) => (
              <option key={c._id} value={c._id}>
                {c.name}
              </option>
            ))}
          </select>
          <ChevronDown
            size={12}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
          />
        </div>
        <div className="relative">
          <select
            value={storeId}
            onChange={(e) => setStoreId(e.target.value)}
            disabled={!countryId}
            className="checkout-input text-xs appearance-none pr-8 w-44 disabled:opacity-50"
          >
            <option value="">Select Store…</option>
            {stores?.map((s) => (
              <option key={s._id} value={s._id}>
                {s.name}
              </option>
            ))}
          </select>
          <ChevronDown
            size={12}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
          />
        </div>
      </div>

      <div className="grid lg:grid-cols-[1fr_380px] gap-6">
        {/* Product search */}
        <div className="space-y-4">
          <div className="relative">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search products by name or SKU…"
              className="checkout-input pl-9 w-full text-sm"
            />
          </div>

          {searchLoading && searchQuery && (
            <div className="bg-card border border-border divide-y divide-border">
              {[0, 1, 2].map((i) => (
                <div key={i} className="px-4 py-3 space-y-2">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
              ))}
            </div>
          )}

          {productSearch && searchQuery && (
            <div className="bg-card border border-border divide-y divide-border">
              {productSearch.items.length === 0 ? (
                <p className="px-4 py-3 text-xs text-muted-foreground" style={FONT_SANS}>
                  No products found.
                </p>
              ) : (
                productSearch.items.map((p) => (
                  <div key={p._id} className="flex items-center gap-4 px-4 py-3">
                    {p.images[0] && (
                      <img
                        src={p.images[0]}
                        alt={p.title}
                        className="w-10 h-12 object-cover bg-muted shrink-0"
                      />
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-foreground truncate" style={FONT_SANS}>
                        {p.title}
                      </p>
                      <p className="text-xs text-muted-foreground" style={FONT_SANS}>
                        SKU: {p.sku} · Stock: {Math.max(0, p.stock - p.reserved)}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-sm font-semibold text-primary" style={FONT_SANS}>
                        {formatPrice(p.price)}
                      </span>
                      <button
                        onClick={() => addToCart(p)}
                        disabled={p.stock - p.reserved <= 0}
                        className="flex items-center gap-1 bg-primary text-primary-foreground px-2.5 py-1.5 text-[10px] tracking-[0.1em] uppercase hover:bg-primary/90 disabled:opacity-40 cursor-pointer"
                        style={FONT_SANS}
                      >
                        <Plus size={11} /> Add
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {!searchQuery && (
            <p className="text-muted-foreground text-xs" style={FONT_SANS}>
              Type a product name or SKU to search the catalogue.
            </p>
          )}
        </div>

        {/* Cart + payment */}
        <div className="space-y-4">
          <div className="bg-card border border-border">
            <div className="px-4 py-3 border-b border-border flex items-center gap-2">
              <ShoppingCart size={14} className="text-primary" />
              <p
                className="text-[10px] tracking-[0.25em] uppercase font-semibold text-primary"
                style={FONT_SANS}
              >
                Cart ({cart.length})
              </p>
            </div>

            {cart.length === 0 ? (
              <p className="px-4 py-6 text-xs text-muted-foreground text-center" style={FONT_SANS}>
                Cart is empty. Search and add products.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {cart.map(({ product, qty }) => (
                  <div key={product._id} className="px-4 py-3 flex items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-foreground truncate" style={FONT_SANS}>
                        {product.title}
                      </p>
                      <p className="text-[10px] text-muted-foreground" style={FONT_SANS}>
                        {formatPrice(product.price)} each
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => updateQty(product._id, -1)}
                        className="w-6 h-6 border border-border flex items-center justify-center hover:bg-muted text-muted-foreground cursor-pointer"
                      >
                        <Minus size={10} />
                      </button>
                      <span className="w-6 text-center text-xs text-foreground" style={FONT_SANS}>
                        {qty}
                      </span>
                      <button
                        onClick={() => updateQty(product._id, 1)}
                        className="w-6 h-6 border border-border flex items-center justify-center hover:bg-muted text-muted-foreground cursor-pointer"
                      >
                        <Plus size={10} />
                      </button>
                    </div>
                    <span
                      className="text-xs font-semibold text-primary w-20 text-right"
                      style={FONT_SANS}
                    >
                      {formatPrice(product.price * qty)}
                    </span>
                    <button
                      onClick={() => removeItem(product._id)}
                      className="text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
                <div className="px-4 py-3 flex justify-between items-center">
                  <span className="text-xs text-muted-foreground" style={FONT_SANS}>
                    Total
                  </span>
                  <span className="text-lg font-semibold text-primary" style={FONT_SANS}>
                    {formatPrice(total)}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Payment method */}
          <div className="bg-card border border-border p-4 space-y-3">
            <p
              className="text-[10px] tracking-[0.25em] uppercase font-semibold text-muted-foreground"
              style={FONT_SANS}
            >
              Payment Method
            </p>
            <div className="flex gap-2">
              {(["cash", "bank_transfer", "card"] as PaymentMethod[]).map((m) => (
                <button
                  key={m}
                  onClick={() => setPaymentMethod(m)}
                  className={`flex-1 py-2 text-[10px] tracking-[0.1em] uppercase border transition-all cursor-pointer ${
                    paymentMethod === m
                      ? "border-primary bg-primary/5 text-primary font-semibold"
                      : "border-border text-muted-foreground hover:border-foreground/40"
                  }`}
                  style={FONT_SANS}
                >
                  {m.replace("_", " ")}
                </button>
              ))}
            </div>

            <button
              onClick={handleConfirmSale}
              disabled={createPosOrder.isPending || !cart.length || !storeId}
              className="w-full flex items-center justify-center gap-2 bg-primary text-primary-foreground py-3.5 text-xs tracking-[0.2em] uppercase font-semibold hover:bg-primary/90 transition-colors cursor-pointer disabled:opacity-50"
              style={FONT_SANS}
            >
              {createPosOrder.isPending ? "Processing…" : "Confirm Sale"}
            </button>
          </div>
        </div>
      </div>

      {/* Receipt */}
      {receipt && (
        <div className="bg-card border border-primary/30 p-6 space-y-4 max-w-md">
          <p
            className="text-[10px] tracking-[0.3em] uppercase text-primary font-semibold"
            style={FONT_SANS}
          >
            Sale Recorded ✓
          </p>
          <p className="text-xs text-muted-foreground" style={FONT_SANS}>
            Order ID: <span className="font-mono text-foreground">{receipt._id}</span>
          </p>
          <p className="text-xs text-muted-foreground" style={FONT_SANS}>
            Total: <span className="text-primary font-semibold">{formatPrice(receipt.total)}</span>
          </p>
          <div className="flex gap-3">
            <button
              onClick={() => window.print()}
              className="flex items-center gap-2 border border-border px-4 py-2.5 text-xs tracking-[0.1em] uppercase text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              style={FONT_SANS}
            >
              <Printer size={12} /> Print Receipt
            </button>
            <a
              href={`mailto:?subject=Labi Receipt ${receipt._id}&body=Your purchase total: ${formatPrice(receipt.total)}`}
              className="flex items-center gap-2 border border-border px-4 py-2.5 text-xs tracking-[0.1em] uppercase text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              style={FONT_SANS}
            >
              <Mail size={12} /> Email Receipt
            </a>
            <button
              onClick={() => setReceipt(null)}
              className="flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2.5 text-xs tracking-[0.1em] uppercase font-semibold hover:bg-primary/90 cursor-pointer"
              style={FONT_SANS}
            >
              New Sale
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
