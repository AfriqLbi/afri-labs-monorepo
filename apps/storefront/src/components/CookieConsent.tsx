/**
 * CookieConsent
 *
 * Shown once per browser until the user accepts, declines, or saves explicit
 * preferences. Consent state lives in the essential `labi_consent` cookie
 * (see packages/shared/src/lib/cookies.ts — the single cookie utility).
 *
 *   - "Accept All"     → functional: true,  analytics: true
 *   - "Essential Only" → functional: false, analytics: false
 *   - "Manage Preferences" expands an inline panel where Functional and
 *     Analytics can be toggled individually; Essential stays locked on.
 */
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Link } from "react-router-dom";
import { Cookie, X } from "lucide-react";
import { getConsent, hasConsented, setConsent } from "@labi/shared/lib/cookies";
import { initGtag } from "@labi/shared/lib/analytics";

type Toggles = { functional: boolean; analytics: boolean };

function Toggle({
  label,
  description,
  checked,
  locked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  locked?: boolean;
  onChange?: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      disabled={locked}
      onClick={() => onChange?.(!checked)}
      className="w-full flex items-start justify-between gap-4 py-2.5 border-b border-border/40 last:border-b-0 cursor-pointer disabled:cursor-default text-left"
      aria-pressed={checked}
    >
      <span>
        <span
          className="block text-[10px] tracking-[0.2em] uppercase text-foreground font-semibold"
          style={{ fontFamily: "'Montserrat', sans-serif" }}
        >
          {label}
        </span>
        <span
          className="block text-xs font-light text-muted-foreground leading-relaxed mt-1"
          style={{ fontFamily: "'Cormorant Garamond', serif" }}
        >
          {description}
        </span>
      </span>
      <span
        className={`shrink-0 mt-0.5 w-8 h-4 border flex items-center px-0.5 transition-colors ${
          checked ? "border-primary" : "border-border"
        }`}
      >
        <span
          className={`w-3 h-3 transition-transform ${
            checked ? "translate-x-4 bg-primary" : "translate-x-0 bg-muted-foreground/40"
          }`}
        />
      </span>
    </button>
  );
}

export function CookieConsent() {
  const [visible, setVisible] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [prefs, setPrefs] = useState<Toggles>(() => {
    const consent = getConsent();
    return { functional: consent.functional, analytics: consent.analytics };
  });

  useEffect(() => {
    // Short delay so it doesn't flash during SSR hydration or initial paint
    const t = setTimeout(() => {
      if (!hasConsented()) setVisible(true);
    }, 1200);
    return () => clearTimeout(t);
  }, []);

  const applyConsent = (toggles: Toggles) => {
    setConsent({ functional: toggles.functional, analytics: toggles.analytics });
    // Load GA4 immediately when analytics is granted, instead of waiting
    // for the next route change to call pageView().
    if (toggles.analytics) initGtag();
    setVisible(false);
  };

  const acceptAll = () => {
    applyConsent({ functional: true, analytics: true });
  };

  const essentialOnly = () => {
    applyConsent({ functional: false, analytics: false });
  };

  const savePreferences = () => {
    applyConsent(prefs);
  };

  return (
    <AnimatePresence>
      {visible && (
        <>
          {/* Subtle backdrop blur on mobile so banner stands out */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/10 z-[90] pointer-events-none md:hidden"
          />

          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 40 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
            role="dialog"
            aria-live="polite"
            aria-label="Cookie consent"
            className="fixed bottom-0 left-0 right-0 md:bottom-6 md:left-6 md:right-auto md:max-w-md z-[100] bg-card border border-border shadow-2xl"
          >
            {/* Gold accent line */}
            <div className="h-[2px] w-full bg-primary" />

            <div className="p-6">
              {/* Header */}
              <div className="flex items-start justify-between gap-4 mb-4">
                <div className="flex items-center gap-2.5">
                  <Cookie size={16} className="text-primary shrink-0 mt-0.5" />
                  <p
                    className="text-xs tracking-[0.2em] uppercase text-foreground font-semibold"
                    style={{ fontFamily: "'Montserrat', sans-serif" }}
                  >
                    Cookies & Privacy
                  </p>
                </div>
                <button
                  onClick={essentialOnly}
                  className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
                  aria-label="Dismiss"
                >
                  <X size={15} />
                </button>
              </div>

              {/* Body */}
              <p
                className="text-sm font-light text-muted-foreground leading-relaxed mb-5"
                style={{ fontFamily: "'Cormorant Garamond', serif" }}
              >
                We use <strong className="text-foreground font-normal">essential cookies</strong>{" "}
                (always on) to keep your session secure and your cart intact.{" "}
                <strong className="text-foreground font-normal">Functional cookies</strong> (opt-in)
                remember your country, store and currency preferences.{" "}
                <strong className="text-foreground font-normal">Analytics cookies</strong> (opt-in)
                collect GA4 usage data so we can make LABI better.
              </p>

              {/* Manage preferences — inline expansion */}
              <AnimatePresence initial={false}>
                {expanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.25, ease: "easeOut" }}
                    className="overflow-hidden mb-5"
                  >
                    <div className="border-t border-border/40 pt-2">
                      <Toggle
                        label="Essential"
                        description="Session security and cart — always on, required for the site to function."
                        checked
                        locked
                      />
                      <Toggle
                        label="Functional"
                        description="Remembers your country, store and currency preferences."
                        checked={prefs.functional}
                        onChange={(next) => setPrefs((p) => ({ ...p, functional: next }))}
                      />
                      <Toggle
                        label="Analytics"
                        description="GA4 usage data — helps us understand how the site is used."
                        checked={prefs.analytics}
                        onChange={(next) => setPrefs((p) => ({ ...p, analytics: next }))}
                      />
                    </div>
                    <button
                      onClick={savePreferences}
                      className="w-full mt-4 bg-primary text-primary-foreground py-3 text-[10px] tracking-[0.2em] uppercase font-semibold hover:bg-primary/90 transition-colors cursor-pointer"
                      style={{ fontFamily: "'Montserrat', sans-serif" }}
                    >
                      Save Preferences
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>

              <p
                className="text-[10px] text-muted-foreground/70 mb-5 leading-relaxed"
                style={{ fontFamily: "'Montserrat', sans-serif" }}
              >
                By continuing to use this site you agree to our use of cookies.{" "}
                <Link
                  to="/about"
                  className="underline underline-offset-2 hover:text-primary transition-colors"
                >
                  Learn more
                </Link>
              </p>

              {/* Actions */}
              {!expanded && (
                <div className="flex gap-3">
                  <button
                    onClick={acceptAll}
                    className="flex-1 bg-primary text-primary-foreground py-3 text-[10px] tracking-[0.2em] uppercase font-semibold hover:bg-primary/90 transition-colors cursor-pointer"
                    style={{ fontFamily: "'Montserrat', sans-serif" }}
                  >
                    Accept All
                  </button>
                  <button
                    onClick={essentialOnly}
                    className="flex-1 border border-border text-muted-foreground py-3 text-[10px] tracking-[0.2em] uppercase hover:border-foreground/40 hover:text-foreground transition-colors cursor-pointer"
                    style={{ fontFamily: "'Montserrat', sans-serif" }}
                  >
                    Essential Only
                  </button>
                </div>
              )}

              {!expanded && (
                <button
                  onClick={() => setExpanded(true)}
                  className="mt-4 w-full text-[10px] tracking-[0.2em] uppercase text-muted-foreground hover:text-primary transition-colors cursor-pointer underline underline-offset-4"
                  style={{ fontFamily: "'Montserrat', sans-serif" }}
                >
                  Manage Preferences
                </button>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
