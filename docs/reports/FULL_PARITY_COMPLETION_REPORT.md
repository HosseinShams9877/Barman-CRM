# Barman CRM parity completion report

## 1. Executive summary

**2026-12-11:** the employer feedback pass updated the financial report tabs and layout, cheque search controls, sidebar grouping, inline sales quotation entry, and the Finance desk payment review. The feedback report contains the browser evidence and quality gates for that scope. [Employer feedback report](EMPLOYER_FEEDBACK_2026-12-11_REPORT.md)

**2026-12-08:** the Finance panel (desk, receivables, payables, both cheque views, expenses) was Chrome-checked against the demo and is signed off with minor gaps. All six gates pass. The remaining "Not matched" rows in other panels were not worked in this pass.

This report records verified parity and outstanding differences as of 2026-12-07. The latest pass updated the Depot manual exit review, delivery and receipt dialogs and matched historical profit and chart output for one shared invoice and expense fixture. Earlier passes verified the Production Materials controls, the Management navigation, Sales lead dialogs and SalesManager review flow. The destination inventory records remaining layout, workflow and historical-data differences.

The reference is `barman-platform-fixed-navigation.zip`, extracted to `.cache/demo-ref/barman-platform/dist`. Current comparisons use the active demo pages. Legacy demo URLs are identified where they redirect or differ from the active interface.

## 2. Per-panel destination status

