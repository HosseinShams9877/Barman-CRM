# Management, Sales, and Admin parity summary

Review date 2026-12-06. The next parity pass and its current destination table are in the full report. Fully matched means the destination passed the agreed main-page sign-off for structure, controls, filters, columns, and styling. Detailed reports retain workflow, fixture, and measurement differences. The build gate uses webpack. [Full parity report](FULL_PARITY_COMPLETION_REPORT.md) · [Browser comparisons from this pass](../../.cache/exact-copy/management-sales/session-destination-workflows/comparison.json)

| Panel | Destination | Status and remaining difference |
| --- | --- | --- |
| Management | `/` | Not matched. Review and due tables have previous Chrome evidence. The sample rows and dates differ and the invoice and follow-up dialog layouts are still different. |
| Management | `/invoices` | Not matched. Chrome checked pagination, partial settlements, the signed print, and two historical invoice variants. The desktop stage filter label differs by 3 px. Some fact rows differ by 1 px. The mobile detail heading, print toolbar and create and review variants still differ. |
| Management | `/buys` | Not matched. Desktop rows now measure 52 px in both versions. At 320 px the archive row matches at 246 px. The active discrepancy row measures 262 px in the demo and 251 px in CRM. Table width and remaining sample archive rows differ. |
| Management | `/buys?new=1` | Not matched. Saving, restoring and completing an unfinished draft and the Jalali picker passed in Chrome. Supplier options, preset typography and the mobile form dimensions differ. |
| Management | `/buys/[id]` | Not matched. Chrome matched the active discrepancy with 3 of 10 units received and a completed archived purchase. Mobile dialog heading geometry, the representation of a closed dialog, and other receipt and note variants remain open. |
| Management | `/orders?task=approve` | Not matched. The archive's current Management review queue is on the dashboard. The legacy route's task and actions still need comparison against that queue and approval variants. |
| Management | `/orders?task=pay` | Not matched. Chrome verified editing cash, cheque and deferred receipts, approval of changed terms, extension, rejection, and both fulfillment routes. At 1440 px the receipt area is 51 px narrower in CRM. The mobile cheque row, rejection dialog, and next responsibility text still differ. The active archive task URL redirects to invoices. |
| Management | `/orders?task=nochq` | Not matched. Chrome verified the completion dialog, validation, revision conflict, Sales denial and removal from the queue after save. The active archive redirects the legacy URL. The linked file heading and dialogue typography and spacing still differ. |
| Management | `/orders` | Not matched. The verified redirect reaches invoices, which still has the layout and workflow differences above. |
| Management | `/orders/new` | Fully matched. Chrome matched the section, item and footer labels at 1440 and 320 px and verified the changed unit price and selected contact on the stage-1 draft. |
| Management | `/orders/[id]` | Not matched. Chrome verified the stage-5 editor and confirmation card, including both stock routes and persisted receipt changes. The file header, mobile cheque row size, rejection dialog, confirmation assignee display and other stage panels still differ. |
| Management | `/finance#rec` | Not matched. Chrome checked the obligation rows, headings and due tabs. The read-only receipt history and amount remaining after a partial allocation need a matched comparison. |
| Management | `/finance#pay` | Not matched. Chrome checked the obligation rows and due tabs. Matched supplier payment histories and the embedded payroll payment and history forms remain open. |
| Management | `/finance#rec-c` | Not matched. Chrome verified cheque completion, Sayad validation, Jalali receipt date, editor, Tehran time and registration. Recorded clearance history and paired dialog geometry remain open. |
| Management | `/finance#pay-c` | Not matched. Chrome verified cheque completion, Sayad validation, Jalali handoff date, editor, Tehran time and registration. Recorded payment history and paired dialog geometry remain open. |
| Management | `/production` | Fully matched for the main production queue. Chrome matched the five columns, queue actions, search, and reset. Earlier workflow checks covered accepting, starting, and rolling back on shortage. The stock-production editor and mobile review dimensions differ. |
| Management | `/stock` | Not matched. The tabs, seven headings, search, and reset passed. The next pass verified seeded model and grade values in Chrome. Historical variant balances and reservation allocation still differ. |
| Management | `/stock/intake/depot/review` | Not matched. Chrome verified the six columns and an approved discrepancy with the voucher left open. The detail, quantity, location and archive variants still differ. |
| Management | `/stock/exits/depot/review` | Not matched. Chrome matched both tabs and the six columns and persisted a return reason. The request and receipt dialog structure and shortages and delivered variants still differ. |
| Management | `/stock/intake/raw/review` | Not matched. Chrome matched search and columns and persisted a required return note. The date and quantity inputs, hidden tabs and approved-quantity table still differ. |
| Management | `/stock/exits/raw/review` | Not matched. Chrome matched three tabs, nine columns, search and priced approval. The price, facts and history dialog, archive table and return variants remain open. |
| Management | `/reports` and `/reports#fin` | Fully matched for the financial follow-up view. Chrome matched both due tabs, the search and reset, and nine columns. The default CRM route opens this view. Sample totals and a 1 px desktop header difference are recorded in the Management report. |
| Management | `/reports#profit` | Not matched. Chrome verified all presets, custom Jalali date selection, invalid-range validation, reset and the follow-up link. Historical invoice costs, period expense totals and the matching chart remain open. |
| Management | `/admin/products` | Not matched. Chrome confirmed the active Management redirect. Product settings has the remaining comparisons in the next row. |
| Management | `/admin/product-settings` | Not matched. Chrome verified all three tabs, search, category and stock filters, reset, native editor validation and a saved product edit. Product and material rows and options differ between fixtures. Material persistence and the full editor comparison remain open. |
| Sales | `/` | Fully matched. Chrome verified the tracking and receivable headings and columns, owned order tracking, follow-up validation, and persistence of a contact and payment promise. The same-day records differ. |
| Sales | `/orders?task=draft` | Not matched. Chrome verified the owned draft queue, amount and create launcher. The active archive redirects this task URL to invoices. The CRM retains the legacy file action and its remaining form differences. |
| Sales | `/orders?task=send` | Not matched. Chrome verified channel validation, a signed preview, movement to stage 5 and the lead reminder. The active archive redirects the queue path, and its public document link and print layout differ. |
| Sales | `/orders?task=wait` | Not matched. Chrome verified the read-only Finance group and the newly sent order. The active archive redirects the queue URL and the agreement file layout remains different. |
| Sales | `/leads` | Signed off with minor gaps. Chrome verified the board, list, search, card movement, new lead, scheduled follow-up, and bulk preview and confirmation. The next pass verified lead detail, opportunity conversion and loss. Exact dialog geometry and all role-conditioned actions remain open. |
| Sales | `/invoices` | Fully matched for the main list and detail. Chrome verified the two tabs and ownership checks. Earlier evidence covers columns, pagination, partial settlements, and PDF. Minor dimensions are in the Sales report. |
| Sales | `/orders/new` | Fully matched. Chrome entered a custom unit price, corrected the payment balance, and verified the contact, price, and terms on the stage-2 quote. |
| Sales | `/orders` | Not matched. The Chrome-verified redirect reaches invoices, which still has the layout and workflow differences above. |
| Sales | `/stock` | Not matched. The paired run verified both depot inventory tabs, table headings, search, reset and both detail tabs. Grade, location-specific variants and stock totals still need matched data. |
| Sales | `/admin/products` | Fully matched for the catalog. Chrome verified both tabs, category and stock filters, reset, detail labels, list prices, and write denials. Stock and variant fixtures differ. |
| Sales | `/customers` | Fully matched for the directory and profile. Chrome verified phone search, reset, four profile tabs, editing city, active invoice navigation, and exclusion of another owner's invoice. |
| Admin | `/admin/lists` | Fully matched for the list editor. Chrome matched the seven text areas, values and save control, verified persistence and authorization, and recorded differences in card spacing and width. |
| Admin | `/admin/leadcols` | Fully matched for the active lead settings page. Chrome matched the rule and stage sections and add/remove controls. The active reference is `/admin.html?as=admin&view=lead-settings`. |
| Admin | `/admin/settings` | Fully matched for the general settings form. Chrome matched the eight settings fields, three discount caps, and save action. |
| Admin | `/admin/accounttypes` | Not matched. The archive contains no account-types page or legacy tab. Chrome opened the CRM extension under the Admin role. |
| Admin | `/admin/staff` | Fully matched for the main table, both tabs, and editor controls. Staff names, rates, and positions come from the CRM fixture. |
| Admin | `/admin/contact-roles` | Fully matched for the settings form. The heading and row controls agree. The saved CRM fixture has fewer contact roles than the archive. |
| Admin | `/admin/numbering` | Fully matched. Chrome matched seven document groups, labels, and the save control and verified a typed prefix updated the preview. |
| Admin | `/admin/product-settings` | Fully matched for the Admin catalog. The two line tabs, stock filter, and nine columns matched. The CRM fixture adds a category. |
| Admin | `/admin/sales-settings` | Fully matched. Chrome matched the four discount cap inputs, section heading, and save control. |

