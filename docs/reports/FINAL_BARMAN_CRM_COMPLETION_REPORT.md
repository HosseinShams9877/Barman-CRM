# Barman CRM completion report

## Current status

The populated seven-role viewport audit ran across all 54 audited destinations and 13 additional CRM routes. The shared layout, Staff and settings work is implemented. Full visual and workflow parity remains open. The progress matrix lists the evidence and status of each destination. [Route progress](BARMAN_CRM_ROUTE_PROGRESS.md)

## Starting point and reference

The Git working tree was clean at `56854c9`. The existing reports contained selected verified catalog workflows and 54 historical comparisons with open differences. The prior Users checks, including activation and the last-active-admin guard, are historical evidence. [Exact-copy report](EXACT_COPY_ALL_PAGES_REPORT.md) · [Navigation audit](FIXED_NAVIGATION_AUDIT.md) · [Historical parity report](FINAL_DEMO_PARITY_REPORT.md)

The official `barman-platform-fixed-navigation.zip` SHA-256 is `E18CAB768D5D14734E9FF90811478CEB8C75F3B03D272FF57C555BE4236D0635`. All 124 archive files match the extracted reference byte for byte. The archive includes 42 HTML files, 52 JavaScript files, 22 stylesheets, four fonts, and four supporting files. The index records page dependencies, JavaScript routes and redirects, CSS breakpoints, inline SVG usage and font assets. Browser captures retain the active URL after redirects and preserve role and tab parameters. For example, `/admin.html#lists` loads `/app/admin.html?as=admin#lists`. [Source index](../../.cache/exact-copy/demo-source-index.json) · [Extracted reference](../../.cache/demo-ref/barman-platform/dist)

## Seven-role viewport coverage

Each viewport pass measures 1920, 1440, 1024, 768, 500, 375, and 320 px. The first CRM pass used separate authenticated review sessions. Its catalog and transaction tables had sparse data and three detail checks resolved to their list routes. Populated and functional evidence is recorded separately.

| Role | Audited destinations | Demo screenshots | CRM pilot screenshots |
| --- | ---: | ---: | ---: |
| Admin | 12 | 84 | 84 |
| Management | 12 | 84 | 84 |
| Finance | 9 | 63 | 63 |
| Sales manager | 6 | 42 | 42 |
| Sales | 5 | 35 | 35 |
| Production | 6 | 42 | 42 |
| Depot | 4 | 28 | 28 |
| Total | 54 | 378 | 378 |

The populated run recorded 469 CRM captures and 413 Demo captures. Chrome detected document overflow in 22 Demo captures and in zero CRM captures. The CRM routes include order `PF-1201`, purchase `BY-301`, production job `PJ-501`, and the token-protected print preview. Screen content on the 1920 px Products route spans the workspace beside the sidebar. The 320 px order-detail view reorganizes its title, summaries and actions without document overflow. This measurement does not test every open dialog or table state. The Google Chrome screenshots from development also show Next's development indicator. [Measurements](../../.cache/exact-copy/responsive/populated/viewports.json) · [Products, 1920px](../../.cache/exact-copy/responsive/populated/screenshots/3-admin-crm-1920.png) · [Order detail, 320px](../../.cache/exact-copy/responsive/populated/screenshots/61-management-crm-320.png)

The final sweep ran against `next start` from the successful webpack build. It captured all 67 cases for another 469 screenshots with zero document-overflow measurements or rendered content errors. The 45 unique observed paths cover all 44 `page.tsx` routes with real fixture IDs and the standalone print route. The anonymous login page recorded its expected 401 from the session probe. The Products workspace measured 1675 px at viewport 1920, which fills the 1905 px document width after the 230 px sidebar. [Production measurements](../../.cache/exact-copy/responsive/production/viewports.json) · [Production order detail, 320px](../../.cache/exact-copy/responsive/production/screenshots/61-management-crm-320.png)

The paired measurements at 1440 px and 500 px record matching normalized primary headings for 54 of 54 audited destinations at each width. The data also records main width, heading typography, control colors, table counts and row counts. Where the Demo caps the workspace, the CRM deliberately uses the available width. Fixture-driven row counts vary between the two systems. [Paired measurements](../../.cache/exact-copy/responsive/comparison-1440-500.json)

## Corrections and workflows

