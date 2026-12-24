/**
 * CartProvider — storefront cart bound to backend-v2's cart endpoints.
 *
 * backend-v2 stores only { variantId, storeProductId, qty } per cart line, so
 * the display data (name, image, price, size attributes) is mirrored locally
 * whenever a product is added and re-joined with the server cart on every
 * read. The mirror lives in localStorage so a refresh keeps rendering titles
 * and images without extra catalogue round-trips.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  cart as apiCart,
  saveGuestJwt,
  getOrCreateSessionId,
  type CreateOrderResult,
  type DeliveryAddress,
} from "../lib/api.ts";
import { useStoreScope } from "../components/providers/scope.tsx";

export type CartDisplayMeta = {
  productId: string;
  title: string;
  image: string | null;
  unitPriceMinorUnits: number | null;
  currency: string | null;
  sku?: string;
  attributes?: Record<string, string>;
  slug?: string | null;
};

export type CartLine = CartDisplayMeta & {
  variantId: string;
  qty: number;
};

type CartContextValue = {
  lines: CartLine[];
  count: number;
  subtotalMinorUnits: number;
  currency: string | null;
  couponCode: string | null;
  isLoading: boolean;
  isOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  addLine: (meta: CartDisplayMeta, variantId: string, qty?: number) => Promise<void>;
  updateQty: (variantId: string, qty: number) => Promise<void>;
  removeLine: (variantId: string) => Promise<void>;
  clear: () => Promise<void>;
  applyCoupon: (code: string) => Promise<void>;
  removeCoupon: () => Promise<void>;
  checkout: (dto: {
    guestEmail?: string;
    deliveryFee?: number;
    deliveryMethod?: string;
    deliveryAddress?: DeliveryAddress;
    notes?: string;
    loyaltyPointsToRedeem?: number;
    loyaltyRedemptionRateMinorUnits?: number;
  }) => Promise<CreateOrderResult>;
};

const CartContext = createContext<CartContextValue | null>(null);
const META_KEY = "labi_cart_meta";

type MetaMap = Record<string, CartDisplayMeta>;

function readMeta(): MetaMap {
  try {
    const raw = localStorage.getItem(META_KEY);
    return raw ? (JSON.parse(raw) as MetaMap) : {};
  } catch {
    return {};
  }
}

function writeMeta(map: MetaMap): void {
  try {
    localStorage.setItem(META_KEY, JSON.stringify(map));
  } catch {
    /* ignore */
  }
}