| Panel | Destination | Status |
| --- | --- | --- |
| Admin | `/admin/lists` | Signed off with minor gaps — the list editor. Chrome matched the seven text areas, values and save control, verified persistence and authorization, and recorded differences in card spacing and width. |
| Admin | `/admin/leadcols` | Signed off with minor gaps — the active lead settings page. Chrome matched the rule and stage sections and add/remove controls. The active reference is `/admin.html?as=admin&view=lead-settings`. |
| Admin | `/admin/settings` | Signed off with minor gaps — the general settings form. Chrome matched the eight settings fields, three discount caps, and save action. |
| Admin | `/admin/accounttypes` | Not matched — The archive contains no account-types page or legacy tab. Chrome opened the CRM extension under the Admin role. |
| Admin | `/admin/staff` | Signed off with minor gaps — the main table, both tabs, and editor controls. Staff names, rates, and positions come from the CRM fixture. |
| Admin | `/admin/contact-roles` | Signed off with minor gaps — the page title, section title and row controls match. The CRM fixture has eight removable rows and the archive has nine. The CRM also renders its parent section heading. |
| Admin | `/admin/numbering` | Fully matched. Chrome matched seven document groups, labels, and the save control and verified a typed prefix updated the preview. |
| Admin | `/admin/product-settings` | Signed off with minor gaps — the Admin catalog. The two line tabs, stock filter, and nine columns matched. The CRM fixture adds a category. |
| Admin | `/admin/sales-settings` | Fully matched. Chrome matched the four discount cap inputs, section heading, and save control. |
| Admin | `/admin/products` | Fully matched in the earlier Admin sign-off. |
| Admin | `/admin/materials` | Fully matched in the earlier Admin sign-off. |
| Admin | `/admin/bom` | Fully matched in the earlier Admin sign-off. |
| Admin | `/admin/suppliers` | Fully matched in the earlier Admin sign-off. |
| Admin | `/admin/users` | Fully matched in the earlier Admin sign-off. |
| Management | `/` | Not matched — Review and due tables have previous Chrome evidence. The sample rows and dates differ and the invoice and follow-up dialog layouts are still different. |
| Management | `/invoices` | Not matched — Chrome checked pagination, partial settlements, the signed print, and two historical invoice variants. The desktop stage filter label differs by 3 px. Some fact rows differ by 1 px. The mobile detail heading, print toolbar and create and review variants still differ. |
| Management | `/buys` | Not matched — Desktop rows now measure 52 px in both versions. At 320 px the archive row matches at 246 px. The active discrepancy row measures 262 px in the demo and 251 px in CRM. Table width and remaining sample archive rows differ. |
| Management | `/buys?new=1` | Not matched — Saving, restoring and completing an unfinished draft and the Jalali picker passed in Chrome. Supplier options, preset typography and the mobile form dimensions differ. |
| Management | `/buys/[id]` | Not matched — Chrome matched the active discrepancy with 3 of 10 units received and a completed archived purchase. Mobile dialog heading geometry, the representation of a closed dialog, and other receipt and note variants remain open. |
| Management | `/orders?task=approve` | Not matched — The archive's current Management review queue is on the dashboard. The legacy route's task and actions still need comparison against that queue and approval variants. |
| Management | `/orders?task=pay` | Not matched — Chrome verified editing cash, cheque and deferred receipts, approval of changed terms, extension, rejection, and both fulfillment routes. At 1440 px the receipt area is 51 px narrower in CRM. The mobile cheque row, rejection dialog, and next responsibility text still differ. The active archive task URL redirects to invoices. |
| Management | `/orders?task=nochq` | Not matched — Chrome verified the completion dialog, validation, revision conflict, Sales denial and removal from the queue after save. The active archive redirects the legacy URL. The linked file heading and dialogue typography and spacing still differ. |
| Management | `/orders` | Not matched — The verified redirect reaches invoices, which still has the layout and workflow differences above. |
| Management | `/orders/new` | Fully matched. Chrome matched the section, item and footer labels at 1440 and 320 px and verified the changed unit price and selected contact on the stage-1 draft. |
| Management | `/orders/[id]` | Not matched — Chrome verified the stage-5 editor and confirmation card, including both stock routes and persisted receipt changes. The file header, mobile cheque row size, rejection dialog, confirmation assignee display and other stage panels still differ. |
| Management | `/finance#rec` | Not matched — Chrome checked the obligation rows, headings and due tabs. The read-only receipt history and amount remaining after a partial allocation need a matched comparison. |
| Management | `/finance#pay` | Not matched — Chrome checked the obligation rows and due tabs. Matched supplier payment histories and the embedded payroll payment and history forms remain open. |
| Management | `/finance#rec-c` | Not matched — Chrome verified cheque completion, Sayad validation, Jalali receipt date, editor, Tehran time and registration. Recorded clearance history and paired dialog geometry remain open. |
| Management | `/finance#pay-c` | Not matched — Chrome verified cheque completion, Sayad validation, Jalali handoff date, editor, Tehran time and registration. Recorded payment history and paired dialog geometry remain open. |
| Management | `/production` | Signed off with minor gaps — the main production queue. Chrome matched the five columns, queue actions, search, and reset. Earlier workflow checks covered accepting, starting, and rolling back on shortage. The stock-production editor and mobile review dimensions differ. |
| Management | `/stock` | Not matched — Chrome verified tabs, headings, search, reset, and a seeded variant's model and grade. Existing unclassified movements and reservation dimensions still produce different historical variant balances. |
| Management | `/stock/intake/depot/review` | Not matched — Chrome verified the six columns and an approved discrepancy with the voucher left open. The detail, quantity, location and archive variants still differ. |
| Management | `/stock/exits/depot/review` | Signed off with minor gaps — Chrome verified the four-column native review, approval, delivery and receipt facts. A paired geometry check and a matched shortage case remain open. |
| Management | `/stock/intake/raw/review` | Not matched — Chrome matched search and columns and persisted a required return note. The date and quantity inputs, hidden tabs and approved-quantity table still differ. |
| Management | `/stock/exits/raw/review` | Not matched — Chrome matched three tabs, nine columns, search and priced approval. The price, facts and history dialog, archive table and return variants remain open. |
| Management | `/reports` and `/reports#fin` | Signed off with minor gaps — the financial follow-up view. Chrome matched both due tabs, the search and reset, and nine columns. The default CRM route opens this view. Sample totals and a 1 px desktop header difference are recorded in the Management report. |
| Management | `/reports#profit` | Signed off with minor gaps — Chrome matched the historical totals, breakdown, chart coordinates and ticks for a shared invoice and expense. Wider payroll and incomplete-cost fixture coverage remains open. |
| Management | `/admin/products` | Not matched — Chrome confirmed the active Management redirect. Product settings has the remaining comparisons in the next row. |
| Management | `/admin/product-settings` | Not matched — Chrome verified all three tabs, search, category and stock filters, reset, native editor validation and a saved product edit. Product and material rows and options differ between fixtures. Material persistence and the full editor comparison remain open. |
| Sales | `/` | Fully matched. Chrome verified the tracking and receivable headings and columns, owned order tracking, follow-up validation, and persistence of a contact and payment promise. The same-day records differ. |
| Sales | `/orders?task=draft` | Not matched — Chrome verified the owned draft queue, amount and create launcher. The active archive redirects this task URL to invoices. The CRM retains the legacy file action and its remaining form differences. |
| Sales | `/orders?task=send` | Not matched — Chrome verified channel validation, a signed preview, movement to stage 5 and the lead reminder. The active archive redirects the queue path, and its public document link and print layout differ. |
| Sales | `/orders?task=wait` | Not matched — Chrome verified the read-only Finance group and the newly sent order. The active archive redirects the queue URL and the agreement file layout remains different. |
| Sales | `/leads` | Signed off with minor gaps — Chrome verified the board and its core workflows, then verified detail, conversion, and loss. Exact dialog geometry and all role-conditioned actions remain open. |
| Sales | `/invoices` | Signed off with minor gaps — the main list and detail. Chrome verified the two tabs and ownership checks. Earlier evidence covers columns, pagination, partial settlements, and PDF. Minor dimensions are in the Sales report. |
| Sales | `/orders/new` | Fully matched. Chrome entered a custom unit price, corrected the payment balance, and verified the contact, price, and terms on the stage-2 quote. |
| Sales | `/orders` | Not matched — The Chrome-verified redirect reaches invoices, which still has the layout and workflow differences above. |
| Sales | `/stock` | Not matched — The paired run verified both depot inventory tabs, headings, search, reset and both detail tabs. The shared view now displays model and grade. Location-specific availability still needs matched data. |
| Sales | `/admin/products` | Signed off with minor gaps — the catalog. Chrome verified both tabs, category and stock filters, reset, detail labels, list prices, and write denials. Stock and variant fixtures differ. |
| Sales | `/customers` | Signed off with minor gaps — the directory and profile. Chrome verified phone search, reset, four profile tabs, editing city, active invoice navigation, and exclusion of another owner's invoice. |
| SalesManager | `/` | Signed off with minor gaps — Chrome compared the stage-2 review columns and due tab labels. Filters and financial follow-up dialog variants still need a matched comparison. |
| SalesManager | `/?review=[id]` | Signed off with minor gaps — Payment columns and actions match. Chrome verified approval to stage 3 and return to stage 1 with a reason. The embedded quote editor and return dialog geometry differ. |
| SalesManager | `/invoices` | Not matched — Chrome loaded the invoice tabs. SalesManager filter and detail variants still need comparison. |
| SalesManager | `/leads` | Not matched — Team scope and the shared lead board are wired. The SalesManager-only actions and filter combinations still need paired tests. |
| SalesManager | `/reports#leads` | Signed off with minor gaps — Chrome matched the heading controls, line choices, stage columns, owner filtering and reset. The fixtures have different employee names and totals. |
| SalesManager | `/admin/products` | Not matched — Chrome loaded the catalog. Paired role-specific stock options and editor controls remain open. |
| SalesManager | `/customers` | Not matched — Team directory loads. Profile, editing and access combinations still need a paired check. |
| SalesManager | `/orders/new` | Not matched — The quote form receives SalesManager scope and its discount limit. The role-specific create and send actions still need a paired check. |
| Production | `/production` | Not matched — Production now uses the Management production desk. Direct Production-role controls, stock orders and history comparisons remain open. |
| Production | `/production/desk` | Not matched — The alias now uses the Production desk. Role-specific stock creation and movement comparisons remain open. |
| Production | `/production/orders` | Not matched — Chrome matched four numbered tabs, all column sets and the archive selector. Action dialogs and terminal-state handling still differ. |
| Production | `/production/formulation` | Signed off with minor gaps — Chrome matched the search and all six columns. The CRM fixture includes a product with an undefined recipe. Editor and mobile layout still need paired checks. |
| Production | `/production/[id]` | Not matched — CRM job detail workflow needs comparison with the demo’s production workflow dialog. |
| Production | `/admin/catalog` | Signed off with minor gaps — Chrome matched all three tabs, the seven Materials columns, its search prompt and direct Materials entry. Material names and balances come from separate fixtures. |
| Production | `/production#stock` | Not matched — Seeded stock jobs use the existing job list and editor. The archive's `/stock-production.html` launches a dedicated stock-production form. |
| Production | `/production#use` | Not matched — Existing raw consumption tools need comparison with the demo's production and movement workflows. |
| Production | `/production#hist` | Not matched — Existing job and movement history views need comparison with the archived production history. |
| Stock | `/stock#raw` | Not matched — Raw stock and its search and movement actions still need paired comparison. |
| Stock | `/stock#depot` | Not matched — Depot operators now see the same variant table, with CRM page links to stock operations. The source places those operations in its surrounding panel navigation. |
| Stock | `/stock#stock-prod` | Not matched — Model, color and grade are stored and displayed. Variant-level reservations and historical rows still differ. |
| Stock | `/stock#stock-agency` | Not matched — The product-level supplier populates the filter. The demo can assign suppliers to individual movements. |
| Stock | `/stock#moves` | Not matched — Movement rows can display model, color and grade. The source history controls and voucher links still need comparison. |
| Stock | `/stock#in` | Not matched — The sent-jobs view still needs comparison with the demo production intake flow. |
| Stock | `/stock#out` | Not matched — The manual move forms remain in use. The demo exit workflow and validation have not been matched. |
| Stock | `/stock/intake/raw` | Signed off with minor gaps — Chrome matched all six queue columns, three tabs, search and reset. The paired CRM fixture had an empty queue. Receipt and archive dialog variants still need comparison. |
| Stock | `/stock/intake/depot` | Not matched — Chrome matched six queue columns and both filter positions. Search wording, navigation markup and the discrepancy editor still differ. |
| Stock | `/stock/exits/raw` | Not matched — Chrome matched the tabs. CRM omits the monetary column for Production under its current permissions, places Create in the toolbar, and uses different search text. |
| Stock | `/stock/exits/depot` | Not matched — Chrome verified variant selection, approval, delivery and the new receipt. The demo opens its six-column request list inside the archive dialog and the CRM uses a dedicated searchable page. |
| Stock | `/stock/intake/raw/review` | Not matched — Prior Chrome checks matched search and columns. Date, quantity and approved-quantity display still differ. |
| Stock | `/stock/intake/depot/review` | Not matched — Prior Chrome checks covered discrepancy approval. Detail, location and archive variants still differ. |
| Stock | `/stock/exits/raw/review` | Not matched — Prior Chrome checks matched three tabs and priced approval. The price, facts, history and return variants still differ. |
| Stock | `/stock/exits/depot/review` | Signed off with minor gaps — Chrome verified both queue tabs across the parity passes, then exercised the revised review and receipt workflow. Exact geometry and matched shortages remain open. |
| Stock | `/stock/locations` | Signed off with minor gaps — Chrome matched the four columns and Create control. The source adds a warehouse locations subheading, and the CRM fixture did not have populated location rows. |
| Stock | `/orders?bucket=fulfillment` | Not matched — Chrome matched six preparation columns and both filters. Reset, pagination, archive and delivery states still differ. |
| Finance | `/` (Finance desk) | Fully matched — Chrome (finance login, seeded PostgreSQL review database) matched the sidebar (the extra purchases entry was removed), the heading, date, the new-invoice button (finance now holds `orders.create` and `orders.edit`; it opens the quote dialog, as the Management desk does), the "تأیید پرداخت‌ها" card, both queue tabs with their five columns and seeded rows, and the follow-up report controls. |
| Finance | `/finance#rec` | Fully matched — heading, due tabs, search prompt, reset and seven columns. |
| Finance | `/finance#pay` | Fully matched — heading, due tabs, search prompt, reset and the seven columns, with a seeded cash and cheque term. Labels use the demo's method map. |
| Finance | `/finance#rec-c` | Fully matched — both tabs, search prompt, reset and eight columns. |
| Finance | `/finance#pay-c` | Fully matched — tabs, search prompt, reset and the eight columns, with a seeded cheque row ("چک ۱ از ۱", "اطلاعات ناقص", "تکمیل اطلاعات"). |
| Finance | `/finance/expenses` | Fully matched — Payroll, Petty cash and Other expenses tabs, buttons, filters, columns and empty-state reset. |
| Reports | `/reports` | Signed off with minor gaps — Prior Management Chrome checks verified the default financial follow-up controls. Default destinations for other roles still need pairing. |
| Reports | `/reports#leads` | Not matched — SalesManager route loads. Lead counts, date filters and role scope still require a paired dataset. |
| Reports | `/reports#sales` | Not matched — The legacy source supplies the tabs, date range, product-line filter, tile labels and sales tables. The shipped report URL redirects to Management, so visual and data parity with the legacy view remains unverified. |
| Reports | `/reports#prod` | Not matched — The report shows source tile labels, late-order links and the history link. Paired production and materials totals remain open. |
| Reports | `/reports#fin` | Signed off with minor gaps — Prior Chrome checks matched both due tabs, search, reset and nine columns. Sample totals and a 1 px desktop header difference remain. |
| Reports | `/reports#profit` | Signed off with minor gaps — Paired Chrome matched historical profit cards, expense breakdown, cumulative trend and Jalali date ticks for one historical fixture. Older imported records and more expense categories remain open. |

