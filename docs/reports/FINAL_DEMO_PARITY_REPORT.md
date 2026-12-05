# گزارش نهایی تطبیق دمو بارمان

**وضعیت پذیرش · برابری دقیق هنوز برقرار نشده است.** کارکردهای مؤثر شش مورد درخواست‌شده اضافه شدند. نتیجهٔ مشاهدهٔ مرورگر برای 0 از ۵۴ مقصد Match است. هر مقصد دیگر دلیل ثبت‌شده دارد.

مرجع دیداری و رفتاری `barman-platform-fixed-navigation.zip` با SHA-256 زیر است. فایل‌ها در cache پروژه استخراج شدند. هر دو مهاجرت فقط روی پایگاه دادهٔ PostgreSQL آزمون داخل پروژه اعمال شدند. Git commit و push انجام نشد.

`E18CAB768D5D14734E9FF90811478CEB8C75F3B03D272FF57C555BE4236D0635`

## ۱. نتیجهٔ هفت نقش

### ادمین (admin)

| مقصد | مرجع | مسیر پروژه | نتیجه |
| --- | --- | --- | --- |
| کاربران و دسترسی‌ها | `/admin.html?as=admin&view=users` | `/admin/users` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 11 مرجع، 12 پروژه، 14 مقدار یا ظاهر · فیلتر و ورودی 3 مقدار یا ظاهر · ستون جدول 5 مقدار یا ظاهر · تب 3 مقدار یا ظاهر · منو 1 مرجع، 12 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| کارکنان | `/staff.html?as=admin` | `/admin/staff` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 8 مرجع، 1 پروژه، 4 مقدار یا ظاهر · فیلتر و ورودی 1 مقدار یا ظاهر · ستون جدول 7 مقدار یا ظاهر · تب 2 مقدار یا ظاهر · منو 1 مرجع، 12 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| محصولات | `/products.html?as=admin` | `/admin/products` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 74 مرجع، 4 پروژه، 6 مقدار یا ظاهر · فیلتر و ورودی 3 مقدار یا ظاهر · ستون جدول 9 مقدار یا ظاهر · تب 2 مقدار یا ظاهر · منو 1 مرجع، 12 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| مواد اولیه | `/products.html?as=admin&view=materials` | `/admin/materials` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 14 مرجع، 1 پروژه، 4 مقدار یا ظاهر · فیلتر و ورودی 2 مقدار یا ظاهر · ستون جدول 8 مقدار یا ظاهر · منو 1 مرجع، 12 مقدار یا ظاهر · عنوان سند |
| فرمول تولید | `/admin.html?as=admin&view=formula` | `/admin/bom` | Not matched · عنوان 1 پروژه، 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 38 مرجع، 2 پروژه، 1 مقدار یا ظاهر · فیلتر و ورودی 1 پروژه، 1 مقدار یا ظاهر · ستون جدول 6 مرجع · منو 1 مرجع، 12 مقدار یا ظاهر · عنوان سند |
| مشتریان | `/customers.html?as=admin` | `/customers` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 37 مرجع، 9 پروژه، 9 مقدار یا ظاهر · فیلتر و ورودی 1 پروژه، 1 مقدار یا ظاهر · ستون جدول 6 مقدار یا ظاهر · تب 2 پروژه · منو 1 مرجع، 12 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| تأمین‌کننده‌ها و نمایندگی‌ها | `/admin.html?as=admin&view=suppliers` | `/admin/suppliers` | Not matched · عنوان 1 پروژه، 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 19 مرجع، 1 پروژه · فیلتر و ورودی 2 مرجع · ستون جدول 8 مرجع · منو 1 مرجع، 12 مقدار یا ظاهر · عنوان سند |
| تنظیمات کالا | `/products.html?as=admin&view=product-settings` | `/admin/product-settings` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 74 مرجع، 4 پروژه، 6 مقدار یا ظاهر · فیلتر و ورودی 3 مقدار یا ظاهر · ستون جدول 9 مقدار یا ظاهر · تب 2 مقدار یا ظاهر · منو 1 مرجع، 12 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| تنظیمات فروش | `/admin.html?as=admin&view=sales-settings` | `/admin/sales-settings` | Not matched · عنوان 2 مقدار یا ظاهر · دکمه و پیوند عملیاتی 1 مقدار یا ظاهر · فیلتر و ورودی 4 مقدار یا ظاهر · منو 1 مرجع، 12 مقدار یا ظاهر · عنوان سند |
| تنظیمات سرنخ و پیگیری | `/admin.html?as=admin&view=lead-settings` | `/admin/leadcols` | Not matched · عنوان 5 مقدار یا ظاهر · دکمه و پیوند عملیاتی 4 مرجع، 4 پروژه، 21 مقدار یا ظاهر · فیلتر و ورودی 40 مقدار یا ظاهر · منو 1 مرجع، 12 مقدار یا ظاهر · عنوان سند |
| سمت‌های مخاطبان | `/admin.html?as=admin&view=contact-roles` | `/admin/contact-roles` | Not matched · عنوان 2 مقدار یا ظاهر · دکمه و پیوند عملیاتی 11 مرجع، 1 پروژه، 1 مقدار یا ظاهر · فیلتر و ورودی 10 مرجع · منو 1 مرجع، 12 مقدار یا ظاهر · عنوان سند |
| شماره‌گذاری و کدها | `/admin.html?as=admin&view=invoice-numbering` | `/admin/numbering` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 1 مقدار یا ظاهر · فیلتر و ورودی 7 مرجع، 7 پروژه، 14 مقدار یا ظاهر · منو 1 مرجع، 12 مقدار یا ظاهر · عنوان سند |

