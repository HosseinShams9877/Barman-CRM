# گزارش تبدیل واحد به تومان و قالب‌بندی کاما — CD-66

تاریخ: ۱۴۰۵/۰۹/۰۳ — 2026-11-24
ریشه کار: `D:\New folder\CRM-Barman`

این تغییر **فقط لایه نمایش/ورودی** است: ذخیره‌سازی و محاسبات همچنان ریال (CD-13) و APIها عدد خام می‌گیرند/برمی‌گردانند. هیچ migration لازم نبود و پایگاه Neon لمس نشد.

---

## ۱. واحد پول: ورودی و نمایش هر دو تومان (رفع کامل CD-58)

- همه برچسب‌ها، placeholderها و راهنماهای پولی از «ریال» به «تومان» تغییر کردند؛ ورودی‌های پولی مقدار را **به تومان** می‌گیرند و پیش از ارسال با `parseTomanInputToRial` در ۱۰ ضرب و به ریال تبدیل می‌شوند (payload همان عدد خام ریال).
- نمایش همه مبالغ از `formatToman` عبور می‌کند: ریال ÷ ۱۰ با گرد به نزدیک‌ترین تومان.
- هیچ متن رابط کاربری حاوی «ریال» باقی نمانده است؛ فقط دو **کامنت کد** (در `MoneyInput.tsx` و `PaymentPlanBuilder.tsx`) به ریال اشاره دارند و در UI دیده نمی‌شوند.

## ۲. جداکننده هزارگان

- یک قالب واحد در کل برنامه: **ارقام لاتین + ویرگول سه‌تایی** (`en-US`). مثال‌ها: `12,500,000 ریال → 1,250,000`، `500,000 ریال → 50,000`، `0 → 0`.
- این قالب در فهرست محصولات/مواد، قیمت خرید، اقلام و جمع پیش‌فاکتور، برنامه پرداخت و اقساط، مبالغ چک، خلاصه داشبورد، مطالبات/پرداختنی‌ها، جریان نقدی، تراکنش‌ها، گزارش‌ها، انبار، سرنخ‌ها و صفحه چاپ اعمال می‌شود.
- کمیت‌ها، تاریخ‌ها و درصدها (غیرپولی) عمداً با ارقام فارسی باقی مانده‌اند تا با قرارداد نمایش تاریخ/عدد پروژه (CD-06) هم‌خوان بمانند؛ «یکدستی» خواسته‌شده مربوط به **مبالغ** است.

## ۳. ورودی‌های پولی با قالب‌بندی زنده

کامپوننت مشترک `MoneyInput` (جدید):
- هنگام تایپ فقط ارقام را نگه می‌دارد و هر سه رقم ویرگول می‌گذارد؛ ارقام فارسی هم پذیرفته و به لاتین تبدیل می‌شوند.
- مکان نشانگر پس از قالب‌بندی حفظ می‌شود (تعداد ارقام قبل از نشانگر بازسازی می‌شود).
- مقدار فرم همان رشتهٔ فرمت‌شده است؛ در لحظه ارسال با `parseTomanInputToRial` به ریال تبدیل می‌شود. اعتبارسنجی Zod سمت سرور/کلاینت همچنان روی عدد ریالی کار می‌کند؛ ورودی خالی → `NaN` و خطای اجباری.
- ورودی‌های قیمت خودکار (مواد اولیه و قلم پیش‌فاکتور) `readOnly` و با همان قالب تومان نمایش داده می‌شوند.

## ۴. utility واحد

`src/core/formatting/money.ts` تنها منبع قالب‌بندی پول است:

| تابع | کاربرد |
|---|---|
| `formatToman(rial)` | نمایش مبلغ (ریال → تومان + کاما) |
| `formatTomanWithUnit(rial)` | نمایش با «تومان» |
| `formatTomanInput(rial)` | مقدار اولیهٔ ورودی از ریال ذخیره‌شده |
| `formatTomanTyping(text)` | قالب‌بندی زندهٔ متن ورودی |
| `parseTomanInput(text)` | متن فرمت‌شده → عدد تومان |
| `parseTomanInputToRial(text)` | متن فرمت‌شده → ریال برای API |
| `rialToToman` / `tomanToRial` / `groupThousands` | تبدیل و گروه‌بندی پایه |

