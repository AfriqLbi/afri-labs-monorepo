/**
 * CurrencyProvider — country-driven display currency (backend-v2 model).
 *
 * backend-v2 has no geo/FX endpoint: each country carries its own currency
 * and the catalogue returns per-variant priceMinorUnits + currency. The
 * active currency therefore follows the selected country (StoreScopeProvider)
 * with a manual override limited to enabled countries' currencies. Amounts
 * stay minor units end to end; conversion across currencies is intentionally
 * not performed (doc 19, decision D4).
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
import { useStoreScope } from "./scope.tsx";
import {
  FALLBACK_RATES,
  formatAmount as pureFormatAmount,
  getRateForCurrency,
  type CurrencyRate,
} from "../../lib/currency.ts";

export type CurrencyContextValue = {
  activeCurrency: string;
  rates: CurrencyRate[];
  enabledCurrencies: string[];
  fxBuffer: number;
  isLoading: boolean;
  staleRates: boolean;
  setCurrency: (code: string) => void;
  /** Formats a backend minor-units amount in the active currency. */
  formatAmount: (ngnKobo: number, currency?: string) => string;
};

const CurrencyContext = createContext<CurrencyContextValue | null>(null);

const OVERRIDE_KEY = "labi_currency";

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const { countries, country, currency } = useStoreScope();

  const [override, setOverride] = useState<string | null>(() => {
    try {
      return localStorage.getItem(OVERRIDE_KEY);
    } catch {
      return null;
    }
  });

  const enabledCurrencies = useMemo(() => {
    const set = new Set<string>();
    for (const c of countries) if (c.currency) set.add(c.currency);
    if (set.size === 0) set.add("NGN");
    return [...set];
  }, [countries]);

  // A country switch resets an override the new country does not allow.
  useEffect(() => {
    if (override && !enabledCurrencies.includes(override)) {
      setOverride(null);
      try {
        localStorage.removeItem(OVERRIDE_KEY);
      } catch {
        /* ignore */
      }
    }
  }, [enabledCurrencies, override]);

  const activeCurrency = useMemo(
    () =>
      override && enabledCurrencies.includes(override)
        ? override
        : (currency ?? "NGN"),
    [override, enabledCurrencies, currency],
  );

  const rates: CurrencyRate[] = useMemo(() => {
    // Rate 1 keeps the minor-units formatter honest: backend-v2 prices are
    // already expressed in the store's currency.
    return enabledCurrencies.map((code) => ({
      currency: code,
      rate: 1,
      symbol: getRateForCurrency(FALLBACK_RATES, code).symbol,
      flag: getRateForCurrency(FALLBACK_RATES, code).flag,
    }));
  }, [enabledCurrencies]);

  const setCurrency = useCallback((code: string) => {
    setOverride(code);
    try {
      localStorage.setItem(OVERRIDE_KEY, code);
    } catch {
      /* ignore */
    }
  }, []);

  const formatAmount = useCallback(
    (ngnKobo: number, currencyCode?: string): string => {
      const code = currencyCode ?? activeCurrency;
      const entry = getRateForCurrency(rates, code);
      return pureFormatAmount(ngnKobo, code, 1, 0, entry.symbol);
    },
    [activeCurrency, rates],
  );

  const value = useMemo<CurrencyContextValue>(
    () => ({
      activeCurrency,
      rates,
      enabledCurrencies,
      fxBuffer: 0,
      isLoading: false,
      staleRates: false,
      setCurrency,
      formatAmount,
    }),
    [
      activeCurrency,
      rates,
      enabledCurrencies,
      setCurrency,
      formatAmount,
    ],
  );

  return (
    <CurrencyContext.Provider value={value}>
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency(): CurrencyContextValue {
  const ctx = useContext(CurrencyContext);
  if (!ctx) {
    throw new Error("useCurrency must be used inside CurrencyProvider");
  }
  return ctx;
}
