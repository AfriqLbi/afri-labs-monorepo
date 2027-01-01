/**
 * Admin Currency Config page — GET/PATCH /v1/admin/currency-config
 *
 * Uses TanStack Query hooks for data fetching and mutation.
 */
import { useEffect, useState } from "react";
import { Check, RefreshCw, AlertTriangle } from "lucide-react";
import {
  useAdminCurrencyConfig,
  useAdminUpdateCurrencyConfig,
} from "@labi/shared/hooks/use-api.ts";
import { Skeleton } from "@labi/shared/components/ui/skeleton.tsx";
import { toast } from "sonner";

const ALL_CURRENCIES = ["NGN", "USD", "GBP", "EUR", "GHS", "KES", "ZAR"] as const;

export default function AdminCurrencyPage() {
  const { data: config, isLoading, isError } = useAdminCurrencyConfig();
  const updateConfig = useAdminUpdateCurrencyConfig();

  // Editable fields — seeded from query data
  const [enabledCurrencies, setEnabledCurrencies] = useState<string[]>([]);
  const [fxBuffer, setFxBuffer] = useState<number>(2);
  const [staleThreshold, setStaleThreshold] = useState<number>(240);

  // Seed state when data arrives
  useEffect(() => {
    if (config) {
      setEnabledCurrencies(config.enabledCurrencies);
      setFxBuffer(config.fxBuffer);
      setStaleThreshold(config.staleRateThresholdMinutes);
    }
  }, [config]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (enabledCurrencies.length === 0) {
      toast.error("At least one currency must be enabled");
      return;
    }
    if (!enabledCurrencies.includes("NGN")) {
      toast.error("NGN must always be enabled — it is the store's base currency");
      return;
    }
    updateConfig.mutate(
      {
        enabledCurrencies,
        fxBuffer,
        staleRateThresholdMinutes: staleThreshold,
      },
      {
        onSuccess: () => toast.success("Currency settings saved"),
        onError: (e: unknown) =>
          toast.error(e instanceof Error ? e.message : "Could not save settings"),
      },
    );
  };

  const toggleCurrency = (code: string) => {
    setEnabledCurrencies((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
  };

  return (
    <div className="p-4 sm:p-6 space-y-8 max-w-2xl">
      <div>
        <p
          className="text-[10px] tracking-[0.3em] uppercase text-primary mb-1"
          style={{ fontFamily: "'Montserrat', sans-serif" }}
        >
          Admin
        </p>
        <h1
          className="text-3xl font-light text-foreground"
          style={{ fontFamily: "'Cormorant Garamond', serif" }}
        >
          Currency Settings
        </h1>
        <p
          className="text-xs text-muted-foreground mt-1"
          style={{ fontFamily: "'Montserrat', sans-serif" }}
        >
          Configure enabled currencies, the FX buffer margin, and the stale-rate alert threshold.
        </p>
      </div>

      {isLoading && (
        <div className="space-y-8">
          {/* Mirrors the Enabled Currencies section */}
          <div className="space-y-2">
            <Skeleton className="h-3 w-32" />
            <Skeleton className="h-3 w-72" />
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-3">
              {ALL_CURRENCIES.map((code) => (
                <Skeleton key={code} className="h-10 w-full" />
              ))}
            </div>
          </div>
          {/* Mirrors the FX Buffer and Stale Rate sections */}
          {[0, 1].map((s) => (
            <div key={s} className="space-y-2">
              <Skeleton className="h-3 w-28" />
              <Skeleton className="h-3 w-72" />
              <Skeleton className="h-10 w-36 mt-3" />
            </div>
          ))}
        </div>
      )}

      {isError && (
        <div className="bg-destructive/10 border border-destructive/30 px-4 py-3 flex items-start gap-3">
          <AlertTriangle size={14} className="text-destructive mt-0.5 shrink-0" />
          <p
            className="text-xs text-destructive"
            style={{ fontFamily: "'Montserrat', sans-serif" }}
          >
            Could not load currency config — is the backend running?
          </p>
        </div>
      )}

      {config && !isLoading && (
        <form onSubmit={handleSave} className="space-y-8">
          <Section
            title="Enabled Currencies"
            desc="Customers can browse and pay in these currencies. NGN is always required."
          >
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-3">
              {ALL_CURRENCIES.map((code) => {
                const active = enabledCurrencies.includes(code);
                const isBase = code === "NGN";
                return (
                  <label
                    key={code}
                    className={`flex items-center gap-2.5 px-3 py-2.5 border cursor-pointer transition-all ${
                      active
                        ? "border-primary bg-primary/5 text-foreground"
                        : "border-border text-muted-foreground hover:border-foreground/40"
                    } ${isBase ? "opacity-60 pointer-events-none" : ""}`}
                  >
                    <div
                      className={`w-4 h-4 border flex items-center justify-center shrink-0 ${active ? "border-primary" : "border-muted-foreground"}`}
                    >
                      {active && <div className="w-2 h-2 bg-primary" />}
                    </div>
                    <span className="text-xs" style={{ fontFamily: "'Montserrat', sans-serif" }}>
                      {code}
                      {isBase && (
                        <span className="text-[9px] text-muted-foreground ml-1">(base)</span>
                      )}
                    </span>
                    <input
                      type="checkbox"
                      className="sr-only"
                      checked={active}
                      onChange={() => !isBase && toggleCurrency(code)}
                      aria-label={`Enable ${code}`}
                    />
                  </label>
                );
              })}
            </div>
          </Section>

          <Section
            title="FX Buffer"
            desc="Percentage margin added on top of live rates to absorb volatility. Default: 2%."
          >
            <div className="flex items-center gap-4 mt-3">
              <div className="relative w-36">
                <input
                  type="number"
                  min={0}
                  max={20}
                  step={0.5}
                  value={fxBuffer}
                  onChange={(e) => setFxBuffer(parseFloat(e.target.value) || 0)}
                  className="checkout-input pr-8"
                />
                <span
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground pointer-events-none"
                  style={{ fontFamily: "'Montserrat', sans-serif" }}
                >
                  %
                </span>
              </div>
            </div>
          </Section>

          <Section
            title="Stale Rate Alert Threshold"
            desc="If FX rates haven't been refreshed within this many minutes, a staleness warning is shown."
          >
            <div className="flex items-center gap-4 mt-3">
              <div className="relative w-36">
                <input
                  type="number"
                  min={30}
                  max={1440}
                  step={30}
                  value={staleThreshold}
                  onChange={(e) => setStaleThreshold(parseInt(e.target.value, 10) || 240)}
                  className="checkout-input pr-10"
                />
                <span
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[9px] text-muted-foreground pointer-events-none"
                  style={{ fontFamily: "'Montserrat', sans-serif" }}
                >
                  min
                </span>
              </div>
            </div>
          </Section>

          {config.updatedAt && (
            <div className="bg-muted/40 border border-border px-4 py-3 flex items-start gap-3">
              <RefreshCw size={13} className="text-muted-foreground mt-0.5 shrink-0" />
              <p
                className="text-xs text-muted-foreground"
                style={{ fontFamily: "'Montserrat', sans-serif" }}
              >
                Config last updated:{" "}
                {new Date(config.updatedAt).toLocaleString("en-NG", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </p>
            </div>
          )}

          <button
            type="submit"
            disabled={updateConfig.isPending}
            className="flex items-center gap-2 bg-primary text-primary-foreground px-8 py-4 text-xs tracking-[0.2em] uppercase font-semibold hover:bg-primary/90 transition-colors cursor-pointer disabled:opacity-60"
            style={{ fontFamily: "'Montserrat', sans-serif" }}
          >
            {updateConfig.isPending ? (
              "Saving…"
            ) : (
              <>
                <Check size={13} /> Save Settings
              </>
            )}
          </button>
        </form>
      )}
    </div>
  );
}

function Section({
  title,
  desc,
  children,
}: {
  title: string;
  desc: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="flex items-center gap-4 mb-1">
        <div className="w-5 h-[1px] bg-primary" />
        <h2
          className="text-xs tracking-[0.3em] uppercase text-primary font-semibold"
          style={{ fontFamily: "'Montserrat', sans-serif" }}
        >
          {title}
        </h2>
      </div>
      <p
        className="text-xs text-muted-foreground ml-9"
        style={{ fontFamily: "'Montserrat', sans-serif" }}
      >
        {desc}
      </p>
      <div className="ml-9">{children}</div>
    </div>
  );
}
