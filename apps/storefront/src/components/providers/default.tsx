import { I18nextProvider } from "react-i18next";
import i18n from "@/i18n/index.ts";

import { AuthProvider, AdminAuthProvider } from "@labi/shared/components/providers/auth";
import { QueryClientProvider } from "@labi/shared/components/providers/query-client";
import { StoreScopeProvider } from "@labi/shared/components/providers/scope";
import { CurrencyProvider } from "@labi/shared/components/providers/currency";
import { CountryProvider } from "@labi/shared/components/providers/country";
import { Toaster } from "@labi/shared/components/ui/sonner";
import { TooltipProvider } from "@labi/shared/components/ui/tooltip";
import { CartProvider } from "@labi/shared/hooks/use-cart";
import CartDrawer from "@/components/CartDrawer.tsx";
import { CookieConsent } from "@/components/CookieConsent.tsx";
import SwUpdatePrompt from "@/components/SwUpdatePrompt.tsx";
import { IosInstallPrompt } from "@/components/IosInstallPrompt.tsx";
import { LabiSplash } from "@/components/LabiSplash.tsx";
import { UnsupportedCountryPrompt } from "@/components/UnsupportedCountryPrompt.tsx";

/** ISO code from the /:country URL segment, when present. */
function pathCountryIso(): string | undefined {
  const seg = window.location.pathname.split("/")[1] ?? "";
  return seg.length === 2 ? seg.toLowerCase() : undefined;
}

export function DefaultProviders({ children }: { children: React.ReactNode }) {
  return (
    <I18nextProvider i18n={i18n}>
      <AuthProvider>
        <AdminAuthProvider>
          <QueryClientProvider>
            <StoreScopeProvider initialIsoCode={pathCountryIso()}>
              <CurrencyProvider>
                <CountryProvider>
                  <TooltipProvider>
                    <CartProvider>
                      <LabiSplash />
                      <Toaster />
                      <CartDrawer />
                      <CookieConsent />
                      <UnsupportedCountryPrompt />
                      <SwUpdatePrompt />
                      <IosInstallPrompt />
                      {children}
                    </CartProvider>
                  </TooltipProvider>
                </CountryProvider>
              </CurrencyProvider>
            </StoreScopeProvider>
          </QueryClientProvider>
        </AdminAuthProvider>
      </AuthProvider>
    </I18nextProvider>
  );
}
