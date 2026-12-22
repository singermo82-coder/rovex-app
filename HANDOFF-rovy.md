# روفي — الرفعة الجاية (مجمّعة، مستنية الـzip الجاي)

الـsprite الحالي مرفوض من محمد. **متعملش رفعة قبل ما الـzip الجديد يوصل.**

## ١) الـsprite
استبدل `rovy/rovy-sprite.webp` بالنسخة الشفافة الجديدة + `rovy-companion.css` لو اتغيّر.

## ٢) `bottom` محسوب
الشخصية كانت مقطوعة تحت. المطلوب: فوق شريط التحديث/التنقل + 12px + `env(safe-area-inset-bottom)`.
في الـCSS الحالي: `.rovy-btn{bottom:84px}` و`@media(max-width:430px){.rovy-btn{bottom:92px}}` و`@media(min-width:700px){.rovy-btn{bottom:24px}}`.

## ٣) `getContext` يطابق `assistant.html`
من `assistant.html` سطور 218-228:
```js
const [sup, banks, cust] = await Promise.all([
  rpc("supplier_directory", {}), rpc("supplier_banks", {}), rpc("customers_list", { p_q: "" })
]);
CTX.suppliers = sup.map(s => ({ id: s.id, name: s.name, type: "supplier", outstanding: Number(s.outstanding || 0) }));
CTX.banks = banks.map(b => ({ id: b.id, name: b.name, currency: b.currency || "EGP" }));
CTX.customers = cust.map(x => ({ id: x.id, name: x.name, type: "customer" }));
```
والـpayload اللي بيتبعت لـ`assistant-parse` (سطر 295): `{ text, today, suppliers: [{id,name,code,open}], banks: [{id,name,currency}] }`.
يعني `getContext` في `rx-top.js` لازم يرجّع `{ today, suppliers, banks }` بنفس الشكل — والبنوك من `supplier_banks` مش `bank_accounts`.

## ٤) تصفير كاش القائمة
`b-core.js` المخدوم من Pages مفيهوش «المساعد الصوتي» (اتأكدت بـcurl). المشكلة كاش الـSW عند المستخدم.
- `sw.js` بيسمّي الكاش `rovex-shell-" + BUILD` — يعني رفع BUILD كافي نظريًا، لكن لازم نتأكد إن الـSW الجديد بيعمل activate ويكسح القديم.
- و`?v=` على `b-core.js` في كل HTML بيتم في سكريبت الرفع — يتأكد إنه اشتغل على الملفات اللي بتحمّل b-core (٨١ صفحة).

## ٥) بعد الرفعة
الفحص الرجعي الـ١٣ شاشة + قياس +٥٠ms على الأربعة + لقطة `dashboard` + لقطة `credit-facilities`.

## حالة الرفعات
- `b745630` (BUILD 111511): تركيب روفي مفعّل افتراضيًا على ٤ شاشات.
- `45ad692` (BUILD 111518): شيل بند المساعد الصوتي من `NAV_MODULES` في b-core.js.
- روفي ظهر لايف على dashboard (لقطة 11:17) لكن الـsprite مرفوض والمشاكل التلاتة فوق مفتوحة.