- Removed the catalog shell's 1360 px cap. Used shrinkable tracks for mobile content, Lists cards and dashboard queues. Preserved the Demo's visual tokens, mobile table cards and logical RTL spacing. [Shared shell and layout](../../src/styles/globalCss/panel.css) · [Content and dialogs](../../src/styles/globalCss/layout.css) · [Shared table and form CSS](../../src/styles/globalCss/utilities.css)
- Made the on-screen order print preview fluid. The print stylesheet still limits the physical page width and hides the screen toolbar. [Print HTML and CSS](../../src/modules/orders/services/printHtml.ts)
- Copied the Demo Lead Settings form groups, rules grid, conditional schedule fields and action labels. The existing server validates destinations, duplicate names and delay bounds. [Lead Settings form](../../src/modules/admin/components/LeadColsPanel.tsx)
- Reused the Demo panel shell on the relevant admin destinations and finance Staff. Staff uses the Demo tab, search and table structure with RTL mobile row cards and a two-column form that stacks on small screens. Sales Settings and Contact Roles use the Demo form sections and labels. Staff keeps the CRM's alphabetical ordering and shared editor controls. [Shell](../../src/components/layout/AppShell.tsx) · [Staff](../../src/modules/admin/components/StaffPanel.tsx) · [Settings](../../src/modules/admin/components/PanelSettings.tsx)
- Added transactional revision checks to Lists and Contact Roles using existing `List.rev` values. Live PostgreSQL requests verified a concurrent save, a 409 on stale input across both editors, rollback of an earlier write in the same transaction, persistence, Persian error text and input validation. Admin and management could save Lists, the other five roles received 403, and an anonymous request received 401. [Lists service](../../src/modules/admin/services/lists.service.ts) · [Live API results](../../.cache/exact-copy/rebuild-lists-final-api.log)
- Added server-side feature checks to the dedicated staff, numbering, contact roles, sales settings, and lead settings handlers. The live test disabled each feature for a dedicated admin account and received 403 on reads and writes. It restored the features and the same session could read all five endpoints. The lead settings read endpoint still supports callers with lead-board access. Broader module endpoints need their own feature-policy verification. [Feature tests](../../.cache/exact-copy/rebuild-features-api.log)

## Live interactions

- Chrome confirmed that a Lead Settings outcome with a scheduled follow-up survives a reload at 320 px. Staff search, the positions tab, and its editor were tested, including the 320 px dialog geometry and a separate finance session at 1440 px. The finance drawer opens and closes with Escape at 320 px. [Chrome results](../../.cache/exact-copy/rebuild-admin-chrome.log) · [Lead Settings](../../.cache/exact-copy/responsive/admin-workflows/lead-delay-320.png) · [Staff editor](../../.cache/exact-copy/responsive/admin-workflows/staff-edit-320.png) · [Drawer](../../.cache/exact-copy/responsive/admin-workflows/finance-drawer-320.png)
- Eight cross-role Chrome interactions passed, including role history, lead configuration, profit filtering, lead reports, the depot delivery receipt, a raw intake photo, recorded invoice profit, and the sales financial follow-up. [Browser results](../../.cache/exact-copy/rebuild-operational-chrome-retry.log) · [Interaction screenshots](../../.cache/exact-copy/responsive/operational-workflows/captures)
- Twelve API workflow scenarios passed. They covered account activation, lead follow-up, restricted report amounts, order delivery and returns, raw and depot inventory, discrepancies, staff and payroll, petty cash, expense attachments, and custom numbering. [Parity workflows](../../.cache/exact-copy/rebuild-parity-api.log) · [Other workflows](../../.cache/exact-copy/rebuild-existing-api.log)

## Data, migrations, and production build

No schema change was needed. The full viewport fixture was populated from `.cache/demo-ref/legacy-data` before the agency purchase fix and contained five buys. The updated mapper was then tested in a separate PostgreSQL database. It loaded all six buys and all eleven purchase lines with zero rejected records. Purchase `BY-303` has kind `agency` and links to products `a1` and `a2`, preserving quantities 200 and 80. The active Demo opens purchase reviews from `/purchases.html`; the legacy `/app/buy.html` redirects to the role chooser. [Initial import](../../.cache/exact-copy/responsive-populated-migration.md) · [Updated import](../../.cache/exact-copy/agency-purchase-migration.md) · [PostgreSQL rows](../../.cache/exact-copy/agency-purchase-load.log) · [Demo agency review at 500px](../../.cache/exact-copy/responsive/demo-purchase-details/screenshots/56-management-demo-500.png)