### مدیریت (management)

| مقصد | مرجع | مسیر پروژه | نتیجه |
| --- | --- | --- | --- |
| میز کار | `/management.html` | `/` | Not matched · عنوان 1 مرجع، 5 پروژه، 2 مقدار یا ظاهر · دکمه و پیوند عملیاتی 13 مرجع، 3 پروژه، 5 مقدار یا ظاهر · فیلتر و ورودی 1 مرجع، 2 مقدار یا ظاهر · ستون جدول 6 مرجع، 9 مقدار یا ظاهر · تب 2 مقدار یا ظاهر · منو 1 مرجع، 1 پروژه، 12 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| فاکتورها | `/invoices.html?as=management` | `/invoices` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 1 مرجع، 4 پروژه، 6 مقدار یا ظاهر · فیلتر و ورودی 2 مقدار یا ظاهر · ستون جدول 9 مقدار یا ظاهر · تب 3 مقدار یا ظاهر · منو 1 مرجع، 1 پروژه، 12 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| خریدها | `/purchases.html` | `/buys` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 99 مرجع، 9 پروژه · فیلتر و ورودی 3 مقدار یا ظاهر · ستون جدول 7 مرجع، 8 پروژه · تب 2 مرجع · منو 1 مرجع، 1 پروژه، 12 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| تنظیمات کالا | `/products.html?as=management&view=product-settings` | `/admin/product-settings` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 75 مرجع، 4 پروژه، 6 مقدار یا ظاهر · فیلتر و ورودی 3 مقدار یا ظاهر · ستون جدول 9 مقدار یا ظاهر · تب 1 مرجع، 2 مقدار یا ظاهر · منو 1 مرجع، 1 پروژه، 12 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| مغایرت‌های دپو | `/depot-discrepancies.html?as=management` | `/stock/intake/depot/review` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 10 مرجع، 1 مقدار یا ظاهر · فیلتر و ورودی 1 مرجع، 1 پروژه، 2 مقدار یا ظاهر · ستون جدول 6 مقدار یا ظاهر · منو 1 مرجع، 1 پروژه، 12 مقدار یا ظاهر · عنوان سند |
| تأیید خروج دستی دپو | `/depot-exit-approvals.html?as=management` | `/stock/exits/depot/review` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 20 مرجع، 1 پروژه، 2 مقدار یا ظاهر · فیلتر و ورودی 1 پروژه · ستون جدول 6 مقدار یا ظاهر · تب 2 مقدار یا ظاهر · منو 1 مرجع، 1 پروژه، 12 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| تأیید خروج مواد اولیه | `/raw-exit-approvals.html?as=management` | `/stock/exits/raw/review` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 20 مرجع، 4 مقدار یا ظاهر · فیلتر و ورودی 1 مقدار یا ظاهر · ستون جدول 9 مقدار یا ظاهر · تب 3 مقدار یا ظاهر · منو 1 مرجع، 1 پروژه، 12 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| گزارش مالی و سوددهی | `/accounting.html?view=followup` | `/reports#fin` | Not matched · عنوان 2 مقدار یا ظاهر · دکمه و پیوند عملیاتی 6 مرجع، 5 مقدار یا ظاهر · فیلتر و ورودی 2 مقدار یا ظاهر · ستون جدول 9 مقدار یا ظاهر · تب 4 مقدار یا ظاهر · منو 1 مرجع، 1 پروژه، 12 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| حساب‌های دریافتنی | `/accounting.html?view=receivable` | `/finance#rec` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 50 مرجع، 11 پروژه · فیلتر و ورودی 1 مرجع · ستون جدول 6 مرجع، 5 پروژه، 1 مقدار یا ظاهر · تب 2 مرجع، 10 پروژه · منو 1 مرجع، 1 پروژه، 12 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| حساب‌های پرداختنی | `/accounting.html?view=payable` | `/finance#pay` | Not matched · عنوان 1 پروژه، 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 23 مرجع، 6 پروژه · فیلتر و ورودی 1 مرجع · ستون جدول 7 مرجع · تب 2 مرجع، 10 پروژه · منو 1 مرجع، 1 پروژه، 12 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| چک‌های دریافتنی | `/accounting.html?view=checks-in` | `/finance#rec-c` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 32 مرجع، 10 پروژه، 1 مقدار یا ظاهر · فیلتر و ورودی 1 مرجع · ستون جدول 6 مرجع، 6 پروژه، 2 مقدار یا ظاهر · تب 2 مرجع، 10 پروژه · منو 1 مرجع، 1 پروژه، 12 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| چک‌های پرداختنی | `/accounting.html?view=checks-out` | `/finance#pay-c` | Not matched · عنوان 1 پروژه، 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 22 مرجع، 6 پروژه · فیلتر و ورودی 1 مرجع · ستون جدول 8 مرجع · تب 2 مرجع، 10 پروژه · منو 1 مرجع، 1 پروژه، 12 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |

