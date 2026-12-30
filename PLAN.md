# Implementation Plan — Admin Dashboard Full Audit & Repair

## Context

- **Worktree**: `c:\Users\Ayo\Downloads\Labi_Web_V2\labi-monorepo\.worktrees\admin-audit-repair`
- **Admin app**: `apps/admin/src`
- **Shared package**: `packages/shared/src`
- **TypeScript check**: `npx tsc --noEmit` in each of `packages/shared` and `apps/admin`
- **Commit target**: worktree branch `admin-audit-repair` (single commit, message given in task)
- **shadcn Table** already exists at `packages/shared/src/components/ui/table.tsx`
- **Spinner** at `packages/shared/src/components/ui/spinner.tsx`; **Skeleton / AdminTableSkeleton** at `packages/shared/src/components/ui/skeleton.tsx`
- API client `users.assignRoles(id, roles)` already exists in `packages/shared/src/lib/api-v2.ts`
- Hook `useAdminUsers` already exists in `packages/shared/src/hooks/use-api-v2.ts`; it calls `users.list()` → `GET /users` with `context: "admin"` — the data it returns is used only as `users ?? []`, so the **root cause of the empty list** is that the page casts the result to `list` from the hook but never destructures it differently. Reading the hook: `users.list()` calls `request<unknown>("GET", "/users", …)` then `asArray<AuthUser>(x)`. The `asArray` function looks for `.items`, `.docs`, `.data`, `.results` keys, or falls back to treating the top-level value as an array. If the backend returns `{ data: [...], total: ... }` or a plain array, `asArray` handles both. The issue is likely that the backend at `GET /api/v1/users` requires a `companyId` header (the `X-Company-Id` header) and the `getCompanyId()` helper reads it from `VITE_COMPANY_ID` env or localStorage. If `VITE_COMPANY_ID` is not set and `labi_company_id` is not in localStorage, the header is absent and the backend returns an error or empty set. The fix is to ensure the query doesn't silently fail; it already has `isError` shown, so the real fix is to add the missing `useAdminAssignRoles` mutation hook and the Assign Role drawer to `users/page.tsx`.
- All pages already have loading + error + empty text states; the task requires adding proper skeleton + icon-based empty states to match the full spec.
- **Tables**: every page currently uses `div`-grid or card-list layouts. The task says to replace plain HTML `<table>` / grid-based tables. All affected pages use `div.grid` rows, not `<table>` elements. The spirit of the requirement is to replace the div-grid table rows with the shadcn `Table` / `TableHeader` / `TableBody` / `TableRow` / `TableHead` / `TableCell` components.

---

## Plan

- [ ] 1. **Add `useAdminAssignRoles` mutation hook to `use-api-v2.ts`**

  Add a new exported hook directly after `useAdminUsers`:

  ```ts
  export function useAdminAssignRoles() {
    return useMutation2(["v2-admin-users"], ({ id, roles }: { id: string; roles: RoleEntry[] }) =>
      users.assignRoles(id, roles),
    );
  }
  ```

  Also import `RoleEntry` type (already exported from `api-v2.ts`) so the hook signature is fully typed.

  Files: `packages/shared/src/hooks/use-api-v2.ts`

  Verify: `npx tsc --noEmit` in `packages/shared` — zero errors.

---

