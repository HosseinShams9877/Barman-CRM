# گزارش اصلاحات مالی، خرید و پرونده سفارش

تاریخ: ۱۴۰۵/۰۹/۰۴ (2026-11-25)

## جمع‌بندی

هر پنج محور این batch پیاده‌سازی شد: خطای hash گزارش‌ها برطرف شد، صفحه پرونده سفارش و مسیر ایجاد پیش‌فاکتور به رفتار Demo نزدیک شد، خرید مواد/کالای نمایندگی و هزینه‌های جانبی تکمیل شد، پرداخت مستقیم خرید و برگشت به مدیریت اضافه شد، و جریان برنامه پرداخت/بانک/چک ناقص در سفارش و مالی تکمیل شد.

## ۱. خطای Render در گزارش‌ها

- `useUrlHash` دیگر داخل wrapperهای `history.pushState` و `history.replaceState` رویداد React را هم‌زمان dispatch نمی‌کند.
- تغییر URL با `queueMicrotask` زمان‌بندی و تغییرات متوالی coalesce می‌شود.
- تست hook به `act` غیرهم‌زمان تغییر کرد تا رفتار واقعی React 19 پوشش داده شود.
- مسیر هدف: `/reports#leads`.

## ۲. پرونده سفارش و پیش‌فاکتور جدید

- پرونده سفارش به ساختار Demo نزدیک‌تر شد: سرصفحه پرونده، pipeline، اقلام و خلاصه مالی، پرداخت‌ها، تاریخچه و نوار اقدام sticky در انتهای پرونده.
- اقدام مرحله از بالای صفحه حذف و به action bar پایانی منتقل شد.
- صفحه مستقل `/orders/new` منبع ایجاد پیش‌فاکتور شد.
- لینک سایدبار از قبل صحیح بود و حفظ شد؛ لینک‌های فهرست سفارش، داشبورد و فرصت فروش نیز به `/orders/new` منتقل شدند.
- پارامترهای `lead` و `account` در `/orders/new` پشتیبانی می‌شوند.

## ۳. خرید مدیریت، مواد و کالای نمایندگی

- toggle نوع خرید `raw | agency` در فرم حفظ و تکمیل شد.
- خرید raw فقط از کاتالوگ `Material` و خرید agency فقط از `Product`های `line = 'agency'` استفاده می‌کند.
- قیمت واقعی خرید برای هر دو نوع قابل ورود است؛ برای سازگاری با داده‌های قدیمی، raw در نبود قیمت صریح از آخرین قیمت خرید/کاتالوگ fallback می‌گیرد.
- مدیریت طبق permission matrix دارای همه مجوزها، از جمله ایجاد/تأیید خرید و خواندن/ویرایش مواد است.

## ۴. هزینه‌های جانبی و قیمت تمام‌شده مواد

- فیلد `Buy.sideCosts` با نگاشت `side_costs` اضافه شد؛ مقدار آن آرایه `{ title, amount }` است.
- فرم خرید امکان افزودن/حذف پویای باربری و سایر هزینه‌ها را دارد.
- `Buy.total = itemsTotal + sideCostsTotal` در سرور محاسبه می‌شود.
- هزینه‌های جانبی بر اساس سهم ارزش هر خط raw توزیع می‌شوند و `Material.price` با landed unit cost به‌روز می‌شود.
- جزئیات خرید جمع اقلام، هزینه جانبی، مبلغ کل و ردیف‌های هزینه را نمایش می‌دهد.
- noMoney filtering مبلغ هزینه جانبی و پرداخت را واقعاً از پاسخ حذف می‌کند.

## ۵. پرداخت، بانک و چک‌های ناقص

### پیش‌فاکتور و دریافت مشتری

- `Order.paymentBank` و `Order.paymentAccount` برای بانک/حساب پیشنهادی برنامه پرداخت اضافه شد.
- فرم پیش‌فاکتور در تب پرداخت بانک و شماره حساب/کارت/شبا را ذخیره می‌کند.
- هنگام قطعی‌سازی، اطلاعات مقصد به `OrderPayment.bank/account` منتقل می‌شود.
- فرم ثبت دریافت دستی نیز بانک و حساب را ثبت و در جدول پرداخت‌ها نمایش می‌دهد.

### چک‌های دریافتی

- قرارداد update چک اکنون `sayad` و `due` را علاوه بر `bank`، `owner` و `status` می‌پذیرد.
- مرحله قطعی‌سازی فیلد دارنده چک را نیز دریافت می‌کند.
- زیربخش `#rec-i` با عنوان «چک‌های ناقص» در مالی اضافه شد.
- مالی می‌تواند صیادی، بانک، دارنده و سررسید چک ناقص را در همان ledger تکمیل کند.
- شرط ناقص بودن همان چهار فیلد Demo است: صیادی ۱۶ رقمی، بانک، دارنده و سررسید.

### پرداخت خرید