### مالی (finance)

| مقصد | مرجع | مسیر پروژه | نتیجه |
| --- | --- | --- | --- |
| میز کار | `/finance.html` | `/` | Not matched · عنوان 4 پروژه، 3 مقدار یا ظاهر · دکمه و پیوند عملیاتی 16 مرجع، 8 مقدار یا ظاهر · فیلتر و ورودی 3 مقدار یا ظاهر · ستون جدول 5 مرجع، 9 مقدار یا ظاهر · تب 2 مرجع، 2 مقدار یا ظاهر · منو 1 مرجع، 1 پروژه، 9 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| محصولات و مواد اولیه | `/products.html?as=finance` | `/admin/catalog` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 39 مرجع، 3 پروژه، 3 مقدار یا ظاهر · فیلتر و ورودی 3 مقدار یا ظاهر · ستون جدول 7 مقدار یا ظاهر · تب 1 مرجع، 2 مقدار یا ظاهر · منو 1 مرجع، 1 پروژه، 9 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| مشتریان | `/customers.html?as=finance` | `/customers` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 25 مرجع، 13 پروژه، 5 مقدار یا ظاهر · فیلتر و ورودی 1 پروژه، 1 مقدار یا ظاهر · ستون جدول 1 پروژه، 5 مقدار یا ظاهر · تب 2 پروژه · منو 1 مرجع، 1 پروژه، 9 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| کارکنان | `/staff.html?as=finance` | `/admin/staff` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 8 مرجع، 1 پروژه، 4 مقدار یا ظاهر · فیلتر و ورودی 1 مقدار یا ظاهر · ستون جدول 7 مقدار یا ظاهر · تب 2 مقدار یا ظاهر · منو 1 مرجع، 1 پروژه، 9 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| حساب‌های دریافتنی | `/accounting.html?view=receivable&as=finance` | `/finance#rec` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 50 مرجع، 11 پروژه · فیلتر و ورودی 1 مرجع · ستون جدول 6 مرجع، 5 پروژه، 1 مقدار یا ظاهر · تب 2 مرجع، 10 پروژه · منو 1 مرجع، 1 پروژه، 9 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| حساب‌های پرداختنی | `/accounting.html?view=payable&as=finance` | `/finance#pay` | Not matched · عنوان 1 پروژه، 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 23 مرجع، 6 پروژه · فیلتر و ورودی 1 مرجع · ستون جدول 7 مرجع · تب 2 مرجع، 10 پروژه · منو 1 مرجع، 1 پروژه، 9 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| چک‌های دریافتنی | `/accounting.html?view=checks-in&as=finance` | `/finance#rec-c` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 32 مرجع، 10 پروژه، 1 مقدار یا ظاهر · فیلتر و ورودی 1 مرجع · ستون جدول 6 مرجع، 6 پروژه، 2 مقدار یا ظاهر · تب 2 مرجع، 10 پروژه · منو 1 مرجع، 1 پروژه، 9 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| چک‌های پرداختنی | `/accounting.html?view=checks-out&as=finance` | `/finance#pay-c` | Not matched · عنوان 1 پروژه، 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 22 مرجع، 6 پروژه · فیلتر و ورودی 1 مرجع · ستون جدول 8 مرجع · تب 2 مرجع، 10 پروژه · منو 1 مرجع، 1 پروژه، 9 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| هزینه‌ها | `/expenses.html` | `/finance/expenses` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 7 مرجع، 1 پروژه، 6 مقدار یا ظاهر · فیلتر و ورودی 2 مرجع، 2 پروژه، 1 مقدار یا ظاهر · ستون جدول 7 مقدار یا ظاهر · تب 3 مرجع، 2 مقدار یا ظاهر · منو 1 مرجع، 1 پروژه، 9 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |

### مدیر فروش (salesManager)

