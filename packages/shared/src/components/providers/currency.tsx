/**
 * CurrencyProvider — display currency for the storefront.
 *
 * backend-v2 has no geo/FX endpoint: each Country carries its own currency and
 * the catalogue returns per-variant `priceMinorUnits` + `currency`. The active
 * currency therefore follows the selected country (StoreScopeProvider), with a
 * manual override limited to the currencies of enabled countries. Amounts are
 * always minor units, matching the backend's pricing records.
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
import { formatAmount as pureFormatAmount, type CurrencyRate } from "../../lib/currency.ts";

const SYMBOLS: Record<string, string> = {
  NGN: "₦",
  USD: "$",
  GBP: "£",
  EUR: "€",
  GHS: "₵",
  KES: "KSh",
  ZAR: "R",
};

export type CurrencyContextValue = {
  activeCurrency: string;
  rates: CurrencyRate[];
  enabledCurrencies: string[];
  fxBuffer: number;
  isLoading: boolean;
  staleRates: boolean;
  setCurrency: (code: string) => void;
  /** Format a backend minor-units amount in the active currency. */
  formatAmount: (minorUnits: number, currency?: string) => string;
};

const CurrencyContext = createContext<CurrencyContextValue | null>(null);

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const { countries, country, currency } = useStoreScope();
  const [override, setOverride] = useState<string | null>(() => {
    try {
      return localStorage.getItem("labi_currency");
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

  const activeCurrency = useMemo(() => {
    if (override && enabledCurrencies.includes(override)) return override;
    return currency ?? "NGN";
  }, [override, enabledCurrencies, currency]);

  useEffect(() => {
    // Country switches reset any stale override that the new country forbids.
    if (override && !enabledCurrencies.includes(override)) setOverride(null);
  }, [enabledCurrencies, override]);

  const setCurrency = useCallback((code: string) => {
    setOverride(code);
    try {
      localStorage.setItem("labi_currency", code);
    } catch {
      /* ignore */
    }
  }, []);

  const rates: CurrencyRate[] = enabledCurrencies.map((code) => ({
    currency: code,
    rate: code === activeCurrency ? 1 : 1,
    symbol: SYMBOLS[code] ?? code,
    flag: "",
  }));

  const formatAmount = useCallback(
    (minorUnits: number, currencyCode?: string): string => {
      const code = currencyCode ?? activeCurrency;
      const symbol = SYMBOLS[code] ?? code;
      return pureFormatAmount(minorUnits, code, 1, 0, symbol);
    },
    [activeCurrency],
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
    [activeCurrency, rates, enabledCurrencies, setCurrency, formatAmount],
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
