# جرد كل ما اسمه «متأخر» — الأساس والمستخدم

آخر تحديث: 2026-12-20 (آخر تعديل 10:46) · بعد قرار محمد: «مش شرط خالص السداد يتربط بالفواتير».

## القاعدة
- **الأساس الأسبوعي** هو المرجع: `closing = opening + due − collected − coupons − offer`، مع ترحيل الافتتاح (يدوي لو موجود، وإلا إقفال الأسبوع السابق) والقص عند صفر.
- **أساس الفواتير** (`invoice_outstanding` / `due_date`) **مش مقياس مديونية**، لأنه بيقيس فواتير لسه مفتوحة في جدول الفواتير بغض النظر عن التحصيل المسجل على العميل.
- **الرقم المرجعي:** إجمالي `weekly_overdue.totals.remaining` لآخر أسبوع = **4,821,380.00** (20/12/2026). أي رقم «متأخرات» لازم يطابقه.

## الجرد

| الاسم | الأساس | مين بيستخدمه |
|---|---|---|
| `api.weekly_overdue` | أسبوعي (المرجع) | `cashflow_bundle` · `customer_360` · `week_entry` · `overdue_weeks` · شاشة وطباعة تقرير المتأخرات |
| `api.overdue_report` | أسبوعي (تنفيذ أقدم، نفس الموديل) | `api.dashboard.overdue_total` |
| `api.overdue_report_legacy` | أسبوعي (نسخة قديمة) | غير مستخدمة |
| `api.weekly_overdue_meas` / `api.weekly_overdue_prev` | أسبوعي (نسخ قياس) | غير مستخدمة |
| `api.weekly_overdue_weeks` | أسبوعي (داخلية) | `overdue_weeks` · `overdue_weeks_summary` |
| `api.overdue_weeks` · `api.overdue_weeks_summary` | **أسبوعي** (اتغيّر 20/12) | شاشة وطباعة «أسابيع التأخير» |
| `dashboard.overdue_total` | أسبوعي — 4,821,380 | `dashboard.html` · `position.html` · `bank-due-checks.html` |
| `weekly_overdue.rows[].overdue` | أسبوعي (الافتتاحي) | تقرير المتأخرات |
| `api.customer_grade` · `api.grade_preview` (مكوّن أسابيع التأخير، وزن 10) | **أسبوعي** (اتغيّر 20/12) | شاشة معايير التقييم |
| `week_entry.invoices_overdue` | **فواتير** — عرض فقط، مش داخل في أي حساب | شاشة إدخال أرقام الأسبوع |
| `customer_360.facts.overdue_invoices` | **فواتير** | `customer-360.html` · `customer-360-print.html` |
| `dashboard.aging` (الشُّرَح والعدد) | **فواتير** | `dashboard.html` · `position.html` |
| `supplier_dashboard.overdue` | موردين (توريدات) — قسم منفصل | `supplier-dashboard.html` |

## التسميات المعتمدة على الشاشة (أسماء الحقول في الـAPI لا تتغيّر)
- `week_entry.invoices_overdue` → **«رصيد فواتير غير مخصص»**
- `customer_360.facts.overdue_invoices` → **«فواتير غير مخصصة»**
- `dashboard.aging` → **«أعمار الفواتير المفتوحة»**

## ملاحظة على أسابيع التأخير
بعد التحويل للأساس الأسبوعي: **46 عميل · 819 أسبوع · 297 أسبوع متأخر (36.26%)**.
قبل التحويل (أساس الفواتير، النسخة المطبوعة 10:40): 35 عميل · 614 أسبوع · 444 متأخر (72.31%). **النسخة القديمة لاغية.**
