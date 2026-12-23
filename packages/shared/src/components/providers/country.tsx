/**
 * CountryProvider
 *
 * Resolves the visitor's country and makes it available via `useCountry()`.
 *
 * Resolution order:
 *  1. URL path segment `/:country/...` (read from window.location on mount)
 *  2. localStorage("labi_country") — returning visitor fast-path
 *  3. IP geolocation via ipapi.co/json/ matched against supported countries
 *  4. Fallback to "ng"
 *
 * When country is auto-detected from geo, the user is redirected to
 * `/:country/` so the URL always reflects the active country.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

const STORAGE_KEY = "labi_country";
const FALLBACK = "ng";

/** Supported country codes (lower-case ISO-2). Extend as needed. */
const SUPPORTED = new Set(["ng", "gh", "ke", "za", "gb", "us", "fr", "ca"]);

function readStored(): string | null {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v && SUPPORTED.has(v) ? v : null;
  } catch {
    return null;
  }
}

function writeStored(code: string) {
  try {
    localStorage.setItem(STORAGE_KEY, code);
  } catch {
    // ignore
  }
}

/** Extract /:country from the current path, e.g. /ng/shop → "ng". */
function readFromPath(): string | null {
  const seg = window.location.pathname.split("/")[1] ?? "";
  return seg.length === 2 && SUPPORTED.has(seg.toLowerCase())
    ? seg.toLowerCase()
    : null;
}

type CountryContextValue = {
  countryCode: string;
  setCountry: (code: string) => void;
  supported: Set<string>;
};

const CountryContext = createContext<CountryContextValue | null>(null);

export function CountryProvider({ children }: { children: ReactNode }) {
  const [countryCode, setCountryCodeState] = useState<string>(() => {
    // Synchronous initialisation — no redirects here (hydration-safe)
    return readFromPath() ?? readStored() ?? FALLBACK;
  });

  const setCountry = useCallback((code: string) => {
    const c = code.toLowerCase();
    setCountryCodeState(c);
    writeStored(c);
  }, []);

  useEffect(() => {
    // If the country was already set from path or storage, we're done.
    const fromPath = readFromPath();
    if (fromPath) {
      writeStored(fromPath);
      setCountryCodeState(fromPath);
      return;
    }
    if (readStored()) return;

    // Auto-detect via ipapi.co
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("https://ipapi.co/json/", {
          signal: AbortSignal.timeout(4000),
        });
        if (!res.ok) throw new Error("ipapi failed");
        const data = (await res.json()) as { country_code?: string };
        if (cancelled) return;
        const detected = (data.country_code ?? "").toLowerCase();
        const resolved = SUPPORTED.has(detected) ? detected : FALLBACK;
        setCountryCodeState(resolved);
        writeStored(resolved);
        // Redirect so the URL reflects the detected country
        const { pathname, search, hash } = window.location;
        // Don't redirect if the path already has a country prefix
        if (!readFromPath()) {
          const newPath = `/${resolved}${pathname === "/" ? "/" : pathname}${search}${hash}`;
          window.location.replace(newPath);
        }
      } catch {
        if (!cancelled) {
          setCountryCodeState(FALLBACK);
          writeStored(FALLBACK);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <CountryContext.Provider
      value={{ countryCode, setCountry, supported: SUPPORTED }}
    >
      {children}
    </CountryContext.Provider>
  );
}

export function useCountry(): CountryContextValue {
  const ctx = useContext(CountryContext);
  if (!ctx) throw new Error("useCountry must be used inside CountryProvider");
  return ctx;
}