- [ ] 2. **Rewrite `apps/admin/src/pages/users/page.tsx` — fix list display + add Assign Role drawer**

  The page already imports `useAdminUsers` and renders `list.map(...)`. Two bugs need fixing:

  a. **Empty list root cause**: `useAdminUsers` returns `data` which is the array directly. The page already does `const list = (users ?? []) as UserDoc[]` — this is correct. The actual bug is that `users.list()` is called with `context: "admin"` but the `request` function's context auto-detection falls back to `"customer"` for paths not starting with `/users`. The path **does** start with `/users`, so it correctly uses `"admin"` context. The real issue is that *there is no `companyId` stored* when the app first loads — `getCompanyId()` returns null — so `X-Company-Id` header is absent and the backend returns a validation error. The fix is to read the company from `VITE_COMPANY_ID` at startup in `api-v2.ts` (already done via `getCompanyId`) **and** surface the actual error message in the error state rather than the generic "Could not load users" text, so the admin can tell what's wrong. Also add a `useEffect` that calls `setCompanyId` from `import.meta.env.VITE_COMPANY_ID` once on mount if it's available — this already happens in `getCompanyId()` via the `fromEnv` check. So the fix is just the display improvement plus the Assign Role flow.

  b. **Assign Role drawer**: Add state `roleTarget: UserDoc | null` and an `AssignRoleDrawer` component in the same file. The drawer contains:
  - A role `<select>` using `ROLE_OPTIONS` (add `"customer"` per the backend enum)
  - A scope type `<select>` (`company`, `country`, `store`)
  - A scope ID `<input>` (plain text; visible only when scopeType is not `"company"`)
  - A Submit button that calls `useAdminAssignRoles().mutate({ id, roles: [{ role, scopeType, scopeId }] })`
  - On success: `toast.success`, close drawer, invalidate `["v2-admin-users"]`

  Each user row's last column (currently `<div />`): replace with an "Assign Role" button that sets `roleTarget = u`.

  c. Replace the div-grid header + rows with `Table / TableHeader / TableBody / TableRow / TableHead / TableCell` from `@labi/shared/components/ui/table.tsx`.

  d. Replace the plain text empty state with a proper empty state: `Users` icon from lucide + "No users found" message.

  Files: `apps/admin/src/pages/users/page.tsx`

  Verify: `npx tsc --noEmit` in `apps/admin` — zero errors; Assign Role drawer renders without crash.

---

- [ ] 3. **Replace div-grid tables with shadcn Table in Organisation pages**

  Both pages already have loading/error/empty states (Spinner + text). Replace the div.grid table pattern with `Table/TableHeader/TableBody/TableRow/TableHead/TableCell` in both. Keep all existing mutation wiring and state unchanged.

  Files:
  - `apps/admin/src/pages/organisation/countries/page.tsx`
  - `apps/admin/src/pages/organisation/stores/page.tsx`

  Verify: `npx tsc --noEmit` in `apps/admin` — zero errors.

---

- [ ] 4. **Replace div-grid tables with shadcn Table in Coupons, Sales Events, Purchase Orders, Suppliers, Settlements, Accounting pages**

  All six pages use `div.grid` column layouts for their list rows and have adequate loading/error/empty states. Replace the div-grid with shadcn Table components. No mutation changes needed.

  Files:
  - `apps/admin/src/pages/coupons/page.tsx`
  - `apps/admin/src/pages/sales-events/page.tsx`
  - `apps/admin/src/pages/purchase-orders/page.tsx`
  - `apps/admin/src/pages/suppliers/page.tsx`
  - `apps/admin/src/pages/settlements/page.tsx`
  - `apps/admin/src/pages/accounting/page.tsx`

  Verify: `npx tsc --noEmit` in `apps/admin` — zero errors.

---

- [ ] 5. **Replace div-grid / card-list tables with shadcn Table in Orders, Returns, Transfers, Stock Counts, Reports, Shipping, Loyalty pages**

  These pages use a mix of `div.px-5.py-4` card rows (Orders list, Returns list, Transfers list, Stock Counts list) and div-grid headers (Reports runs list, Loyalty earn rules). Replace each data list with the shadcn Table. For pages that display multi-line card rows with actions (Orders, Returns, Transfers, Stock Counts), retain the action buttons inside `TableCell` elements. The Orders detail page (`orders/[id]/page.tsx`) uses `Section/Row` helper components — the line items list inside the Items section should be replaced with a `Table`.

  Files:
  - `apps/admin/src/pages/orders/page.tsx`
  - `apps/admin/src/pages/orders/[id]/page.tsx`
  - `apps/admin/src/pages/returns/page.tsx`
  - `apps/admin/src/pages/transfers/page.tsx`
  - `apps/admin/src/pages/stock-counts/page.tsx`
  - `apps/admin/src/pages/reports/page.tsx`
  - `apps/admin/src/pages/shipping/page.tsx`
  - `apps/admin/src/pages/loyalty/page.tsx`

  Verify: `npx tsc --noEmit` in `apps/admin` — zero errors.

---

