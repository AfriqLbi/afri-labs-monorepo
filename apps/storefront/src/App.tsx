import { BrowserRouter, Route, Routes, useLocation } from "react-router-dom";
import { useEffect, lazy, Suspense } from "react";
import { DefaultProviders } from "@/components/providers/default.tsx";
import { pageView } from "@labi/shared/lib/analytics";

/** Scrolls to the top of the page on every route change and sends a GA4 page_view. */
function ScrollToTop() {
  const { pathname, search } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    pageView(pathname + search);
  }, [pathname, search]);
  return null;
}
import { RequireAuth } from "@labi/shared/components/providers/require-auth";

// ── Landing page — static import (above the fold, loaded eagerly) ──────────────
import Index from "./pages/Index.tsx";

// ── Storefront pages — lazy loaded ────────────────────────────────────────────
const ShopPage = lazy(() => import("./pages/shop/page.tsx"));
const ProductDetailPage = lazy(() => import("./pages/shop/[id]/page.tsx"));
const CheckoutPage = lazy(() => import("./pages/checkout/page.tsx"));
const CheckoutConfirmPage = lazy(() => import("./pages/checkout/confirm/page.tsx"));
const CustomOrderPage = lazy(() => import("./pages/custom-order/page.tsx"));
const MeasurementsPage = lazy(() => import("./pages/measurements/page.tsx"));
const OrderTrackingPage = lazy(() => import("./pages/orders/[id]/page.tsx"));
const AccountPage = lazy(() => import("./pages/account/page.tsx"));
const LookbookPage = lazy(() => import("./pages/lookbook/page.tsx"));
const LoyaltyPage = lazy(() => import("./pages/loyalty/page.tsx"));
const SupportPage = lazy(() => import("./pages/support/page.tsx"));
const UnsubscribePage = lazy(() => import("./pages/unsubscribe/page.tsx"));
const GroupOrderJoinPage = lazy(
  () => import("./pages/group-orders/join/page.tsx"),
);
const AboutPage = lazy(() => import("./pages/about/page.tsx"));
const PrivacyPolicyPage = lazy(() => import("./pages/legal/privacy/page.tsx"));
const TermsOfServicePage = lazy(() => import("./pages/legal/terms/page.tsx"));
const CookiePolicyPage = lazy(() => import("./pages/legal/cookies/page.tsx"));

// ── Customer auth pages — lazy loaded ─────────────────────────────────────────
const SignInPage = lazy(() => import("./pages/auth/signin/page.tsx"));
const RegisterPage = lazy(() => import("./pages/auth/register/page.tsx"));
const AuthCallback = lazy(() => import("./pages/auth/Callback.tsx"));

import NotFound from "./pages/NotFound.tsx";

/** Minimal inline fallback shown while a lazy page chunk loads. */
function PageFallback() {
  return (
    <div
      style={{
        minHeight: "60vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    />
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <DefaultProviders>
        <ScrollToTop />
        <Suspense fallback={<PageFallback />}>
          <Routes>
            {/* ── Root landing (bare /) ── */}
            <Route path="/" element={<Index />} />

            {/* ── Country-scoped storefront ── */}
            <Route path="/:country">
              <Route index element={<Index />} />
              <Route path="shop" element={<ShopPage />} />
              <Route path="shop/:id" element={<ProductDetailPage />} />
              <Route path="custom-order" element={<CustomOrderPage />} />
              <Route path="lookbook" element={<LookbookPage />} />
              <Route path="about" element={<AboutPage />} />

              {/* Legal */}
              <Route path="legal/privacy" element={<PrivacyPolicyPage />} />
              <Route path="legal/terms" element={<TermsOfServicePage />} />
              <Route path="legal/cookies" element={<CookiePolicyPage />} />

              {/* Customer auth */}
              <Route path="auth/signin" element={<SignInPage />} />
              <Route path="auth/register" element={<RegisterPage />} />
              <Route path="auth/callback" element={<AuthCallback />} />

              {/* Protected customer routes */}
              <Route element={<RequireAuth />}>
                <Route path="measurements" element={<MeasurementsPage />} />
                <Route path="account" element={<AccountPage />} />
                <Route path="loyalty" element={<LoyaltyPage />} />
              </Route>

              {/* backend-v2 additions — help centre + marketing + group joins */}
              <Route path="support" element={<SupportPage />} />
              <Route path="unsubscribe" element={<UnsubscribePage />} />
              <Route
                path="group-orders/join/:token"
                element={<GroupOrderJoinPage />}
              />

              {/* Order tracking — accessible to logged-in owners AND guests */}
              <Route path="orders/:id" element={<OrderTrackingPage />} />

              {/* Checkout — guests and signed-in users both allowed */}
              <Route path="checkout" element={<CheckoutPage />} />
              <Route path="checkout/confirm" element={<CheckoutConfirmPage />} />
            </Route>

            {/* ── Legacy un-prefixed storefront routes (backward compat) ── */}
            <Route path="/shop" element={<ShopPage />} />
            <Route path="/shop/:id" element={<ProductDetailPage />} />
            <Route path="/custom-order" element={<CustomOrderPage />} />
            <Route path="/lookbook" element={<LookbookPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/legal/privacy" element={<PrivacyPolicyPage />} />
            <Route path="/legal/terms" element={<TermsOfServicePage />} />
            <Route path="/legal/cookies" element={<CookiePolicyPage />} />
            <Route path="/auth/signin" element={<SignInPage />} />
            <Route path="/auth/register" element={<RegisterPage />} />
            <Route path="/auth/callback" element={<AuthCallback />} />
            <Route element={<RequireAuth />}>
              <Route path="/measurements" element={<MeasurementsPage />} />
              <Route path="/account" element={<AccountPage />} />
              <Route path="/loyalty" element={<LoyaltyPage />} />
            </Route>
            <Route path="/support" element={<SupportPage />} />
            <Route path="/unsubscribe" element={<UnsubscribePage />} />
            <Route
              path="/group-orders/join/:token"
              element={<GroupOrderJoinPage />}
            />
            <Route path="/orders/:id" element={<OrderTrackingPage />} />
            <Route path="/checkout" element={<CheckoutPage />} />
            <Route path="/checkout/confirm" element={<CheckoutConfirmPage />} />

            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </DefaultProviders>
    </BrowserRouter>
  );
}
