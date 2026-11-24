# گزارش تکمیل نهایی — فاز ۹ (رزرو، خرید آژانسی، تومان، فیلدهای مشتری، چک بانک، کارهای من)

تاریخ: ۱۴۰۵/۰۹/۰۳ — 2026-11-24
ریشه کار: `D:\New folder\CRM-Barman`
قاعدة داده محلی: `prisma/dev.db` (SQLite — CD-01) و پایگاه بازبینی `.cache/ui-parity/review.db`

## ۱. تغییرات هر یک از ۷ مورد دستور مالک

### ۱.۱ رزرو موجودی (Q-04 — تأیید مالک → CD-56)

**مدل داده:** جدول جدید `reservations` در Prisma با `(orderId, productId)` یکتا، `qty Float` و `createdAt BigInt`. ردیف‌های این جدول **فقط رزروهای فعال** را نگه می‌دارند — آزادسازی یعنی حذف ردیف (دقیقاً معادل `o.resv = {}` در Demo) — موجودی واقعی همچنان فقط از `moves` محاسبه می‌شود (CD-08).

**منطق (همه با ارجاع به Demo):**
- `src/modules/inventory/services/reservation.service.ts` (جدید): `computeReservedMap` (core.js:207)، `freeQtyOfStock` (core.js:213)، `addReservation` (order.js:753)، `setOrderReservations` (order.js:462)، `releaseReservations` (order.js:575)، `reservationsOfOrder`.
- `order.service.ts doFinalize`: رزرو در همان تراکنش قطعی‌سازی — `take = min(freeQty, qty)` برای هر قلم (order.js:460-466).
- `doReceive`: رزرو به مقدار دریافتی اضافه می‌شود (order.js:752-753).
- `doDaccept`: بررسی آمادگی (order.js:536) — کسری → ۴۰۰؛ در غیر این صورت رزرو تا مقدار کامل تکمیل می‌شود (order.js:759).
- `doDeliver` و `cancelOrder`: رزرو در همان تراکنش آزاد می‌شود (order.js:575 / core.js:209).
- `stock.service.ts`: `getStock` رزرو واقعی محاسبه و ستون‌های «رزرو سفارش‌ها»/«آزاد برای فروش» را پر می‌کند (قبلاً همیشه ۰ بود)؛ `checkReservations` هم از رزروهای فعال استفاده می‌کند.
- نمایش: پنل daccept مرحله ۹ (StageActions) جدول «مقدار سفارش / رزرو برای این سفارش / موجودی آزاد دپو» را نشان می‌دهد و دکمه با وجود کسری غیرفعال می‌شود.

**آزمون:** `reservation.service.test.ts` (۸ تست جدید) + قراردادهای jalal موجود.

### ۱.۲ خرید محصول نمایندگی (CD-57 — override CD-52)

- `Buy.kind` (`raw` | `agency`) و `BuyItem` با `materialId?`/`productId?` (دقیقاً یکی پر می‌شود — اعتبارسنجی در Zod و سرویس).
- `createBuy`/`updateBuy`: اعتبارسنجی مواد خام یا محصولات خط `agency` (app/buy.js:91).
- `receiveBuy`: انبار مقصد بر اساس kind — `raw` → انبار مواد، `agency` → انبار دپو (fin-core.js:42) در همان تراکنش.
- نقش production فقط خریدهای raw و depot فقط agency را می‌بیند (app/buy.js:13 — MY_KIND): سرویس + فیلتر `?kind=` در `/api/buys` و انتخابگر نوع در لیست خرید.
- فرم خرید (`BuyFormDialog`): رادیو «مواد اولیه (برای کارگاه تولید) / کالای نمایندگی (برای انبار دپو)» (app/buy.js:95)، فهرست اقلام بر اساس kind، قیمت پیش‌فرض کالای نمایندگی = round(price × 0.75) (app/buy.js:281)، فیلتر تأمین‌کنندگان بر اساس kind.
- `BuyDetail`: برچسب نوع خرید، نام محصول نمایندگی در جدول اقلام.

**آزمون:** ۳ تست جدید در `buy.service.test.ts` (ایجاد آژانسی + ورود به depot، ماده خام در خرید آژانسی → ۴۰۰، محصول ناشناخته → ۴۰۰) + `visibleBuyKinds`.

### ۱.۳ تبدیل تومان/ریال (CD-58)

