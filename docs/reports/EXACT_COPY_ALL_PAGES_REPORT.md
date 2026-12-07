# گزارش تطبیق دقیق با دمو

**بازبینی سراسری ۵ دسامبر ۲۰۲۶** — پوستهٔ کاتالوگ تمام عرض مفید را می‌گیرد. شبکهٔ فهرست‌ها، کارت‌های داشبورد، جدول‌های واکنش‌گرا، پنجره‌ها و پیش‌نمایش چاپ در عرض کم بازبینی شدند. API فهرست‌ها از نسخهٔ هر ردیف استفاده می‌کند. آزمون زندهٔ PostgreSQL رد ویرایش منقضی، بازگشت همهٔ تغییرات تراکنش و مجوز هفت نقش را تأیید کرد. نسخهٔ جدید ماتریس، شواهد مرورگر و موارد باز را مسیر به مسیر ثبت می‌کند. [گزارش اصلی](FINAL_BARMAN_CRM_COMPLETION_REPORT.md) · [پیشرفت مسیرها](BARMAN_CRM_ROUTE_PROGRESS.md)

در دور جدید، مهاجرت مستقل PostgreSQL خرید نمایندگی `BY-303` را با دو قلم محصول ثبت کرد. همهٔ شش خرید و یازده قلم منتقل شدند. مسیر فعال بازبینی خرید در مرجع، دیالوگ «بررسی» روی `/purchases.html` است. تفاوت قالب دیالوگ مرجع و صفحهٔ جزئیات CRM، شناسهٔ نمایشی و مقیاس مبلغ نمونه در گزارش اصلی ثبت شده است. [نتیجهٔ مهاجرت](../../.cache/exact-copy/agency-purchase-migration.md) · [تصویر مرجع موبایل](../../.cache/exact-copy/responsive/demo-purchase-details/screenshots/56-management-demo-500.png)

**نقطهٔ ادامه در ۶ دسامبر ۲۰۲۶** — نماهای باقی‌ماندهٔ مدیریت در Chrome روی ساخت Webpack بازبینی شدند. برای `/admin/accounttypes` صفحهٔ متناظر در آرشیو وجود ندارد. [جدول وضعیت](MANAGEMENT_SALES_PARITY_SUMMARY.md) · [مقایسهٔ مرورگر](../../.cache/exact-copy/management-sales/session-destination-workflows/comparison.json)

## بازبینی تازهٔ تعاریف و تنظیمات

| مسیر | نتیجهٔ Chrome |
| --- | --- |
| `/admin/lists` | هفت ورودی، عنوان‌ها و دکمهٔ ذخیره با `app/admin.html?as=admin#lists` تطبیق دارند. ذخیره، حذف سطرهای خالی، بارگذاری مجدد و محدودیت دسترسی گذشتند. پهنای کارت‌های دسکتاپ و فاصلهٔ کارت‌های موبایل متفاوت است. [خروجی](../../.cache/exact-copy/management-sales/session-check-lists-chrome.log) · [اندازه‌گیری](../../.cache/exact-copy/session-lists-browser-data.json) |
| `/admin/leadcols` | بخش نتیجهٔ تماس، ستون‌های سه مرحله و کنترل‌های افزودن و حذف با `admin.html?as=admin&view=lead-settings` تطبیق دارند. |
| `/admin/settings` | هشت فیلد، سقف تخفیف سه نقش و کنترل ذخیره با `app/admin.html?as=admin#settings` تطبیق دارند. |
| `/admin/accounttypes` | مسیر CRM در Chrome باز شد. منوی ادمین، `admin-entry.js` و تب‌های `app/admin.js` مقصد متناظری ندارند. |
| `/admin/staff` | دو تب، ستون‌ها، بازنشانی و فیلدهای پنجرهٔ تعریف سمت با `staff.html?as=admin` تطبیق دارند. [مقایسهٔ کارکنان](../../.cache/exact-copy/management-sales/session-admin-staff-workflow/comparison.json) |
| `/admin/contact-roles` | عنوان و کنترل‌های ردیف تطبیق دارند. تعداد نقش‌های نمونه متفاوت است. |
| `/admin/numbering` | هفت گروه، برچسب‌ها و به‌روزرسانی پیش‌نمایش با `invoice-numbering.js` بررسی شدند. |
| `/admin/product-settings` | دو تب، فیلترها و نه ستون تطبیق دارند. پایگاه آزمایشی CRM یک دستهٔ اضافی دارد. |
| `/admin/sales-settings` | چهار فیلد سقف تخفیف، عنوان بخش و کنترل ذخیره تطبیق دارند. |

مرجع این بررسی `barman-platform-fixed-navigation.zip` با SHA-256 برابر `E18CAB768D5D14734E9FF90811478CEB8C75F3B03D272FF57C555BE4236D0635` است. نسخهٔ استخراج‌شده در `.cache/demo-ref/barman-platform/dist/` استفاده شد.

## محصولات ادمین

پیوند محصولات پنل ادمین به `/products.html?as=admin` می‌رسد. DOM فعال را `products.js` و `admin-editors.js` می‌سازند. این صفحه برای جدول و فرم از `dashboard.css`، `products.css`، `admin.css` و `table-layout.css` استفاده می‌کند. تابع قدیمی `productsView()` در `app/admin.js` همچنان در ZIP وجود دارد. [قواعد ثبت‌شده از مرورگر](../../.cache/exact-copy/product-source-styles.json)

