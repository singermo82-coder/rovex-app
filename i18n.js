/* ROVEX — اللغة: عربي (أصل) وإنجليزي.
   القاعدة: أي نص غير موجود في القاموس يظهر كما هو بالعربية. لا يظهر مفتاح أبدًا.
   لا يُترجم نص داخل [data-no-i18n] (بيانات العملاء وأسماء الحسابات). */
(function () {
  "use strict";
  var LKEY = "rovex_lang";
  var L;
  try { L = localStorage.getItem(LKEY) || "ar"; } catch (e) { L = "ar"; }
  if (L !== "en") L = "ar";

  var root = document.documentElement;
  root.setAttribute("lang", L === "en" ? "en" : "ar");
  root.setAttribute("dir", L === "en" ? "ltr" : "rtl");

  var DICT = {"لوحة الإدارة": "Dashboard","الموقف المالي": "Financial position","العملاء": "Customers","بيانات العملاء": "Customer data","كشف الحساب": "Account statement","ملف العميل": "Customer profile","الفواتير": "Invoices","استيراد فواتير": "Import invoices","التحصيل": "Collections","جدول الاستحقاقات": "Due schedule","الاستحقاقات القادمة": "Upcoming dues","التقرير الأسبوعي": "Weekly report","اعتماد الأسابيع": "Week approval","أسابيع التأخير": "Delay weeks","البنوك والخزينة": "Banks and cash","التسهيلات المصرفية": "Credit facilities","مضاربة جديدة": "New facility","صرف الشيكات": "Cheque payments","التدفقات النقدية": "Cash flow","السيولة": "Liquidity","مركز السيولة": "Liquidity centre","الحركة التفصيلية": "Detailed movements","الموردين والمستحقات": "Suppliers and payables","الرئيسية": "Home","الدليل": "Directory","مورد جديد": "New supplier","ملف المورد": "Supplier profile","المدفوعات والشيكات": "Payments and cheques","تسجيل سداد": "Record payment","الشيكات المستقبلية": "Future cheques","تحويل الشيكات": "Cheque transfer","توزيع الشيكات": "Cheque distribution","الاستحقاقات والتوريدات": "Dues and deliveries","التوريدات": "Deliveries","جدول السداد": "Payment schedule","الأرصدة والتقارير": "Balances and reports","اللوحة": "Board","الكشوف": "Statements","الأرصدة الافتتاحية": "Opening balances","استيراد الفواتير": "Invoice import","الموارد البشرية": "Human resources","الملفات": "Records","لوحة الموارد البشرية": "HR dashboard","الموظفون": "Employees","التشغيل": "Operations","الإجازات": "Leave","المرتبات": "Payroll","مسير الرواتب": "Payroll run","الحسابات العامة": "General accounts","الدفتر": "Ledger","الأستاذ العام": "General ledger","دليل الحسابات": "Chart of accounts","المصروفات": "Expenses","الإقفال": "Closing","فتح السنة": "Open the year","قبل الإقفال": "Before closing","الحسابات الختامية": "Final accounts","الأصول الثابتة": "Fixed assets","الإدارة": "Administration","الموردون والمستحقات": "Suppliers and payables","متأخر": "Overdue","عرض": "View","مرحّل": "Posted","فواتير العملاء": "Customer invoices","التحصيلات": "Collections","توريدات الموردين": "Supplier deliveries","مدفوعات الموردين": "Supplier payments","حركات في اللقطة القديمة": "Movements in the old snapshot","الموردون": "Suppliers","تحصيل": "Collection","المرجع أو الطرف أو البيان": "Reference, counterparty or description","كود الحساب مثل 1120": "Account code, e.g. 1120","مرجع أو طرف أو بيان": "Reference, counterparty or description","ليست فحصًا حيًا للدفتر الحالي: هذه صورة مجمّدة لحركات محذوفة في نظامه القديم، لا تتغيّر عندما يظهر يتيم جديد ولا تفرغ عندما يُصلَح السبب.": "Not a live check of the current ledger: this is a frozen picture of movements deleted in his old system. It does not change when a new orphan appears, and it does not empty when the cause is fixed.","بإخراج هذه الحركات من دفتره يتفق الدفتران حسابًا بحساب. لا نُرحّل شيئًا لحركة محذوفة.": "Removing these movements from his ledger makes the two ledgers agree account by account. Nothing is posted for a deleted movement.","لا يوجد سند للسلسلة. الشيكات المعلقة لا تُخصم من الرصيد، وتظهر كحجز سيولة فقط.": "No chain voucher. Pending cheques are not deducted from the balance; they appear only as reserved liquidity.","حُذفت في النظام القديم بعد ترحيلها، ولم يُسجَّل لها عكس، فبقيت قيودها في دفتره:": "were deleted in the old system after being posted, no reversal was recorded, so their entries stayed in his ledger:","حركة": "movement","حركات": "movements","المتأخرات رصيد مُرحّل أسبوعيًا، ليست مجموع الفواتير. «النقد بعد الالتزامات المرحّلة» لا يشمل مستحقات العملاء.": "Overdue is a weekly carried balance, not the sum of invoices. «Cash after committed obligations» excludes customer receivables.","كل عملة تُعرض أولًا بعملتها، ثم بالجنيه: الأرصدة تُجمع كل واحدة بعملتها كما هي، ثم يُضرب رصيد كل عملة في سعرها.": "Each currency is shown first in its own currency, then in EGP: balances are added each in its own currency as they are, then each currency balance is multiplied by its rate.","الخارج = سداد الموردين + الشيكات المصروفة + الباقي (تحويلات وصرف وحركات يدوية). المدفوع للموردين يُقرأ من عمود البنك.": "Out = supplier payments + paid cheques + the rest (transfers, payments and manual entries). Paid to suppliers is read from the bank column.","السعر المطبق هو آخر سعر محفوظ في تاريخ الحركة أو قبله.": "The rate applied is the last saved rate on or before the movement date.","اترك الخانة فارغة ليُرحّل رصيد اليوم السابق كما هو.": "Leave the field empty to carry the previous day's balance as it is.","التحويل بين حسابين بنفس العملة فقط. لتحويل دولار إلى جنيه استخدم بيع العملة.": "Transfers are between two accounts in the same currency only. To move dollars into pounds, use a currency sale.","البادجت": "Budget","صلاحيات المستخدمين": "User permissions","البادجت السنوي": "Annual budget","أسطول الشركة": "Company fleet","الأسطول": "Fleet","الحساب": "Account","الإعدادات": "Settings","المركز": "Centre","الإدخال اليومي": "Daily entry","التقرير اليومي": "Daily report","كشوف الحسابات": "Account statements","تسويات الشيكات": "Cheque settlements","الشيكات المستحقة": "Due cheques","تسويات الشبكات": "Cheque settlements","أسعار العملات": "Exchange rates","استيراد الكشوف": "Import statements","مركز المطابقة": "Reconciliation centre","الشبكات المستحقة": "Due cheques","خروج": "Sign out","مالك": "Owner","مدير مالي": "Finance manager","محاسب": "Accountant","مراجع": "Auditor","الحساب وكلمة المرور": "Account and password","القائمة": "Menu","إغلاق القائمة": "Close menu","الحالي": "Current","داكن": "Dark","دافئ": "Warm","عربي": "Arabic","English": "English","منصة إدارة الأعمال للشركات": "Business management platform for companies","تسجيل الدخول": "Sign in","ادخل ببريدك وكلمة المرور.": "Sign in with your email and password.","البريد الإلكتروني": "Email","كلمة المرور": "Password","دخول": "Sign in","شركة جديدة؟ إنشاء حساب": "New company? Create an account","بيانات كل شركة معزولة في قاعدة البيانات نفسها · واجهة عربية من اليمين لليسار": "Each company's data is isolated in the same database · Arabic interface, right to left","جارٍ التحميل…": "Loading…","أرصدة البنوك والخزائن": "Bank and cash balances","أعمار المتأخرات": "Ageing of overdue","1–30 يوم": "1–30 days","31–60 يوم": "31–60 days","61–90 يوم": "61–90 days","أكثر من 90 يوم": "Over 90 days","أكبر المتأخرات": "Largest overdue","أكبر العملاء رصيدًا": "Largest customer balances","المتأخرات على العملاء": "Customer overdue","الخارج هذا الشهر": "Out this month","الداخل هذا الشهر": "In this month","الصافي هذا الشهر": "Net this month","الوارد الأسبوعي": "Weekly inflow","مسدد هذا الشهر": "Paid this month","مسدد هذه السنة": "Paid this year","المستحق للموردين": "Due to suppliers","النقد بعد الالتزامات المرحّلة": "Cash after committed obligations","استخدام حد الائتمان": "Credit limit usage","الرصيد المفتوح": "Open balance","الرصيد": "Balance","المستحق": "Due","الإجمالي المستحق": "Total due","استحقاق قريب": "Due soon","المتأخرات": "Overdue","التحصيل والائتمان": "Collections and credit","العميل": "Customer","المبلغ": "Amount","المورد": "Supplier","المصنع": "Factory","المندوب": "Sales rep","تحصيل الفترة": "Collected in period","تحصيل من بداية السنة": "Collected since year start","من دليل العملاء، الرصيد المفتوح لكل عميل": "From the customer directory, open balance per customer","كل رقم هنا من استدعاء حي، ومعه الفترة التي يقيسها": "Every figure here comes from a live call, with the period it measures","هو نفسه الإقفال: لا حركة مجدولة بعد هذا اليوم": "This is the closing itself: nothing is scheduled after this day","لا يشمل مستحقات العملاء 5,485,107.00": "Excludes customer receivables 5,485,107.00","الإقفال المتوقع — 20/12/2026": "Expected closing — 20/12/2026","أدنى رصيد متوقع — 17/12/2026": "Lowest expected balance — 17/12/2026","بعد خصم الشيكات": "After deducting cheques","حركات اليوم": "Today's movements","افتتاحيات اليوم": "Today's openings","الافتتاحي الحالي": "Current opening","رصيد اليوم": "Day balance","حفظ الافتتاحيات": "Save openings","حركة يدوية": "Manual entry","تحويل داخلي": "Internal transfer","بيع عملة أجنبية": "Foreign currency sale","شيك جديد": "New cheque","تسجيل الشيك": "Record cheque","تسجيل": "Record","إلغاء": "Cancel","لا حركات في هذا اليوم.": "No movements on this day.","من حساب": "From account","إلى حساب": "To account","من حساب العملة": "From currency account","إلى حساب الجنيه": "To EGP account","المبلغ الأجنبي": "Foreign amount","تاريخ الإصدار": "Issue date","المصدر": "Source","الاتجاه": "Direction","داخل": "In","خارج": "Out","المرجع": "Reference","البيان": "Description","المستفيد": "Beneficiary","رقم الشيك": "Cheque no.","العملة": "Currency","السعر": "Rate","القيمة": "Value","النوع": "Type","شيكات معلقة": "Pending cheques","افتتاحي يدوي": "Manual opening","الترحيل": "Posting","قابل للترحيل": "Postable","رصيد مُرحّل": "Carried balance","بدون مورد": "No supplier","التقرير": "Report","آخر سعر محفوظ": "Last saved rate","اختياري": "Optional","قريب": "Soon","لاحق": "Later","تاريخ الموقف": "Position date","الاستحقاق": "Due date","الحالة": "Status","البنك": "Bank","بنك": "Bank","الاسم": "Name","الكود": "Code","الأب": "Parent","الحسابات": "Accounts","كل الأنواع": "All types","بحث": "Search","آخر حركة": "Last movement","سطور": "Lines","تجميعي": "Group","أصول": "Assets","التزامات": "Liabilities","الخصوم": "Liabilities","إيرادات": "Revenue","مصروفات": "Expenses","حقوق الملكية": "Equity","حقوق ملكية": "Equity","مرحل": "Posted","معكوس": "Reversed","متوازن": "Balanced","مجموع المدين": "Total debit","مجموع الدائن": "Total credit","يجب أن يساوي المدين": "Must equal debit","فرق الميزان": "Trial balance difference","ميزان المراجعة": "Trial balance","ميزان المراجعة والقيود": "Trial balance and entries","كل الحركات": "All movements","كل الحالات": "All statuses","القيود": "Entries","التاريخ": "Date","الطرف": "Counterparty","مدين": "Debit","دائن": "Credit","من": "From","إلى": "To","اليوم": "Today","المبلغ (ج.م)": "Amount (EGP)","حساب وسيط للحركات البنكية غير المصنفة": "Suspense account for unclassified bank movements","التقرير اليومي للبنوك": "Daily bank report","اليوم السابق": "Previous day","اليوم التالي": "Next day","طباعة التقرير": "Print report","تنقّل بين الأيام": "Move between days","الإجمالي": "Total","المجموع": "Sum","الرصيد بالعملة": "Balance in currency","الرصيد بالجنيه": "Balance in EGP","إجمالي الداخل (ج.م)": "Total in (EGP)","إجمالي الخارج (ج.م)": "Total out (EGP)","إجمالي الرصيد (ج.م)": "Total balance (EGP)","إجمالي الافتتاحي (ج.م)": "Total opening (EGP)","شيكات خلال 7 أيام (ج.م)": "Cheques within 7 days (EGP)","شيكات 7 أيام": "7-day cheques","شيكات 7 أيام (ج.م)": "7-day cheques (EGP)","شيكات 30": "30-day cheques","شيكات متأخرة أو مستحقة اليوم": "Overdue or due today cheques","شيكات مرحّلة": "Carried cheques","متاح بعد 7": "Available after 7","متاح بعد 7 أيام": "Available after 7 days","محجوزة من السيولة، لا تُخصم": "Reserved from liquidity, not deducted","مدفوع للموردين": "Paid to suppliers","لا سداد موردين في هذا اليوم.": "No supplier payments on this day.","حركة الحسابات": "Account movements","تفسير الخارج لكل حساب": "Explanation of outflows per account","أسعار الصرف المستخدمة": "Exchange rates used","تاريخ السعر": "Rate date","من اسم طريقة الدفع": "from the payment method name","من عمود البنك": "from the bank column","بسعر تاريخ التقرير": "at the report date rate","كل حركة بسعر تاريخها": "each movement at its own date rate","غير محدد": "Not specified","يدوي": "Manual","افتتاحي": "Opening","مصادر الافتتاحي:": "Opening sources:","لا حركة على هذا الحساب في هذا اليوم": "No movement on this account on this day.","مفسَّر": "Explained","مفسَّر بالكامل": "Fully explained","منه تحويلات وصرف وحركات يدوية": "including transfers, payments and manual entries","منه سداد موردين": "including supplier payments","منه شيكات مصروفة": "including paid cheques","خرج من البنك اليوم": "Out of the bank today","الإجمالي بالجنيه": "Total in EGP","لا يُجمع رصيد بعملة مع رصيد بعملة أخرى": "A balance in one currency is never added to a balance in another","الإدخال": "Entry","الإجمالي · 18 حساب": "Total · 18 accounts","سداد":"payment","توريد":"delivery","تحويل":"transfer","إيداع":"deposit","سحب":"withdrawal","صرف":"disbursement","صرف شيك":"cheque cashed","فاتورة عميل":"customer invoice","تنفيذ البيع":"execute sale","تحصيل عميل":"customer collection","تحصيل مورد":"supplier collection","شيك":"cheque","شيكات":"cheques","إشعار دائن":"credit note","مرتجعات موردين":"supplier returns","تسوية مخزون":"inventory adjustment","خسائر تسوية مخزون":"inventory adjustment loss","فائض تسوية مخزون":"inventory adjustment gain","سلفة":"advance","تكلفة المبيعات":"cost of sales","الخزينة النقدية":"cash on hand","جاري":"current account","استثمار":"investment","لقطة":"snapshot","فترة":"period","قيد":"entry","قيده القديم":"old entry","كل عملة تُعرض أولًا بعملتها، ثم بالجنيه: الأرصدة تُجمع كل واحدة بعملتها كما هي، ثم يُضرب رصيد كل عملة في سعر تاريخ التقرير ويُجمع الناتج للحصول على المكافئ بالجنيه. الافتتاحي بسعر تاريخ التقرير، وكل حركة بسعر تاريخها.":"Each currency is shown first in its own currency, then in EGP: balances are added each in its own currency as they are, then each currency balance is multiplied by the report-date rate and the results are added to get the EGP equivalent. The opening uses the report-date rate, and each movement uses its own date's rate.","الخارج = سداد الموردين + الشيكات المصروفة + الباقي (تحويلات وصرف وحركات يدوية). المدفوع للموردين يُقرأ من عمود البنك في السداد، وإن كان العمود فارغًا فمن اسم طريقة الدفع (نقدًا إلى الخزينة مثلًا) حتى لا يختفي المبلغ من الخزينة. الشيكات المرحّلة تُخصم يوم صرف الشيك لا يوم السداد، ولذلك تظهر سطرًا منفصلًا.":"Out = supplier payments + paid cheques + the rest (transfers, disbursements and manual entries). Paid to suppliers is read from the bank column on the payment, and if that column is empty, from the payment method name (cash to the treasury, for example), so the amount does not vanish from the treasury. Carried cheques are deducted on the day the cheque is cashed, not the day of payment, which is why they appear as a separate line.","مُدخل لليوم نفسه،":"entered for the same day,","إقفال اليوم السابق،":"the previous day's closing,","إجمالي الخارج":"Total out","كود أو اسم":"Code or name","البنوك المرتبطة":"Linked banks","الأصول":"Assets","الأصول المتداولة":"Current Assets","النقدية والبنوك":"Cash and Banks","الخزينة النقدية - حساب تجميعي":"Cash Control","البنوك - حساب تجميعي":"Bank Control","المخزون والخامات":"Inventory","مخزون بالطريق":"Inventory in Transit","عهد وسلف الموظفين":"Employee Advances","تسويات أصول أخرى":"Other Asset Clearing","الأراضي":"Land","المباني":"Buildings","السيارات":"Vehicles","الأثاث":"Furniture","الخصوم المتداولة":"Current Liabilities","مصروفات مستحقة":"Accrued Expenses","بضاعة مستلمة غير مفوترة":"Goods Received Not Invoiced","مرتجعات موردين تحت التسوية / إشعارات دائنة منتظرة":"Supplier Returns Pending Credit Note","قروض وتسهيلات ائتمانية":"Loans and Credit Facilities","رأس المال":"Capital","الأرباح المحتجزة":"Retained Earnings","أرباح العام الحالي":"Current Year Profit","مقابل الأرصدة الافتتاحية":"Opening Balance Offset","الإيرادات":"Revenue","إيرادات المبيعات":"Sales Revenue","إيرادات أخرى":"Other Revenue","المصروفات وتكلفة المبيعات":"Expenses and Cost of Sales","مشتريات وتوريدات تشغيلية":"Purchases and Supplies","مصروفات تشغيلية":"Operating Expenses","الرواتب والأجور والتأمينات":"Salaries and Social Insurance","الإيجار":"Rent","الكهرباء والمياه":"Utilities","الصيانة":"Maintenance","مصروفات التسويق":"Marketing Expenses","مصروفات إدارية وأخرى":"Administrative and Other Expenses","ضرائب ورسوم وتكاليف تمويل":"Taxes, Fees and Finance Costs","زكاة وتبرعات":"Zakat and Donations","البنك الأهلي — EGP":"البنك الأهلي — EGP","التجاري الدولي — EGP":"التجاري الدولي — EGP","بنك الإسكندرية — EGP":"بنك الإسكندرية — EGP","بنك مصر — EGP":"بنك مصر — EGP","مصرف أبو ظبي الإسلامي جاري — EGP":"مصرف أبو ظبي الإسلامي جاري — EGP","مصرف أبو ظبي الإسلامي استثمار — EGP":"مصرف أبو ظبي الإسلامي استثمار — EGP","بنك أبو ظبي الأول مصري — EGP":"بنك أبو ظبي الأول مصري — EGP","الخزينة النقدية — EGP":"الخزينة النقدية — EGP","مصرف أبو ظبي الإسلامي دولار — USD":"مصرف أبو ظبي الإسلامي دولار — USD","بنك أبو ظبي الأول دولار — USD":"بنك أبو ظبي الأول دولار — USD","بنك ساييب — EGP":"بنك ساييب — EGP","الخزينة النقدية دولار — USD":"الخزينة النقدية دولار — USD","مصرف أبو ظبي الإسلامي يورو — EUR":"مصرف أبو ظبي الإسلامي يورو — EUR","الخزينة النقدية يورو — EUR":"الخزينة النقدية يورو — EUR","بنك قطر الوطني الأهلي — EGP":"بنك قطر الوطني الأهلي — EGP","كل رقم هنا مقروء من قاعدة البيانات عند تحميل الصفحة، ومعه الفترة التي يقيسها ووقت القراءة":"Every figure here is read from the database when the page loads, with the period it measures and the time it was read","مركز الخزينة":"Treasury centre","إجمالي الأرصدة (بالعملة)":"Total balances (by currency)","المكافئ بالجنيه المصري":"EGP equivalent","بأحدث سعر لكل عملة":"At the latest rate per currency","الداخل اليوم":"In today","الخارج اليوم":"Out today","شيكات مستحقة خلال 7 أيام":"Cheques due within 7 days","شيكات متأخرة":"Overdue cheques","أرصدة الحسابات":"Account balances","كشف حساب":"Account statement","CBE عبر Frankfurter":"CBE via Frankfurter","دليل العملاء":"Customer directory","عميل جديد":"New customer","ابحث بالاسم أو المندوب":"Search by name or sales rep","مسح":"Clear","بدون مندوب":"No sales rep","المفتوح":"Open","حد الائتمان":"Credit limit","آخر تحصيل":"Last collection","كشف":"Statement","نشط":"Active","غير معتمد":"Not approved","نشط - يحتاج استكمال":"Active — needs completion","لا يوجد عملاء مطابقون.":"No matching customers.","اسحب أفقيًا لبقية الأعمدة":"Swipe sideways for the remaining columns","كشف حساب عميل":"Customer statement","الرصيد المستحق":"Outstanding balance","رصيد مُدوَّر":"Carried balance","رصيد دائن (دفعة مقدمة)":"Credit balance (advance payment)","ما قبل الفترة":"Before the period","لا توجد حركة في هذه الفترة.":"No movements in this period.","طباعة / PDF":"Print / PDF","تفاصيل":"Details","العميل غير موجود.":"Customer not found.","الرصيد سالب لأن التحصيلات المسجلة أكبر من الفواتير المستوردة لهذا العميل.":"The balance is negative because recorded collections exceed the invoices imported for this customer.","إجمالي التوزيع يجب أن يساوي إجمالي الشيكات. التسوية تُقفل الشيكات المختارة.":"Total distribution must equal total cheques. The settlement closes the selected cheques.","إضافة التوزيع":"Add distribution","إنشاء التسوية المجمعة":"Create grouped settlement","اختر المورد":"Choose supplier","اختر شيكين على الأقل":"Choose at least two cheques","اسم المستفيد":"Beneficiary name","التسويات المجمعة":"Grouped settlements","التغطية":"Coverage","التوزيع يوضّح مصدر الشيك فقط ولا يخرج مبلغًا جديدًا من البنك.":"The distribution only shows where the cheque came from; it does not take a new amount out of the bank.","الحساب المستفيد":"Beneficiary account","الفاتورة (اختياري)":"Invoice (optional)","المتبقي الخام":"Raw remainder","الموزَّع":"Distributed","بدون رقم":"No number","بدون فاتورة":"No invoice","بنك أو خزينة":"Bank or cash","بنك/خزينة":"Bank / cash","تاريخ التسوية":"Settlement date","تسجيل الشيك يُخرج المبلغ من البنك فورًا ويُدرجه في حركة اليوم.":"Recording the cheque takes the amount out of the bank immediately and puts it in today's movements.","تسويات مجمعة":"Grouped settlements","تسوية":"Settlement","تسوية مجمعة":"Grouped settlement","توزيع واحد بكامل المبلغ على":"One distribution for the full amount on","جمارك":"Customs","حذف":"Delete","حذف تسوية مجمعة":"Delete grouped settlement","حذف توزيع":"Delete distribution","حذف شيك تسوية":"Delete settlement cheque","شيك تسوية جديد":"New settlement cheque","شيكات اليوم":"Today's cheques","شيكات مفتوحة":"Open cheques","ضرائب":"Taxes","طباعة":"Print","طباعة تسويات اليوم":"Print today's settlements","غير المغطى":"Uncovered","غير مغطى":"Uncovered","غير مكتملة":"Incomplete","لا تسويات مجمعة.":"No grouped settlements.","لا شيكات في هذا اليوم.":"No cheques on this day.","لا شيكات مفتوحة.":"No open cheques.","لا يمكن دمج شيكات بعملات مختلفة.":"Cheques in different currencies cannot be combined.","لم يُوزَّع بعد.":"Not distributed yet.","مصروفات أخرى":"Other expenses","مفتوح":"Open","مورد":"Supplier","موزعة":"Distributed","موزَّع على الشيك":"Distributed against the cheque","موزَّع من شيكات اليوم":"Distributed from today's cheques","نوع التوزيع":"Distribution type","أكبر الموردين مستحقًا":"Largest suppliers by amount due","إجمالي المستحق":"Total due","التوريدات والفواتير":"Deliveries and invoices","السداد آخر ستة أشهر":"Payments, last six months","الشيكات القادمة ومعاينتها":"Upcoming cheques and their review","المتأخر":"Overdue","المستحق والمتأخر والشيكات":"Due, overdue and cheques","المستندات وأعمار الاستحقاق":"Documents and ageing of dues","الموقف حتى":"Position to","تجاوز تاريخ الاستحقاق":"Past the due date","تسجيل توريد":"Record delivery","خلال 30 يوم":"Within 30 days","خلال 7 أيام":"Within 7 days","دليل الموردين":"Supplier directory","رصيد البداية لكل مورد":"Opening balance per supplier","سداد فعلي":"Actual payments","شاشات الموردين":"Supplier screens","شيك واحد على عدة فواتير":"One cheque across several invoices","كشف حساب مطبوع لكل مورد":"Printed account statement per supplier","كشوف الحساب":"Account statements","كل التوريدات المفتوحة":"All open deliveries","كل شاشة تفتح على بياناته الحقيقية":"Every screen opens on real data","كل مورد ورصيده وتوريداته":"Every supplier, its balance and deliveries","لوحة الموردين":"Supplier board","ما هو مستحق ومتى":"What is due, and when","مدفوع من بداية السنة":"Paid since the start of the year","مدفوع هذا الشهر":"Paid this month","مستحق هذا الأسبوع":"Due this week","ملفات الموردين وسجل الاستيراد":"Supplier records and import log","من أول الشهر إلى اليوم":"From the start of the month to today","من شيك مخطط إلى شيك مكتوب":"From a planned cheque to a written one","مورد نشط":"Active supplier","نافذة الشهر":"Month window","إجمالي الشيكات المعلقة (ج.م)":"Total pending cheques (EGP)","إلغاء من شاشة الشيكات":"Cancel from the cheques screen","الإجمالي (ج.م)":"Total (EGP)","الإصدار":"Issue","الشيك":"Cheque","الشيك المستبعد":"The excluded cheque","الشيكات المعلقة":"Pending cheques","الصفوف":"Rows","القاعدة":"Rule","القراءة":"Reading","بلا مورد":"No supplier","توزيع الاستحقاق":"Due distribution","جارٍ الفحص…":"Checking…","شيكات بأرقام مكررة":"Cheques with duplicate numbers","شيكات بلا مورد":"Cheques with no supplier","عدد":"Count","فرق مقصود":"Deliberate difference","قبل الاستبعاد":"Before exclusion","كل شيك معلق، بعد استبعاد الشيك المسجَّل مرتين":"Every pending cheque, after excluding the cheque recorded twice","لا أرقام مكررة.":"No duplicate numbers.","لا شيكات معلقة.":"No pending cheques.","لا يُخصم من الرصيد حتى الصرف":"Not deducted from the balance until cashed","لاحقًا":"Later","متأخرة (ج.م)":"Overdue (EGP)","متطابقان":"Identical","محجوز من السيولة":"Reserved from liquidity","مستحق اليوم":"Due today","مستحقة اليوم":"Due today","مسجَّل أيضًا كشيك مصروف بنفس البنك والرقم والمبلغ والمورد":"Also recorded as a paid cheque with the same bank, number, amount and supplier","مطابقة إجمالي الشيكات بين الوحدتين":"Reconciling the cheque total between the two modules","هذا ما تعرضه وحدة الموردين حتى تطبّق القاعدة نفسها":"This is what the suppliers module shows until it applies the same rule","ويجب أن تكون صفرًا":"And it must be zero","إجمالي الداخل":"Total in","إضافات البنك":"Bank additions","إيداعات في الطريق":"Deposits in transit","التسهيلات":"Credit facilities","الرصيد الافتتاحي":"Opening balance","الرصيد الختامي":"Closing balance","المتاح من التسهيل":"Available from the facility","حركة الحساب":"Account movement","حفظ المذكرة":"Save the memo","خصومات البنك":"Bank deductions","رصيد الكشف البنكي":"Bank statement balance","شيكات لم تُصرف":"Uncashed cheques","شيكات لم تُصرف حتى نهاية الفترة":"Uncashed cheques to the end of the period","طباعة الكشف":"Print the statement","فوائد مدينة":"Debit interest","كشف حساب بنكي":"Bank statement","لا حركات في هذه الفترة.":"No movements in this period.","لا يوجد تسهيل على هذا الحساب":"No facility on this account","مذكرة التسوية البنكية":"Bank reconciliation memo","نقدي":"Cash","نموذج الطباعة":"Print template","العملة والسعر":"Currency and rate","انتهت مهلة الاتصال قبل وصول الرد":"The connection timed out before the reply arrived","بدون تحويل":"No conversion","تاريخ الحركة":"Movement date","تعذّر تحميل القيد.":"Could not load the entry.","جارٍ تحميل القيد…":"Loading the entry…","سعر الحركة":"Movement rate","سعر منشور (بديل)":"Published rate (alternative)","طريقة السداد":"Payment method","غير متوازن":"Unbalanced","لا حركة في هذه الفترة.":"No movement in this period.","لا قيود في هذه الفترة.":"No entries in this period.","مبلغ الحركة":"Movement amount","مرجع الحركة":"Movement reference","مصدر السعر":"Rate source","معرّف الحركة":"Movement ID","نوع التوريد":"Delivery type","نوع الحركة":"Movement type","آخر الحركات":"Latest movements","استحقاق قبل التاريخ":"Dues before the date","استخدام الحد الائتماني":"Credit limit usage","الأرقام أعلاه هي أرقام النظام نفسه.":"The figures above are the system's own.","الإجراء":"Action","الافتتاحي":"Opening","التقييم الائتماني":"Credit assessment","الدرجة":"Score","الفئة":"Band","المتبقي":"Remaining","بعد 7 أيام حتى 30":"From 7 to 30 days","بلا مندوب":"No sales rep","تحصيلات مسجَّلة":"Recorded collections","خصم عروض":"Discounts on offers","سطر التقرير الأسبوعي":"Weekly report line","فواتير تستحق هذا الأسبوع":"Invoices due this week","كوبونات معلقة":"Pending coupons","لا حركة في السنة الأخيرة.":"No movement in the last year.","مؤشر النزيف":"Bleed indicator","متأخر بموجب الفواتير":"Overdue by invoices","محصَّل هذا العام":"Collected this year","مستحق خلال 30 يومًا":"Due within 30 days","مستحق خلال 7 أيام":"Due within 7 days","مستحق خلال الفترة":"Due within the period","مصدره":"Its source","حركة الخزينة":"Treasury movement","رصيد الحساب الآن":"Account balance now","سداد المورد":"Supplier payment","سداد مسجَّل مرتين — استُبعدت نسخة الخزينة":"Payment recorded twice — the treasury copy was excluded","سداد مسجَّل مرتين — يحتاج قرارًا":"Payment recorded twice — needs a decision","سداد مورد":"Supplier payment","شيك مصروف":"Paid cheque","صرف عملة":"Currency sale","لا توجد حسابات نشطة.":"No active accounts.","لا حركة":"No movement","لا حركة في هذا اليوم.":"No movement on this day.","لا شيكات متأخرة أو مستحقة اليوم.":"No overdue or due-today cheques.","محسوبة — تحتاج قرارًا":"Computed — needs a decision","مستبعدة بقراره":"Excluded by his decision","ملاحظة":"Note","يوجد فرق":"There is a difference","آخر تحديث":"Last updated","إدخال سعر لنفس اليوم والعملة يستبدل السعر السابق.":"Entering a rate for the same day and currency replaces the previous one.","إضافة سعر":"Add a rate","السعر بالجنيه":"Rate in EGP","حفظ السعر":"Save the rate","دولار أمريكي":"US dollar","سجل الدولار":"Dollar record","سجل اليورو":"Euro record","لا أسعار محفوظة.":"No saved rates.","يدوي من شاشة البنوك":"Manual, from the banks screen","يورو":"Euro","يُطبَّق على الحركات الجديدة":"Applies to new movements","أسعار الصرف":"Exchange rates","إجراءات":"Actions","استيراد كشف":"Import statement","اسحب الجدول أفقيًا لرؤية بقية الأعمدة.":"Swipe the table sideways to see the remaining columns.","الكل":"All","تحديث":"Refresh","تحويل لمورد":"Transfer to supplier","تسوية شيكات":"Cheque settlements","توزيع العملات":"Currency distribution","شيكات تحتاج قرار":"Cheques needing a decision","لا توجد أرصدة.":"No balances.","لا توجد حسابات.":"No accounts.","لا شيكات متأخرة أو قريبة.":"No overdue or upcoming cheques.","الحساب الذي تدخل به، وتغيير كلمة مروره":"The account you sign in with, and changing its password","الصلاحية":"Role","تأكيد كلمة المرور غير مطابق.":"The password confirmation does not match.","تم تغيير كلمة المرور. استخدم الجديدة من المرة القادمة.":"Password changed. Use the new one from next time.","حفظ كلمة المرور":"Save password","رجوع":"Back","كلمة المرور الجديدة لازم تحتوي على حرف ورقم على الأقل.":"The new password must contain at least one letter and one digit.","كلمة المرور الجديدة لازم تكون مختلفة عن الحالية.":"The new password must differ from the current one.","كلمة المرور الجديدة لازم ٨ أحرف على الأقل.":"The new password must be at least 8 characters.","كلمة المرور الحالية غير صحيحة.":"The current password is incorrect.","٨ أحرف على الأقل، وفيها حرف ورقم على الأقل.":"At least 8 characters, with at least one letter and one digit.","أدنى رصيد":"Lowest balance","أقل رصيد داخل الفترة":"Lowest balance within the period","الإقفال المتوقع":"Expected closing","جارٍ الحساب":"Calculating","سالب":"Negative","لا أسابيع في الفترة":"No weeks in the period","لا مقارنة":"No comparison","لم يصل رقم من الخادم":"No figure arrived from the server","موجب":"Positive","أعمار الديون":"Ageing of receivables","تسجيل تحصيل":"Record collection","آلي":"Automatic","إلغاء من الإدخال اليومي":"Cancel from the daily entry","إنشاء حساب":"Create an account","شركة جديدة؟":"New company?","لا حسابات مطابقة.":"No matching accounts.","طريقة الدفع":"Payment method","العميل:":"Customer:","لا أسابيع في الفترة.":"No weeks in the period.","آخر يوم":"Last day","أدنى رصيد متوقع":"Lowest expected balance","أرصدة البنوك والخزائن (+)":"Bank and cash balances (+)","إضافة":"Add","إضافة التزام / مصروف":"Add commitment / expense","إيجارات":"Rent","استحقاقات موردين قبل تاريخ البداية":"Supplier dues before the start date","الأرقام أدناه محسوبة من بيانات ROVEX وحدها:":"The figures below are computed from ROVEX data alone:","الأرقام أدناه محسوبة من بيانات ROVEX وحدها، وفيها نقص معروف:":"The figures below are computed from ROVEX data alone, and a known gap remains:","الأسابيع":"Weeks","التزامات مفتوحة":"Open commitments","التزامات وشيكات وموردون مستحقون قبل بداية الفترة":"Commitments, cheques and supplier dues before the period starts","التصنيف":"Category","التكرار":"Recurrence","التوقع":"Forecast","الثلاثة معًا":"All three together","الحد بالجنيه":"Limit in EGP","الرصيد الجاري":"Running balance","الرصيد المتوقع نهاية الفترة":"Expected balance at the end of the period","الرصيد المتوقع نهاية الفترة (لا يشمل ما لم يُنقل)":"Expected balance at the end of the period (excludes what has not been carried)","الفترة أقصر من 7 أيام.":"The period is shorter than 7 days.","القيمة بالجنيه":"Value in EGP","المرحّل علينا":"Carried forward against us","المرحّل لنا":"Carried forward in our favour","المستحق علينا (−)":"Due from us (−)","المستحق لنا من العملاء (+)":"Due to us from customers (+)","الموقف الآن":"Position now","بالجنيه":"In EGP","بسعر العملة لكل حساب":"At each account's own currency rate","تأمينات":"Insurance","تاريخ الاستحقاق":"Due date","تحت حد الأمان":"Below the safety limit","تحصيلات مفتوحة":"Open collections","تحويل بنكي / شيك":"Bank transfer / cheque","جنيه EGP":"EGP","حجز سيولة لا يخصم من الرصيد":"Reserved liquidity, not deducted from the balance","حد إداري فقط: لا يغيّر أي حساب، ويحدد متى يعتبر النظام السيولة في منطقة خطر.":"An administrative limit only: it changes no account, and sets when the system treats liquidity as at risk.","حد الأمان النقدي":"Cash safety limit","حركة جديدة — تحديث…":"New movement — refreshing…","حساب السداد":"Payment account","حسب لقطة المتأخرات":"From the overdue snapshot","حفظ الحد":"Save the limit","داخل الأمان":"Within safety","دورك للعرض فقط.":"Your role is view only.","دولار USD":"USD","شهري":"Monthly","شيكات معلقة (7 أيام)":"Pending cheques (7 days)","صافي المركز الافتتاحي":"Net opening position","عدد الأيام":"Number of days","عدد الشهور (للمتكرر)":"Number of months (for recurring)","فواتير العملاء داخل الفترة":"Customer invoices within the period","كل المنصرف المتوقع داخل الفترة":"All expected outflows within the period","لا توجد حركة داخل الفترة.":"No movement within the period.","لا يوجد داخل الفترة":"None within the period","لحظي":"Live","ما لا يشمله هذا الرقم:":"What this figure excludes:","مرة واحدة":"Once","مرتبات":"Salaries","مرتبات، إيجار، شيك كهرباء…":"Salaries, rent, electricity cheque…","مستحقات سابقة غير محصلة":"Earlier dues not yet collected","مصدر الافتتاحي":"Source of the opening","مصروفات تشغيل":"Operating expenses","معدّل":"Adjusted","نفس اليوم":"Same day","وارد · منصرف · رصيد نهاية الأسبوع":"In · out · week-end balance","يوم الشهر":"Day of month"};
  var DYN = [["^(\\d+)\\s*حسابًا$", "$1 accounts"], ["^(\\d+)\\s*حسابات$", "$1 accounts"], ["^(\\d+)\\s*حساب$", "$1 accounts"], ["^(\\d+)\\s*حركة$", "$1 movements"], ["^(\\d+)\\s*حركات$", "$1 movements"], ["^(\\d+)\\s*قيدًا$", "$1 entries"], ["^(\\d+)\\s*قيد$", "$1 entries"], ["^(\\d+)\\s*سطرًا$", "$1 lines"], ["^(\\d+)\\s*مستخدمًا$", "$1 users"], ["^(\\d+)\\s*يوم$", "$1 days"], ["^(\\d+)\\s*يوم عمل$", "$1 working days"], ["^اليوم\\s+(\\d{2}/\\d{2}/\\d{4})$", "Today $1"], ["^الشهر\\s+(.+)$", "Month $1"], ["^الإقفال المتوقع — (.+)$", "Expected closing — $1"], ["^أدنى رصيد متوقع — (.+)$", "Lowest expected balance — $1"], ["^(\\d+)\\s*قيدًا في الفترة · (.+)$", "$1 entries in the period · $2"], ["^(\\d+)\\s*حسابًا · (.+)$", "$1 accounts · $2"], ["^(\\d+)\\s*حركة · (.+)$", "$1 movements · $2"], ["^الإجمالي · (\\d+) حساب$", "Total · $1 accounts"], ["^الإجمالي · (\\d+) حسابًا$", "Total · $1 accounts"], ["^([▲▼])\\s*([\\d.]+)%\\s*عن\\s*(.+)$", "$1 $2% vs $3"], ["^مقارنةً بـ (.+)$", "Compared with $1"], ["^رصيد مُرحّل أسبوعيًا لـ (\\d+) عميل · حتى (.+)$", "Weekly carried balance for $1 customers · to $2"], ["^رصيد مُرحّل لكل عميل · حتى (.+)$", "Carried balance per customer · to $1"], ["^الفواتير المتأخرة فقط · (.+?) حتى (.+)$", "Overdue invoices only · $1 to $2"], ["^كل المصادر، من جدول الأسابيع في مركز السيولة · (.+)$", "All sources, from the weekly table in the liquidity centre · $1"], ["^بسعر العملة لكل حساب · (.+)$", "At each account's own currency rate · $1"], ["^بعد (\\d+) يوم من (.+) · لا حركة بعد (.+)$", "After $1 days from $2 · no movement after $3"], ["^(?:عميل[و]?ن|عملاء) نشطون (\\d+) · مستحق خلال 7 أيام ([\\d,\\.]+)$", "$1 active customers · $2 due within 7 days"], ["^من لوحة المتابعة · الفترة (.+)$", "From the follow-up board · period $1"], ["^أرقام لوحة الموردين · حتى (.+)$", "Supplier board figures · to $1"], ["^تحوّل من موجب إلى سالب · (.+)$", "Turned from positive to negative · $1"], ["^(.+) · حتى (\\d{2}/\\d{2}/\\d{4})$", "$1 · to $2"], ["^حُذفت في النظام القديم بعد ترحيلها، ولم يُسجَّل لها عكس، فبقيت قيودها في دفتره:([\\s\\S]+)$", "were deleted in the old system after being posted, with no reversal recorded, so their entries stayed in his ledger:$1"], ["^لقطة من النظام القديم — حركات بتاريخ (.+)$", "Old-system snapshot — movements dated $1"], ["^لقطة (.+)$", "Snapshot $1"], ["^السبت (.+)$", "Saturday $1"], ["^الأحد (.+)$", "Sunday $1"], ["^الاثنين (.+)$", "Monday $1"], ["^الثلاثاء (.+)$", "Tuesday $1"], ["^الأربعاء (.+)$", "Wednesday $1"], ["^الخميس (.+)$", "Thursday $1"], ["^الجمعة (.+)$", "Friday $1"], ["^(\\d+) حسابًا$", "$1 accounts"],["^· قيده القديم (\\d+)$", "· old entry $1"],["^قيده القديم (\\d+)$", "old entry $1"],["^· قيده القديم (\\d+) · (.+)$", "· old entry $1 · $2"],["^· (تحصيل|توريد|سداد|تحويل|صرف) (\\d+)$", "· $1 $2"],["^· (تحصيل|توريد|سداد|تحويل|صرف) (\\d+) · (.+)$", "· $1 $2 · $3"],["^(\\d+) قيدًا في الفترة · (.+?) إلى (.+)$", "$1 entries in the period · $2 to $3"],["^فاتورة عميل (\\d+)$", "customer invoice $1"],["^حركة بنكية — (.+)$", "bank transaction — $1"],["^تحصيل عميل — (.+)$", "customer collection — $1"],["^سداد مورد — (.+)$", "supplier payment — $1"],["^· (\\d+) قيد$", "· $1 entries"],["^(.+) · تقرير حركة البنوك اليومي$", "$1 · Daily bank movement report"],["^(\\d{2}/\\d{2}/\\d{4}) · CBE عبر Frankfurter$", "$1 · CBE via Frankfurter"],["^قيد عكسي — (.+)$", "Reversal — $1"],["^تحويل بين حسابات بنكية — (.+)$", "Transfer between bank accounts — $1"],["^· إجمالي المنصرف (.+)$", "· total out $1"],["^قراءة البيانات (\\d{2}:\\d{2})$", "Data read $1"],["^(\\d+) حسابات حركة$", "$1 accounts with movement"],["^(\\d+) شيك$", "$1 cheques"],["^افتتاحي ([\\d,\\.]+)$", "Opening $1"],["^طُبع في (.+)$", "Printed $1"],["^العميل: (.+)$", "Customer: $1"],["^الفترة: (.+)$", "Period: $1"],["^المندوب: (.+)$", "Sales rep: $1"],["^سداد مضاربة — (.+)$", "Mudarabah repayment — $1"],["^إيداع تمويل مضاربة — (.+)$", "Mudarabah deposit — $1"]];
  var RE = DYN.map(function (d) { return [new RegExp(d[0]), d[1]]; });
  /* سجل النواقص: يشتغل فقط مع ?i18nlog=1 أو rovex_i18n_log=1، ويجمع كل نص طُلب ولم يوجد،
     وكل جملة خرجت نصف مترجمة. للاختبار فقط: لا يغيّر شيئًا على الشاشة. */
  var LOG = false;
  try { LOG = /[?&]i18nlog=1/.test(location.search) || localStorage.getItem("rovex_i18n_log") === "1"; } catch (e) {}
  var MISS = {};
  var CTX = null;
  /* مصدر الصفحة نفسه: النص الموجود في الملف هو واجهة، والنص الذي يأتي من الداتابيز ليس فيه.
     هذا يفصل الاثنين بدقة بدل تخمين من مكان العنصر. */
  var SRC = null;
  try {
    fetch(location.pathname, { cache: "force-cache" }).then(function (r) { return r.text(); })
      .then(function (t) { SRC = t || ""; }, function () { SRC = null; });
  } catch (e) { SRC = null; }
  function inSource(k) {
    if (SRC === null) return null;
    if (SRC.indexOf(k) >= 0) return true;
    var words = k.split(/\s+/).filter(function (w) { return w.length > 2 && /[\u0600-\u06FF]/.test(w); });
    if (!words.length) return null;
    var hit = 0;
    words.forEach(function (w) { if (SRC.indexOf(w) >= 0) hit++; });
    return (hit / words.length) >= 0.6;
  }
  /* تصنيف النص: بيانات أم واجهة. البيانات تُعدّ ولا تُعرض، فاللوجر يعطي قائمة قصيرة قابلة للقراءة. */
  function dataLike(el) {
    for (var n = el; n && n.nodeType === 1; n = n.parentElement) {
      var tag = n.tagName;
      if (n.hasAttribute && n.hasAttribute("data-no-i18n")) return true;
      if (tag === "OPTION" || tag === "SELECT") return true;
      if (tag === "TD") return true;
      if (tag === "TH") return false;
      if (tag === "BODY") break;
    }
    return false;
  }
  function logMiss(s, partial) {
    if (!LOG || L !== "en") return;
    var k = String(s).trim();
    if (k.length < 2 || !/[\u0600-\u06FF]/.test(k)) return;
    var page = location.pathname.split("/").pop() || "page";
    var kind = partial ? "P" : (dataLike(CTX) ? "D" : "S");
    var key = page + "\u0000" + kind + "\u0000" + k.replace(/\s+/g, " ");
    MISS[key] = (MISS[key] || 0) + 1;
  }
  window.I18N_MISSES = function () {
    var stat = [], part = [], data = 0, k, p;
    for (k in MISS) {
      p = k.split("\u0000");
      if (p[1] === "D") { data += MISS[k]; continue; }
      if (p[1] === "S" && inSource(p[2]) === false) { data += MISS[k]; continue; }
      (p[1] === "P" ? part : stat).push({ page: p[0], text: p[2], n: MISS[k] });
    }
    stat.sort(function (a, b) { return b.n - a.n; });
    part.sort(function (a, b) { return b.n - a.n; });
    return { static: stat, partial: part, dataCount: data };
  };
  window.I18N_MISS_CLEAR = function () { MISS = {}; };
  window.I18N_LOG_ON = function (on) {
    try { localStorage.setItem("rovex_i18n_log", on === false ? "0" : "1"); } catch (e) {}
    LOG = on !== false;
  };
  /* بعد المطابقة: أعداد وكلمات داخل جملة، وعبارات ثابتة تلي التاريخ */
  var POST = [
    [/(\d+)\s*حسابًا/g, "$1 accounts"], [/(\d+)\s*حسابات/g, "$1 accounts"],
    [/(\d+)\s*حركات/g, "$1 movements"], [/(\d+)\s*حركة/g, "$1 movements"],
    [/(\d+)\s*قيدًا/g, "$1 entries"], [/(\d+)\s*يوم/g, "$1 days"],
    [/نفس عدد الأيام/g, "same number of days"],
    [/تحصيلات/g, "collections"], [/توريدات/g, "deliveries"], [/مدفوعات/g, "payments"],
    [/كل حركة تُسجَّل مرة واحدة وتظهر في التقرير فورًا/g,
     "every movement is recorded once and appears in the report immediately"],
    [/·\s*تحصيل\s/g, "· collection "], [/·\s*توريد\s/g, "· delivery "],
    [/·\s*سداد\s/g, "· payment "], [/·\s*تحويل\s/g, "· transfer "],
    [/·\s*صرف\s/g, "· disbursement "],
    [/(:)\s*تحصيل\s/g, "$1 collection "], [/(:)\s*توريد\s/g, "$1 delivery "],[/تحصيل عميل — /g, "customer collection — "],[/سداد مورد — /g, "supplier payment — "],[/تحويل بين حسابات بنكية — /g, "transfer between bank accounts — "],[/قيد عكسي — /g, "reversal — "],[/· قراءة البيانات /g, "· data read "],[/· مقروءة من قاعدة البيانات الساعة /g, "· read from the database at "],[/·\s*الإجمالي\s/g, "· Total "]
  ];

  function translate(s) {
    if (L !== "en") return s;
    var k = s.trim();
    if (!k) return s;
    if (Object.prototype.hasOwnProperty.call(DICT, k)) return DICT[k];
    /* نص فيه سطور أو مسافات زائدة: قارنه بعد ضغط المسافات */
    var flat = k.replace(/\s+/g, " ");
    if (flat !== k && Object.prototype.hasOwnProperty.call(DICT, flat)) return DICT[flat];
    var out = null;
    for (var i = 0; i < RE.length; i++) if (RE[i][0].test(k)) { out = k.replace(RE[i][0], RE[i][1]); break; }
    if (out === null) { logMiss(k); return s; }
    /* نطاق تاريخ داخل جملة: 01/12/2026 إلى 19/12/2026 */
    out = out.replace(/(\d{2}\/\d{2}\/\d{4})\s+إلى\s+(\d{2}\/\d{2}\/\d{4})/g, "$1 to $2");
    POST.forEach(function (r) { out = out.replace(r[0], r[1]); });
    /* جملة خرجت وفيها عربي متبقٍّ: نصف ترجمة، وهي أسوأ من عدم الترجمة */
    if (/[\u0600-\u06FF]/.test(out)) logMiss(out, true);
    return out;
  }

  /* نصوص الواجهة تُترجم في مكانها بعد أن يرسمها التطبيق، فالترجمة لا تحتاج تعديل 84 صفحة. */
  var SKIP = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEXTAREA: 1, CODE: 1, PRE: 1 };
  var ATTRS = ["title", "placeholder", "aria-label", "alt"];
  var seen = new WeakSet();

  /* لا نلمس الكود أبدًا: سكربت أو ستايل أو أي حاوية كود. يوم يصادف مفتاح في القاموس
     نصًّا داخل سكربت، الترجمة تكتب فوق الكود وتكسر الصفحة بلا أثر يدل على السبب. */
  function skipped(el) {
    for (var n = el; n && n.nodeType === 1; n = n.parentElement) {
      if (n.hasAttribute && n.hasAttribute("data-no-i18n")) return true;
      if (SKIP[n.tagName]) return true;
    }
    return false;
  }

  function textNode(node) {
    if (seen.has(node)) return;
    var raw = node.nodeValue;
    if (!raw) return;
    var core = raw.trim();
    if (!core || !/[\u0600-\u06FF]/.test(core)) { seen.add(node); return; }
    if (skipped(node.parentElement)) return;
    CTX = node.parentElement;
    var en = translate(core);
    CTX = null;
    if (en !== core) {
      var lead = raw.slice(0, raw.indexOf(core));
      var tail = raw.slice(raw.indexOf(core) + core.length);
      node.nodeValue = lead + en + tail;
    }
    seen.add(node);
  }

  function attrs(el) {
    if (!el.getAttribute) return;
    if (skipped(el)) return;
    ATTRS.forEach(function (a) {
      var v = el.getAttribute(a);
      if (!v || !/[\u0600-\u06FF]/.test(v)) return;
      var en = translate(v);
      if (en !== v) el.setAttribute(a, en);
    });
    if (el.tagName === "INPUT" && (el.type === "submit" || el.type === "button") && el.value) {
      var ev = translate(el.value);
      if (ev !== el.value) el.value = ev;
    }
  }

  function walk(node) {
    if (node.nodeType === 3) return textNode(node);
    if (node.nodeType !== 1) return;
    if (SKIP[node.tagName]) return;
    attrs(node);
    for (var c = node.firstChild; c; c = c.nextSibling) walk(c);
  }

  if (L === "en") {
    var obs = new MutationObserver(function (records) {
      for (var i = 0; i < records.length; i++) {
        var r = records[i];
        if (r.type === "characterData") { seen.delete(r.target); textNode(r.target); }
        else for (var j = 0; j < r.addedNodes.length; j++) walk(r.addedNodes[j]);
      }
    });
    var start = function () {
      walk(document.body);
      obs.observe(document.body, { childList: true, subtree: true, characterData: true });
    };
    if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);

    /* اتجاه الصفحة: الأنماط كُتبت للعربية، وهذه هي المواضع التي تحتاج عكسًا في الإنجليزية. */
    var st = document.createElement("style");
    st.textContent =
      'html[dir="ltr"] .sidebar{border-left:0;border-right:1px solid var(--g-line)}' +
      'html[dir="ltr"] .nav-module{text-align:left}' +
      'html[dir="ltr"] .nav-caret{border-right:0;border-left:1.5px solid currentColor;' +
        'transform:rotate(45deg)}' +
      'html[dir="ltr"] .table th,html[dir="ltr"] .table td{text-align:left}' +
      'html[dir="ltr"] .table .num,html[dir="ltr"] .num{text-align:right}' +
      'html[dir="ltr"] .table tfoot th{text-align:left}' +
      'html[dir="ltr"] .page-head,html[dir="ltr"] .card,html[dir="ltr"] .panel{text-align:left}' +
      'html[dir="ltr"] .kpi{text-align:left}' +
      /* درج القائمة في الإنجليزية: مثبّت على اليسار، وإخفاؤه بإزاحته يسارًا.
         القاعدة الأصلية تُثبّته يمينًا وتخفيه بإزاحة يمينًا، فتغيير المرساة وحدها
         يدفعه إلى داخل الشاشة — وهذا سبب تراكب القائمة على المحتوى في الإنجليزية. */
      '@media (max-width:900px){' +
        'html[dir="ltr"] .nav-panel{right:auto;left:0;transform:translateX(-104%);' +
          'box-shadow:18px 0 40px rgba(15,23,32,.18)}' +
        'html[dir="ltr"] body.nav-open .nav-panel{transform:none}' +
      '}';
    document.head.appendChild(st);
  }

  /* مبدّل اللغة: يظهر تحت مبدّل الثيم في الشريط الجانبي. */
  function mount() {
    var foot = document.querySelector(".sidebar-foot");
    if (!foot || foot.querySelector(".lang-pick")) return;
    var box = document.createElement("div");
    box.className = "lang-pick";
    box.style.cssText = "display:flex;gap:4px;margin-top:4px;flex-wrap:wrap";
    [["ar", "عربي"], ["en", "English"]].forEach(function (p) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "btn btn-ghost" + (L === p[0] ? " btn-primary" : "");
      b.style.cssText = "font-size:10.5px;padding:2px 6px";
      b.textContent = p[1];
      b.setAttribute("data-lang-btn", p[0]);
      b.addEventListener("click", function () {
        try { localStorage.setItem(LKEY, p[0]); } catch (e) {}
        location.reload();
      });
      box.appendChild(b);
    });
    foot.appendChild(box);
  }
  var tries = 0;
  var timer = setInterval(function () {
    mount();
    if (document.querySelector(".lang-pick") || ++tries > 25) clearInterval(timer);
  }, 200);
  document.addEventListener("DOMContentLoaded", function () { setTimeout(mount, 300); });

  /* ملاحظات يبنيها البرنامج من أرقامه: قالب واحد لكل ملاحظة، والقيم تُنسَّق بلغة الواجهة. */
  var NOTES = {
    dupes: {
      ar: function (p) { return "أرقام شيكات متكررة: " + p.n + ". منها " + p.c + " شيك مسجَّل مرتين (رقم " +
        p.nums.join("، ") + " بمبلغ " + p.total + ") استُبعد من قائمة المعلّق ومن حجز السيولة، لأنه مسجَّل أيضًا كشيك مصروف. " +
        "والباقي أرقام متشابهة على شيكات مختلفة تُعرض كما هي."; },
      en: function (p) { return "Duplicate cheque numbers: " + p.n + ". Of those, " + p.c + " cheque recorded twice (no. " +
        p.nums.join(", ") + ", " + p.total + ") was excluded from the pending list and from reserved liquidity, because it is also recorded as a paid cheque. " +
        "The rest are similar numbers on different cheques and are shown as they are."; }
    }
  };
  function note(k, p) {
    var t = NOTES[k];
    if (!t) return "";
    return (L === "en" ? t.en : t.ar)(p || {});
  }

  window.T = translate;
  window.ROVEX_NOTE = note;
  window.ROVEX_I18N = { lang: L, t: translate, note: note, dict: DICT };
})();