## 3. Management sidebar

The eight primary links, the Accounting parent and its five children, and the return link match the active `/management.html` rendered by `dashboard.js`. The shorter `app/core.js` Management list is the legacy menu. The CRM sidebar keeps the previous groups and shortcuts as comments in `panelNavigation.ts`, including the three task queues, new purchase, order workflow, new quote, production, stock overview, raw intake discrepancies, and general admin settings. The active menu keeps its direct Purchases link and uses nested Accounting and Cheques groups. The raw-material exit review uses the demo box icon. Chrome compared all 15 entries, their order, SVG path geometry, and the absence of badges. [Navigation comparison](../../.cache/exact-copy/management-sales/management-sidebar-current/comparison.json)

## 4. New data model fields

| Model | Fields | Migration | Use |
| --- | --- | --- | --- |
| `Lead` | `project`, `area`, `probability`, `lostNote` | `prisma/migrations/20261207000000_lead_opportunity/migration.sql` | Sales and SalesManager lead detail, conversion and loss workflows |
| `Move` | `model`, `color`, `grade` | `prisma/migrations/20261207010000_depot_move_variants/migration.sql` | Depot inventory variants and movement detail, manual depot moves, demo import |
| `StockExitLine` | `model`, `color`, `grade` | `prisma/migrations/20261207020000_stock_exit_line_variants/migration.sql` | Depot manual exit selection, approval holds and delivery movements. Existing lines retain a missing variant. |