| بخش | کلاس‌های مرجع و پروژه | عناصر پیاده‌سازی‌شده |
| --- | --- | --- |
| سرصفحه و فیلترها | `.workspace`، `.page-head`، `.title-group`، `.product-catalog`، `.product-tabs`، `.product-filters`، `.btn`، `.primary`، `.subtle`، `.reset-toolbar` | عنوان، دو دکمهٔ خط محصول، جست‌وجو، دسته، موجودی، افزودن و پاک‌کردن |
| نتایج | `.data-table`، `.product-table`، `.product-link`، `.product-empty`، `.muted`، `.pill.amber`، `.error` | ناحیهٔ زنده، سرستون و برچسب سلول، جدول کارت‌مانند موبایل، جزئیات و ویرایش، حالت خالی و تلاش دوباره |
| جزئیات | `.dialog-head`، `.dialog-body`، `.product-facts`، `.product-summary`، `.product-table`، `.hint` | دیالوگ بومی، دکمهٔ بستن، فهرست مشخصات، قیمت و موجودی، جدول رنگ/مدل، فیلدهای سفارشی |
| فرم | `.admin-edit-dialog`، `.dialog-head`، `.dialog-body`، `.admin-fields`، `.grid2`، `.field`، `.input`، `.ltr`، `.num-in`، `.admin-edit-actions`، `.error`، `.icon` | دیالوگ بومی، فیلدهای وابسته به نوع، انتخاب تأمین‌کننده، پیشنهاد دسته، ذخیره و انصراف، خطای فارسی |
| منو | `.sidebar`، `.sidebar-top`، `.side-brand`، `.side-nav`، `.side-link`، `.side-cap`، `.side-foot`، `.home-link`، `.menu-toggle` | منوی ثابت دسکتاپ، سرصفحه و دکمهٔ منو در موبایل، گروه‌ها و پیوند بازگشت |

