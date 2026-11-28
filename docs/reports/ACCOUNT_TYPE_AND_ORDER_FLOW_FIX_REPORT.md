# Account type and order flow fix

## Account types

The configured Neon database had `account_types` and a double-precision `order_items.qty`, but a read-only check found zero type rows and no `_prisma_migrations` table. The PostgreSQL Prisma schema defines `AccountType`. The checked-in account-type migration contains the four starter rows and uses the repository's SQLite migration history. The existing seed entry point was separate from the schema setup. Both account-type endpoints returned the empty list, the customer form accepted it as its option list, and customer creation rejected `kind` because the matching type did not exist.

The shared account-type service now initializes `customer`, `supplier`, `partner`, and `unknown` when the protected `unknown` row is absent. The seed entry point uses the same insert. Concurrent requests can initialize safely, and reruns preserve administrators' edits and intentional deletions. The customer form loads the actual options when opened and provides a Persian loading state and retry. The admin panel can also retry. The existing customer API accepts and persists a dynamic `kind` and validates the selected type's name requirement.

## Verification

- An authenticated smoke test against a local PostgreSQL database started with an empty catalog. Concurrent customer and admin requests returned all four defaults. Customer creation returned HTTP 201 for the built-in `customer` and a newly configured type with an optional name. Unknown keys and missing required names returned HTTP 400.
- Headless Chrome against `next start` verified the Persian labels, RTL direction, dropdown interaction, and saving a typed account on `/customers` and inside `/orders/new`. The pre-invoice form selected the new account automatically. The admin account-type page displayed the newly configured type.
- Finance lacked `orders.status.change`, which blocked payment confirmation. The role now reaches its existing stage action, and the order page uses the same stage and cancellation rules as the server. Requests from the wrong role still returned HTTP 403.
- The production order passed all 11 stages using separate sales, sales manager, management, finance, production, and depot accounts. The test verified payment, raw material consumption, QC handoff, depot receipt, packing, delivery, stock deduction, and reservation release. An agency order also reached delivery with a quantity of 2.5 and skipped the production stages.
- Neon was inspected read-only. These checks used isolated records. Deploying the code makes the next account-type access initialize the empty Neon catalog.

## Quality gates

All six commands exited with code 0. The build used a 2560 MB Node heap limit. PowerShell set `NODE_OPTIONS` before invoking the command.

### `npx tsc --noEmit`

Exit code 0. The command produced no output.

```text
```

### `npm run lint`

Exit code 0.

```text

> barman-crm@0.1.0 lint
> eslint .

```

### `npx vitest run --no-file-parallelism`

Exit code 0.

```text

 RUN  v5.1.0 D:/New folder/CRM-Barman


 Test Files  112 passed (112)
      Tests  1345 passed (1345)
   Start at  18:37:30
   Duration  290.29s (environment 57%, tests 15%, setup 13%, import 11%, transform 3%, worker 1%)

Environment  jsdom was created 112 times · 147.83s total, 57% of tracked time
             create it once per worker with pool: 'vmThreads' (keeps per-file isolation) or isolate: false (shares it across files)
             learn more: https://vitest.dev/guide/improving-performance#test-environments

```

### `npm run check:colors`

Exit code 0.

```text

> barman-crm@0.1.0 check:colors
> node scripts/check-hardcoded-colors.mjs

check-hardcoded-colors: OK — هیچ رنگ hardcodedی خارج از tokens/themes یافت نشد.
```

### `node scripts/check-garble.mjs`

Exit code 0.

```text
check-garble: OK — 590 فایل بررسی شد، نویسه نامعتبر یافت نشد.
```

### `NODE_OPTIONS=--max-old-space-size=2560 npx next build`

Exit code 0.