[Management report](MANAGEMENT_PANEL_PARITY_REPORT.md) · [Sales report](SALES_PANEL_PARITY_REPORT.md) · [Admin report](EXACT_COPY_ALL_PAGES_REPORT.md)

## Verification

`.next` was absent on entry. Next type generation recreated the route declarations. A sandboxed webpack build hit a Windows `EPERM` while generating route directories. A clean rebuild with local filesystem access succeeded. The migration tests initially reported nine failures because the checkout lacked the default legacy data directory. The tests now use the cached legacy archive when the original data folder is unavailable and write the generated report to a temporary path by default. The exact Vitest gate passed all 1,362 tests without a fixture environment override. [Type generation](../../.cache/exact-copy/management-sales/session-typegen.log) · [Initial test output](../../.cache/exact-copy/management-sales/session-vitest-baseline.log)

The six quality gates passed on the final combined code snapshot. The production build used webpack, as requested for the known Turbopack worker failure. The Admin lists Chrome workflow passed saving and authorization. Its strict geometry comparison recorded a 26 px desktop container-width difference and different card spacing at 500 px. [Lists measurements](../../.cache/exact-copy/session-lists-browser-data.json)

| Quality gate | Final result |
| --- | --- |
| `npx.cmd tsc --noEmit` | Pass. [Output](../../.cache/exact-copy/management-sales/session-complete-typescript.log) |
| `npm.cmd run lint` | Pass. [Output](../../.cache/exact-copy/management-sales/session-complete-lint.log) |
| `npx.cmd vitest run --no-file-parallelism` | Pass, 1,362 tests in 112 files. [Output](../../.cache/exact-copy/management-sales/session-complete-vitest.log) |
| `npm.cmd run check:colors` | Pass. [Output](../../.cache/exact-copy/management-sales/session-complete-colors.log) |
| `node scripts/check-garble.mjs` | Pass. [Output](../../.cache/exact-copy/management-sales/session-complete-garble.log) |
| `npx.cmd next build --webpack` | Pass, 102 static pages generated. [Output](../../.cache/exact-copy/management-sales/session-complete-webpack.log) |