پیاده‌سازی در [کاتالوگ](../../src/modules/admin/components/ProductCatalog.tsx#L109)، [فرم](../../src/modules/admin/components/ProductEditor.tsx#L21)، [قواعد چیدمان](../../src/styles/globalCss/layout.css#L3)، [پوسته](../../src/styles/globalCss/panel.css#L447) و [توکن‌های رنگ](../../src/styles/globalCss/tokens.css) قرار دارد.

مسیر جدید خواندن کاتالوگ دسترسی به فهرست و مبلغ را در سرور بررسی می‌کند. مسیرهای موجود ثبت و PATCH اعتبارسنجی Zod و تراکنش PostgreSQL دارند. تغییر واحد یا خط کالای دارای سابقه و بازنگری قدیمی رد می‌شود. درخواست کالای نمایندگی به تأمین‌کنندهٔ معتبر و پیوند ثبت‌شده در همان تراکنش نیاز دارد. موجودی نامشخص از صفر جداست. [مسیر خواندن](../../src/app/api/admin/products/catalog/route.ts#L7) · [سرویس](../../src/modules/admin/services/catalog.service.ts#L164) · [اعتبارسنجی](../../src/modules/admin/schemas/catalog.schema.ts) · [مهاجرت](../../prisma/migrations/20261203220000_product_catalog_details/migration.sql)

مهاجرت افزایشی روی پایگاه آزمایشی مستقل `barman_exact_products` اجرا شد. نتیجهٔ مقایسهٔ Prisma با مدل جاری `No difference detected.` بود. پایگاه اصلی در این آزمایش تغییر نکرد.

## شواهد Chrome

Chrome Headless صفحهٔ دمو و مسیر `/admin/products` را با ۴۶ کالای مرجع و ۲۴ موجودی معلوم باز کرد. تصویر، متن، HTML کنترل‌ها و هندسهٔ محاسبه‌شده ثبت شدند. نشست ادمین برای مقایسه و نشست دپو برای بررسی دسترسی API استفاده شد. [دادهٔ دمو](../../.cache/exact-copy/demo-products.json) · [دادهٔ پروژه](../../.cache/exact-copy/app-products.json) · [آزمون گردش کار](../../.cache/exact-copy/product-workflows.json)

| وضعیت | مرجع | پروژه |
| --- | --- | --- |
| دسکتاپ ۱۴۴۰ | [تصویر](../../.cache/exact-copy/demo-products-1440.png) | [تصویر](../../.cache/exact-copy/app-products-1440.png) |
| موبایل ۵۰۰ | [تصویر](../../.cache/exact-copy/demo-products-500.png) | [تصویر](../../.cache/exact-copy/app-products-500.png) |
| جزئیات و جدول رنگ | [تصویر](../../.cache/exact-copy/demo-products-detail.png) | [تصویر](../../.cache/exact-copy/app-products-detail.png) |
| ویرایش محصول | [تصویر](../../.cache/exact-copy/demo-products-editor.png) | [تصویر](../../.cache/exact-copy/app-products-editor.png) |
| افزودن کالای نمایندگی | [تصویر](../../.cache/exact-copy/demo-products-agency-editor.png) | [تصویر](../../.cache/exact-copy/app-products-agency-editor.png) |

- **PASS** — Desktop catalog, data and heading
- **PASS** — Product details and options
- **PASS** — Existing product editor
- **PASS** — Product with history rejects change of unit
- **PASS** — Agency product editor
- **PASS** — Agency supplier required, product created through dialog
- **PASS** — Mobile table and filters
- **PASS** — Search normalization, per-line filter memory and reset
- **PASS** — Stale version rejected by the real PATCH route
- **PASS** — Depot cannot read prices or write products

## مواد اولیهٔ ادمین

صفحهٔ فعال مرجع `/products.html?as=admin&view=materials` است. همان کلاس‌های `.page-head`، `.title-group`، `.product-catalog`، `.product-tabs`، `.product-filters`، `.data-table.product-table`، `.pill.amber`، `.btn.primary`، `.btn.subtle` و `.reset-toolbar` برای عنوان، ردیف خالی تب‌ها، جست‌وجو، فیلتر موجودی، جدول هشت‌ستونه و حالت‌های موجودی منتقل شدند. فرم بومی از `.admin-edit-dialog`، `.dialog-head`، `.dialog-body`، `.admin-fields`، `.grid2`، `.field`، `.input`، `.num-in` و `.admin-edit-actions` استفاده می‌کند. [صفحه و فرم](../../src/modules/admin/components/MaterialCatalog.tsx) · [سرویس ثبت و ویرایش](../../src/modules/admin/services/catalog.service.ts#L310)

Chrome هر ۱۶ ردیف، فیلترها، سرستون‌ها، مقادیر فرم و ابعاد سرصفحه، جدول و دیالوگ را در عرض ارزیابی مقایسه کرد. مختصات و ابعاد ثبت‌شدهٔ این عناصر برابر گزارش شدند. [دادهٔ Chrome](../../.cache/exact-copy/materials-browser-data.json)

| وضعیت | مرجع | پروژه |
| --- | --- | --- |
| دسکتاپ ۱۴۴۰ | [تصویر](../../.cache/exact-copy/demo-materials-1440.png) | [تصویر](../../.cache/exact-copy/app-materials-1440.png) |
| موبایل ۵۰۰ | [تصویر](../../.cache/exact-copy/demo-materials-500.png) | [تصویر](../../.cache/exact-copy/app-materials-500.png) |
| ویرایش ماده | [تصویر](../../.cache/exact-copy/demo-materials-editor.png) | [تصویر](../../.cache/exact-copy/app-materials-editor.png) |

- **PASS** — Historical material unit cannot change
- **PASS** — Reference labels, rows and fields 1440
- **PASS** — Reference labels, rows and fields editor
- **PASS** — Reference labels, rows and fields 500
- **PASS** — Search and reset
- **PASS** — Create with blank-code validation and zero purchase price

### بازبینی مواد اولیه و آستانهٔ اعشاری

آستانهٔ موجودی در Prisma از `Int` به `Float` تغییر کرد. مهاجرت PostgreSQL روی `barman_exact_products` اجرا شد و `prisma migrate diff` نتیجهٔ `No difference detected.` داد. تعداد ۱۷ ماده و بازهٔ آستانهٔ ۰ تا ۲۵۰۰ پیش از تبدیل ثبت شد. فرم آستانهٔ اعشاری را به API موجود می‌فرستد و هنگام بازکردن مجدد، دقت مقدار ذخیره‌شده را حفظ می‌کند. [مهاجرت](../../prisma/migrations/20261205090000_material_minimum_quantity/migration.sql) · [خروجی پایگاه آزمایشی](../../.cache/exact-copy/postgresql-migration-materials-resume.log)

Chrome Headless در ساخت تولیدی برابری برچسب‌ها، کنترل‌ها، ردیف‌ها و مختصات سرصفحه، فیلترها، جدول و دیالوگ را در عرض‌های ۱۴۴۰ و ۵۰۰ ثبت کرد. جست‌وجو، بازنشانی، هر دو فیلتر موجودی، خطای کد خالی، قیمت صفر و جلوگیری از تغییر واحد مادهٔ دارای سابقه آزمایش شدند. نتیجهٔ GET پس از ثبت آستانهٔ `۲٫۷۵` و ویرایش آن به `۴٫۱۲۵۶` بررسی شد. نشست دپو برای GET، POST و PATCH مسیر مدیریت مواد پاسخ ۴۰۳ گرفت. تصاویر در جدول همین بخش هستند. نام حساب در پایین منو از نشست واقعی می‌آید. [یازده بررسی Chrome](../../.cache/exact-copy/materials-resume-browser.log)

| دروازه | نتیجهٔ اجرای تازه |
| --- | --- |
| TypeScript | کد خروج `0` |
| Lint | کد خروج `0` |
| Vitest | کد خروج `0`، ۱۱۲ فایل و ۱۳۵۲ آزمون با نسخهٔ استخراج‌شدهٔ داده‌های مهاجرت |
| توکن رنگ | کد خروج `0` |
| نویسه‌های فارسی | کد خروج `0` |
| Turbopack | کد خروج `0` پس از کنارگذاشتن کش ساخت قدیمی در `.cache` |

## فرمول تولید ادمین

مرجع فعال `/admin.html?as=admin&view=formula` است. فایل‌های `admin-sections.js` و `formulation.js` جدول و دیالوگ را می‌سازند. چیدمان از `dashboard.css`، `production.css` و `table-layout.css` می‌آید. پیش از این تغییر، CRM یک انتخاب‌گر محصول، توضیح مصرف، جدول ویرایش خطی و پنل قیمت فروش داشت. مرجع فهرست قابل جست‌وجو و یک دیالوگ برای هر فرمول دارد.

| بخش | کلاس‌های مرجع و پروژه | عناصر منتقل‌شده |
| --- | --- | --- |
| سرصفحه و فیلتر | `.workspace`، `.page-head`، `.title-group`، `.production-tools`، `.btn.subtle.reset-toolbar` | عنوان، جست‌وجوی نام و کد، پاک‌کردن فیلتر، جست‌وجوی اولیه از پارامتر `product` |
| فهرست | `.card`، `.data-table.production-table`، `.btn` | `#production-queue` و `#formula-results`، ستون‌های محصول، واحد مبنا، تعداد مواد، هزینه، وضعیت و اقدام. دکمه‌های تعریف و ویرایش در هر ردیف |
| دیالوگ | `.dialog-head`، `.dialog-body`، `.production-facts`، `.production-table`، `.num-in`، `.error`، `.actions`، `.btn.primary` | `#formula-dialog`، جدول ماده و مقدار و واحد، نرخ مبنا، هزینه، حذف، افزودن، جمع زنده، ذخیره، انصراف و بستن |

فرمول با `PUT /api/admin/products/[id]/bom` ذخیره می‌شود. مقدار در واحد ماده محاسبه می‌شود و مقدار و واحد واردشده برای بازکردن مجدد نگه داشته می‌شوند. تغییر نسخه در همان تراکنش جایگزینی ردیف‌ها انجام می‌شود. درخواست قدیمی پاسخ ۴۰۹ و پیام فارسی می‌گیرد. پس از ذخیره، دیالوگ بسته می‌شود و فهرست در همان مسیر تازه می‌شود. مهاجرت روی پایگاه آزمایشی اجرا شد و Prisma اختلافی با مدل پیدا نکرد. کنترل مجوز مشاهدهٔ مبلغ در پاسخ GET و PUT اعمال می‌شود. متن نام نشست در پوسته از حساب واقعی می‌آید. [صفحه و دیالوگ](../../src/modules/admin/components/BomEditor.tsx) · [سرویس](../../src/modules/admin/services/bom.service.ts) · [مهاجرت](../../prisma/migrations/20261205100000_formula_versions_and_input_units/migration.sql)

| وضعیت | مرجع | پروژه |
| --- | --- | --- |
| دسکتاپ ۱۴۴۰ | [تصویر](../../.cache/exact-copy/demo-bom-1440.png) | [تصویر](../../.cache/exact-copy/app-bom-1440.png) |
| موبایل ۵۰۰ | [تصویر](../../.cache/exact-copy/demo-bom-500.png) | [تصویر](../../.cache/exact-copy/app-bom-500.png) |
| دیالوگ فرمول | [تصویر](../../.cache/exact-copy/demo-bom-editor.png) | [تصویر](../../.cache/exact-copy/app-bom-editor.png) |

مقایسهٔ Chrome روی ساخت تولیدی عنوان، کنترل‌ها، ستون‌ها، مقادیر و هندسه را در هر سه وضعیت برابر گزارش کرد. شش بررسی مرورگر شامل جست‌وجو و بازنشانی، افزودن و حذف، تبدیل گرم، خطای مقدار نامعتبر، ذخیره و افزایش نسخه، رد درخواست قدیمی و رد دسترسی ویرایش دپو گذشتند. [خروجی مرورگر](../../.cache/exact-copy/bom-resume-browser.log)

| دروازه | نتیجهٔ اجرای تازه |
| --- | --- |
| TypeScript | کد خروج `0` |
| Lint | کد خروج `0` |
| Vitest | کد خروج `0`، ۱۱۲ فایل و ۱۳۵۲ آزمون |
| توکن رنگ | کد خروج `0` |
| نویسه‌های فارسی | کد خروج `0` |
| Turbopack | کد خروج `0` |

## تأمین‌کننده‌ها و نمایندگی‌ها

مرجع فعال `/admin.html?as=admin&view=suppliers` است. `admin-sections.js` فهرست و `admin-editors.js` فرم را می‌سازند. پیش از تغییر، اختلاف‌ها شامل جای دکمهٔ ثبت، کلاس‌های فیلتر و جدول، نمایش نام کالا، مانده بدهی، فیلدهای حساب، ایمیل، نشانی، انتخاب چندگانه، و اعتبارسنجی ارتباط نمایندگی با کالا بودند.

| بخش | کلاس‌های مرجع و پروژه | عناصر منتقل‌شده |
| --- | --- | --- |
| عنوان و جست‌وجو | `.admin-suppliers`، `.page-head`، `.title-group`، `.product-filters`، `.btn.primary`، `.btn.subtle.reset-toolbar` | دکمهٔ ثبت در سرصفحه، جست‌وجوی نام، تلفن و کد، فیلتر نوع و پاک‌کردن فیلترها |
| فهرست | `.card`، `.data-table.buy-table`، `.pill`، `.btn.subtle`، `.product-empty` | هشت ستون از نام تا اقدام، کد، نام کالاهای مرتبط، مانده بدهی و ویرایش هر ردیف |
| دیالوگ | `.admin-edit-dialog`، `.dialog-head`، `.dialog-body`، `.admin-fields`، `.grid2`، `.field`، `.red-t`، `.error`، `.admin-edit-actions` | هشت فیلد، انتخاب چندگانهٔ وابسته به نوع، خطای فارسی، ذخیره و انصراف |

ثبت و ویرایش با POST و PATCH مسیر تأمین‌کنندگان انجام می‌شوند. سرور نوع و شناسهٔ کالا، نسخه و مجوز را کنترل می‌کند. تغییر نوع در صورت سابقهٔ خرید یا محصول مرتبط و حذف کالایی که نمایندگی اصلی آن به حساب وصل است پاسخ ۴۰۹ می‌گیرند. شمارهٔ تأمین‌کننده در تراکنش ثبت تخصیص می‌یابد. مهاجرت روی پایگاه PostgreSQL آزمایشی اجرا شد. آزمون مستقل شماره‌گذاری حفظ شمارهٔ فعلی، ادامهٔ سری و پیشوند سفارشی را بررسی کرد. [صفحه و دیالوگ](../../src/modules/admin/components/SuppliersPanel.tsx) · [سرویس](../../src/modules/admin/services/supplier.service.ts) · [مهاجرت](../../prisma/migrations/20261205110000_supplier_catalog_details/migration.sql) · [آزمون شماره‌گذاری](../../.cache/exact-copy/supplier-number-migration.log)

| وضعیت | مرجع | پروژه |
| --- | --- | --- |
| دسکتاپ ۱۴۴۰ | [تصویر](../../.cache/exact-copy/demo-suppliers-1440.png) | [تصویر](../../.cache/exact-copy/app-suppliers-1440.png) |
| موبایل ۵۰۰ | [تصویر](../../.cache/exact-copy/demo-suppliers-500.png) | [تصویر](../../.cache/exact-copy/app-suppliers-500.png) |
| دیالوگ ویرایش | [تصویر](../../.cache/exact-copy/demo-suppliers-editor.png) | [تصویر](../../.cache/exact-copy/app-suppliers-editor.png) |

Chrome روی ساخت تولیدی عنوان، کنترل‌ها، سرستون‌ها، ردیف‌ها، انتخاب‌های فرم و هندسه را در هر سه وضعیت برابر گزارش کرد. فیلتر نوع و کد، بازنشانی، خطای نام خالی، رد تغییر نوع، ثبت اطلاعات تماس و اقلام، صدور شماره و رد دسترسی نقش تولید آزمایش شدند. نام حساب پایین منو از نشست واقعی می‌آید. [خروجی Chrome](../../.cache/exact-copy/suppliers-resume-browser.log)

| دروازه | نتیجهٔ اجرای تازه |
| --- | --- |
| TypeScript | کد خروج `0` |
| Lint | کد خروج `0` |
| Vitest | کد خروج `0`، ۱۱۲ فایل و ۱۳۵۳ آزمون |
| توکن رنگ | کد خروج `0` |
| نویسه‌های فارسی | کد خروج `0` |
| Turbopack | کد خروج `0` |

## کاربران و دسترسی‌ها

مرجع فعال `admin-access.js` در `/admin.html?as=admin&view=users` است. اختلاف‌های آغاز کار شامل پوسته و سرصفحه، سه زبانهٔ `access-main-tabs`، جدول پنج‌ستونه و ستون محدوده، منوی اقدام هر کاربر، دیالوگ وضعیت و مجوزهای عملیاتی، تنظیم امکانات فردی و نقش، تأیید تغییرات نقش و قالب تاریخچه است. احراز هویت CRM برای ساخت حساب رمز اولیه می‌خواهد. مرجع از حساب‌های آزمایشی مرورگر استفاده می‌کند.

| بخش | کلاس‌های مرجع و پروژه | عناصر منتقل‌شده |
| --- | --- | --- |
| پوسته و فهرست | `.access-workspace`، `.page-head`، `.access-main-tabs`، `.access-user-tools`، `.access-table`، `.data-table`، `.access-filters` | سه زبانه، فیلتر نام یا حساب، نقش و وضعیت، جدول محدوده، صفحه‌بندی ده‌ردیفی |
| اقدام‌ها | `.access-row-actions`، `.access-more`، `.access-row-menu`، `.access-role-tools` | ویرایش، منوی بومی اقدام‌ها، مشاهده مجوز، تنظیم امکانات فردی، فعال‌سازی و غیرفعال‌سازی، تعریف و حذف نقش |
| پنجره‌ها | `.access-form`، `.access-grid`، `.access-scope`، `.access-scope-option`، `.access-modal-content`، `.access-modal-actions`، `.access-feature-tabs`، `.access-feature-row` | محدودهٔ وابسته به نقش، مرور تغییرات، امکانات چهار گروه، انتخاب ارث‌بری و جزئیات تاریخچه |

محدوده و تنظیم امکانات در PostgreSQL ذخیره می‌شوند. `/api/auth/me` امکانات محاسبه‌شده را به پوسته می‌دهد. مسیرهای مدیریت کاربران مجوز عملیاتی و تنظیم قابلیت آن صفحه را سمت سرور بررسی می‌کنند. غیرفعال‌سازی یا جابه‌جایی آخرین مدیر فعال در تراکنش رد می‌شود. نقش‌های CRM مجموعه مجوزهای عملیاتی دقیق‌تری نسبت به مرجع دارند و فرم حساب برای احراز هویت CRM فیلد رمز دارد. بررسی و اتصال همهٔ قابلیت‌های قابل تنظیم به مسیرهای API سایر ماژول‌ها باقیمانده است. [صفحه](../../src/modules/admin/components/AccessPanel.tsx) · [سرویس حساب](../../src/modules/admin/services/user.service.ts) · [مهاجرت](../../prisma/migrations/20261205120000_user_access_scopes/migration.sql)

| وضعیت | مرجع | پروژه |
| --- | --- | --- |
| دسکتاپ ۱۴۴۰ | [تصویر](../../.cache/exact-copy/demo-users-1440.png) | [تصویر](../../.cache/exact-copy/app-users-1440.png) |
| موبایل ۵۰۰ | [تصویر](../../.cache/exact-copy/demo-users-500.png) | [تصویر](../../.cache/exact-copy/app-users-500.png) |
| نقش‌ها | [تصویر](../../.cache/exact-copy/demo-users-roles.png) | [تصویر](../../.cache/exact-copy/app-users-roles.png) |
| تاریخچه | [تصویر](../../.cache/exact-copy/demo-users-history.png) | [تصویر](../../.cache/exact-copy/app-users-history.png) |
| ساخت حساب | [تصویر](../../.cache/exact-copy/demo-users-editor.png) | [تصویر](../../.cache/exact-copy/app-users-editor.png) |

هفت بررسی Chrome روی ساخت تولیدی شامل برابری متن و ردیف‌های فهرست در دسکتاپ و موبایل، نقش‌ها و تاریخچه، فیلتر، ایجاد و فعال‌سازی حساب، ذخیره محدوده و امکانات فردی، مرور نقش و رد غیرفعال‌سازی آخرین مدیر گذشتند. مقایسهٔ دوبارهٔ دادهٔ ذخیره‌شده برابری موقعیت و ابعاد بخش‌های اصلی فهرست‌ها را تأیید کرد. پنجرهٔ ساخت حساب به دلیل فیلد رمز CRM، در پروژه ۵۵۷ پیکسل و در مرجع ۴۷۱ پیکسل ارتفاع دارد. [خروجی Chrome](../../.cache/exact-copy/users-resume-browser.log) · [اندازه‌گیری عناصر](../../.cache/exact-copy/users-browser-data.json)

| دروازه | نتیجهٔ اجرای تازه |
| --- | --- |
| TypeScript | کد خروج `0` |
| Lint | کد خروج `0` |
| Vitest | اجرای تازه با دادهٔ آزمایشی استخراج‌شده و کد خروج `0`، ۱۳۵۴ آزمون در ۱۱۲ فایل. [خروجی](../../.cache/exact-copy/vitest-users-fixture-recheck.log) |
| توکن رنگ | کد خروج `0` |
| نویسه‌های فارسی | کد خروج `0` |
| Turbopack | کد خروج `0` |

در اجرای تازه TypeScript، Lint، رنگ‌ها و نویسه‌های فارسی با کد خروج `0` تمام شدند. Turbopack هنگام اتصال به فرایند PostCSS متوقف شد. بررسی خودکار مجوز اجرای ساخت و Chrome روی loopback با پاسخ HTTP 404 متوقف شد. تصاویر و خروجی مرورگر بالا از اجرای موفق قبلی هستند. [خروجی ساخت قبلی](../../.cache/exact-copy/turbopack-users-mobile.log) · [خروجی ساخت تازه](../../.cache/exact-copy/turbopack-users-recheck.log)

## فهرست‌ها

مسیر `/admin.html#lists` در مرجع به `/app/admin.html?as=admin#lists` هدایت می‌شود. این نما از `listsView()` در `app/admin.js` و `app/br.css` استفاده می‌کند.

| بخش | کلاس‌های مرجع و پروژه | تغییر |
| --- | --- | --- |
| سرصفحه | `.col`، `.ac-head`، `.ac-head-t`، `.ac-head-i` | عنوان سطح دوم با آیکن فهرست |
| ظرف و تب‌ها | `.card.ld-card`، `.seg-tabs.ld-tabs` | کارت بیرونی، تب‌های نقش مدیریت و حذف تب‌ها از نمای ادمین |
| فهرست‌ها | `.ad-lists`، `.card.os-sec`، `.input`، `.hint` | هفت کارت با چیدمان خودکار، عنوان و آیکن، `textarea[rows="7"][data-list]` و متن «هر مورد در یک خط» روی هر کارت. شمارنده‌های فرم قبلی حذف شدند. |
| ذخیره | `.os-bar`، `.btn.btn-primary`، `[data-lsave]` | ذخیرهٔ هم‌زمان هفت فهرست با آیکن و پیام فارسی. دکمه در حالت اولیه فعال است. |

ثبت در همان صفحه با `PUT /api/admin/lists` و تراکنش PostgreSQL انجام می‌شود. خواندن و نوشتن به `admin.lists` نیاز دارند. API سقف طول هر مقدار و تعداد مقادیر را حفظ می‌کند. دمو در حالت محلی از کنترل تغییر داده در پنجرهٔ دیگر استفاده می‌کند. نسخهٔ CRM هنوز کنترل تعارض متناظر ندارد. این مسیر هنوز از منو و نوار بالای مشترک CRM استفاده می‌کند. دمو در مسیر قدیمی منوی «تعاریف» با پیوند فعال فهرست‌ها، مسیر راهنما، کنترل تغییر نقش و بازنشانی دادهٔ نمونه دارد. نمایش موبایل، اعتبارسنجی زنده، ذخیرهٔ مجدد و تصاویر مقایسه هنوز در Chrome بررسی نشده‌اند. [صفحه](../../src/modules/admin/components/AdminPage.tsx) · [فرم](../../src/modules/admin/components/ListsEditor.tsx) · [CSS](../../src/styles/globalCss/panel.css) · [مسیر API](../../src/app/api/admin/lists/route.ts)

اسکریپت مقایسهٔ دسکتاپ و موبایل برچسب‌ها، مقادیر هفت فهرست و اندازه و موقعیت عناصر را می‌سنجد. این اسکریپت ثبت، ماندگاری پس از بارگذاری دوباره، خطای فارسی برای کلید نامعتبر و رد خواندن و نوشتن برای نقش تولید را بررسی می‌کند. پس از ساخت تولیدی و آماده شدن پایگاه آزمایشی `barman_exact_users`، اجرا از `& .cache/exact-copy/run-materials-browser.ps1 -Page lists -Mode start` ادامه می‌یابد. اجرای Chrome و ثبت تصاویر جدید تا بازگشت دسترسی loopback باقیمانده است. [اسکریپت](../../.cache/exact-copy/check-lists.mjs)

| دروازه | نتیجهٔ اجرای تازه |
| --- | --- |
| TypeScript | کد خروج `0`. [خروجی](../../.cache/exact-copy/typescript-lists-recheck.log) |
| Lint | کد خروج `0`. [خروجی](../../.cache/exact-copy/lint-lists-recheck.log) |
| Vitest | کد خروج `0`، ۱۳۵۴ آزمون در ۱۱۲ فایل با دادهٔ آزمایشی استخراج‌شده. [خروجی](../../.cache/exact-copy/vitest-lists-recheck.log) |
| توکن رنگ | کد خروج `0`. [خروجی](../../.cache/exact-copy/colors-lists-recheck.log) |
| نویسه‌های فارسی | کد خروج `0`. [خروجی](../../.cache/exact-copy/garble-lists-recheck.log) |
| Turbopack | کد خروج `1` هنگام اتصال به فرایند PostCSS. [خروجی](../../.cache/exact-copy/turbopack-lists-recheck.log) |

## وضعیت مسیرها

جدول زیر پوشش همین دور را نشان می‌دهد. برای اختلاف‌های برچسب، کنترل، ستون و تب سایر نقش‌ها به دادهٔ Chrome دور قبل مراجعه کنید. [حسابرسی مسیرهای هفت نقش](FIXED_NAVIGATION_AUDIT.md) · [اختلاف‌های دور قبل در سطح کنترل](../../.cache/demo-ref/browser-differences.json)

| مسیر | نتیجه و اقدامات باقیمانده |
| --- | --- |
| `/admin/products` | کاتالوگ، فرم‌ها و گردش کار در Chrome بررسی شدند. تفاوت‌های باقیماندهٔ پوسته و رفتار در بخش بعد ثبت شده‌اند. |
| `/` | تطبیق دوبارهٔ میز کار هر نقش و کارت‌ها، صف‌ها و مقصد هر اقدام با HTML مرجع باقیمانده است. |
| `/leads` | بازنویسی دقیق بورد، جدول، زبانه‌ها، فیلتر و گفتگوهای سرنخ در این دور انجام نشد. |
| `/customers` | تطبیق دقیق ساختار فهرست و فرم شامل مخاطبان و دکمه‌های هر نقش باقیمانده است. |
| `/orders`، `/orders/new`، `/orders/[id]` و `/invoices` | تغییرات قبلی در درخت کار باقی است. ساختار و همهٔ مراحل ویرایش و جزئیات با مرجع این دور دوباره سنجیده نشدند. |
| `/production/desk`، `/production/orders` و `/production/formulation` | تطبیق دوبارهٔ نمای تولید، وضعیت سفارش‌ها و فرم فرمولاسیون باقیمانده است. |
| `/stock`، `/stock/intake/*`، `/stock/exits/*` و `/stock/locations` | تطبیق دوبارهٔ نماهای خام، دپو و حرکت‌ها و فرم‌های ورود، خروج و تأیید باقیمانده است. |
| `/buys` و `/buys/[id]` | تطبیق دوبارهٔ فهرست، فرم و جزئیات خرید، شامل تب‌ها و اقدام‌های وضعیت، باقیمانده است. |
| `/finance` و `/finance/expenses` | تطبیق دوبارهٔ دریافتنی، پرداختنی، چک‌ها و هزینه‌ها باقیمانده است. |
| `/reports` | تطبیق دوبارهٔ هر تب، دادهٔ گزارش، نمودار و جدول باقیمانده است. |
| `/admin/materials` | محتوا، فرم و گردش کار در Chrome بررسی شدند. تفاوت‌های عمومی پوسته و محدودیت مدل موجودی در بخش بعد ثبت شده‌اند. |
| `/admin/bom` | جدول، دیالوگ و ذخیرهٔ نسخه‌دار در Chrome ساخت تولیدی و شش دروازه بررسی شدند. |
| `/admin/suppliers` | فهرست، دیالوگ و گردش کار در Chrome ساخت تولیدی و شش دروازه بررسی شدند. |
| `/admin/users` | فهرست، نقش‌ها، تاریخچه و گردش کار در اجرای ذخیره‌شدهٔ Chrome بررسی شدند. اتصال همهٔ امکانات قابل تنظیم به API ماژول‌ها باقیمانده است. |
| `/admin/lists` | ساختار و CSS فرم تغییر کرد. مقایسهٔ مرورگر و بررسی کامل گردش کار باقیمانده است. |
| `/admin/staff` و `/admin/leadcols` | تطبیق دوبارهٔ کارکنان و تنظیمات پیگیری باقیمانده است. |
| `/admin/settings`، `/admin/accounttypes`، `/admin/contact-roles`، `/admin/numbering` و `/admin/sales-settings` | تطبیق دوبارهٔ فیلدها و منوها و آزمایش ذخیره باقیمانده است. |
| `/admin/product-settings` و `/admin/catalog` | جزء مشترک محصولات تغییر کرده است. پوسته و تب‌های این دو مسیر در Chrome این دور دوباره بررسی نشدند. |

## اختلاف‌های باقیمانده و تصمیم مالک

- نوار وضعیتِ منو نام نشست واقعی را نشان می‌دهد. متن دمو «ادمین · محیط تست» ثابت است. همچنین پیوند بازگشت به `/` در CRM به صفحهٔ اصلی مجازِ نقش می‌رسد. منوی انتخاب نقشِ نمونه در CRM مسیر متناظر ندارد. اگر صفحهٔ اصلی جداگانه لازم است، مقصد واقعی و کاربران مجاز آن را تعیین کنید.
- دادهٔ دمو برای فیلدهای سفارشی و گزینه‌های مدل تهی بود. مسیر نمایش و ثبت مشخصات در پروژه پیاده شد. برای آزمون مرورگری چندگونه‌ای، دادهٔ نمونه با گزینه‌های دارای موجودی مستقل و فیلدهای سفارشی هر خط لازم است.
- مدل PostgreSQL قیمت را در فیلد صحیح ۳۲ بیتی و به ریال ذخیره می‌کند. سقف فرم از ظرفیت همین فیلد پیروی می‌کند. پشتیبانی از مبالغ بالاتر به مهاجرت نوع قیمت و بررسی نسخه‌های مصرف‌کنندهٔ آن نیاز دارد.
- بررسی بقیهٔ مسیرها باید برای هر مسیر از فایل HTML فعال دمو، گاهی مقصد یک redirect، ادامه یابد. حسابرسی قبلی نقطهٔ شروع است.

## ساخت پیش‌فرض و آزمون مهاجرت

ساخت با `next build` از Turbopack استفاده کرد. پیکربندی Next و انتخاب bundler تغییر نکردند. آزمون مهاجرت SQLite با DDL تولیدشدهٔ Prisma شروع می‌شود و فقط پیش‌فرض‌های JSON در DDL آزمایشی داخل کوتیشن قرار می‌گیرند. این تغییر خطای SQLite برای توکن خام `{}` را رفع کرد. مهاجرت PostgreSQL مستقل بررسی شد. [آزمون مهاجرت](../../src/migration/migration-run.test.ts#L61)

## خروجی دروازه‌ها

### TypeScript

`npx tsc --noEmit`

کد خروج `0`.

```text

```

### Lint

`npm run lint`

کد خروج `0`.

```text

> barman-crm@0.1.0 lint
> eslint .
```

### Vitest

`npx vitest run --no-file-parallelism`

کد خروج `0`.

```text

 RUN  v5.1.0 D:/New folder/CRM-Barman


 Test Files  112 passed (112)
      Tests  1352 passed (1352)
   Start at  22:41:17
   Duration  173.37s (environment 56%, tests 25%, setup 10%, import 6%, transform 1%, worker 1%)

Environment  jsdom was created 112 times · 86.82s total, 56% of tracked time
             create it once per worker with pool: 'vmThreads' (keeps per-file isolation) or isolate: false (shares it across files)
             learn more: https://vitest.dev/guide/improving-performance#test-environments
```

### توکن رنگ

`npm run check:colors`

کد خروج `0`.

```text

> barman-crm@0.1.0 check:colors
> node scripts/check-hardcoded-colors.mjs

check-hardcoded-colors: OK — هیچ رنگ hardcodedی خارج از tokens/themes یافت نشد.
```

### نویسه‌های فارسی

`node scripts/check-garble.mjs`

کد خروج `0`.

```text
check-garble: OK — 681 فایل بررسی شد، نویسه نامعتبر یافت نشد.
```

### Turbopack

`NODE_OPTIONS=--max-old-space-size=2560 npx next build`

کد خروج `0`.

```text
▲ Next.js 16.4.5 (Turbopack)
- Environments: .env
✓ Running next.config.ts took 33ms

  Creating an optimized production build ...
✓ Compiled successfully in 5.9s
  Running TypeScript ...
  Finished TypeScript in 5.7s ...
  Collecting page data using 5 workers ...
  Generating static pages using 5 workers (0/97) ...
  Generating static pages using 5 workers (24/97) 
  Generating static pages using 5 workers (48/97) 
  Generating static pages using 5 workers (72/97) 
✓ Generating static pages using 5 workers (97/97) in 1980ms
  Finalizing page optimization ...

Route (app)
┌ ○ /
├ ○ /_not-found
├ ○ /admin
├ ○ /admin/accounttypes
├ ○ /admin/bom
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
├ ƒ /api/export/json
├ ƒ /api/export/leads-csv
├ ƒ /api/export/zip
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
├ ƒ /api/reports/[kind]
├ ƒ /api/reports/panels
├ ƒ /api/reservations/check
├ ƒ /api/stock
├ ƒ /api/stock/alerts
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