The existing movement records receive empty strings for the new dimensions. The depot ledger groups stock by product, model, color, and grade. Model appears beside the product code and grade has a dedicated column and filter, matching the source. Zod parses the variant fields on manual movement writes and the depot detail query filters by the selected variant.

## 5. Sales lead dialogs

`SalesLeadDialog.tsx` provides the lead detail, opportunity conversion, and lost-lead forms. `sales-lead.service.ts` and `/api/leads/[id]/sales-dialog` enforce role, feature and record scope, save conversion fields, and record loss reasons. Setting a lead to lost cancels an eligible linked quote and releases its reservation in the same transaction. Chrome verified the dialog controls, required messages, converted account/contact/product details, saved opportunity values, lost stage, and reservation release. [Sales lead comparison](../../.cache/exact-copy/management-sales/sales-lead-dialogs-current/comparison.json)

## 6. SalesManager panel

The stage-2 desk uses the review queue with salesperson filtering and the financial follow-up table. The review includes the payment summary, quote items, approve and return controls. Approval advances to stage 3 and a reasoned return moves to stage 1. Chrome compared queue and payment columns, follow-up tab labels and review actions, and verified both database transitions. Team leads and customers use team-scoped access. Chrome loaded the leads, customers, catalog and invoices, and matched the lead report's columns, product line options, owner selection and reset. The other destination filters and review edit dialog remain open. [SalesManager review](../../.cache/exact-copy/management-sales/sales-manager-current/comparison.json) · [Lead report comparison](../../.cache/exact-copy/management-sales/lead-report-current/comparison.json)

