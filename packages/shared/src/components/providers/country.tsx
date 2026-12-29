/**
 * CountryProvider — visitor country resolution on backend-v2's selector.
 *
 * The /:country URL segment wins when present; otherwise the scope provider's
 * persisted choice (backed by GET /selector/countries) supplies the ISO code.
 * Switching through setCountry() also switches the underlying backend scope,
 * so catalogue, prices and delivery all follow the selected country/store.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useStoreScope } from "./scope.tsx";

const STORAGE_KEY = "labi_country";
const FALLBACK = "ng";

function readStored(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function readFromPath(): string | null {
  const seg = window.location.pathname.split("/")[1] ?? "";
  return seg.length === 2 ? seg.toLowerCase() : null;
}

type CountryContextValue = {
  countryCode: string;
  setCountry: (code: string) => void;
  supported: Set<string>;
};

const CountryContext = createContext<CountryContextValue | null>(null);

export function CountryProvider({ children }: { children: ReactNode }) {
  const { countries, setCountryId } = useStoreScope();

  const supported = new Set(
    countries
      .map((c) => (c.isoCode ?? "").toLowerCase())
      .filter(Boolean),
  );

  const [countryCode, setCountryCode] = useState<string>(
    () => readFromPath() ?? readStored() ?? FALLBACK,
  );

  useEffect(() => {
    const fromPath = readFromPath();
    if (fromPath) {
      setCountryCode(fromPath);
      try {
        localStorage.setItem(STORAGE_KEY, fromPath);
      } catch {
        /* ignore */
      }
      return;
    }
    if (readStored()) return;
    const iso = countries[0]?.isoCode?.toLowerCase();
    if (iso) {
      setCountryCode(iso);
      try {
        localStorage.setItem(STORAGE_KEY, iso);
      } catch {
        /* ignore */
      }
    }
  }, [countries]);

  const setCountry = useCallback(
    (code: string) => {
      const lower = code.toLowerCase();
      setCountryCode(lower);
      try {
        localStorage.setItem(STORAGE_KEY, lower);
      } catch {
        /* ignore */
      }
      const match = countries.find(
        (c) => c.isoCode?.toLowerCase() === lower,
      );
      if (match) setCountryId(match.id);
    },
    [countries, setCountryId],
  );

  return (
    <CountryContext.Provider value={{ countryCode, setCountry, supported }}>
      {children}
    </CountryContext.Provider>
  );
}

export function useCountry(): CountryContextValue {
  const ctx = useContext(CountryContext);
  if (!ctx) throw new Error("useCountry must be used inside CountryProvider");
  return ctx;
}