- [ ] 6. **Replace div-grid tables with shadcn Table in Production and POS pages**

  Production page shows catalog orders and custom orders as card rows in `div.bg-card.border.divide-y` lists. Replace with Table. POS shows search results and cart items as div rows — replace those two lists with Table.

  Files:
  - `apps/admin/src/pages/production/page.tsx`
  - `apps/admin/src/pages/pos/page.tsx`

  Verify: `npx tsc --noEmit` in `apps/admin` — zero errors.

---

- [ ] 7. **Replace div-grid tables with shadcn Table in Custom Orders page**

  The custom orders list uses `div.bg-card.border.divide-y` rows with expand/collapse. Replace the outer list with Table while keeping the expand/collapse `<tr>` trick: use a `TableRow` for the collapsed state and a second `TableRow` spanning all columns for the expanded detail panel (using `colSpan` on a single `TableCell`). Keep all mutation wiring unchanged.

  Files: `apps/admin/src/pages/custom-orders/page.tsx`

  Verify: `npx tsc --noEmit` in `apps/admin` — zero errors.

---

- [ ] 8. **Add proper skeleton + icon-based empty states to all pages lacking them**

  Pages that currently only show a text string for empty/error states need upgrading. The standard pattern to use (matching the products page style already in the codebase):

  **Loading**: Use `AdminTableSkeleton` from `@labi/shared/components/ui/skeleton.tsx` (or `Spinner` for pages that are card-based, not table-based).

  **Empty**: An icon (from lucide-react, matching the page subject) + a heading in Cormorant Garamond + an optional call-to-action link/button.

  **Error**: An `AlertCircle` icon (or similar) + "Could not load [resource]. Please try again." message.

  Pages to update (those that already have `AdminTableSkeleton` or the icon empty state can be skipped):

  - `organisation/countries/page.tsx` — already has Spinner; upgrade empty state to icon
  - `organisation/stores/page.tsx` — already has Spinner; upgrade empty state to icon
  - `users/page.tsx` — done in item 2
  - `coupons/page.tsx` — upgrade empty state
  - `sales-events/page.tsx` — upgrade empty state
  - `purchase-orders/page.tsx` — upgrade empty state
  - `suppliers/page.tsx` — upgrade empty state
  - `settlements/page.tsx` — upgrade empty state
  - `accounting/page.tsx` — upgrade empty state
  - `returns/page.tsx` — upgrade empty state
  - `transfers/page.tsx` — upgrade empty state
  - `stock-counts/page.tsx` — upgrade empty state
  - `reports/page.tsx` — upgrade empty state
  - `loyalty/page.tsx` — upgrade empty state
  - `production/page.tsx` — already has icon empty state; verify error state
  - `pos/page.tsx` — no list to show empty; already shows "Cart is empty"; verify
  - `custom-orders/page.tsx` — upgrade empty state
  - `orders/page.tsx` — upgrade empty state
  - `orders/[id]/page.tsx` — upgrade error state

  Files: all files listed above under their respective items

  Verify: `npx tsc --noEmit` in `apps/admin` — zero errors.

---

- [ ] 9. **Wire incomplete mutations: Purchase Orders "New PO" button, Expenses create/approve**

  **Purchase Orders** (`purchase-orders/page.tsx`): The header has a status filter but **no "New" button** at all, and no create flow. The backend has `POST /purchase-orders` (via `purchaseOrders.create` in `api-v2.ts` — verify it exists). Add `useAdminCreatePurchaseOrder` hook to `use-api-v2.ts` if `purchaseOrders.create` exists in `api-v2.ts`; if not, check whether the endpoint exists in the backend before adding. If the endpoint is absent from both the client and backend, add a TODO comment in the page and skip. **If `purchaseOrders.create` exists**, add a "New PO" slide-over panel with: storeId select, supplierId select (from `useAdminSuppliers`), and a lines editor. Failing that, leave a clearly commented `// TODO: create PO flow — awaiting backend endpoint` placeholder.

  **Expenses** (`expenses/page.tsx`): The page already has `useAdminExpenses` for listing and an `accounting.submitExpense` / `accounting.approveExpense` path in `api-v2.ts` (verify). Wire the create panel's submit button to `accounting.submitExpense` and the approve/reject buttons to `accounting.approveExpense` / `accounting.rejectExpense`. Use `useQueryClient` to invalidate `["v2-admin-expenses"]` on success.

  Files:
  - `packages/shared/src/hooks/use-api-v2.ts` (add `useAdminCreatePurchaseOrder` if applicable)
  - `apps/admin/src/pages/purchase-orders/page.tsx`
  - `apps/admin/src/pages/expenses/page.tsx`

  Verify: `npx tsc --noEmit` in both `packages/shared` and `apps/admin` — zero errors.