The purchase status labels now distinguish a request awaiting financial approval from one awaiting stock receipt. Both the list and the migrated agency purchase detail were rechecked on the final webpack build at all seven widths, with zero document overflow or page errors. The CRM continues to use its standalone purchase detail page and its own authorization and status transition logic. The Demo presents the review in a dialog. The archived example still displays a currency difference. The unit price for `a1` is ۵۲۰٬۰۰۰ in the Demo and ۵۲٬۰۰۰ تومان in the migrated CRM view. The existing mapper passes legacy amount values through and the CRM formats stored rials as tomans. Multi-module currency normalization needs separate verification before use with live data. [Final paired measurements](../../.cache/exact-copy/responsive/agency-final/viewports.json) · [Final Demo agency detail, 500px](../../.cache/exact-copy/responsive/agency-final/screenshots/55-management-demo-500.png) · [Final CRM agency detail, 500px](../../.cache/exact-copy/responsive/agency-final/screenshots/55-management-crm-500.png)

The data migration and isolated SQLite regression tests are distinct from deploying the schema migration history. The repository migration lock identifies SQLite while the current application schema targets PostgreSQL.

The earlier approval-service 404 did not recur during the authorized local build and Chrome checks. The fresh default `next build` exited 1 while Turbopack attempted to connect to the PostCSS worker for `src/app/globals.css`. The supported `next build --webpack` command exited 0 and generated 97 pages with the existing Next.js configuration. Chrome verified the running webpack production build. [Default build log](../../.cache/exact-copy/rebuild-purchase-production.log) · [Webpack build log](../../.cache/exact-copy/rebuild-purchase-webpack.log)

## Test checkpoints

Final application checks ran on 2026-12-05 in Tehran. The logs record commands and timestamps.

| Command | Final result |
| --- | --- |
| `npx tsc --noEmit` | Exit 0. [Log](../../.cache/exact-copy/rebuild-purchase-typescript.log) |
| `npm run lint` | Exit 0. [Log](../../.cache/exact-copy/rebuild-purchase-lint.log) |
| `npx vitest run --no-file-parallelism` | Exit 0. 112 files and 1356 tests with the archived fixture. [Log](../../.cache/exact-copy/rebuild-purchase-vitest.log) |
| `npm run check:colors` | Exit 0. [Log](../../.cache/exact-copy/rebuild-purchase-colors.log) |
| `node scripts/check-garble.mjs` | Exit 0. [Log](../../.cache/exact-copy/rebuild-purchase-garble.log) |
| `NODE_OPTIONS=--max-old-space-size=2560 npx next build` | Exit 1. [Log](../../.cache/exact-copy/rebuild-purchase-production.log) |
| `NODE_OPTIONS=--max-old-space-size=2560 npx next build --webpack` | Exit 0. [Log](../../.cache/exact-copy/rebuild-purchase-webpack.log) |

## Remaining work and resume point

Remaining acceptance work includes the visual differences still documented for the role dashboards and other page-specific controls, feature enforcement across the other module APIs, broader workflow and permission combinations, concurrent writes outside the two list editors, and the default Turbopack build. The responsive requirement is verified for the captured route states. Open dialogs, chart states, and long or edge-case records outside the tested interactions still need broader verification.

Resume page-specific parity at the Lists legacy sidebar and breadcrumb behavior. Compare the redirected `/app/admin.html?as=admin#lists` with `src/modules/admin/components/AdminPage.tsx` and the matching sidebar in `src/components/layout/Sidebar.tsx`. Keep role-based production navigation intact when adapting the reference shell. The next purchase checkpoint is `src/modules/purchasing/components/BuyDetail.tsx` against the active `/purchases.html` review dialog. The paired agency example isolates the document number, legacy money units, and detail layout differences.

The browser entry point is `node scripts/viewport-audit.mjs`. It uses the existing headless Chrome helper and saves route-level screenshots and measurements. The populated review database is `barman_responsive_populated`. The development review used port 53168 and the production review used port 53170. [Browser runner](../../scripts/viewport-audit.mjs) · [Production audit log](../../.cache/exact-copy/responsive-production-run.log)

Changes are uncommitted. The official Demo archive and production data were preserved.