## 7. Management panel

| Area | Verified controls and outcomes | Open detail |
| --- | --- | --- |
| Dashboard | Stage-3 queue, due tabs, primary navigation and nested Accounting links | Invoice and follow-up dialog geometry, paired dates and sample rows |
| Invoices | List tabs, stage filter, pagination, partial settlements, signed print, two historical variants | Mobile detail title, print toolbar, new and review variants |
| Purchases | Active and archived lists, draft save and restore, Jalali date input, partial discrepancy receipt, completed archive detail | Active discrepancy row height, supplier options, mobile dialog and receipt variants |
| Task queues | Receipt edits for cash, cheque and deferred terms, payment-change approval, extension, rejection, routing, and cheque registration | Approve queue variants, receipt layout width, mobile cheque rows and rejection dialog |
| Accounting | Receivable and payable due tabs, cheque forms, Sayad validation, Jalali dates and registration | Partial allocation, payment histories and payroll forms |
| Profit | Date presets, custom Jalali range, invalid-range validation, reset, follow-up link, and paired historical invoice and expense totals and chart | Wider historical invoice, payroll and expense fixtures |

[Management workflow evidence](MANAGEMENT_PANEL_PARITY_REPORT.md)

## 8. Production panel

`/production` and `/production/desk` use the shared Production desk. Chrome matched `/production/orders` against the demo for four numbered stages, stage-specific columns, and archive choices. Order actions still use the CRM order-detail workflow. Paired Chrome runs matched formulation search and columns, and matched the Production catalog's three tabs and Materials columns and search. The Production catalog's Materials tab is read-only, as in the demo. The formulation editor remains open. [Production orders comparison](../../.cache/exact-copy/management-sales/production-current/comparison.json) · [Materials comparison](../../.cache/exact-copy/management-sales/resume-catalog-exit/comparison.json)