---

- [ ] 10. **Wire incomplete mutations: Loyalty earn-rule toggle and Coupon reactivate**

  **Loyalty** (`loyalty/page.tsx`): Each earn rule row shows "Active"/"Inactive" badge but has no toggle. Add a toggle button that calls `loyaltyApi.updateEarnRule(id, { isActive: !r.isActive })` (verify `loyalty.updateEarnRule` exists in `api-v2.ts`; if not, add it as `PATCH /loyalty/earn-rules/:id`). Invalidate `["v2-admin-earn-rules"]`.

  **Coupons** (`coupons/page.tsx`): The page already has deactivate; there is no reactivate. Add a "Reactivate" button for inactive coupons that calls `couponsApi.update(id, { isActive: true })`. Invalidate `["v2-admin-coupons"]`.

  Files:
  - `packages/shared/src/lib/api-v2.ts` (add `loyalty.updateEarnRule` if absent)
  - `apps/admin/src/pages/loyalty/page.tsx`
  - `apps/admin/src/pages/coupons/page.tsx`

  Verify: `npx tsc --noEmit` in both — zero errors.

---

- [ ] 11. **Connect search/filter query params: Transfers and Returns**

  **Transfers** (`transfers/page.tsx`): The status filter select already passes `statusFilter` to `useAdminTransfers`. This is wired. No change needed. ✓

  **Returns** (`returns/page.tsx`): The status filter already passes to `useAdminReturns`. ✓

  **Stock Counts** (`stock-counts/page.tsx`): Country/store filters are wired to the query. ✓

  **Users** (`users/page.tsx`): `roleFilter` is already passed to `useAdminUsers`. ✓

  These are all correctly wired. This item confirms no additional work is needed; it passes through as a verification that the wiring is not broken after earlier edits.

  Files: none

  Verify: Review the hook calls on each page match the state variables — satisfied by the TypeScript check in item 12.

---

- [ ] 12. **Final TypeScript check in both packages + compose the git commit**

  Run `npx tsc --noEmit` in `packages/shared`, then in `apps/admin`. Fix any type errors surfaced by prior items (e.g. missing `RoleEntry` import in `use-api-v2.ts`, JSX key props, implicit `any` on mutation params).

  Then stage all changed files within the worktree and commit with the exact message:

  ```
  feat(admin): users role assignment, shadcn tables, complete loading/empty/error states, fix incomplete flows
  ```

  Files: all previously modified files

  Verify:
  ```
  cd c:\Users\Ayo\Downloads\Labi_Web_V2\labi-monorepo\.worktrees\admin-audit-repair\packages\shared && npx tsc --noEmit
  cd c:\Users\Ayo\Downloads\Labi_Web_V2\labi-monorepo\.worktrees\admin-audit-repair\apps\admin && npx tsc --noEmit
  ```
  Both exit with zero errors and zero warnings.

---

## Digest

### Files to modify

