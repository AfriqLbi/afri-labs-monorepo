import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Suspense, lazy } from "react";
import { AdminProviders } from "./components/providers/admin-providers.tsx";
import { RequireAdmin } from "@labi/shared/components/providers/require-auth";

// ── Admin auth page ────────────────────────────────────────────────────────────
const AdminLoginPage = lazy(() => import("./pages/login/page.tsx"));

// ── Admin layout + pages ───────────────────────────────────────────────────────
const AdminLayout = lazy(() => import("./pages/layout.tsx"));
const AdminOverviewPage = lazy(() => import("./pages/page.tsx"));
const AdminUsersPage = lazy(() => import("./pages/users/page.tsx"));
const AdminOrdersPage = lazy(() => import("./pages/orders/page.tsx"));
const AdminOrderDetailPage = lazy(
  () => import("./pages/orders/[id]/page.tsx"),
);
const AdminCustomOrdersPage = lazy(
  () => import("./pages/custom-orders/page.tsx"),
);
const AdminGroupOrdersPage = lazy(
  () => import("./pages/group-orders/page.tsx"),
);
const AdminAlterationsPage = lazy(
  () => import("./pages/alterations/page.tsx"),
);
const AdminSupportPage = lazy(() => import("./pages/support/page.tsx"));
const AdminProductsPage = lazy(() => import("./pages/products/page.tsx"));
const AdminMasterProductsPage = lazy(
  () => import("./pages/categories/page.tsx"),
);
const AdminPricesPage = lazy(() => import("./pages/currency/page.tsx"));
const AdminAnalyticsPage = lazy(() => import("./pages/analytics/page.tsx"));
const AdminSettlementsPage = lazy(
  () => import("./pages/settlements/page.tsx"),
);
const AdminAccountingPage = lazy(
  () => import("./pages/accounting/page.tsx"),
);
const AdminCouponsPage = lazy(() => import("./pages/coupons/page.tsx"));
const AdminSalesEventsPage = lazy(
  () => import("./pages/sales-events/page.tsx"),
);
const AdminGiftCardsPage = lazy(() => import("./pages/gift-cards/page.tsx"));
const AdminLoyaltyPage = lazy(() => import("./pages/loyalty/page.tsx"));
const AdminLookbookPage = lazy(() => import("./pages/lookbook/page.tsx"));
const AdminCampaignsPage = lazy(() => import("./pages/campaigns/page.tsx"));
const AdminProductionPage = lazy(
  () => import("./pages/production/page.tsx"),
);
const AdminDeliveryPage = lazy(() => import("./pages/shipping/page.tsx"));
const AdminPosPage = lazy(() => import("./pages/pos/page.tsx"));
const AdminReturnsPage = lazy(() => import("./pages/returns/page.tsx"));
const AdminTransfersPage = lazy(
  () => import("./pages/transfers/page.tsx"),
);
const AdminStockCountsPage = lazy(
  () => import("./pages/stock-counts/page.tsx"),
);
const AdminSuppliersPage = lazy(() => import("./pages/suppliers/page.tsx"));
const AdminPurchaseOrdersPage = lazy(
  () => import("./pages/purchase-orders/page.tsx"),
);
const AdminCompaniesPage = lazy(
  () => import("./pages/organisation/companies/page.tsx"),
);
const AdminOrganisationCountriesPage = lazy(
  () => import("./pages/organisation/countries/page.tsx"),
);
const AdminOrganisationStoresPage = lazy(
  () => import("./pages/organisation/stores/page.tsx"),
);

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
                <Route path="users" element={<AdminUsersPage />} />
                <Route path="orders" element={<AdminOrdersPage />} />
                <Route path="orders/:id" element={<AdminOrderDetailPage />} />
                <Route path="custom-orders" element={<AdminCustomOrdersPage />} />
                <Route path="group-orders" element={<AdminGroupOrdersPage />} />
                <Route path="alterations" element={<AdminAlterationsPage />} />
                <Route path="support" element={<AdminSupportPage />} />
                <Route path="products" element={<AdminProductsPage />} />
                <Route path="master-products" element={<AdminMasterProductsPage />} />
                <Route path="currency" element={<AdminPricesPage />} />
                <Route path="analytics" element={<AdminAnalyticsPage />} />
                <Route path="settlements" element={<AdminSettlementsPage />} />
                <Route path="accounting" element={<AdminAccountingPage />} />
                <Route path="coupons" element={<AdminCouponsPage />} />
                <Route path="sales-events" element={<AdminSalesEventsPage />} />
                <Route path="gift-cards" element={<AdminGiftCardsPage />} />
                <Route path="loyalty" element={<AdminLoyaltyPage />} />
                <Route path="lookbook" element={<AdminLookbookPage />} />
                <Route path="campaigns" element={<AdminCampaignsPage />} />
                <Route path="production" element={<AdminProductionPage />} />
                <Route path="shipping" element={<AdminDeliveryPage />} />
                <Route path="pos" element={<AdminPosPage />} />
                <Route path="returns" element={<AdminReturnsPage />} />
                <Route path="transfers" element={<AdminTransfersPage />} />
                <Route path="stock-counts" element={<AdminStockCountsPage />} />
                <Route path="suppliers" element={<AdminSuppliersPage />} />
                <Route path="purchase-orders" element={<AdminPurchaseOrdersPage />} />
                <Route
                  path="organisation/companies"
                  element={<AdminCompaniesPage />}
                />
                <Route
                  path="organisation/countries"
                  element={<AdminOrganisationCountriesPage />}
                />
                <Route
                  path="organisation/stores"
                  element={<AdminOrganisationStoresPage />}
                />
              </Route>
            </Route>
            <Route path="*" element={<div>Not found</div>} />
          </Routes>
        </Suspense>
      </AdminProviders>
    </BrowserRouter>
  );
}