- `src/core/formatting/money.ts`: `formatToman` (ریال ÷ ۱۰ با گردسازی) و `formatTomanWithUnit` — تنها نقطه تبدیل نمایش. واحد ذخیره‌سازی و محاسبات **ریال** باقی ماند (CD-13).
- همه نمایش‌های مبالغ در ۲۴ کامپوننت (`formatMoney(x) ریال` → `formatToman(x) تومان`) به‌روزرسانی شدند: سفارش‌ها، خریدها، مالی، انبار، گزارش‌ها، سرنخ‌ها داشبورد.
- **انحراف مستند:** ورودی فرم‌ها همچنان ریال است (برچسب «ریال») تا ورودی و ذخیره یک واحد بمانند — تبدیل فقط نمایشی است.
- پیام تلورانس_PROGRAM پرداخت (۱ ریال) عمداً روی ریال باقی ماند.

**آزمون:** ۴ تست جدید در `formatting.test.ts`.

### ۱.۴ فیلدهای مشتری (CD-59)

- `Account.city`/`email`/`nid` (app/admin.js:92) در schema، Zod، service و فرم.
- لیست مشتریان مطابق جدول Demo (admin.js:87): ستون شهر، تعداد سفارش، مجموع خرید و مانده بدهی — همه سمت سرور محاسبه می‌شوند (`orderStatsOf`) و مبالغ فقط برای نقش‌های `money.view` ارسال می‌شوند (R-32).
- `AccountForm`: فیلدهای شهر/ایمیل/کد-شناسه ملی مطابق چیدمان Demo.

### ۱.۵ بانک چک خروجی (CD-59)

- `BuyCheque.bank` (app/buy.js:231) در schema، `createBuyChequeSchema`، regen فرم مالی (`BuyFinanceDialog` — انتخاب از فهرست ۱۸ بانک Demo در `BANKS`)، `PayablesView` (ستون بانک) و `cheque-ledger.service`.

### ۱.۶ گروه «کارهای من» سایدبار + فیلتر `/orders?task=`

- `Sidebar.tsx`: گروه «کارهای من» (core.js:253-289) پس از لینک میز کار برای همه نقش‌ها به جز admin؛ هر وظیفه یک لینک `/orders?task=<key>` با نشان تعداد (badge) از صف‌های داشبورد. وظایف اطلاعاتی نشان خاکستری می‌گیرند. هر پارامتر و فیلتر جدید CSS `.side-badge` (فقط توکن).
- سرور: پارامتر `task` در `listOrdersQuerySchema` و `OrderListParams`؛ `listOrders` وظیفه را در `ROLE_TASKS[role]` پیدا و قبل از صفحه‌بندی اعمال می‌کند؛ task نامعتبر → نتیجه خالی. همه فیلترها سرور-side هستند (CD-05).
- کلاینت: `OrdersList` پارامتر `task` را می‌خواند، چیپ «وظیفه: … — N پرونده» با لینک حذف فیلتر نشان می‌دهد.
- هر آیتم سایدبار یک `Link` مستقل است — کلیک روی هر کدام فقط یک navigate انجام می‌دهد (رفع مشکل گزارش‌شده در نسخه قدیمی).

**آزمون:** ۲ تست جدید در `order.service.test.ts` (فیلتر task معتبر + نامعتبر).

### ۱.۷ جزئیات دیگر UI/UX

- **جستجوی سراسری topbar**: مثل Demo (core.js:522-530) — اولین سفارش منطبق (شناسه/نام مشتری) باز می‌شود `/orders/[id]`؛ fallback جستجو در `/leads?q=`.
- **مصرف دستی مواد تولید**: طبق Demo (prod.js:88 — تب «خروج و مصرف مواد» با نقش production) نقش production مجوز `inventory.moves` دریافت کرد و سرویس `createMove` آن نقش را به انبار `raw` محدود می‌کند (خرید آژانسی توسط production → ۴۰۰). مسیر `/api/buys/[id]/receive` با نقش production برای خریدهای raw مجاز شد (app/buy.js:13 — MY_KIND).
- **گزارش‌ها و داشبورد**: کارت‌های هر تب از قبل موجود بودند (فروش/تبدیل، تولید سالم/ضایعات/ارزش مواد/ارزش دپو، مالی) و اکنون مقادیر تومان نشان می‌دهند. جداول فروش به تفکیک محصول، سرنخ-به-فروش و خروجی پول موجودند. آواتارهای کارشناسان و جزئیات دقیق نمودارهای میله‌ای مانند قبل باقی مانده‌اند (تفاوت‌های ظریف در بخش ۵ فهرست شده‌اند).

