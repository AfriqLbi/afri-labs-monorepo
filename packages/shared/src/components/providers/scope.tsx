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
 *     localStorage) and exposes switchers for every operations screen.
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

const KEYS = {
  country: "labi_country_id",
  store: "labi_store_id",
};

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
};

const ScopeContext = createContext<ScopeValue | null>(null);

function readKey(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeKey(key: string, value: string | null): void {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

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
    readKey(KEYS.country),
  );
  const [storeId, setStoreIdState] = useState<string | null>(() =>
    readKey(KEYS.store),
  );

  useEffect(() => {
    if (countries.length === 0) return;
    const known = countries.some((c) => c.id === countryId);
    if (known) return;

    const byIso = initialIsoCode
      ? countries.find(
          (c) =>
            c.isoCode?.toLowerCase() === initialIsoCode.toLowerCase(),
        )
      : undefined;
    const preferred = byIso ?? countries[0];
    setCountryIdState(preferred.id);
    writeKey(KEYS.country, preferred.id);
    const firstStore = preferred.stores?.[0] ?? null;
    setStoreIdState(firstStore?.id ?? null);
    writeKey(KEYS.store, firstStore?.id ?? null);
  }, [countries, countryId, initialIsoCode]);

  const country = useMemo(
    () => countries.find((c) => c.id === countryId) ?? null,
    [countries, countryId],
  );

  const store = useMemo(() => {
    if (!country) return null;
    return country.stores.find((s) => s.id === storeId) ?? country.stores[0] ?? null;
  }, [country, storeId]);

  const setCountryId = useCallback((id: string) => {
    setCountryIdState(id);
    writeKey(KEYS.country, id);
    const next = countries.find((c) => c.id === id);
    const first = next?.stores?.[0]?.id ?? null;
    setStoreIdState(first);
    writeKey(KEYS.store, first);
  }, [countries]);

  const setStoreId = useCallback((id: string) => {
    setStoreIdState(id);
    writeKey(KEYS.store, id);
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
    }),
    [
      companyId,
      countries,
      country,
      store,
      isLoading,
      setCountryId,
      setStoreId,
    ],
  );

  return (
    <ScopeContext.Provider value={value}>{children}</ScopeContext.Provider>
  );
}

export function useStoreScope(): ScopeValue {
  const ctx = useContext(ScopeContext);
  if (!ctx)
    throw new Error("useStoreScope must be used inside StoreScopeProvider");
  return ctx;
}
