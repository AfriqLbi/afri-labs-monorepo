# Labi Monorepo

pnpm workspace monorepo containing the LABI storefront and admin dashboard.

## Apps
- `apps/storefront` - www.labiafrica.com (name: @labi/storefront)
- `apps/admin` - admin.labiafrica.com (name: @labi/admin)

## Packages
- `packages/shared` - shared UI components, hooks, and utilities (name: @labi/shared)

## Setup

```bash
pnpm install
```

## Build

```bash
pnpm --filter @labi/storefront build
pnpm --filter @labi/admin build
```
