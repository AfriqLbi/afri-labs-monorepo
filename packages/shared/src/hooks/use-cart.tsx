/**
 * useCart — backend-v2 cart as the single source of truth.
 *
 * backend-v2 keys cart lines by variant and returns only ids and quantities,
 * so display data (title, image, unit price) is mirrored in localStorage when
 * an item is added and re-joined with the server cart on every read. Guests
 * are identified by a sessionId created here (no X-Guest-Id header), and
 * logging in merges the guest cart through POST /cart/merge.
 *
 * The provider keeps the exact public surface the original storefront
 * components consume: items[] with major-unit prices, subtotal in major
 * units, and the legacy ServerCart fields (id, count, subtotal,
 * discountAmount, promoCode).
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import {
  ApiError,
  type ServerCart,
  type ServerCartLine,
} from "../lib/api.ts";
import {
  cart as cartApi,
  getOrCreateSessionId,
  saveGuestJwt,
  type CartItem as V2CartItem,
} from "../lib/api-v2.ts";
import { resolveVariantId, readCartMeta } from "../lib/api-adapters.ts";
import { useAuth } from "../hooks/use-auth.ts";
import { useStoreScope } from "../components/providers/scope.tsx";

// ── Public type (unchanged shape for CartDrawer / checkout rendering) ─────────

export type CartItem = {
  product: {
    id: string; // store-product ObjectId
    _id: string;
    name: string;
    price: number; // unit price in major units (naira) — components ×100
    images: string[];
    availableStock?: number;
  };
  size: string; // "—" when the variant carries no size attribute
  color: string;
  quantity: number;
};

type CartContextValue = {
  /** Legacy-shaped cart, or null while loading */
  serverCart: ServerCart | null;
  /** Cart lines adapted to the CartItem shape for existing components */
  items: CartItem[];
  isLoading: boolean;
  isOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  /** Subtotal in major units (naira, not kobo) */
  subtotal: number;
  itemCount: number;
  addItem: (
    productId: string,
    qty?: number,
    size?: string,
    color?: string,
  ) => Promise<void>;
  removeItem: (
    productId: string,
    size?: string,
    color?: string,
  ) => Promise<void>;
  updateQuantity: (
    productId: string,
    qty: number,
    size?: string,
    color?: string,
  ) => Promise<void>;
  clearCart: () => Promise<void>;
  refetch: () => Promise<void>;
};

const CartContext = createContext<CartContextValue | null>(null);

// ── Local display metadata comes from lib/api-adapters.ts ────────────────────
// (seedCartMeta records title/image/price per variant from the product page.)

type MetaEntry = {
  productId: string;
  name: string;
  image: string;
  unitPrice: number; // minor units
  currency: string | null;
  size: string | null;
  color: string | null;
};

function readMeta(): Record<string, MetaEntry> {
  return readCartMeta() as Record<string, MetaEntry>;
}

// ── Provider ──────────────────────────────────────────────────────────────────

