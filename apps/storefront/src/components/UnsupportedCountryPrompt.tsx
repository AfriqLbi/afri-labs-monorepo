/**
 * UnsupportedCountryPrompt
 *
 * Shown once per browser session when the visitor's IP-detected country is not
 * in the registered countries list. Prompts them to pick an available country
 * or to continue browsing with the default country selected.
 *
 * Behaviour:
 *  - Only renders when `unsupportedCountry` is true (set by StoreScopeProvider).
 *  - Checks sessionStorage on mount; if 'labi_unsupported_country_shown' is
 *    already set, the prompt is skipped entirely for this session.
 *  - On country selection: calls setCountryId, sets the flag, closes the modal.
 *  - On "Browse anyway": calls setCountryId(countries[0].id), sets the flag,
 *    closes the modal — same fallback behaviour as before this feature.
 *  - The sessionStorage flag resets on a new browser session (tab close / restart)
 *    so returning visitors in unsupported regions will see it once per session.
 *
 * Design: dark bg-card overlay, zero border-radius (--radius: 0rem),
 * Cormorant Garamond headings, Montserrat labels, gold (text-primary) accents,
 * motion/react fade-in backdrop + slide-up panel — matching CartDrawer and
 * IosInstallPrompt patterns exactly.
 */
import { useEffect, useState, useCallback } from "react";
import { motion, AnimatePresence } from "motion/react";
import { X, Globe } from "lucide-react";
import { useStoreScope } from "@labi/shared/components/providers/scope.tsx";

const SESSION_KEY = "labi_unsupported_country_shown";

/** Derives a flag emoji from a 2-letter ISO code — same helper as CountryStoreSwitcher. */
function isoFlag(iso: string | null | undefined): string {
  if (!iso || iso.length !== 2) return "🌍";
  const BASE = 0x1f1e6;
  const upper = iso.toUpperCase();
  return String.fromCodePoint(
    BASE + (upper.charCodeAt(0) - 65),
    BASE + (upper.charCodeAt(1) - 65),
  );
}

function markShown(): void {
  try {
    sessionStorage.setItem(SESSION_KEY, "1");
  } catch {
    /* ignore — private mode */
  }
}

function wasShown(): boolean {
  try {
    return sessionStorage.getItem(SESSION_KEY) === "1";
  } catch {
    return false;
  }
}

export function UnsupportedCountryPrompt() {
  const { unsupportedCountry, unsupportedCountryName, countries, setCountryId } = useStoreScope();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!unsupportedCountry) return;
    if (wasShown()) return;
    // Small delay so it doesn't flash during initial page load
    const t = setTimeout(() => setVisible(true), 800);
    return () => clearTimeout(t);
  }, [unsupportedCountry]);

  const close = useCallback(() => {
    setVisible(false);
    markShown();
  }, []);

  const selectCountry = useCallback(
    (id: string) => {
      setCountryId(id);
      close();
    },
    [setCountryId, close],
  );

  const browseAnyway = useCallback(() => {
    if (countries.length > 0) {
      setCountryId(countries[0].id);
    }
    close();
  }, [countries, setCountryId, close]);

  // Escape key closes
  useEffect(() => {
    if (!visible) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") browseAnyway();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [visible, browseAnyway]);

  const regionLabel = unsupportedCountryName ?? "your region";

  return (
    <AnimatePresence>
      {visible && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="fixed inset-0 bg-black/75 z-[110]"
            onClick={browseAnyway}
            aria-hidden="true"
          />

          {/* Panel — slides up from bottom on mobile, centred on desktop */}
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 40 }}
            transition={{ duration: 0.35, ease: "easeOut" as const }}
            role="dialog"
            aria-modal="true"
            aria-label="Region not available"
            className="fixed bottom-0 left-0 right-0 md:bottom-auto md:top-1/2 md:left-1/2 md:-translate-x-1/2 md:-translate-y-1/2 md:max-w-md md:w-full z-[110] bg-card border border-border shadow-2xl"
          >
            {/* Gold accent line */}
            <div className="h-[2px] w-full bg-primary" />

            <div className="p-6">
              {/* Header */}
              <div className="flex items-start justify-between gap-4 mb-5">
                <div className="flex items-center gap-2.5">
                  <Globe size={16} className="text-primary shrink-0 mt-0.5" />
                  <p
                    className="text-xs tracking-[0.2em] uppercase text-foreground font-semibold"
                    style={{ fontFamily: "'Montserrat', sans-serif" }}
                  >
                    Region Not Available
                  </p>
                </div>
                <button
                  onClick={browseAnyway}
                  className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
                  aria-label="Browse anyway"
                >
                  <X size={15} />
                </button>
              </div>

              {/* Message */}
              <p
                className="text-lg font-light text-foreground leading-snug mb-2"
                style={{ fontFamily: "'Cormorant Garamond', serif" }}
              >
                We're not in {regionLabel} yet.
              </p>
              <p
                className="text-sm font-light text-muted-foreground leading-relaxed mb-6"
                style={{ fontFamily: "'Cormorant Garamond', serif" }}
              >
                Labi is currently available in select countries. Choose one below to explore what's
                available, or continue browsing — we're always expanding.
              </p>

              {/* Country list */}
              <div className="border-t border-border mb-5">
                {countries.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => selectCountry(c.id)}
                    className="w-full flex items-center gap-3 px-0 py-3.5 border-b border-border/50 last:border-b-0 text-left group cursor-pointer"
                  >
                    <span
                      className="text-lg leading-none shrink-0"
                      aria-hidden="true"
                    >
                      {isoFlag(c.isoCode)}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span
                        className="block text-xs tracking-[0.15em] uppercase text-foreground group-hover:text-primary transition-colors font-semibold"
                        style={{ fontFamily: "'Montserrat', sans-serif" }}
                      >
                        {c.name}
                      </span>
                      {c.currency && (
                        <span
                          className="block text-[10px] tracking-[0.1em] uppercase text-muted-foreground mt-0.5"
                          style={{ fontFamily: "'Montserrat', sans-serif" }}
                        >
                          {c.currency}
                        </span>
                      )}
                    </span>
                    <span
                      className="text-muted-foreground group-hover:text-primary transition-colors shrink-0"
                      aria-hidden="true"
                    >
                      →
                    </span>
                  </button>
                ))}
              </div>

              {/* Browse anyway */}
              <button
                onClick={browseAnyway}
                className="w-full border border-border text-muted-foreground py-3.5 text-[10px] tracking-[0.2em] uppercase hover:border-foreground/40 hover:text-foreground transition-colors cursor-pointer"
                style={{ fontFamily: "'Montserrat', sans-serif" }}
              >
                Browse Anyway
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

export default UnsupportedCountryPrompt;