## ۲. تغییرات Prisma و نام migration

**Migration:** `20261123120000_reservation_agency_buy_customer_fields` (پوشه `prisma/migrations/`، SQL گویش SQLite — همسو با ۵ migration قبلی).

تغییرات:
- جدول `reservations` (id, order_id, product_id, qty, created_at) با `@@unique([orderId, productId])` و ایندکس product_id.
- `Buy.kind` (پیش‌فرض "raw")؛ `BuyItem.materialId` nullable + `BuyItem.productId` nullable + روابط و ایندکس‌ها.
- `BuyCheque.bank` (پیش‌فرض "").
- `Account.city`/`email`/`nid` (پیش‌فرض "").
- روابط پشتیبان: `Order.reservations`، `Product.reservations`/`buyItems`، `Material.buyItems` (optional).

**اجرای محلی:** `prisma migrate dev` روی SQLite توسعه (طبق CD-01) — provider موقتاً روی sqlite قرار گرفت، migration ساخته و اعمال شد، سپس schema به postgres (وضعیت commit HEAD) بازگشت. `dev.db` و `.cache/ui-parity/review.db` هر دو به‌روزرسانی شدند.

**اقدام لازم هنگام استقرار (توسط مالک):** پایگاه تولید Postgres باید همین ستون‌ها/جداول را دریافت کند (`prisma db push` با provider=postgresql) — چون تاریخچه migrationها گویش SQLite است، `prisma migrate deploy` بر روی Postgres کار نمی‌کند. **پایگاه Neon در این اجرا لمس نشد.**

## ۳. بازبینی زنده «کارهای من» و فیلترها

ابزار: `scripts/verify-phase9.mjs` (Chrome headless + CDP روی build تولیدی، پورت ۳۱۵۹، پایگاه `.cache/ui-parity/review.db`، خروجی `.cache/verify/verify.json`).

- **سایدبار management:** لینک‌های «تأیید پیش‌فاکتور ۱» «تأیید مشتری و پرداخت ۱» «چک‌های ناقص ۰» با badge.
- **سایدبار production:** «سفارش‌های نیازمند تولید ۱» «در حال تولید ۱» «کنترل کیفیت ۱».
- **فیلتر `?task=approve`:** چیپ «وظیفه: تأیید پیش‌فاکتور — ۱ پرونده» + ۱ ردیف منطبق (قبل از اعمال migration پایگاه بازبینی، APIها ۵۰۰ می‌دادند؛ پس از اعمال، همه ۲۰۰).
- **مشتریان:** ستون‌های «شهر / سفارش‌ها / مجموع خرید / مانده بدهی» با مقادیر واقعی.
- **فرم خرید:** رادیوهای raw/agency هر دو موجود، raw انتخاب‌شده.
- **انبار:** ستون‌های «رزرو سفارش‌ها» و «آزاد برای فروش».
- **تومان:** ۱۳ روخداد «تومان» در صفحه سفارش‌ها و **صفر** روخداد «ریال».
- **خطای کنسول/شبکه/استثنا در همه مراحل: صفر.**

probe API (`scripts/probe-phase9.mjs`): همه ۱۷ اندپوینت ۲۰۰.

## ۴. خروجی دقیق شش دروازه

| فرمان | exit | نتیجه |
|---|---|---|
| `npx tsc --noEmit` | 0 | بدون خطای TypeScript |
| `npm run lint` | 0 | بدون خطا/هشدار ESLint |
| `npx vitest run --no-file-parallelism` | 0 | ۱۱۰ فایل / ۱۳۱۴ تست پاس (۱۱۹۹ تست قبلی + ۱۵ تست جدید برای رزرو/آژانسی/تومان/فیلتر task) |
| `npm run check:colors` | 0 | رنگ hardcoded خارج tokens/themes یافت نشد |
| `node scripts/check-garble.mjs` | 0 | ۵۶۳ فایل؛ نویسه نامعتبر یافت نشد |
| `NODE_OPTIONS=--max-old-space-size=2560 npx next build` | 0 | production build موفق — ۵۸ مسیر (پس از `rm -rf .next`) |