| مقصد | مرجع | مسیر پروژه | نتیجه |
| --- | --- | --- | --- |
| میز کار | `/sales-manager.html` | `/` | Not matched · عنوان 1 مرجع، 4 پروژه، 2 مقدار یا ظاهر · دکمه و پیوند عملیاتی 12 مرجع، 1 پروژه، 5 مقدار یا ظاهر · فیلتر و ورودی 2 مرجع، 2 مقدار یا ظاهر · ستون جدول 6 مرجع، 9 مقدار یا ظاهر · تب 2 مقدار یا ظاهر · منو 1 مرجع، 6 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| پیش‌فاکتورها | `/invoices.html?as=salesManager` | `/invoices` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 1 مرجع، 4 پروژه، 5 مقدار یا ظاهر · فیلتر و ورودی 2 مقدار یا ظاهر · ستون جدول 8 مقدار یا ظاهر · تب 2 مقدار یا ظاهر · منو 1 مرجع، 6 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| سرنخ‌ها و پیگیری‌ها | `/leads.html?as=salesManager` | `/leads` | Not matched · عنوان 3 مرجع، 1 پروژه، 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 63 مرجع، 11 پروژه، 1 مقدار یا ظاهر · فیلتر و ورودی 1 مرجع، 6 پروژه · تب 8 مرجع، 7 پروژه · منو 1 مرجع، 6 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| گزارش‌گیری سرنخ‌ها | `/lead-report.html` | `/reports#leads` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 1 مقدار یا ظاهر · فیلتر و ورودی 2 مقدار یا ظاهر · ستون جدول 7 مقدار یا ظاهر · منو 1 مرجع، 6 مقدار یا ظاهر · عنوان سند |
| محصولات | `/products.html?as=salesManager` | `/admin/products` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 38 مرجع، 3 پروژه، 3 مقدار یا ظاهر · فیلتر و ورودی 3 مقدار یا ظاهر · ستون جدول 7 مقدار یا ظاهر · تب 2 مقدار یا ظاهر · منو 1 مرجع، 6 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| مشتریان | `/customers.html?as=salesManager` | `/customers` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 24 مرجع، 13 پروژه، 5 مقدار یا ظاهر · فیلتر و ورودی 1 پروژه، 1 مقدار یا ظاهر · ستون جدول 1 پروژه، 5 مقدار یا ظاهر · تب 2 پروژه · منو 1 مرجع، 6 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |

### کارشناس فروش (sales)

| مقصد | مرجع | مسیر پروژه | نتیجه |
| --- | --- | --- | --- |
| میز کار | `/sales.html` | `/` | Not matched · عنوان 4 پروژه، 3 مقدار یا ظاهر · دکمه و پیوند عملیاتی 25 مرجع، 1 پروژه، 2 مقدار یا ظاهر · فیلتر و ورودی 1 مقدار یا ظاهر · ستون جدول 5 مقدار یا ظاهر · منو 1 مرجع، 5 مقدار یا ظاهر · عنوان سند |
| سرنخ‌ها و پیگیری‌ها | `/leads.html` | `/leads` | Not matched · عنوان 3 مرجع، 1 پروژه، 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 51 مرجع، 11 پروژه، 1 مقدار یا ظاهر · فیلتر و ورودی 1 مرجع، 5 پروژه · تب 8 مرجع، 7 پروژه · منو 1 مرجع، 5 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| پیش‌فاکتورها | `/invoices.html` | `/invoices` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 1 مرجع، 4 پروژه، 5 مقدار یا ظاهر · فیلتر و ورودی 2 مقدار یا ظاهر · ستون جدول 2 مرجع، 5 مقدار یا ظاهر · تب 2 مقدار یا ظاهر · منو 1 مرجع، 5 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| محصولات | `/products.html` | `/admin/products` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 38 مرجع، 3 پروژه، 3 مقدار یا ظاهر · فیلتر و ورودی 3 مقدار یا ظاهر · ستون جدول 7 مقدار یا ظاهر · تب 2 مقدار یا ظاهر · منو 1 مرجع، 5 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| مشتریان | `/customers.html` | `/customers` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 20 مرجع، 13 پروژه، 5 مقدار یا ظاهر · فیلتر و ورودی 1 پروژه، 1 مقدار یا ظاهر · ستون جدول 1 پروژه، 5 مقدار یا ظاهر · تب 2 پروژه · منو 1 مرجع، 5 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |

### تولید (production)

