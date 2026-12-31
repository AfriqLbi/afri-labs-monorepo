/**
 * Google Analytics 4 utility — consent-gated loader + typed gtag wrapper.
 *
 * The gtag script is never injected from index.html: initGtag() appends it
 * only after the visitor grants analytics consent (the labi_consent cookie —
 * see lib/cookies.ts). track()/pageView() re-check consent on every call, so
 * granting analytics mid-session starts collection with the next event, and
 * withholding consent keeps the third-party script entirely unloaded. With an
 * empty VITE_GA_MEASUREMENT_ID nothing loads at all.
 */

import { getConsent } from "./cookies.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type GtagFn = (...args: any[]) => void;

declare global {
  interface Window {
    gtag?: GtagFn;
    dataLayer?: unknown[];
  }
}

const GA_ID = import.meta.env.VITE_GA_MEASUREMENT_ID as string | undefined;

let gtagLoaded = false;

function analyticsConsented(): boolean {
  return getConsent().analytics;
}

/**
 * Loads the GA4 script and sends the config ping — but only once, and only
 * when a measurement id exists and analytics consent has been granted.
 */
export function initGtag(): void {
  if (gtagLoaded || !GA_ID || !analyticsConsented()) return;
  if (typeof window === "undefined" || typeof document === "undefined") return;
  gtagLoaded = true;
  window.dataLayer = window.dataLayer ?? [];
  const gtag: GtagFn = (...args) => {
    window.dataLayer?.push(args);
  };
  window.gtag = gtag;
  gtag("js", new Date());
  gtag("config", GA_ID, {
    send_page_view: false, // we send page_view manually on route changes
  });
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`;
  document.head.appendChild(script);
}

// ── Core ──────────────────────────────────────────────────────────────────────

/** Send a GA4 event. No-op when GA is disabled, unconsented or gtag isn't loaded. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function track(eventName: string, params?: Record<string, any>): void {
  initGtag();
  if (!GA_ID || !analyticsConsented() || !window.gtag) return;
  window.gtag("event", eventName, params);
}

/** Manually send a page_view (used by the route-change hook). */
export function pageView(path: string, title?: string): void {
  initGtag();
  if (!GA_ID || !analyticsConsented() || !window.gtag) return;
  window.gtag("event", "page_view", {
    page_path: path,
    page_title: title,
    page_location: window.location.origin + path,
  });
}

// ── Ecommerce helpers (GA4 spec) ─────────────────────────────────────────────

export type GtagItem = {
  item_id: string;
  item_name: string;
  item_category?: string;
  item_brand?: string;
  price?: number;
  quantity?: number;
};

/** Product detail page view. */
export function viewItem(item: GtagItem): void {
  track("view_item", {
    currency: "NGN",
    value: (item.price ?? 0) * (item.quantity ?? 1),
    items: [item],
  });
}

/** Add to cart. */
export function addToCart(item: GtagItem): void {
  track("add_to_cart", {
    currency: "NGN",
    value: (item.price ?? 0) * (item.quantity ?? 1),
    items: [item],
  });
}

/** Begin checkout. */
export function beginCheckout(items: GtagItem[], value: number, currency = "NGN"): void {
  track("begin_checkout", { currency, value, items });
}

/** Purchase — fired after payment is confirmed. */
export function purchase(
  transactionId: string,
  items: GtagItem[],
  value: number,
  currency = "NGN",
): void {
  track("purchase", {
    transaction_id: transactionId,
    currency,
    value,
    items,
  });
}

/** Custom event — e.g. sign_up, search, share. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function trackCustom(name: string, params?: Record<string, any>): void {
  track(name, params);
}