`formatMoney`/`formatRials` قبلی حذف شدند تا قالب دومی باقی نماند. `formatNumber` فقط برای کمیت‌هاست (فارسی، بدون گروه‌بندی).

## ۵. فایل‌ها و کامپوننت‌های تغییر‌یافته

### هسته و کامپوننت مشترک
- `src/core/formatting/money.ts` — بازنویسی کامل (تومان، ارقام لاتین، کاما، تحلیل ورودی)
- `src/core/formatting/index.ts` — صادرات جدید؛ حذف `formatMoney`/`formatRials`
- `src/core/formatting/formatting.test.ts` — آزمون‌های جدید قالب/تبدیل/round-trip
- `src/components/ui/MoneyInput.tsx` — **جدید** (ورودی تومان با قالب زنده و حفظ نشانگر)
- `src/components/ui/MoneyInput.test.tsx` — **جدید** (قالب زنده، مقدار اولیه، خالی، نشانگر)
- `src/components/ui/index.ts` — صادرات `MoneyInput`

### فرم‌ها و ورودی‌ها
- `src/modules/admin/components/ProductCatalog.tsx` — قیمت فروش (تومان)، ورودی `MoneyInput`، تبدیل payload
- `src/modules/admin/components/MaterialCatalog.tsx` — قیمت خرید (تومان)، `MoneyInput`، تبدیل payload
- `src/modules/leads/components/LeadFormDialog.tsx` — مبلغ تخمینی (تومان)، `MoneyInput`
- `src/modules/finance/components/TxnDialog.tsx` — مبلغ تراکنش (تومان)، `MoneyInput`
- `src/modules/orders/components/OrderFormDialog.tsx` — قیمت قلم readOnly تومان، تخفیف/حمل/نصب تومان، تبدیل قبل از Zod/پیش‌نمایش
- `src/modules/orders/components/PaymentPlanBuilder.tsx` — پیش‌پرداخت ثابت (تومان)، پیام اختلاف بدون «ریال»
- `src/modules/orders/components/PaymentsPanel.tsx` — مبلغ پرداخت (تومان)، `MoneyInput`
- `src/modules/orders/components/ChequeEditor.tsx` — مبلغ چک (تومان)، `MoneyInput`
- `src/modules/purchasing/components/BuyFormDialog.tsx` — قیمت واحد (تومان)، نمایش خودکار تومان، payload ریال
- `src/modules/purchasing/components/BuyFinanceDialog.tsx` — مبلغ چک صادره (تومان)، `MoneyInput`

### نمایش‌ها
- `src/modules/orders/components/OrderDetail.tsx` — راهنمای گردکردن به تومان (حذف «ریال»)
- `src/modules/orders/services/printHtml.ts` — فاکتور چاپ از `formatToman`
- کامپوننت‌های زیر از قبل فقط از `formatToman` استفاده می‌کردند و **بدون تغییر کد** با قالب جدید (لاتین + کاما) رندر می‌شوند: `BomEditor`، `AccountList`، `CashflowReport`، `FinanceLedger`، `PayablesView`، `ReceivablesView`، `TxnsView`، `Dashboard`، `StockView`، `LeadCard`، `LeadQuickView`، `LeadStageView`، `OrdersList`، `StageActions`، `BuyDetail`، `BuysList`، `ReportsPage`، `OrderPipeline` (بدون پول).

### آزمون‌ها و مستندات
- به‌روزرسانی آزمون‌های مبلغ/برچسب: `print/orders/[id]/route.test.ts`، `CashflowReport.test.tsx`، `PayablesView.test.tsx`، `ReceivablesView.test.tsx`، `TxnsView.test.tsx`، `TxnDialog.test.tsx`، `LeadFormDialog.test.tsx`، `OrderDetail.test.tsx`، `OrdersList.test.tsx`، `BuyDetail.test.tsx`، `BuysList.test.tsx`، `OrderFormDialog.test.tsx`، `BuyFormDialog.test.tsx`
- آزمون‌های جدید نمایش سرتاسری: مبلغ قلم پیش‌فاکتور (`200,000 تومان`) و قیمت خودکار خرید (`9,000`) در همان فایل‌های فرم
- `docs/DECISION_LOG.md` — CD-58 «رفع‌شده با CD-66» و ثبت CD-66
- `scripts/verify-money.mjs` — ابزار بازبینی زنده (Chrome/CDP)