| مقصد | مرجع | مسیر پروژه | نتیجه |
| --- | --- | --- | --- |
| میز کار | `/production.html` | `/production/desk` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 17 مرجع، 1 پروژه، 1 مقدار یا ظاهر · فیلتر و ورودی 1 مقدار یا ظاهر · ستون جدول 2 مرجع، 3 پروژه، 3 مقدار یا ظاهر · منو 1 مرجع، 6 مقدار یا ظاهر · عنوان سند |
| سفارش‌ها | `/production-orders.html` | `/production/orders` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 14 مرجع، 4 پروژه، 1 مقدار یا ظاهر · فیلتر و ورودی 1 مقدار یا ظاهر · ستون جدول 4 مرجع، 3 پروژه، 3 مقدار یا ظاهر · تب 4 مرجع، 4 پروژه · منو 1 مرجع، 6 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| ورود مواد اولیه | `/raw-receiving.html` | `/stock/intake/raw` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 26 مرجع، 4 مقدار یا ظاهر · فیلتر و ورودی 1 مقدار یا ظاهر · ستون جدول 6 مقدار یا ظاهر · تب 3 مقدار یا ظاهر · منو 1 مرجع، 6 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| محصولات و مواد اولیه | `/production-products.html` | `/admin/catalog` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 38 مرجع، 4 پروژه، 4 مقدار یا ظاهر · فیلتر و ورودی 3 مقدار یا ظاهر · ستون جدول 7 مقدار یا ظاهر · تب 1 مرجع، 2 مقدار یا ظاهر · منو 1 مرجع، 6 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| خروج مواد اولیه | `/raw-exits.html` | `/stock/exits/raw` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 21 مرجع، 1 پروژه، 4 مقدار یا ظاهر · فیلتر و ورودی 1 مرجع، 1 پروژه · ستون جدول 1 مرجع، 8 مقدار یا ظاهر · تب 3 مقدار یا ظاهر · منو 1 مرجع، 6 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| فرمولاسیون محصولات | `/product-formulation.html` | `/production/formulation` | Not matched · عنوان 1 پروژه، 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 38 مرجع، 2 پروژه، 1 مقدار یا ظاهر · فیلتر و ورودی 1 پروژه، 1 مقدار یا ظاهر · ستون جدول 6 مرجع · منو 1 مرجع، 6 مقدار یا ظاهر · عنوان سند |

### انبار دپو (depot)

| مقصد | مرجع | مسیر پروژه | نتیجه |
| --- | --- | --- | --- |
| میز کار | `/depot.html#in` | `/stock/intake/depot` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 12 مرجع، 3 پروژه، 1 مقدار یا ظاهر · فیلتر و ورودی 1 مرجع، 1 پروژه، 1 مقدار یا ظاهر · ستون جدول 6 مقدار یا ظاهر · تب 2 مقدار یا ظاهر · منو 1 مرجع، 4 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| آماده‌سازی و تحویل | `/depot.html#prep` | `/orders?bucket=fulfillment` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 10 مرجع، 3 پروژه، 3 مقدار یا ظاهر · فیلتر و ورودی 2 مقدار یا ظاهر · ستون جدول 6 مقدار یا ظاهر · تب 3 مرجع، 3 پروژه · منو 1 مرجع، 4 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| موجودی انبار | `/depot.html#stock-prod` | `/stock#depot` | Not matched · عنوان 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 13 مرجع · فیلتر و ورودی 2 مرجع، 2 پروژه · ستون جدول 6 مرجع، 5 پروژه، 1 مقدار یا ظاهر · تب 2 مرجع، 5 پروژه · منو 1 مرجع، 4 مقدار یا ظاهر · عنوان سند · نمای تب‌ها |
| تنظیمات دپو | `/depot.html#settings` | `/stock/locations` | Not matched · عنوان 1 مرجع، 1 مقدار یا ظاهر · دکمه و پیوند عملیاتی 20 مرجع، 1 مقدار یا ظاهر · ستون جدول 4 مقدار یا ظاهر · منو 1 مرجع، 4 مقدار یا ظاهر · عنوان سند |

شرح و مقادیر هر اختلاف در دو عرض در حسابرسی و دادهٔ مرورگر آمده است. [حسابرسی مسیرها](FIXED_NAVIGATION_AUDIT.md) · [اختلاف‌های ثبت‌شدهٔ مرورگر](../../.cache/demo-ref/browser-differences.json)

## ۲. شش مورد پیاده‌سازی