```text
▲ Next.js 16.4.5 (Turbopack)
- Environments: .env
✓ Running next.config.ts took 86ms

  Creating an optimized production build ...
✓ Compiled successfully in 13.7s
  Running TypeScript ...
  Finished TypeScript in 16.5s ...
  Collecting page data using 5 workers ...
  Generating static pages using 5 workers (0/63) ...
  Generating static pages using 5 workers (15/63) 
  Generating static pages using 5 workers (31/63) 
  Generating static pages using 5 workers (47/63) 
✓ Generating static pages using 5 workers (63/63) in 1343ms
  Finalizing page optimization ...

Route (app)
┌ ○ /
├ ○ /_not-found
├ ○ /admin
├ ○ /admin/accounttypes
├ ○ /admin/bom
├ ○ /admin/customers
├ ○ /admin/leadcols
├ ○ /admin/lists
├ ○ /admin/materials
├ ○ /admin/products
├ ○ /admin/settings
├ ○ /admin/suppliers
├ ○ /admin/users
├ ƒ /api/account-types
├ ƒ /api/admin/account-types
├ ƒ /api/admin/account-types/[key]
├ ƒ /api/admin/leadcols
├ ƒ /api/admin/lists
├ ƒ /api/admin/materials
├ ƒ /api/admin/materials/[id]
├ ƒ /api/admin/products
├ ƒ /api/admin/products/[id]
├ ƒ /api/admin/products/[id]/bom
├ ƒ /api/admin/settings
├ ƒ /api/admin/suppliers
├ ƒ /api/admin/suppliers/[id]
├ ƒ /api/admin/users
├ ƒ /api/admin/users/[id]
├ ƒ /api/auth/login
├ ƒ /api/auth/logout
├ ƒ /api/auth/me
├ ƒ /api/buys
├ ƒ /api/buys/[id]
├ ƒ /api/buys/[id]/approve
├ ƒ /api/buys/[id]/cheques/[cid]
├ ƒ /api/buys/[id]/finance
├ ƒ /api/buys/[id]/receive
├ ƒ /api/buys/[id]/return
├ ƒ /api/catalog/materials
├ ƒ /api/catalog/products
├ ƒ /api/customers
├ ƒ /api/customers/[id]
├ ƒ /api/customers/[id]/deactivate
├ ƒ /api/export/json
├ ƒ /api/export/leads-csv
├ ƒ /api/export/zip
├ ƒ /api/finance/cashflow
├ ƒ /api/finance/cheques
├ ƒ /api/finance/payables
├ ƒ /api/finance/receivables
├ ƒ /api/health
├ ƒ /api/home/summary
├ ƒ /api/jobs
├ ƒ /api/jobs/[id]
├ ƒ /api/jobs/[id]/qc
├ ƒ /api/jobs/[id]/receive
├ ƒ /api/jobs/[id]/start
├ ƒ /api/leads
├ ƒ /api/leads/[id]
├ ƒ /api/leads/[id]/followups
├ ƒ /api/leads/board
├ ƒ /api/leads/import
├ ƒ /api/moves
├ ƒ /api/moves/[id]
├ ƒ /api/orders
├ ƒ /api/orders/[id]
├ ƒ /api/orders/[id]/cancel
├ ƒ /api/orders/[id]/cheques
├ ƒ /api/orders/[id]/cheques/[cid]
├ ƒ /api/orders/[id]/payments
├ ƒ /api/orders/[id]/payments/[pid]
├ ƒ /api/orders/[id]/plan
├ ƒ /api/orders/[id]/print-token
├ ƒ /api/orders/[id]/stage
├ ƒ /api/orders/preview
├ ƒ /api/reports/[kind]
├ ƒ /api/reservations/check
├ ƒ /api/stock
├ ƒ /api/stock/alerts
├ ƒ /api/suppliers
├ ƒ /api/txns
├ ƒ /api/users
├ ○ /buys
├ ƒ /buys/[id]
├ ○ /customers
├ ○ /finance
├ ○ /icon.svg
├ ○ /leads
├ ○ /login
├ ○ /orders
├ ƒ /orders/[id]
├ ○ /orders/new
├ ƒ /print/orders/[id]
├ ○ /production
├ ƒ /production/[id]
├ ○ /reports
└ ○ /stock


○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand

```
