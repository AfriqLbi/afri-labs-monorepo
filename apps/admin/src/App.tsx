import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Suspense, lazy } from "react";
import { AdminProviders } from "./components/providers/admin-providers.tsx";
import { RequireAdmin } from "@labi/shared/components/providers/require-auth";

// ── Auth ───────────────────────────────────────────────────────────────────────
const AdminLoginPage = lazy(() => import("./pages/login/page.tsx"));

// ── Layout ─────────────────────────────────────────────────────────────────────
const AdminLayout = lazy(() => import("./pages/layout.tsx"));

// ── Existing pages (unchanged) ─────────────────────────────────────────────────
const AdminOverviewPage = lazy(() => import("./pages/page.tsx"));
const AdminOrdersPage = lazy(() => import("./pages/orders/page.tsx"));
const AdminOrderDetailPage = lazy(() => import("./pages/orders/[id]/page.tsx"));
const AdminCustomOrdersPage = lazy(() => import("./pages/custom-orders/page.tsx"));
const AdminProductsPage = lazy(() => import("./pages/products/page.tsx"));
const AdminMasterProductsPage = lazy(() => import("./pages/master-products/page.tsx"));
const AdminAnalyticsPage = lazy(() => import("./pages/analytics/page.tsx"));
const AdminProductionPage = lazy(() => import("./pages/production/page.tsx"));
const AdminCurrencyPage = lazy(() => import("./pages/currency/page.tsx"));
const AdminCategoriesPage = lazy(() => import("./pages/categories/page.tsx"));
const AdminLookbookPage = lazy(() => import("./pages/lookbook/page.tsx"));
const AdminShippingPage = lazy(() => import("./pages/shipping/page.tsx"));
const AdminOrganisationCountriesPage = lazy(
  () => import("./pages/organisation/countries/page.tsx"),
);
const AdminOrganisationStoresPage = lazy(() => import("./pages/organisation/stores/page.tsx"));
const AdminPosPage = lazy(() => import("./pages/pos/page.tsx"));
const AdminReturnsPage = lazy(() => import("./pages/returns/page.tsx"));
const AdminTransfersPage = lazy(() => import("./pages/transfers/page.tsx"));
const AdminStockCountsPage = lazy(() => import("./pages/stock-counts/page.tsx"));
const AdminReportsPage = lazy(() => import("./pages/reports/page.tsx"));

// ── New pages ──────────────────────────────────────────────────────────────────
const AdminUsersPage = lazy(() => import("./pages/users/page.tsx"));
const AdminCouponsPage = lazy(() => import("./pages/coupons/page.tsx"));
const AdminSalesEventsPage = lazy(() => import("./pages/sales-events/page.tsx"));
const AdminSettlementsPage = lazy(() => import("./pages/settlements/page.tsx"));
const AdminExpensesPage = lazy(() => import("./pages/expenses/page.tsx"));
const AdminAccountingPage = lazy(() => import("./pages/accounting/page.tsx"));
const AdminSuppliersPage = lazy(() => import("./pages/suppliers/page.tsx"));
const AdminPurchaseOrdersPage = lazy(() => import("./pages/purchase-orders/page.tsx"));
const AdminLoyaltyPage = lazy(() => import("./pages/loyalty/page.tsx"));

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
                {/* ── Overview ── */}
                <Route index element={<AdminOverviewPage />} />

                {/* ── Operations ── */}
                <Route path="orders" element={<AdminOrdersPage />} />
                <Route path="orders/:id" element={<AdminOrderDetailPage />} />
                <Route path="custom-orders" element={<AdminCustomOrdersPage />} />
                <Route path="returns" element={<AdminReturnsPage />} />
                <Route path="pos" element={<AdminPosPage />} />
                <Route path="production" element={<AdminProductionPage />} />

                {/* ── Catalogue & Inventory ── */}
                <Route path="products" element={<AdminProductsPage />} />
                <Route path="master-products" element={<AdminMasterProductsPage />} />
                <Route path="categories" element={<AdminCategoriesPage />} />
                <Route path="transfers" element={<AdminTransfersPage />} />
                <Route path="stock-counts" element={<AdminStockCountsPage />} />
                <Route path="purchase-orders" element={<AdminPurchaseOrdersPage />} />
                <Route path="suppliers" element={<AdminSuppliersPage />} />

                {/* ── Organisation ── */}
                <Route path="organisation/countries" element={<AdminOrganisationCountriesPage />} />
                <Route path="organisation/stores" element={<AdminOrganisationStoresPage />} />
                <Route path="users" element={<AdminUsersPage />} />

                {/* ── Finance & Reports ── */}
                <Route path="analytics" element={<AdminAnalyticsPage />} />
                <Route path="currency" element={<AdminCurrencyPage />} />
                <Route path="settlements" element={<AdminSettlementsPage />} />
                <Route path="expenses" element={<AdminExpensesPage />} />
                <Route path="accounting" element={<AdminAccountingPage />} />
                <Route path="reports" element={<AdminReportsPage />} />

                {/* ── Content & Marketing ── */}
                <Route path="lookbook" element={<AdminLookbookPage />} />
                <Route path="shipping" element={<AdminShippingPage />} />
                <Route path="coupons" element={<AdminCouponsPage />} />
                <Route path="sales-events" element={<AdminSalesEventsPage />} />

                {/* ── Loyalty ── */}
                <Route path="loyalty" element={<AdminLoyaltyPage />} />
              </Route>
            </Route>
            <Route path="*" element={<div>Not found</div>} />
          </Routes>
        </Suspense>
      </AdminProviders>
    </BrowserRouter>
  );
}
