# CHANGELOG — ROVEX

## قواعد إلزامية

### 2026-12-22 — أي تغيير في `grade_score` أو `rep_grades` لازم يمسح `grades_snapshot`
`api.rep_grades_fast` و`api.customer_grades_fast` بيخزّنوا ناتجهم في `public.grades_snapshot`
لمدة **٥ دقايق**. لو الدالة اتغيّرت (swap أو DDL) والـsnapshot فضل، **الشاشة بتفضل تعرض
الأرقام القديمة لحد ٥ دقايق** — وده بيخلّي الإصلاح يبان كأنه مش شغال.

**الخطوة الإلزامية في آخر أي swap script:**

```sql
begin;
-- … rename swap …
delete from public.grades_snapshot where kind in ('rep_grades', 'customer_grades');
commit;
```

اتطبّقت أول مرة في ٢٢/١٢ مع `grade_score_v3` و`rep_grades_v2`.

## قواعد المراجعة

- **`SECURITY DEFINER` من غير حماية في الغلاف ≠ مكشوف.** لازم يُقرأ جسم الدالة الداخلية
  (`hr.payroll_*` مثلًا) قبل الحكم. و**اختبار الإيجابي** (الدالة القديمة لازم تعدّي
  للمستخدم المقيَّد) شرط قبل أي إصلاح أمني — لو القديمة اترفضت، مفيش عيب أصلًا.
  (اتطبّقت ٢٢/١٢ على `hr_payroll_post`: الغلاف بلا فحص، لكن `hr.payroll_post` جوّاه
  `require(...)` وبيرفض بدور مشاهد بـ42501 — فالإصلاح كان هيكون غلاف زايد على دالة محمية.)

## تغييرات

### 2026-12-22
- **البنوك:** بانل البنوك في `cash-flow` بقى يقرا رصيد `current_date` بدل بداية الفترة،
  والتاريخ مكتوب على الشاشة والطباعة. `cashflow_bundle` v2 اتبدّلت بالـrename،
  والأصل محفوظ كـ`cashflow_bundle_v1_backup`.
- **المتأخرات:** `due_invoice` (متأخرات فواتير حقيقية) و`credit` (رصيد لصالح العميل)
  اتضافوا جانب الأرقام اليدوية، ومفيش تصفير عند الصفر. `overdue_report` و`weekly_overdue`
  بقوا يطلّعوا نفس الرقم. النسخ القديمة محفوظة كـ`overdue_report_v1_backup` ·
  `overdue_report_v1_pre_scope` · `weekly_overdue_v1_backup`.
- **التقييم:** `grade_score` بقى v3، و`rep_grades` بقى بيرجّع `null` لمندوب ماعندوش
  ولا عميل بدرجة (كان بيدي **ممتاز 92** لمندوب بدون فواتير). محفوظين كـ
  `grade_score_v2_backup` · `rep_grades_backup_2212`.
- **الحفظ:** كل نداء كتابة بيعرض نتيجته (أخضر للنجاح، أحمر بنص السيرفر للفشل) في
  الستة bundles، وكل حذف/إلغاء بيسأل قبل التنفيذ.
