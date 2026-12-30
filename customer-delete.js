/* حذف عميل نهائي — بحمايات. الشروط كلها بتتحقق في الداتابيز (api.customer_delete_check_v1)،
   والشاشة بتعرض بس اللي راجع. الزرار مش ظاهر افتراضيًا: لازم المستخدم يدوس «خطر» الأول. */
(function () {
  var CSS = ''
    + '.cdx-wrap{display:none;margin:18px 0 4px;border-top:1px dashed #e3c4c4;padding-top:12px}'
    + '.cdx-wrap.on{display:block}'
    + '.cdx-toggle{background:none;border:0;color:#a05252;font-size:12px;cursor:pointer;padding:2px 0;text-decoration:underline}'
    + '.cdx-btn{background:#8d2f42;color:#fff;border:2px solid #7a2437;border-radius:10px;padding:8px 14px;font-weight:700;cursor:pointer}'
    + '.cdx-btn[disabled]{opacity:.5;cursor:not-allowed}'
    + '.cdx-bg{position:fixed;inset:0;background:rgba(20,10,14,.55);display:none;align-items:center;justify-content:center;z-index:9999;padding:16px}'
    + '.cdx-bg.on{display:flex}'
    + '.cdx-box{background:#fff;border-radius:14px;max-width:520px;width:100%;padding:18px 18px 14px;box-shadow:0 20px 60px rgba(0,0,0,.3);max-height:88vh;overflow:auto}'
    + '.cdx-box h3{margin:0 0 8px;color:#8d2f42;font-size:17px}'
    + '.cdx-block{background:#fdecec;border:1px solid #e7b4b4;border-radius:10px;padding:10px 12px;margin:10px 0;color:#7a2437;font-size:14px;line-height:1.7}'
    + '.cdx-ok{background:#e9f5f1;border:1px solid #9fd3c5;border-radius:10px;padding:10px 12px;margin:10px 0;color:#0b6f61;font-size:14px}'
    + '.cdx-box input{width:100%;padding:9px 10px;border:1px solid #cbd5d1;border-radius:9px;font:inherit;margin-top:6px}'
    + '.cdx-acts{display:flex;gap:8px;justify-content:flex-end;margin-top:12px}'
    + '.cdx-note{font-size:12px;color:#6b7280;margin-top:6px}';

  function style() {
    if (document.getElementById('cdx-style')) return;
    var s = document.createElement('style'); s.id = 'cdx-style'; s.textContent = CSS;
    document.head.appendChild(s);
  }
  function money(v) {
    var n = Number(v || 0);
    return n.toLocaleString('ar-EG', { maximumFractionDigits: 2 });
  }
  function label(b) {
    var n = Number(b.n || 0), a = Number(b.amount || 0);
    if (b.code === 'collections') return 'عليه تحصيلات بـ' + money(a) + (n > 1 ? ' (' + n + ' تحصيل)' : '');
    if (b.code === 'invoices') return n + ' فاتورة' + (a ? ' بـ' + money(a) : '');
    if (b.code === 'journal') return n + ' قيد في الدفتر' + (a ? ' (رصيد ' + money(a) + ')' : '');
    if (b.code === 'adjustments') return n + ' تسوية/خصم' + (a ? ' بـ' + money(a) : '');
    if (b.code === 'weekly_control') return 'بيانات التزام أسبوعي';
    if (b.code === 'weekly_due') return 'مستحق أسبوعي يدوي';
    if (b.code === 'ar_1120') return 'رصيده في ١١٢٠ = ' + money(a);
    if (b.code === 'overdue') return 'متأخرات في التقرير = ' + money(a);
    return b.code;
  }

  function build() {
    style();
    if (document.getElementById('cdxBg')) return;
    var d = document.createElement('div');
    d.id = 'cdxBg'; d.className = 'cdx-bg';
    d.innerHTML = '<div class="cdx-box" role="dialog" aria-modal="true">'
      + '<h3>حذف عميل نهائي</h3>'
      + '<div id="cdxBody"></div>'
      + '<div class="cdx-acts"><button class="btn btn-ghost" type="button" id="cdxCancel">إلغاء</button>'
      + '<button class="cdx-btn" type="button" id="cdxGo" disabled>احذف نهائي</button></div></div>';
    document.body.appendChild(d);
    d.addEventListener('click', function (e) { if (e.target === d) close(); });
    document.getElementById('cdxCancel').addEventListener('click', close);
  }
  function close() { var b = document.getElementById('cdxBg'); if (b) b.classList.remove('on'); }
  var CUR = null;

  async function open(id, name) {
    build();
    CUR = { id: id, name: name };
    var bg = document.getElementById('cdxBg'), body = document.getElementById('cdxBody'), go = document.getElementById('cdxGo');
    body.innerHTML = '<p class="cdx-note">بنتحقق من حركات العميل…</p>';
    go.disabled = true; go.style.display = 'none';
    bg.classList.add('on');
    var chk;
    try { chk = await rpc('customer_delete_check_v1', { p_customer: id }); }
    catch (e) { body.innerHTML = '<div class="cdx-block">مش عارفين نتحقق: ' + (e && (e.message || e.hint) || e) + '</div>'; return; }
    var nm = (chk && chk.name) || name || '';
    CUR.name = nm;
    if (!chk || !chk.deletable) {
      var bl = (chk && chk.blockers) || [];
      var lines = bl.map(function (b) { return '<li>' + label(b) + '</li>'; }).join('');
      body.innerHTML = '<div class="cdx-block"><b>مش ممكن نحذف «' + nm + '»:</b><ul style="margin:6px 0 0;padding-inline-start:18px">'
        + (lines || '<li>عليه حركات</li>') + '</ul>'
        + '<div class="cdx-note">الحذف بيتقفل طول ما فيه أي حركة. الأنسب: <b>دمج مع عميل تاني</b> بدل الحذف.</div></div>';
      return;
    }
    body.innerHTML = '<div class="cdx-ok">مفيش أي حركة على «' + nm + '» — رصيده ١١٢٠ = ٠ ومتأخراته = ٠.</div>'
      + '<p class="cdx-note">اكتب اسم العميل بالحرف للتأكيد:</p><input id="cdxName" autocomplete="off" placeholder="' + nm.replace(/"/g, '&quot;') + '">';
    var inp = document.getElementById('cdxName');
    go.style.display = '';
    function sync() { go.disabled = (inp.value || '').trim() !== String(nm).trim(); }
    inp.addEventListener('input', sync); sync();
    go.onclick = async function () {
      if (go.disabled) return;
      go.disabled = true; go.textContent = 'بيحذف…';
      try {
        await rpc('customer_delete_v1', { p_customer: CUR.id, p_confirm_name: inp.value });
        body.innerHTML = '<div class="cdx-ok">اتحذف نهائي: «' + nm + '» — العملية مسجّلة.</div>';
        setTimeout(function () { location.href = 'customers.html'; }, 1400);
      } catch (e) {
        body.innerHTML = '<div class="cdx-block">الحذف اتمنع: ' + (e && (e.message || e.hint) || e) + '</div>';
      } finally { go.textContent = 'احذف نهائي'; }
    };
  }

  /* بيرسم بلوك «خطر» جوه أي حاوية: زرار مخفي ورا رابط صغير */
  window.rovDeleteBlock = function (host, id, name) {
    if (!host || !id) return;
    var w = document.createElement('div');
    w.className = 'cdx-wrap';
    w.innerHTML = '<button class="cdx-toggle" type="button">خطر: حذف العميل نهائي…</button>'
      + '<div style="margin-top:8px"><button class="cdx-btn" type="button" disabled>حذف نهائي</button></div>';
    host.appendChild(w);
    var t = w.querySelector('.cdx-toggle'), b = w.querySelector('.cdx-btn');
    t.addEventListener('click', function () { w.classList.toggle('on'); });
    b.addEventListener('click', function () { open(id, name); });
  };
  window.rovDeleteCustomer = open;
})();
