/**
 * Cookie utility — the single place every cookie read/write goes through.
 *
 * No other module in the monorepo should touch document.cookie directly.
 *
 * Categories (mirrors the storefront cookie policy page):
 *   - essential  — always written, no consent check (auth tokens, the consent
 *                  cookie itself)
 *   - functional — written only when consent includes "functional"
 *                  (country/store/currency preferences)
 *   - analytics  — written only when consent includes "analytics"
 *
 * The admin panel is an internal, authenticated tool behind a login screen
 * with no consent banner, so its functional preference cookies are written
 * without a consent check (flagged at build time via VITE_APP_ROLE=admin).
 */

export type CookieCategory = "essential" | "functional" | "analytics";

export type ConsentState = {
  essential: true;
  functional: boolean;
  analytics: boolean;
};

/** Every cookie name this monorepo writes or reads. */
export const COOKIE_NAMES = {
  consent: "labi_consent",
  countryId: "labi_country_id",
  storeId: "labi_store_id",
  countryIso: "labi_country",
  currency: "labi_currency",
  companyId: "labi_company_id",
  customerAccess: "labi_at",
  customerRefresh: "labi_rt",
  adminAccess: "labi_admin_at",
  adminRefresh: "labi_admin_rt",
} as const;

const IS_ADMIN_APP = (import.meta.env.VITE_APP_ROLE as string | undefined) === "admin";

// ── Consent ──────────────────────────────────────────────────────────────────

export function getConsent(): ConsentState {
  const raw = readCookie(COOKIE_NAMES.consent);
  if (!raw) return { essential: true, functional: false, analytics: false };
  try {
    const parsed = JSON.parse(raw) as Partial<ConsentState>;
    return {
      essential: true,
      functional: Boolean(parsed.functional),
      analytics: Boolean(parsed.analytics),
    };
  } catch {
    return { essential: true, functional: false, analytics: false };
  }
}

export function setConsent(state: Omit<ConsentState, "essential">): void {
  writeCookie(COOKIE_NAMES.consent, JSON.stringify({ essential: true, ...state }), {
    maxAgeDays: 365,
    category: "essential",
  });
  // Withdrawing functional consent must also clear any preference cookies
  // (and their legacy localStorage twins) written under an earlier grant.
  if (!state.functional) {
    for (const name of [
      COOKIE_NAMES.countryId,
      COOKIE_NAMES.storeId,
      COOKIE_NAMES.countryIso,
      COOKIE_NAMES.currency,
    ]) {
      deleteCookie(name);
      try {
        localStorage.removeItem(name);
      } catch {
        /* ignore */
      }
    }
  }
}

export function hasConsented(): boolean {
  return readCookie(COOKIE_NAMES.consent) !== null;
}

// ── Read / write / delete ───────────────────────────────────────────────────

export function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  try {
    const prefix = `${name}=`;
    for (const part of document.cookie.split(";")) {
      const pair = part.trim();
      if (pair.startsWith(prefix)) {
        const raw = pair.slice(prefix.length);
        try {
          return decodeURIComponent(raw);
        } catch {
          return raw;
        }
      }
    }
  } catch {
    /* document.cookie unavailable — treat as absent */
  }
  return null;
}

export type WriteCookieOpts = {
  maxAgeDays: number;
  sameSite?: "Lax" | "Strict" | "None";
  secure?: boolean;
  category: CookieCategory;
};

function categoryPermitted(category: CookieCategory): boolean {
  if (category === "essential") return true;
  if (IS_ADMIN_APP) return true; // internal tool, no consent banner
  const consent = getConsent();
  return category === "functional" ? consent.functional : consent.analytics;
}

export function writeCookie(name: string, value: string, opts: WriteCookieOpts): void {
  if (!categoryPermitted(opts.category)) return;
  if (typeof document === "undefined") return;
  try {
    const secure =
      opts.secure ?? (typeof location !== "undefined" && location.protocol === "https:");
    const maxAge = Math.max(0, Math.round(opts.maxAgeDays * 86_400));
    const parts = [
      `${name}=${encodeURIComponent(value)}`,
      `Max-Age=${maxAge}`,
      "path=/",
      `SameSite=${opts.sameSite ?? "Lax"}`,
    ];
    if (secure) parts.push("Secure");
    document.cookie = parts.join("; ");
  } catch {
    /* cookie store unavailable (private mode) — fail silently */
  }
}

export function deleteCookie(name: string): void {
  if (typeof document === "undefined") return;
  try {
    document.cookie = `${name}=; Max-Age=0; path=/; SameSite=Lax`;
  } catch {
    /* ignore */
  }
}
