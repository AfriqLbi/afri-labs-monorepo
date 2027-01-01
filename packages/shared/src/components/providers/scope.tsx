/**
 * StoreScopeProvider — resolves the active company / country / store that
 * backend-v2 endpoints require as scope parameters.
 *
 * The public selector endpoint (GET /api/v1/selector/countries, sent with the
 * X-Company-Id header) returns every enabled country with its stores, currency
 * and feature flags. Both apps boot from it:
 *
 *   - the storefront picks the visitor's country (path /:country, stored
 *     choice, then the first enabled country) and its first active store;
 *   - the admin panel keeps a manually chosen country + store (persisted in
 *     functional cookies via lib/cookies.ts) and exposes switchers for every
 *     operations screen.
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
import { useQuery } from "@tanstack/react-query";
import {
  getCompanyId,
  organisation,
  type FeatureFlags,
  type SelectorCountry,
  type SelectorStore,
} from "../../lib/api-v2.ts";
import { COOKIE_NAMES, deleteCookie, readCookie, writeCookie } from "../../lib/cookies.ts";

const PREF_OPTS = {
  maxAgeDays: 365,
  category: "functional",
} as const;

function readKey(name: string): string | null {
  // Cookie first (migrated store), legacy localStorage second.
  const fromCookie = readCookie(name);
  if (fromCookie) return fromCookie;
  try {
    return localStorage.getItem(name);
  } catch {
    return null;
  }
}

function writeKey(name: string, value: string | null): void {
  try {
    if (value) {
      writeCookie(name, value, PREF_OPTS);
      // Consent-gated cookie is now the only store; drop the legacy
      // localStorage twin so a stale value can never resurface.
      localStorage.removeItem(name);
    } else {
      deleteCookie(name);
      localStorage.removeItem(name);
    }
  } catch {
    /* ignore */
  }
}

type ScopeValue = {
  companyId: string | null;
  countries: SelectorCountry[];
  country: SelectorCountry | null;
  countryId: string | null;
  store: SelectorStore | null;
  storeId: string | null;
  currency: string;
  featureFlags: FeatureFlags;
  isLoading: boolean;
  setCountryId: (id: string) => void;
  setStoreId: (id: string) => void;
  /** True when the visitor's IP-detected country is not in the registered countries list. */
  unsupportedCountry: boolean;
  /** Country name from the ipapi.co response, if available. */
  unsupportedCountryName?: string;
};

const ScopeContext = createContext<ScopeValue | null>(null);

export function StoreScopeProvider({
  initialIsoCode,
  children,
}: {
  /** Storefront hint — ISO code from the /:country URL segment, if any. */
  initialIsoCode?: string;
  children: ReactNode;
}) {
  const { data, isLoading } = useQuery({
    queryKey: ["scope-selector"],
    queryFn: () => organisation.selectorCountries(),
    staleTime: 10 * 60_000,
    retry: 1,
    refetchOnWindowFocus: false,
  });

  const countries = data ?? [];
  const companyId = getCompanyId();

  const [countryId, setCountryIdState] = useState<string | null>(() =>
    readKey(COOKIE_NAMES.countryId),
  );
  const [storeId, setStoreIdState] = useState<string | null>(() => readKey(COOKIE_NAMES.storeId));
  const [unsupportedCountry, setUnsupportedCountry] = useState(false);
  const [unsupportedCountryName, setUnsupportedCountryName] = useState<string | undefined>(
    undefined,
  );

  useEffect(() => {
    if (countries.length === 0) return;
    const known = countries.some((c) => c.id === countryId);
    if (known) return;

    // Automatic detection (doc 19 §5.4): suggest a country from the visitor's
    // IP, match it against enabled countries, then fall back to the first
    // enabled country. No redirect, no URL rewriting — pages stay unchanged.
    const apply = (country: SelectorCountry) => {
      setCountryIdState(country.id);
      writeKey(COOKIE_NAMES.countryId, country.id);
      const firstStore = country.stores?.[0] ?? null;
      setStoreIdState(firstStore?.id ?? null);
      writeKey(COOKIE_NAMES.storeId, firstStore?.id ?? null);
    };

    const storedIso = readKey(COOKIE_NAMES.countryIso);

    const byStoredIso = storedIso
      ? countries.find((c) => c.isoCode?.toLowerCase() === storedIso)
      : undefined;
    if (byStoredIso) {
      apply(byStoredIso);
      return;
    }

    const byPathIso = initialIsoCode
      ? countries.find((c) => c.isoCode?.toLowerCase() === initialIsoCode.toLowerCase())
      : undefined;
    if (byPathIso) {
      apply(byPathIso);
      return;
    }

    let cancelled = false;
    (async () => {
      let detected: SelectorCountry | undefined;
      let detectedName: string | undefined;
      try {
        const res = await fetch("https://ipapi.co/json/", {
          signal: AbortSignal.timeout(4000),
        });
        if (res.ok) {
          const data = (await res.json()) as { country_code?: string; country_name?: string };
          const iso = (data.country_code ?? "").toLowerCase();
          detectedName = data.country_name;
          if (iso) {
            detected = countries.find((c) => c.isoCode?.toLowerCase() === iso);
          }
        }
      } catch {
        /* offline or blocked — fall back below */
      }
      if (cancelled) return;
      if (detected === undefined) {
        setUnsupportedCountry(true);
        setUnsupportedCountryName(detectedName);
      }
      apply(detected ?? countries[0]);
    })();

    return () => {
      cancelled = true;
    };
  }, [countries, countryId, initialIsoCode]);

  const country = useMemo(
    () => countries.find((c) => c.id === countryId) ?? null,
    [countries, countryId],
  );

  const store = useMemo(() => {
    if (!country) return null;
    return country.stores.find((s) => s.id === storeId) ?? country.stores[0] ?? null;
  }, [country, storeId]);

  const setCountryId = useCallback(
    (id: string) => {
      setCountryIdState(id);
      writeKey(COOKIE_NAMES.countryId, id);
      const next = countries.find((c) => c.id === id);
      const first = next?.stores?.[0]?.id ?? null;
      setStoreIdState(first);
      writeKey(COOKIE_NAMES.storeId, first);
      if (next?.isoCode) {
        writeKey(COOKIE_NAMES.countryIso, next.isoCode.toLowerCase());
      }
    },
    [countries],
  );

  const setStoreId = useCallback((id: string) => {
    setStoreIdState(id);
    writeKey(COOKIE_NAMES.storeId, id);
  }, []);

  const value = useMemo<ScopeValue>(
    () => ({
      companyId,
      countries,
      country,
      countryId: country?.id ?? null,
      store,
      storeId: store?.id ?? null,
      currency: country?.currency ?? "NGN",
      featureFlags: country?.featureFlags ?? {},
      isLoading,
      setCountryId,
      setStoreId,
      unsupportedCountry,
      unsupportedCountryName,
    }),
    [
      companyId,
      countries,
      country,
      store,
      isLoading,
      setCountryId,
      setStoreId,
      unsupportedCountry,
      unsupportedCountryName,
    ],
  );

  return <ScopeContext.Provider value={value}>{children}</ScopeContext.Provider>;
}

export function useStoreScope(): ScopeValue {
  const ctx = useContext(ScopeContext);
  if (!ctx) throw new Error("useStoreScope must be used inside StoreScopeProvider");
  return ctx;
}