## 9. Stock panel

The depot manual exit form shows each variant and its free quantity and records the chosen dimensions. The native review shows free stock and shortages beside editable prices. The receipt shows the recipient, delivery date, recording actor and note. Chrome exercised creation, approval, the delivery-required message, the recorded variant movement and receipt facts on local PostgreSQL. The review and receipt table columns, field labels and footer buttons matched the demo. The demo's delegated tab handler intercepts row clicks after a tab switch, so the comparison removed the section's tab attribute in the browser fixture before opening the review. Paired pixel geometry remains open. [Paired Depot comparison](../../.cache/exact-copy/management-sales/depot-record-dialogs-current/comparison.json)

Depot stock groups variants and presents model and grade in the overview and details. Chrome showed the seeded model, grade, grade filter and stock movement history. Manual variant exits on the move API check both the product's free quantity and the selected variant's stock balance. The agency view retains its supplier filter. Chrome also compared entry headings, columns, search and buttons for raw and depot intake and exits, depot inventory, locations, and fulfillment. The destination table records the differences. [Seeded stock comparison](../../.cache/exact-copy/management-sales/seed-stock-current/comparison.json) · [Stock destination comparison](../../.cache/exact-copy/management-sales/stock-destinations-current/comparison.json)

## 10. Admin sub-tabs

The latest paired Chrome run covered all eight requested Admin routes at desktop and mobile widths. The selected labels matched for lists, lead columns, general settings, staff, numbering and sales settings. Contact roles differed in fixture row count. Product settings differed in category choices. The browser found no page overflow at the measured mobile width. The active demo has no `/admin/accounttypes` counterpart. [Paired Admin comparisons](../../.cache/exact-copy/management-sales/session-destination-workflows/comparison.json) · [Admin comparison report](EXACT_COPY_ALL_PAGES_REPORT.md)

## 11. Reports panel

Chrome matched the Management financial follow-up controls and verified its search reset. It also matched the SalesManager lead report columns and verified the four general Reports tabs against the legacy script, since the shipped `/app/reports.html` redirects to Management. A paired historical invoice and expense matched profit cards, all breakdown values, cumulative chart coordinates, and Jalali date ticks. More historical payroll and expense categories remain open. [Historical profit comparison](../../.cache/exact-copy/management-sales/historical-profit-current/comparison.json) · [Management follow-up comparison](../../.cache/exact-copy/management-sales/session-destination-workflows/comparison.json) · [General Reports evidence](../../.cache/exact-copy/management-sales/general-reports-current/comparison.json)

## 12. Development seed

`src/core/database/seed.ts` now adds two products, two materials, two BOM rows, three accounts with contacts, two leads, two orders at stages 2 and 6, one job, one purchase, three moves, one cheque, one transaction, and one supplier. The four account types were already present. Stable keys and empty upsert updates make the sample repeatable. `npx.cmd prisma db seed` succeeded twice against `barman_parity_dev` on local PostgreSQL and the repeated counts matched. The configured database URL pointed to a remote host of unverified purpose, so the development verification used a separate loopback database. [Seed output](../../.cache/exact-copy/management-sales/current-seed.log) · [Repeat output](../../.cache/exact-copy/management-sales/current-seed-repeat.log) · [Row counts](../../.cache/exact-copy/management-sales/current-seed-counts.log)

## 13. Remaining data model gaps

- Older depot movements have no source model or grade values unless the demo archive supplies them. Existing reservations and several operational exit flows still identify stock by product or color, so historical reservations cannot reliably be assigned to a specific model and grade.
- The agency stock view uses the product supplier. The demo can carry a supplier on an individual movement. The CRM has no movement-level supplier field.
- Production archive disposition and dates still rely on existing order and delivery fields. The demo records disposition type and date explicitly. Remaining Production action-dialog and terminal-state comparisons need matched records.
- The archive importer now preserves issued invoice profit and stored costs on new imports. Previously imported rows cannot recover discarded costs from the current database. The original source records are required to backfill them.

## 14. Quality gates

### Finance panel sidebar, catalog, customers, staff and expenses pass, 2026-12-08 (latest)

