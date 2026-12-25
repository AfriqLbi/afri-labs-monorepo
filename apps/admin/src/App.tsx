import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Suspense, lazy } from "react";
import { AdminProviders } from "./components/providers/admin-providers.tsx";
import { RequireAdmin } from "@labi/shared/components/providers/require-auth";

// ── Admin auth page ────────────────────────────────────────────────────────────
const AdminLoginPage = lazy(() => import("./pages/login/page.tsx"));

// ── Admin layout + pages ───────────────────────────────────────────────────────
const AdminLayout = lazy(() => import("./pages/layout.tsx"));
const AdminOverviewPage = lazy(() => import("./pages/page.tsx"));
const AdminOrdersPage = lazy(() => import("./pages/orders/page.tsx"));
const AdminOrderDetailPage = lazy(
  () => import("./pages/orders/[id]/page.tsx"),
);
const AdminCustomOrdersPage = lazy(
  () => import("./pages/custom-orders/page.tsx"),
);
const AdminProductsPage = lazy(() => import("./pages/products/page.tsx"));
const AdminAnalyticsPage = lazy(
  () => import("./pages/analytics/page.tsx"),
);
const AdminProductionPage = lazy(
  () => import("./pages/production/page.tsx"),
);
const AdminCurrencyPage = lazy(() => import("./pages/currency/page.tsx"));
const AdminCategoriesPage = lazy(
  () => import("./pages/categories/page.tsx"),
);
const AdminLookbookPage = lazy(() => import("./pages/lookbook/page.tsx"));
const AdminShippingPage = lazy(() => import("./pages/shipping/page.tsx"));
const AdminOrganisationCountriesPage = lazy(
  () => import("./pages/organisation/countries/page.tsx"),
);
const AdminOrganisationStoresPage = lazy(
  () => import("./pages/organisation/stores/page.tsx"),
);
const AdminPosPage = lazy(() => import("./pages/pos/page.tsx"));
const AdminReturnsPage = lazy(() => import("./pages/returns/page.tsx"));
const AdminTransfersPage = lazy(
  () => import("./pages/transfers/page.tsx"),
);
const AdminStockCountsPage = lazy(
  () => import("./pages/stock-counts/page.tsx"),
);
const AdminReportsPage = lazy(() => import("./pages/reports/page.tsx"));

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

export default function AdminApp() {
  return (
    <BrowserRouter>
      <AdminProviders>
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route path="/login" element={<AdminLoginPage />} />
            <Route element={<RequireAdmin />}>
              <Route path="/" element={<AdminLayout />}>
                <Route index element={<AdminOverviewPage />} />
                <Route path="orders" element={<AdminOrdersPage />} />
                <Route path="orders/:id" element={<AdminOrderDetailPage />} />
                <Route
                  path="custom-orders"
                  element={<AdminCustomOrdersPage />}
                />
                <Route path="products" element={<AdminProductsPage />} />
                <Route path="categories" element={<AdminCategoriesPage />} />
                <Route path="lookbook" element={<AdminLookbookPage />} />
                <Route path="analytics" element={<AdminAnalyticsPage />} />
                <Route path="production" element={<AdminProductionPage />} />
                <Route path="currency" element={<AdminCurrencyPage />} />
                <Route path="shipping" element={<AdminShippingPage />} />
                <Route
                  path="organisation/countries"
                  element={<AdminOrganisationCountriesPage />}
                />
                <Route
                  path="organisation/stores"
                  element={<AdminOrganisationStoresPage />}
                />
                <Route path="pos" element={<AdminPosPage />} />
                <Route path="returns" element={<AdminReturnsPage />} />
                <Route path="transfers" element={<AdminTransfersPage />} />
                <Route path="stock-counts" element={<AdminStockCountsPage />} />
                <Route path="reports" element={<AdminReportsPage />} />
              </Route>
            </Route>
            <Route path="*" element={<div>Not found</div>} />
          </Routes>
        </Suspense>
      </AdminProviders>
    </BrowserRouter>
  );
}
