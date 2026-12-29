/**
 * useRbac — role-based access control helpers for the admin dashboard.
 *
 * Reads the authenticated admin user's roles from AdminAuthContext and
 * returns permission predicates that every page and the sidebar use to
 * conditionally render sections and buttons.
 *
 * Role hierarchy (backend-v2):
 *   super_admin      — full access to everything
 *   country_manager  — multi-store management within their countries
 *   store_manager    — full store operations (orders, products, inventory)
 *   store_staff      — read + limited operational actions (shipments, POS)
 *   finance          — analytics, settlements, expenses, reports
 *   tailor           — production jobs and custom requests only
 */
import { useAdminAuth } from "./use-auth.ts";

export type AdminRole =
  | "super_admin"
  | "country_manager"
  | "store_manager"
  | "store_staff"
  | "finance"
  | "tailor";

export interface RbacHelpers {
  /** Raw role strings from the JWT. */
  roles: string[];
  /** True when the user holds at least one of the given roles. */
  hasRole: (...check: AdminRole[]) => boolean;
  isSuperAdmin: boolean;
  isCountryManager: boolean;
  isStoreManager: boolean;
  isStoreStaff: boolean;
  isFinance: boolean;
  isTailor: boolean;
  /** True for super_admin OR country_manager */
  isRegionalManager: boolean;
  /** True for any operational staff (all except finance + tailor) */
  isOperational: boolean;
  /** True for any management role (super_admin, country_manager, store_manager) */
  isManager: boolean;
  // ── Feature-level gates ──────────────────────────────────────────────────
  canManageOrganisation: boolean;   // super_admin only
  canManageUsers: boolean;          // super_admin, country_manager
  canManageProducts: boolean;       // super_admin, country_manager, store_manager
  canManageOrders: boolean;         // all except tailor (they read via production)
  canManageInventory: boolean;      // super_admin, country_manager, store_manager
  canViewAnalytics: boolean;        // super_admin, country_manager, store_manager, finance
  canManageFinance: boolean;        // super_admin, finance
  canManageProduction: boolean;     // super_admin, country_manager, store_manager, tailor
  canManageShipping: boolean;       // super_admin, country_manager
  canManageCoupons: boolean;        // super_admin, country_manager
  canManageLookbooks: boolean;      // super_admin, country_manager
  canManagePos: boolean;            // super_admin, country_manager, store_manager, store_staff
  canViewReports: boolean;          // super_admin, country_manager, store_manager, finance
}

export function useRbac(): RbacHelpers {
  const { roles } = useAdminAuth();

  const has = (...check: AdminRole[]) =>
    check.some((r) => roles.includes(r));

  const isSuperAdmin = roles.includes("super_admin");
  const isCountryManager = roles.includes("country_manager");
  const isStoreManager = roles.includes("store_manager");
  const isStoreStaff = roles.includes("store_staff");
  const isFinance = roles.includes("finance");
  const isTailor = roles.includes("tailor");

  return {
    roles,
    hasRole: has,
    isSuperAdmin,
    isCountryManager,
    isStoreManager,
    isStoreStaff,
    isFinance,
    isTailor,
    isRegionalManager: isSuperAdmin || isCountryManager,
    isOperational:
      isSuperAdmin || isCountryManager || isStoreManager || isStoreStaff,
    isManager: isSuperAdmin || isCountryManager || isStoreManager,

    // Feature gates
    canManageOrganisation: isSuperAdmin,
    canManageUsers: isSuperAdmin || isCountryManager,
    canManageProducts:
      isSuperAdmin || isCountryManager || isStoreManager,
    canManageOrders:
      isSuperAdmin || isCountryManager || isStoreManager || isStoreStaff,
    canManageInventory:
      isSuperAdmin || isCountryManager || isStoreManager,
    canViewAnalytics:
      isSuperAdmin || isCountryManager || isStoreManager || isFinance,
    canManageFinance: isSuperAdmin || isFinance,
    canManageProduction:
      isSuperAdmin || isCountryManager || isStoreManager || isTailor,
    canManageShipping: isSuperAdmin || isCountryManager,
    canManageCoupons: isSuperAdmin || isCountryManager,
    canManageLookbooks: isSuperAdmin || isCountryManager,
    canManagePos:
      isSuperAdmin || isCountryManager || isStoreManager || isStoreStaff,
    canViewReports:
      isSuperAdmin || isCountryManager || isStoreManager || isFinance,
  };
}