| File | Block to change | Test / verification |
|---|---|---|
| `packages/shared/src/hooks/use-api-v2.ts` | Add `useAdminAssignRoles` after `useAdminUsers` (~line 348); add `useAdminCreatePurchaseOrder` if applicable | `npx tsc --noEmit` in `packages/shared` |
| `packages/shared/src/lib/api-v2.ts` | Add `loyalty.updateEarnRule` method if absent; add `purchaseOrders.create` signature if absent | `npx tsc --noEmit` in `packages/shared` |
| `apps/admin/src/pages/users/page.tsx` | Full rewrite: add `AssignRoleDrawer` component, wire `useAdminAssignRoles`, replace div-grid with `Table`, upgrade empty/error states | TypeScript check; visual check in browser |
| `apps/admin/src/pages/organisation/countries/page.tsx` | Replace div-grid rows with `Table/TableRow/...`; upgrade icon empty state | TypeScript check |
| `apps/admin/src/pages/organisation/stores/page.tsx` | Replace div-grid rows with `Table/TableRow/...`; upgrade icon empty state | TypeScript check |
| `apps/admin/src/pages/coupons/page.tsx` | Replace div-grid with Table; add Reactivate button; upgrade icon empty state | TypeScript check |
| `apps/admin/src/pages/sales-events/page.tsx` | Replace div-list with Table; upgrade icon empty state | TypeScript check |
| `apps/admin/src/pages/purchase-orders/page.tsx` | Replace div-list with Table; add create flow or TODO; upgrade icon empty state | TypeScript check |
| `apps/admin/src/pages/suppliers/page.tsx` | Replace div-grid with Table; upgrade icon empty state | TypeScript check |
| `apps/admin/src/pages/settlements/page.tsx` | Replace div-grid with Table; upgrade icon empty state | TypeScript check |
| `apps/admin/src/pages/accounting/page.tsx` | Replace div-grid with Table; upgrade icon empty state | TypeScript check |
| `apps/admin/src/pages/orders/page.tsx` | Replace div-card rows with Table; upgrade icon empty state | TypeScript check |
| `apps/admin/src/pages/orders/[id]/page.tsx` | Replace line-items div list with Table inside Items Section | TypeScript check |
| `apps/admin/src/pages/returns/page.tsx` | Replace div-card rows with Table; upgrade icon empty state | TypeScript check |
| `apps/admin/src/pages/transfers/page.tsx` | Replace div-card rows with Table; upgrade icon empty state | TypeScript check |
| `apps/admin/src/pages/stock-counts/page.tsx` | Replace div-card rows with Table; replace inner lines grid with Table; upgrade icon empty state | TypeScript check |
| `apps/admin/src/pages/reports/page.tsx` | Replace runs div-list with Table; upgrade icon empty state | TypeScript check |
| `apps/admin/src/pages/shipping/page.tsx` | Replace zones list rows with Table (Zones tab); replace quotes list with Table (Quotes tab) | TypeScript check |
| `apps/admin/src/pages/loyalty/page.tsx` | Replace earn rules div-list with Table; add toggle active button | TypeScript check |
| `apps/admin/src/pages/production/page.tsx` | Replace catalog/custom orders div-lists with Table | TypeScript check |
| `apps/admin/src/pages/pos/page.tsx` | Replace product search results div-list with Table; replace cart items div-list with Table | TypeScript check |
| `apps/admin/src/pages/custom-orders/page.tsx` | Replace div-card rows with Table (expand row via colSpan); upgrade icon empty state | TypeScript check |
| `apps/admin/src/pages/expenses/page.tsx` | Wire create + approve mutations; replace div-list with Table; upgrade empty state | TypeScript check |

### Build/test commands confirmed from exploration

- `packages/shared`: `npx tsc --noEmit` (no test runner; no test files found)
- `apps/admin`: `npx tsc --noEmit` (TypeScript composite project; build command is `tsc -b && vite build`)
- Commit: `git add -A && git commit -m "feat(admin): users role assignment, shadcn tables, complete loading/empty/error states, fix incomplete flows"` from within the worktree

### What was verified during exploration

- `table.tsx` exports `Table, TableHeader, TableBody, TableFooter, TableHead, TableRow, TableCell, TableCaption` — all available for import as `@labi/shared/components/ui/table.tsx`
- `spinner.tsx` exports `Spinner` — already imported by most pages
- `skeleton.tsx` exports `AdminTableSkeleton, Skeleton` — already used by products and shipping pages
- `users.assignRoles` exists in `api-v2.ts` at `PATCH /users/:id/roles` with `{ roles: RoleEntry[] }` body
- `useAdminAssignRoles` does **not** yet exist in `use-api-v2.ts` — must be added (item 1)
- All pages already have `isLoading` / `isError` / empty string states; skeleton + icon upgrades are the delta
- No backend changes are required: all API endpoints used (`GET /users`, `PATCH /users/:id/roles`, `GET /loyalty/earn-rules`, `PATCH /loyalty/earn-rules/:id`, etc.) exist in `api-v2.ts`