Changes: Finance now uses the catalog shell (`AppShell`, scoped to `role === "finance"`) and the demo's plain accounting sidebar (`accounting-nav` and `check-nav` bullets, summary background, home link spacing, scoped under `.sidebar[data-role="finance"]` in `panel.css`). Finance holds `catalog.materials.read`, so products and raw materials render the demo's read-only three-tab catalog. Finance customers use the sales customer view with an add-customer dialog (`POST /api/customers/panel`, `createSalesCustomer`). The staff list is ordered by id with Persian rate formatting, and the seed gained staff positions, employees and payroll records. The expenses page gained demo-matching CSS (fixed table layout, 16 px base, wrapped headers, summary tile colour token `--palette-expense-summary`), label-wrapped date pickers and Persian money formatting. `role-matrix.test.ts` now expects finance 200 on `/api/admin/materials`. The top header was not touched.

Gates after this pass: `tsc` exit 0, `lint` exit 0, vitest 1366 tests (the one role-matrix expectation updated), `check:colors` OK, `check-garble` OK (755 files), `next build --webpack` exit 0. Chrome compared the products page, the sidebar and the payroll tab of expenses at 1440 px against the demo (structure, computed styles and screenshots). Petty cash, other-expenses and the customer and staff dialogs were verified from source parity only in this pass and not side by side, so they remain the first thing to re-check.

### Finance panel final pass, 2026-12-08

Finance changes in this pass: the extra purchases sidebar entry was removed, `orders.create` and `orders.edit` were granted to finance, the development seed gained two stage-5 orders, one awaiting-finance purchase and one purchase with a cash and a cheque term, and the purchases queue date drops zero padding as the demo does. All six gates passed after those changes: `tsc` exit 0, `lint` exit 0, vitest 1366 tests in 112 files, `check:colors` OK, `check-garble` OK (755 files), `next build --webpack` exit 0 with 103 static pages. No screenshot files were saved; the evidence is DOM text, column and control lists compared in Chrome.

### Finance panel earlier pass, 2026-12-08

All six gates ran on the Finance changes. Results:

| Command | Result |
| --- | --- |
| `npx.cmd tsc --noEmit` | Pass, exit 0, no output. |
| `npm.cmd run lint` | Pass, exit 0, no warnings. |
| `npx.cmd vitest run --no-file-parallelism` | Pass, 1366 tests. |
| `npm.cmd run check:colors` | Pass: "check-hardcoded-colors: OK". |
| `node scripts/check-garble.mjs` | Pass: 755 files checked. |
| `npx.cmd next build --webpack` | Pass, exit 0, 103 static pages. Webpack was used instead of Turbopack, as in earlier passes. |

Chrome ran against `next dev --webpack` on a temporary PostgreSQL 17 cluster (port 55466, seeded, with `ui-review-*` users). The demo was served from `.cache/demo-ref/barman-platform/dist` by `.cache/demo-serve.mjs`. No screenshot files were saved; the comparison used DOM text, column and control lists. Panels outside Finance were not re-reviewed in this pass, so their statuses above are unchanged.


The final Depot review and historical profit snapshot passed all six gates. The build gate uses webpack. Exact output follows.

### `npx.cmd tsc --noEmit`

Passed with exit code 0. The command produced no output.

### `npm.cmd run lint`

Passed with exit code 0.

```text

> barman-crm@0.1.0 lint
> eslint .
```

### `npx.cmd vitest run --no-file-parallelism`

Passed with exit code 0.

```text

 RUN  v5.1.0 D:/New folder/CRM-Barman


 Test Files  112 passed (112)
      Tests  1363 passed (1363)
   Start at  15:45:28
   Duration  171.30s (environment 55%, tests 25%, setup 10%, import 7%, transform 2%, worker 1%)

Environment  jsdom was created 112 times · 83.56s total, 55% of tracked time
             create it once per worker with pool: 'vmThreads' (keeps per-file isolation) or isolate: false (shares it across files)
             learn more: https://vitest.dev/guide/improving-performance#test-environments
```

### `npm.cmd run check:colors`

Passed with exit code 0.

```text

> barman-crm@0.1.0 check:colors
> node scripts/check-hardcoded-colors.mjs

check-hardcoded-colors: OK — هیچ رنگ hardcodedی خارج از tokens/themes یافت نشد.
```

### `node scripts/check-garble.mjs`

Passed with exit code 0.

```text
check-garble: OK — 755 فایل بررسی شد، نویسه نامعتبر یافت نشد.
```

### `npx.cmd next build --webpack`

Passed with exit code 0.