## ۶. بازبینی زنده (production build)

خروجی `.cache/verify/verify-money.json`؛ ورود با نقش مدیریت روی پایگاه بازبینی:

| صفحه/مورد | مشاهده |
|---|---|
| `/admin/products` | قیمت جدول `100,000` و بهای مواد `14,931`؛ ورودی ویرایش `100,000`؛ تایپ `1250000` → نمایش `1,250,000`؛ شمارش متن «ریال» = **۰** |
| `/orders/PF-UI05` | مبالغ `100,000`، `500,000`، `50,000`، `550,000`، `530,000`؛ «تومان» موجود؛ «ریال» = **۰** |
| `/orders/new` | قیمت قلم `100,000` با `readOnly`؛ «ریال» = **۰** |
| `/buys?new=1` | قیمت خودکار `12,000` با `readOnly`؛ «ریال» = **۰** |
| `/finance` | مبالغ `40,000`؛ «ریال» = **۰** |
| `/reports` | «ریال» = **۰** |
| کنسول/شبکه | **صفر خطا** |

## ۷. مواردی که قالب‌بندی اعمال نشد (و چرا)

1. **کمیت، تاریخ، درصد**: عمداً ارقام فارسی/قالب قبلی حفظ شد؛ خواستهٔ «یکدستی» برای مبالغ بود و CD-06 نمایش تاریخ/کمیت را جدا تعریف می‌کند.
2. **دقت زیر ۱۰ ریال**: نمایش تومان به نزدیک‌ترین تومان گرد می‌شود؛ مبلغ ریالی غیرقابل‌تقسیم بر ۱۰ در نمایش تا ۹ ریال اختلاف نشان می‌دهد (همه مبالغ کسب‌وکار مضرب ۱٬۰۰۰ ریال‌اند؛ در داده بازبینی موردی دیده نشد). ذخیره و محاسبات دست‌نخورده‌اند.
3. **صفحه چاپ**: مبالغ با کاما و تومان محاسبه می‌شوند اما صفحه چاپ مثل قبل واحد پول را در هر سلول تکرار نمی‌کند (سرستون/متن فاکتور).
4. **API و پایگاه داده**: طبق الزام، payloadها و DB عدد خام ریال‌اند؛ کاما فقط در نمایش. هر مصرف‌کنندهٔ مستقیم API که خودش عدد را نمایش دهد (خارج از این برنامه) باید از همان utility استفاده کند.
5. **گزارش‌ها در پایگاه بازبینی**: تب پیش‌فرض گزارش در این داده ردیف پولی نداشت؛ قالب با آزمون واحد و سایر صفحات تأیید شد.

## ۸. دروازه‌های کیفیت (خروجی دقیق)

| فرمان | exit | نتیجه |
|---|---|---|
| `npx tsc --noEmit` | **0** | بدون خطا |
| `npm run lint` | **0** | `> eslint .` بدون خطا/هشدار |
| `npx vitest run --no-file-parallelism` | **0** | `Test Files 112 passed (112)` / `Tests 1339 passed (1339)` |
| `npm run check:colors` | **0** | `check-hardcoded-colors: OK` |
| `node scripts/check-garble.mjs` | **0** | `check-garble: OK — 583 فایل` |
| `NODE_OPTIONS=--max-old-space-size=2560 npx next build` | **0** | `✓ Compiled successfully in 4.0s` … `63/63` صفحات |

## ۹. تأییدهای نهایی

- **هیچ برچسب «ریال» در UI باقی نمانده است** (گشت `src/**/*.tsx` فقط دو کامنت کد را نشان می‌دهد؛ بازبینی زنده در همه صفحات «ریال» = ۰).
- **همه مبالغ با کاما سه‌تایی رندر می‌شوند** (نمونه‌های زندهٔ بخش ۶ + آزمون‌های واحد و کامپوننتی).
- ورودی‌ها تومان می‌گیرند، زنده قالب می‌شوند و فقط عدد خام ریال به API می‌رود؛ هیچ تغییر منطق کسب‌وکار یا فرمول محاسبه انجام نشد.
- migration لازم نبود؛ پایگاه Neon دست‌نخورده است.