1. **نقش سفارشی و سابقه کاربر** · سه تب کاربر، نقش و سابقه، ایجاد و ویرایش نقش با مجوزهای نقش پایه، وضعیت انتظار فعال‌سازی، تاریخچهٔ قبل و بعد، کنترل دسترسی در نشست و جلوگیری از حذف نقش تخصیص‌یافته. [src/modules/admin/components/AccessPanel.tsx:33](../../src/modules/admin/components/AccessPanel.tsx#L33) · [src/app/api/admin/access/route.ts:10](../../src/app/api/admin/access/route.ts#L10) · [src/modules/admin/schemas/access.schema.ts:5](../../src/modules/admin/schemas/access.schema.ts#L5) · [src/modules/admin/services/user.service.ts:91](../../src/modules/admin/services/user.service.ts#L91) · [src/core/auth/role-access.ts:7](../../src/core/auth/role-access.ts#L7) · [prisma/schema.prisma:99](../../prisma/schema.prisma#L99)
2. **تنظیمات سرنخ و پیگیری** · ویرایش نتیجه‌ها و مقصدها، نام ستون‌ها، زمان‌بندی فوری یا با تأخیر، تقویم شمسی، عنوان و ساعت پیگیری و انتقال کارت با ثبت تاریخچه. ردیف‌های قبلی List همچنان خوانده می‌شوند. [src/modules/admin/components/LeadColsPanel.tsx:15](../../src/modules/admin/components/LeadColsPanel.tsx#L15) · [src/modules/admin/schemas/lead-settings.schema.ts:16](../../src/modules/admin/schemas/lead-settings.schema.ts#L16) · [src/modules/admin/services/leadcols.service.ts:77](../../src/modules/admin/services/leadcols.service.ts#L77) · [src/modules/leads/services/followup.service.ts:93](../../src/modules/leads/services/followup.service.ts#L93) · [src/modules/leads/components/FollowupCalendar.tsx:8](../../src/modules/leads/components/FollowupCalendar.tsx#L8)
3. **گزارش‌های مدیریت و مدیر فروش** · سوددهی با بازهٔ شمسی، ریز محاسبه، هشدار هزینهٔ ناقص و نمودار تجمعی. گزارش پیگیری مالی با فیلتر و سابقهٔ ذخیره‌شده. گزارش مدیر فروش با شمارش پنج مرحله به تفکیک کارشناس و خط محصول. [src/modules/reports/components/PanelReports.tsx:24](../../src/modules/reports/components/PanelReports.tsx#L24) · [src/modules/reports/services/panel-report.service.ts:27](../../src/modules/reports/services/panel-report.service.ts#L27) · [src/app/api/reports/panels/route.ts:10](../../src/app/api/reports/panels/route.ts#L10) · [src/modules/reports/schemas/panel-report.schema.ts:4](../../src/modules/reports/schemas/panel-report.schema.ts#L4) · [src/app/api/finance/followups/route.ts:27](../../src/app/api/finance/followups/route.ts#L27) · [prisma/schema.prisma:688](../../prisma/schema.prisma#L688)
4. **آماده‌سازی و آرشیو تحویل** · تب‌های آماده‌سازی، آماده تحویل و آرشیو، مغایرت قلم‌به‌قلم، بازگشت با دلیل، فیلتر مرجع و تاریخ، ثبت تحویل تاریخ‌دار، گردش خروج و نمایش رسید سفارش یا خروج دستی. [src/modules/orders/components/DepotQueue.tsx:34](../../src/modules/orders/components/DepotQueue.tsx#L34) · [src/modules/orders/services/order.service.ts:1485](../../src/modules/orders/services/order.service.ts#L1485) · [src/modules/orders/schemas/order.schema.ts:393](../../src/modules/orders/schemas/order.schema.ts#L393) · [src/app/api/orders/depot/route.ts:8](../../src/app/api/orders/depot/route.ts#L8)
5. **عکس بازرسی ورود مواد اولیه** · عکس اختیاری مغایرت با سقف ۵۰۰ کیلوبایت برای PNG، JPEG و WebP. سرور نوع و امضای باینری را بررسی می‌کند. تصویر به پروندهٔ مغایرت متصل و تحت دسترسی انبار مواد یا مدیریت نمایش داده می‌شود. [src/modules/inventory/components/IntakePanel.tsx:210](../../src/modules/inventory/components/IntakePanel.tsx#L210) · [src/modules/inventory/schemas/intake.schema.ts:5](../../src/modules/inventory/schemas/intake.schema.ts#L5) · [src/modules/inventory/services/intake.service.ts:109](../../src/modules/inventory/services/intake.service.ts#L109) · [src/app/api/stock/intake/route.ts:17](../../src/app/api/stock/intake/route.ts#L17) · [prisma/schema.prisma:1441](../../prisma/schema.prisma#L1441)
6. **ستون سود فاکتور** · مدیریت سود خالص، برآورد پیش‌فاکتور و هشدار بهای ناقص را می‌بیند. محاسبه بر پایهٔ فروش خالص قبل از VAT، هزینهٔ ثبت‌شدهٔ قلم و هزینهٔ مستقیم است. هنگام صدور مقدار ثبت می‌شود. [src/modules/orders/components/InvoicesPanel.tsx:46](../../src/modules/orders/components/InvoicesPanel.tsx#L46) · [src/modules/orders/lib/invoiceProfit.ts:19](../../src/modules/orders/lib/invoiceProfit.ts#L19) · [src/modules/orders/components/OrderFormDialog.tsx:624](../../src/modules/orders/components/OrderFormDialog.tsx#L624) · [src/modules/orders/schemas/order.schema.ts:72](../../src/modules/orders/schemas/order.schema.ts#L72) · [prisma/schema.prisma:589](../../prisma/schema.prisma#L589)

هر دو فایل SQL به ترتیب روی schema قبلی در پایگاه `barman_demo_parity` اجرا شدند. خروجی مقایسه با `prisma/schema.prisma` پس از مهاجرت دوم `No difference detected.` بود. زنجیرهٔ تاریخی مهاجرت پروژه `migration_lock.toml` با provider قدیمی SQLite دارد. اجرای release روی PostgreSQL به baseline و مسیر استقرار موجود مالک وابسته است. [مهاجرت تطبیق دمو](../../prisma/migrations/20261203120000_demo_parity/migration.sql) · [مهاجرت پیگیری مالی](../../prisma/migrations/20261203130000_finance_followups/migration.sql)

## ۳. ساخت با Turbopack

خطای CSS در ساخت پایهٔ این checkout بازتولید نشد. ورودی فعلی Tailwind محدودهٔ پردازش فایل‌های منبع را با `source(none)` و `@source` مشخص می‌کند. تغییرات CSS این دور برای رنگ سود و چیدمان تقویم از توکن‌های موجود استفاده می‌کنند. ساخت نهایی با فرمان پیش‌فرض و محدودیت حافظهٔ خواسته‌شده موفق شد. [ورودی Tailwind](../../src/styles/globalCss/index.css) · [CSS پنل](../../src/styles/globalCss/panel.css)

## ۴. شواهد Chrome

- Chrome Headless از طریق CDP و فرم ورود واقعی هفت نقش، 54 مقصد از ۵۴ مقصد را در هر دو سمت باز کرد. عرض‌ها ۱۴۴۰ و ۵۰۰ پیکسل بودند و 216 تصویر ثبت شد. [تصاویر Chrome](../../.cache/demo-ref/captures/)
- برای هر نما، عنوان سند، تیترها، دکمه‌ها، برچسب و گزینهٔ ورودی‌ها، سرستون‌ها، تب‌ها و منو ثبت شد. 60 نمای تب یا کنترل در دمو و 120 در پروژه پیمایش شد. 0 تلاش پیمایش خطای ثبت‌شده داشت. [دادهٔ خام مرورگر](../../.cache/demo-ref/browser-comparison.json)
- مقایسهٔ مرتب‌شده شامل رنگ متن، زمینه، حاشیه، ابعاد و شمار آیکون در کنترل‌های قابل تطبیق است. برچسب یا گزینهٔ وابسته به رکورد هم در خروجی آمده است. [اختلاف‌های ثبت‌شدهٔ مرورگر](../../.cache/demo-ref/browser-differences.json)
- 8 از 8 آزمون تعاملی Chrome موفق شد. ایجاد نقش و مشاهدهٔ تاریخچه، ویرایشگر قواعد، فیلتر گزارش مدیر فروش، نمودار سود، رسید دپو، بارگذاری و بازشدن عکس، ستون سود و ثبت نتیجهٔ پیگیری مالی بررسی شدند. [نتیجهٔ آزمون‌های تعاملی Chrome](../../.cache/demo-ref/browser-workflows.json)
- هفت نمای گزارش مدیر و مدیر فروش در مسیر /reports جداگانه باز شد. تیتر، فیلتر، کنترل و سرستون آن‌ها ثبت شد. [نماهای گزارش](../../.cache/demo-ref/project-report-tabs.json)
- تصاویر کنارهم برای هر هفت نقش در پوشهٔ شواهد با نام‌های pair ذخیره شد. [تصاویر Chrome](../../.cache/demo-ref/captures/)
- آزمون‌های API در PostgreSQL کنار مرورگر، ذخیره و اعمال قاعدهٔ سرنخ، محدودیت نقش سفارشی، محدودیت سود فاکتور، گردش کامل دپو و ثبت تصویر معتبر را نیز پوشش دادند. [خروجی آزمون API](../../.cache/demo-ref/workflows.log)

## ۵. اختلاف‌های باز و اقدام مالک

| مورد | علت یا وضعیت مشاهده‌شده | اقدام لازم |
| --- | --- | --- |
| ظاهر و ناوبری | حسابداری، خرید، فرمول تولید، گزارش‌های میز کار و نمای موجودی هنوز چیدمان‌ها، گزینه‌ها یا دیالوگ‌هایی متفاوت دارند. ناوبری حسابداری پروژه تب‌های دفتر کل را دارد و دمو مسیرهای مجزا و دسته‌های ثبت صیاد دارد. جدول حسابرسی اختلاف هر مقصد را نشان می‌دهد. | مقایسه را با دادهٔ یکسان تکرار کنید و اجزای باقی‌ماندهٔ هر مقصد را با ترتیب، موقعیت، رنگ و گردش‌کار ثبت‌شده در فایل حسابرسی تطبیق دهید. |
| نقش‌ها و محدوده | نقش سفارشی بر نقش پایهٔ پروژه تکیه دارد. شکل تفکیک مجوز عملیاتی، امکانات پنل، استثنای هر کاربر و محدودهٔ انبار در دمو گسترده‌تر است. سابقهٔ پروژه از تغییرهای جدید شروع می‌شود. | مالک نگاشت امکانات نمونهٔ دمو به دسترسی‌های API و منبع تعیین محدودهٔ واقعی انبار و پرونده را مشخص کند. برای نمایش تغییرهای قبلی، دادهٔ تاریخچهٔ قبلی لازم است. |
| گزارش مالی و سررسید | تاریخچه برای دریافتنی تاریخ‌دار پروژه فعال است. برنامهٔ هر قسط، اطلاعات صیاد و واریز اعلام‌شده در دمو داده و وضعیت‌های مجزایی دارد. گزارش ثابت مدیر فروش از گزارش‌های تجمیعی بازسازی قبلی مسیر متفاوتی دارد. app/reports.html در ZIP به مدیریت تغییرمسیر می‌دهد. | منبع اقساط تاریخی و نگاشت وضعیت ثبت صیاد را تعیین کنید. برای نمودارهای تجمیعی اضافی، مسیر مرجع سفارشی‌سازی و دادهٔ مورد انتظار هر تب را تأیید کنید. |
| آماده‌سازی دپو | آرشیو از تحویل سفارش و خروج دستی پروژه تغذیه می‌شود. تطبیق مستقل مشخصه‌های مدل و درجهٔ موجودی و قالب شناسهٔ رسیدهای آرشیو دمو در این مدل محدود است. | کلید گزینهٔ کالا برای مدل و درجه و الگوی شمارهٔ رسید تحویل را تعیین کنید تا با حرکت‌ها و رزروهای موجود نگاشت شود. |
| سود تاریخی و قیمت‌ها | مبالغ بهای ثبت‌نشده به‌صورت ناقص دیده می‌شوند. محدودیت‌های پولی موجود پروژه، از جمله مشاهدهٔ مبلغ کارشناسان فروش، بر خروجی‌ها اعمال می‌شود. دادهٔ دمو و رکوردهای نمونهٔ پایگاه داده از یک مجموعهٔ همسان تهیه نشده‌اند. | بهای واقعی فاکتورهای قدیمی و دامنهٔ مجوز مشاهدهٔ قیمت را برای هر نقش تعیین کنید. برای سنجش برابر اعداد و گزینه‌های وابسته به داده، نمونهٔ واحد به هر دو محیط بدهید. |
| پوشش آزمون مرورگر | مقصدها، نماهای قابل کشف و گردش‌کارهای جداگانه بررسی شدند. پوشش دیداری بر تصاویر، برچسب‌ها و رنگ‌های انتخابی استوار است. آزمون تعامل بر نمونه‌های گزارش‌شده انجام شد. | برای پذیرش برابری کامل، دیالوگ‌ها و گذارهای باقی‌مانده را با دادهٔ همسان روی هر دو سمت اجرا کنید. |

## ۶. خروجی دقیق گیت‌ها

در PowerShell فایل‌های `.cmd` برای اجرای npm و npx استفاده شد. تست مهاجرت با `MIGRATION_DATA_DIR` به نسخهٔ فقط دادهٔ آرشیو فاز ۸ در `.cache/demo-ref/legacy-data` اشاره کرد و گزارش آزمون نیز در cache نوشته شد. گیت‌ها روی همین checkout اجرا شدند.

### `npx tsc --noEmit`

کد خروج `0`.

خروجی استاندارد و خطا خالی بود.

### `npm run lint`

کد خروج `0`.

```text

> barman-crm@0.1.0 lint
> eslint .

```

### `npx vitest run --no-file-parallelism`

کد خروج `0`.

```text

 RUN  v5.1.0 D:/New folder/CRM-Barman


 Test Files  112 passed (112)
      Tests  1350 passed (1350)
   Start at  13:15:26
   Duration  152.59s (environment 58%, tests 22%, setup 11%, import 7%, transform 1%, worker 1%)

Environment  jsdom was created 112 times · 78.71s total, 58% of tracked time
             create it once per worker with pool: 'vmThreads' (keeps per-file isolation) or isolate: false (shares it across files)
             learn more: https://vitest.dev/guide/improving-performance#test-environments

```

### `npm run check:colors`

کد خروج `0`.

```text

> barman-crm@0.1.0 check:colors
> node scripts/check-hardcoded-colors.mjs

check-hardcoded-colors: OK — هیچ رنگ hardcodedی خارج از tokens/themes یافت نشد.
```

### `node scripts/check-garble.mjs`

کد خروج `0`.

```text
check-garble: OK — 678 فایل بررسی شد، نویسه نامعتبر یافت نشد.
```

### `NODE_OPTIONS=--max-old-space-size=2560 npx next build`

کد خروج `0`.

```text
▲ Next.js 16.4.5 (Turbopack)
- Environments: .env
✓ Running next.config.ts took 81ms

  Creating an optimized production build ...
✓ Compiled successfully in 9.7s
  Running TypeScript ...
  Finished TypeScript in 19.3s ...
  Collecting page data using 5 workers ...
  Generating static pages using 5 workers (0/96) ...
  Generating static pages using 5 workers (24/96) 
  Generating static pages using 5 workers (48/96) 
  Generating static pages using 5 workers (72/96) 
✓ Generating static pages using 5 workers (96/96) in 1630ms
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