function rememberMeta(variantId: string, meta: CartDisplayMeta): MetaMap {
  const map = readMeta();
  map[variantId] = meta;
  // Keep the mirror bounded — drop entries not seen for a long time.
  const keys = Object.keys(map);
  if (keys.length > 80) delete map[keys[0]];
  writeMeta(map);
  return map;
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { storeId, countryId } = useStoreScope();
  const [serverItems, setServerItems] = useState<
    { variantId: string; storeProductId: string; qty: number }[]
  >([]);
  const [couponCode, setCouponCode] = useState<string | null>(null);
  const [isOpen, setOpen] = useState(false);
  const [isLoading, setLoading] = useState(false);
  const qc = useQueryClient();

  const refresh = useCallback(async () => {
    if (!storeId || !countryId) return;
    setLoading(true);
    try {
      const cart = await apiCart.get(storeId, countryId);
      setServerItems(cart?.items ?? []);
      setCouponCode(cart?.couponCode ?? null);
    } catch {
      setServerItems([]);
    } finally {
      setLoading(false);
    }
  }, [storeId, countryId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const lines: CartLine[] = useMemo(() => {
    const meta = readMeta();
    return serverItems
      .filter((item) => Boolean(item.variantId))
      .map((item) => {
        const m =
          meta[item.variantId] ??
          ({
            productId: item.storeProductId,
            title: "Item",
            image: null,
            unitPriceMinorUnits: null,
            currency: null,
          } satisfies CartDisplayMeta);
        return {
          ...m,
          variantId: item.variantId,
          qty: item.qty,
        };
      });
  }, [serverItems]);

  const subtotalMinorUnits = lines.reduce((sum, line) => {
    const price = line.unitPriceMinorUnits ?? 0;
    return sum + price * line.qty;
  }, 0);

  const currency = lines.find((l) => l.currency)?.currency ?? null;

  const addLine = useCallback(
    async (meta: CartDisplayMeta, variantId: string, qty = 1) => {
      if (!storeId || !countryId) return;
      await apiCart.addItem({
        storeId,
        countryId,
        variantId,
        storeProductId: meta.productId,
        qty,
      });
      rememberMeta(variantId, meta);
      await refresh();
      setOpen(true);
    },
    [storeId, countryId, refresh],
  );

  const updateQty = useCallback(
    async (variantId: string, qty: number) => {
      const meta = readMeta()[variantId];
      if (!storeId || !countryId || !meta) return;
      if (qty <= 0) {
        await apiCart.removeItem(storeId, variantId);
      } else {
        // backend-v2 has no qty-update route — remove and re-add the new qty.
        await apiCart.removeItem(storeId, variantId);
        await apiCart.addItem({
          storeId,
          countryId,
          variantId,
          storeProductId: meta.productId,
          qty,
        });
      }
      await refresh();
    },
    [storeId, countryId, refresh],
  );

  const removeLine = useCallback(
    async (variantId: string) => {
      if (!storeId) return;
      await apiCart.removeItem(storeId, variantId);
      await refresh();
    },
    [storeId, refresh],
  );

  const clear = useCallback(async () => {
    // backend-v2 clears the cart implicitly at checkout; drop lines one by one.
    for (const item of serverItems) {
      try {
        if (storeId) await apiCart.removeItem(storeId, item.variantId);
      } catch {
        /* keep clearing */
      }
    }
    await refresh();
  }, [serverItems, storeId, refresh]);

  const applyCoupon = useCallback(
    async (code: string) => {
      if (!storeId) return;
      await apiCart.applyCoupon(storeId, code);
      await refresh();
    },
    [storeId, refresh],
  );

  const removeCoupon = useCallback(async () => {
    if (!storeId) return;
    await apiCart.removeCoupon(storeId);
    await refresh();
  }, [storeId, refresh]);

  const checkout = useCallback(
    async (dto: Parameters<CartContextValue["checkout"]>[0]) => {
      if (!storeId || !countryId)
        throw new Error("Store scope is not ready yet");
      const result = await apiCart.checkout({
        sessionId: getOrCreateSessionId(),
        couponCode: couponCode ?? undefined,
        ...dto,
      });
      const orderId =
        (result.orderId as string | undefined) ??
        (result.order as { _id?: string } | undefined)?._id ??
        "";
      const guestJwt = result.guestJwt as string | undefined;
      if (orderId && guestJwt) saveGuestJwt(orderId, guestJwt);
      setServerItems([]);
      qc.invalidateQueries({ queryKey: ["order"] });
      return result;
    },
    [storeId, countryId, couponCode, qc],
  );

  const value = useMemo<CartContextValue>(
    () => ({
      lines,
      count: lines.reduce((n, l) => n + l.qty, 0),
      subtotalMinorUnits,
      currency,
      couponCode,
      isLoading,
      isOpen,
      openCart: () => setOpen(true),
      closeCart: () => setOpen(false),
      addLine,
      updateQty,
      removeLine,
      clear,
      applyCoupon,
      removeCoupon,
      checkout,
    }),
    [
      lines,
      subtotalMinorUnits,
      currency,
      couponCode,
      isLoading,
      isOpen,
      addLine,
      updateQty,
      removeLine,
      clear,
      applyCoupon,
      removeCoupon,
      checkout,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
}