**نکته محیطی:** کلاینت Prisma برای اجرای محلی بر روی SQLite تولید شده است (آزمون migration یک پایگاه SQLite موقت می‌سازد). برای استقرار: provider=postgresql + `npx prisma generate` + `prisma db push` (بخش ۲). این همان گردش‌کار فازهای قبلی است.

## ۵. مواردی که هنوز تفاوت دارد / محدودیت

۱. **ورودی فرم‌ها ریال است، نمایش تومان** (CD-58 — انحراف ثبت‌شده): کاربر مقدار را به ریال وارد می‌کند. تبدیل ورودی نیاز به تغییر همه فرم‌ها و جداسازی parse/format دارد و خارج دستور صریح «لایه تبدیل نمایش» بود.
۲. **رفتار نمایش رزرو در مرحله ۹ هنگام خطا**: جدول daccept موجودی آزاد را از `/api/stock` می‌خواند — اگر کوئری انبار خطا دهد، به‌جای عدد «—» نشان داده می‌شود (طراحی defensive).
۳. **گزارش‌ها**: آواتار کارشناسان (دایره رنگی با حروف اول) و نمودارهای میله‌ای دقیقاً مشابه بازسازی نشده‌اند — جداول و کارت‌ها کامل است. تفاوت‌های بصری جزئی در فاصله‌ها حفظ شده (گزارش فاز ۸ بخش ۲).
۴. **رزرو فقط اقلام محصول (depot)** را پوشش می‌دهد — منطبق با Demo (رزرو همیشه onHand "depot" است). اقلام تولیدی از کارگاه تولید تامین می‌شوند و رزرو نمی‌شوند (جز با دریافت بار).
۵. **آزمون E2E Playwright** طبق.stack فازها فقط حداقل است؛ بازبینی زنده با Chrome headless انجام شد.

## ۶. وارونگی رابط کاربری — بازبینی زنده

صفحه‌های بازشده در این اجرا (production build، لاگین واقعی نقش‌های `ui-review-*`): `/login` (management + production)، `/`، `/orders?task=approve`، `/customers`، `/buys?new=1`، `/stock`، `/admin/products`، `/admin/customers`، `/admin/users`. همه با مقدار واقعی و **صفر خطای رندر/شبکه**. جزئیات در `.cache/verify/verify.json` و `api-probe.json`.

## ۷. چک‌لیست بازبینی مالک

- [ ] با نقش‌های management/finance/sales/salesManager/production/depot وارد شوید: گروه «کارهای من» و badgeها را بررسی کنید؛ روی هر وظیفه کلیک کنید و فیلتر `/orders?task=` را تأیید کنید.
- [ ] یک سفارش را با موجودی انبار قطعی کنید و سپس ستون «رزرو سفارش‌ها» در `/stock` را چک کنید؛ سفارش دیگر با موجودی کمتر را لغو/تحویل و آزادسازی رزرو را بررسی کنید.
- [ ] خرید جدید با نوع «کالای نمایندگی» ثبت کنید و پس از رسید، ورود به انبار دپو را در `/stock#depot` ببینید.
- [ ] فرم تأیید مالی خرید: ستون بانک چک و نمایش آن در `/finance#pay`.
- [ ] فیلدهای شهر/ایمیل/شناسه ملی در ایجاد/ویرایش مشتری و ستون‌های خلاصه خرید در لیست.
- [ ] نمایش تومان در همه پنل‌ها و خواندن پیام تلورانس ریال در برنامه پرداخت.
- [ ] جستجوی topbar: شناسه سفارش → باز شدن پرونده؛ عبارت نامعمول → سرنخ‌ها.
- [ ] تب «خروج و مصرف مواد» با نقش production: ثبت مصرف مواد اولیه و حفظ محدودیت به انبار raw.
- [ ] قبل از استقرار: `prisma db push` روی Postgres تولید (بخش ۲).

## ۸. Blockers

- **بدون blocker حل‌نشده.** یک اقدام عملیاتی به مالک محول شده: اعمال schema به پایگاه Postgres تولید (`prisma db push`) — در این اجرا انجام نشد چون پایگاه produção دست نخورده باقی ماند.
- گزارش `docs/DECISION_LOG.md` با CD-56…CD-59 و Q-04 (resolved) به‌روز شد.
- فایل `docs/reports/MIGRATION_REPORT.md` توسط آزمون migration-run بازتولید شد (خروجی خودکار آزمون).
- هیچ commit‌ای انجام نشد (طبق دستور).