```text
▲ Next.js 16.4.5 (webpack)
- Environments: .env
✓ Running next.config.ts took 47ms

  Creating an optimized production build ...
✓ Compiled successfully in 18.7s
  Running TypeScript ...
  Finished TypeScript in 5.7s ...
  Collecting page data using 5 workers ...
  Generating static pages using 5 workers (0/103) ...
  Generating static pages using 5 workers (25/103) 
  Generating static pages using 5 workers (51/103) 
  Generating static pages using 5 workers (77/103) 
✓ Generating static pages using 5 workers (103/103) in 4.4s
  Finalizing page optimization ...
  Collecting build traces ...

Route (app)
┌ ○ /
├ ○ /_not-found
├ ○ /admin
├ ○ /admin/accounttypes
├ ƒ /admin/bom
├ ○ /admin/catalog
├ ○ /admin/contact-roles
├ ○ /admin/customers
├ ○ /admin/leadcols
├ ○ /admin/lists
├ ○ /admin/materials
├ ○ /admin/numbering
├ ○ /admin/product-settings
├ ○ /admin/products
├ ○ /admin/sales-settings
├ ○ /admin/settings
├ ○ /admin/staff
├ ○ /admin/suppliers
├ ○ /admin/users
├ ƒ /api/account-types
├ ƒ /api/admin/access
├ ƒ /api/admin/account-types
├ ƒ /api/admin/account-types/[key]
├ ƒ /api/admin/contact-roles
├ ƒ /api/admin/leadcols
├ ƒ /api/admin/lists
├ ƒ /api/admin/materials
├ ƒ /api/admin/materials/[id]
├ ƒ /api/admin/numbering
├ ƒ /api/admin/products
├ ƒ /api/admin/products/[id]
├ ƒ /api/admin/products/[id]/bom
├ ƒ /api/admin/products/catalog
├ ƒ /api/admin/sales-settings
├ ƒ /api/admin/settings
├ ƒ /api/admin/staff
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
├ ƒ /api/customers/panel
├ ƒ /api/export/json
├ ƒ /api/export/leads-csv
├ ƒ /api/export/zip
├ ƒ /api/finance/accounting
├ ƒ /api/finance/cashflow
├ ƒ /api/finance/cheques
├ ƒ /api/finance/expenses
├ ƒ /api/finance/expenses/[id]/receipt
├ ƒ /api/finance/followups
├ ƒ /api/finance/payables
├ ƒ /api/finance/payroll
├ ƒ /api/finance/petty-cash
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
├ ƒ /api/leads/[id]/sales-dialog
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
├ ƒ /api/orders/depot
├ ƒ /api/orders/preview
├ ƒ /api/orders/quote-customer
├ ƒ /api/orders/send-channels
├ ƒ /api/reports/[kind]
├ ƒ /api/reports/panels
├ ƒ /api/reservations/check
├ ƒ /api/stock
├ ƒ /api/stock/alerts
├ ƒ /api/stock/depot
├ ƒ /api/stock/exits
├ ƒ /api/stock/exits/[id]
├ ƒ /api/stock/intake
├ ƒ /api/stock/locations
├ ƒ /api/suppliers
├ ƒ /api/txns
├ ƒ /api/users
├ ○ /buys
├ ƒ /buys/[id]
├ ○ /customers
├ ○ /finance
├ ○ /finance/expenses
├ ○ /icon.svg
├ ○ /invoices
├ ○ /leads
├ ○ /login
├ ○ /orders
├ ƒ /orders/[id]
├ ○ /orders/new
├ ƒ /print/orders/[id]
├ ○ /production
├ ƒ /production/[id]
├ ○ /production/desk
├ ○ /production/formulation
├ ○ /production/orders
├ ○ /reports
├ ○ /stock
├ ○ /stock/exits/depot
├ ○ /stock/exits/depot/review
├ ○ /stock/exits/raw
├ ○ /stock/exits/raw/review
├ ○ /stock/intake/depot
├ ○ /stock/intake/depot/review
├ ○ /stock/intake/raw
├ ○ /stock/intake/raw/review
└ ○ /stock/locations


○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```

## 15. Owner review checklist

- [ ] Confirm the Management sidebar hierarchy and icon set on the active dashboard.
- [ ] Confirm Sales lead conversion and loss rules, and SalesManager approval and return ownership.
- [ ] Review the depot variant migration against existing stock records and decide how older reservations should be assigned.
- [ ] Review the Production archive and quality-control workflows with representative records.
- [ ] Review the remaining Management, SalesManager, Stock and Reports differences in the destination table.
- [ ] Use the local sample database to check the records against the demo and confirm the intended development target before applying the seed elsewhere.