- مدل `BuyPayment` برای پرداخت نقدی/حواله با مبلغ، تاریخ، بانک، شماره پیگیری، یادداشت، ثبت‌کننده و soft void اضافه شد.
- دیالوگ مالی خرید ردیف‌های پرداخت نقدی/حواله و چک صادره را هم‌زمان می‌پذیرد.
- مجموع پرداخت مستقیم + چک نمی‌تواند از مبلغ کل خرید بیشتر باشد.
- گزارش پرداختنی‌ها پرداخت مستقیم و چک پاس‌شده را از مانده کسر می‌کند.
- route جدید `/api/buys/[id]/return` خرید `ok` را با دلیل و audit log به `req` برمی‌گرداند.

## Prisma و migration

نام migration:

`20261125120000_finance_purchase_fixes`

تغییرات schema:

- `orders.payment_bank`
- `orders.payment_account`
- `order_payments.bank`
- `order_payments.account`
- `buys.side_costs` (`JSONB`)
- جدول `buy_payments`
- روابط `Buy.payments` و `User.buyPayments`

فایل SQL در `prisma/migrations/20261125120000_finance_purchase_fixes/migration.sql` ایجاد شد.

اجرای الزامی `npx prisma migrate dev --name finance_purchase_fixes` انجام شد، اما Prisma با `P3019` متوقف شد؛ provider فعال schema برابر `postgresql` و `prisma/migrations/migration_lock.toml` برابر `sqlite` است. حذف تاریخچه migration برای رفع آن انجام نشد، چون مخرب است.

برای عملیاتی‌کردن schema روی PostgreSQL تنظیم‌شده، SQL idempotent migration با دستور زیر اجرا شد و موفق بود:

```text
npx prisma db execute --file prisma/migrations/20261125120000_finance_purchase_fixes/migration.sql --schema prisma/schema.prisma
Script executed successfully.
```

## اعتبارسنجی بصری

- Chrome باز و پروفایل کاربر انتخاب شد.
- navigation به `/reports#leads` آغاز شد و shell مسیر `/reports` پاسخ 200 گرفت، اما Computer Use سپس به دلیل ناتوانی در تأیید allowlist URL متوقف شد.
- هم‌زمان APIهای auth/report در dev server داخل sandbox با خطای Windows TLS credential برای Neon (`No credentials are available in the security package`) پاسخ 500 دادند. اجرای SQL خارج sandbox موفق بود، اما نشست dev داخل sandbox نتوانست داده زنده را بخواند.
- در نتیجه screenshot/بازبینی نهایی Chrome برای `/reports#leads`، `/orders/PF-1202`، `/orders/new`، فرم خرید و مالی قابل تکمیل نبود.
- این محدودیت تنها blocker بصری است؛ routeها در production build تولید شدند و تست‌های component/service مربوطه پاس شدند.
- هیچ فایلی در پوشه Demo تغییر نکرد.

## Quality gates — خروجی دقیق

### 1. `npx tsc --noEmit`

```text
(no stdout; exit code 0)
```

### 2. `npm run lint`

```text
> barman-crm@0.1.0 lint
> eslint .

(exit code 0)
```

### 3. `npx vitest run --no-file-parallelism`

```text
 RUN  v5.1.0 D:/New folder/CRM-Barman

 Test Files  112 passed (112)
      Tests  1339 passed (1339)
   Start at  13:39:21
   Duration  163.02s (environment 56%, tests 22%, setup 10%, import 8%, transform 3%, worker 1%)

Environment  jsdom was created 112 times · 81.23s total, 56% of tracked time
             create it once per worker with pool: 'vmThreads' (keeps per-file isolation) or isolate: false (shares it across files)
             learn more: https://vitest.dev/guide/improving-performance#test-environments
```

### 4. `npm run check:colors`

```text
> barman-crm@0.1.0 check:colors
> node scripts/check-hardcoded-colors.mjs

check-hardcoded-colors: OK — هیچ رنگ hardcodedی خارج از tokens/themes یافت نشد.
```

### 5. `node scripts/check-garble.mjs`

```text
check-garble: OK — 585 فایل بررسی شد، نویسه نامعتبر یافت نشد.
```

### 6. `NODE_OPTIONS=--max-old-space-size=2560 npx next build`

```text
▲ Next.js 16.4.5 (Turbopack)
- Environments: .env
✓ Running next.config.ts took 788ms

  Creating an optimized production build ...
✓ Compiled successfully in 14.9s
  Running TypeScript ...
  Finished TypeScript in 22.5s ...
  Collecting page data using 5 workers ...
  Generating static pages using 5 workers (0/63) ...
  Generating static pages using 5 workers (15/63)
  Generating static pages using 5 workers (31/63)
  Generating static pages using 5 workers (47/63)
✓ Generating static pages using 5 workers (63/63) in 1135ms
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

## Blocker / deviation

1. Prisma migration history provider mismatch (`sqlite` lock vs `postgresql` schema) مانع ثبت migration توسط `migrate dev` شد. SQL همان migration روی دیتابیس اجرا شد، ولی در جدول migration history توسط Prisma ثبت نشد.
2. Computer Use پس از شروع navigation به localhost به علت allowlist متوقف شد و dev server sandbox نیز برای APIهای Neon به مانع Windows TLS credential خورد؛ بنابراین تأیید بصری Chrome مستند نشده است.
3. Git commit/push انجام نشد.