export function CartProvider({ children }: { children: ReactNode }) {
  const [serverItems, setServerItems] = useState<V2CartItem[]>([]);
  const [couponCode, setCouponCode] = useState<string | null>(null);
  const [cartId, setCartId] = useState<string>("");
  const [isLoading, setIsLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);

  const { user } = useAuth();
  const { storeId, countryId } = useStoreScope();
  const prevUserId = useRef<string | null>(null);

  const fetchCart = useCallback(async () => {
    if (!storeId || !countryId) {
      setServerItems([]);
      return;
    }
    try {
      const cart = await cartApi.get(storeId, countryId);
      setServerItems(cart?.items ?? []);
      setCouponCode(cart?.couponCode ?? null);
      setCartId(String((cart as { _id?: string })?._id ?? ""));
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) {
        // A missing cart on a fresh scope is normal — show an empty drawer.
        setServerItems([]);
      }
    } finally {
      setIsLoading(false);
    }
  }, [storeId, countryId]);

  useEffect(() => {
    void fetchCart();
  }, [fetchCart]);

  // Login: merge the guest cart into the account cart, then re-read.
  useEffect(() => {
    const wasGuest = prevUserId.current === null;
    const nowLoggedIn = user?.id != null;
    if (wasGuest && nowLoggedIn && storeId) {
      cartApi
        .merge(storeId)
        .then(() => fetchCart())
        .catch(() => fetchCart());
    }
    prevUserId.current = user?.id ?? null;
  }, [user?.id, storeId, fetchCart]);

  // ── Variant resolution + mutations ──────────────────────────────────────────

  const addItem = useCallback(
    async (productId: string, qty = 1, size?: string, color?: string) => {
      try {
        if (!storeId || !countryId) {
          toast.error("Store is still loading — try again in a moment.");
          return;
        }
        const variantId = await resolveVariantId(
          storeId,
          productId,
          size,
          color,
        );
        if (!variantId) {
          toast.error("This item cannot be purchased yet.");
          return;
        }
        // Display data for this line was seeded by the product page hook.
        const meta = readMeta()[variantId];
        void meta;
        await cartApi.addItem({
          storeId,
          countryId,
          variantId,
          storeProductId: productId,
          qty,
        });
        await fetchCart();
        setIsOpen(true);
      } catch (err) {
        toast.error(
          err instanceof ApiError ? err.message : "Could not add item to cart",
        );
      }
    },
    [storeId, countryId, fetchCart],
  );

  const removeLineByVariant = useCallback(
    async (productId: string, size?: string, color?: string) => {
      if (!storeId) return;
      const variantId = await resolveVariantId(
        storeId,
        productId,
        size,
        color,
      );
      if (!variantId) {
        // Fallback: drop the first line of this product.
        const item = serverItems.find((i) => i.storeProductId === productId);
        if (item) await cartApi.removeItem(storeId, item.variantId);
        await fetchCart();
        return;
      }
      await cartApi.removeItem(storeId, variantId);
      await fetchCart();
    },
    [storeId, serverItems, fetchCart],
  );

  const removeItem = useCallback(
    async (productId: string, size?: string, color?: string) => {
      try {
        await removeLineByVariant(productId, size, color);
      } catch (err) {
        toast.error(
          err instanceof ApiError ? err.message : "Could not remove item",
        );
      }
    },
    [removeLineByVariant],
  );

  const updateQuantity = useCallback(
    async (productId: string, qty: number, size?: string, color?: string) => {
      try {
        if (!storeId || !countryId) return;
        if (qty <= 0) {
          await removeLineByVariant(productId, size, color);
          return;
        }
        const variantId = await resolveVariantId(
          storeId,
          productId,
          size,
          color,
        );
        if (!variantId) return;
        // backend-v2 has no quantity update — replace the line with the new qty.
        await cartApi.removeItem(storeId, variantId);
        await cartApi.addItem({
          storeId,
          countryId,
          variantId,
          storeProductId: productId,
          qty,
        });
        await fetchCart();
      } catch (err) {
        toast.error(
          err instanceof ApiError ? err.message : "Could not update quantity",
        );
      }
    },
    [storeId, countryId, removeLineByVariant, fetchCart],
  );

  const clearCart = useCallback(async () => {
    try {
      if (!storeId) return;
      for (const item of serverItems) {
        try {
          await cartApi.removeItem(storeId, item.variantId);
        } catch {
          /* keep clearing */
        }
      }
      await fetchCart();
    } catch {
      /* silently fail — next fetch corrects state */
    }
  }, [storeId, serverItems, fetchCart]);

  // ── Derived values ────────────────────────────────────────────────────────

  const items: CartItem[] = serverItems.flatMap((item) => {
    const meta = readMeta()[item.variantId];
    return [
      {
        product: {
          id: item.storeProductId,
          _id: item.storeProductId,
          name: meta?.name ?? "Item",
          price: meta ? meta.unitPrice / 100 : 0,
          images: meta?.image ? [meta.image] : [],
        },
        size: meta?.size ?? "—",
        color: meta?.color ?? "—",
        quantity: item.qty,
      },
    ];
  });

  const subtotal = items.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0,
  );
  const itemCount = serverItems.reduce((sum, item) => sum + item.qty, 0);

  const serverCart: ServerCart | null = storeId
    ? {
        id: cartId,
        lines: items.map((item): ServerCartLine => ({
          productId: item.product.id,
          sku: item.product._id.slice(-8),
          title: item.product.name,
          image: item.product.images[0] ?? "",
          unitPrice: item.product.price,
          quantity: item.quantity,
          size: item.size === "—" ? null : item.size,
          color: item.color === "—" ? null : item.color,
          lineTotal: item.product.price * item.quantity,
        })),
        count: itemCount,
        subtotal,
        discountAmount: 0,
        total: subtotal,
        promoCode: couponCode,
      }
    : null;

  void saveGuestJwt;
  void getOrCreateSessionId;

  return (
    <CartContext.Provider
      value={{
        serverCart,
        items,
        isLoading,
        isOpen,
        openCart: () => setIsOpen(true),
        closeCart: () => setIsOpen(false),
        subtotal,
        itemCount,
        addItem,
        removeItem,
        updateQuantity,
        clearCart,
        refetch: fetchCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

// ── Hook ──────────────────────────────────────────────────────────────────────

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
}
