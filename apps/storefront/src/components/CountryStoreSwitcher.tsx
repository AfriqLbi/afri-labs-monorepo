/**
 * CountryStoreSwitcher — compact country + store picker in the storefront
 * header (top bar, right side, before the cart icon).
 *
 * Shows the active country flag + store name (e.g. 🇳🇬 Lagos) and opens a
 * compact dropdown listing every country, each expandable to its stores.
 * Selecting a country auto-selects its first store; selecting a store sets
 * both. Choices persist through StoreScopeProvider's functional cookies
 * (labi_country_id / labi_store_id). Renders nothing when only one country
 * with one store exists.
 *
 * Design constraints (match the existing currency switcher exactly):
 *  - bg-card, border-border, text-muted-foreground / text-primary tokens only
 *  - font-family: 'Montserrat', sans-serif
 *  - text-[10px] tracking-[0.2em] uppercase labels
 *  - zero border-radius, motion/react dropdown animation
 */

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ChevronDown } from "lucide-react";
import { useStoreScope } from "@labi/shared/components/providers/scope.tsx";

function isoFlag(iso: string | null | undefined): string {
  if (!iso || iso.length !== 2) return "🌍";
  const A = 65;
  const BASE = 0x1f1e6;
  const upper = iso.toUpperCase();
  return String.fromCodePoint(BASE + (upper.charCodeAt(0) - A), BASE + (upper.charCodeAt(1) - A));
}

export default function CountryStoreSwitcher() {
  const { countries, country, store, setCountryId, setStoreId, isLoading } = useStoreScope();

  const [open, setOpen] = useState(false);
  const [expandedCountryId, setExpandedCountryId] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  // Close on outside click (same pattern as the language switcher)
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  // Nothing to switch between — stay out of the header entirely.
  if (isLoading || countries.length === 0) return null;
  if (countries.length === 1 && (countries[0].stores?.length ?? 0) <= 1) {
    return null;
  }

  const label = store?.name ?? country?.name ?? "Select store";

  const selectCountry = (id: string) => {
    // Selecting a country also selects its first active store.
    setCountryId(id);
    setExpandedCountryId(id);
  };

  return (
    <div ref={rootRef} className="relative">
      {/* Trigger */}
      <button
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Store: ${label}. Click to change country or store.`}
        className="flex items-center gap-1.5 text-[10px] tracking-[0.2em] uppercase text-muted-foreground hover:text-primary transition-colors cursor-pointer"
        style={{ fontFamily: "'Montserrat', sans-serif" }}
      >
        <span aria-hidden="true">{isoFlag(country?.isoCode)}</span>
        <span className="max-w-[9rem] truncate">{label}</span>
      </button>

      {/* Dropdown — countries, each expandable to its stores */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18, ease: "easeOut" as const }}
            role="listbox"
            aria-label="Select country and store"
            className="absolute right-0 top-full mt-2 z-50 bg-card border border-border min-w-[13rem] py-1 max-h-80 overflow-y-auto"
          >
            {countries.map((c) => {
              const isExpanded = expandedCountryId === c.id;
              const isActiveCountry = c.id === country?.id;
              return (
                <div key={c.id}>
                  <button
                    onClick={() => selectCountry(c.id)}
                    className={[
                      "w-full flex items-center gap-2.5 px-4 py-2.5 cursor-pointer",
                      "text-[10px] tracking-[0.2em] uppercase transition-colors text-left",
                      isActiveCountry
                        ? "text-primary"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted/40",
                    ].join(" ")}
                    style={{ fontFamily: "'Montserrat', sans-serif" }}
                  >
                    <span aria-hidden="true">{isoFlag(c.isoCode)}</span>
                    <span className="flex-1">{c.name}</span>
                    <ChevronDown
                      size={12}
                      className={`shrink-0 transition-transform ${isExpanded ? "rotate-180" : ""}`}
                    />
                  </button>
                  {isExpanded &&
                    (c.stores ?? []).map((s) => (
                      <button
                        key={s.id}
                        role="option"
                        aria-selected={s.id === store?.id}
                        onClick={() => {
                          setCountryId(c.id);
                          setStoreId(s.id);
                          setOpen(false);
                        }}
                        className={[
                          "w-full flex items-center gap-2.5 pl-10 pr-4 py-2 cursor-pointer",
                          "text-[10px] tracking-[0.2em] uppercase transition-colors text-left",
                          s.id === store?.id
                            ? "text-primary"
                            : "text-muted-foreground hover:text-foreground hover:bg-muted/40",
                        ].join(" ")}
                        style={{ fontFamily: "'Montserrat', sans-serif" }}
                      >
                        <span className="flex-1">{s.name}</span>
                        {s.id === store?.id && (
                          <span className="w-1.5 h-1.5 bg-primary shrink-0" aria-hidden="true" />
                        )}
                      </button>
                    ))}
                </div>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
