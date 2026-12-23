/* الشكل الرسمي للفاتورة الضريبية — مصدر واحد للتصميم.
   بيستخدمه: inv-official.html (معاينة بالرابط) و invoice-print.html (الطباعة من البرنامج).
   مفيش QR وهمي: المربع مكان محجوز وبيتملى بعد الربط بمصلحة الضرائب. */
(function () {
  var CSS = `
  :root{--ink:#0f1115;--grey:#5f6672;--line:#111;--thin:#b9bfc7;--head:#eceef1;--s4:4px;--s8:8px;--s12:12px;--s16:16px;--s24:24px;--s32:32px}
  *{box-sizing:border-box}
  .sheet{width:210mm;min-height:297mm;margin:16px auto;background:#fff;padding:12mm 12mm 16mm;position:relative;display:flex;flex-direction:column;color:var(--ink);font-family:"Cairo",sans-serif}
  .top{display:flex;justify-content:space-between;align-items:flex-start;gap:var(--s16)}
  .qr{width:26mm;height:26mm;border:1px dashed var(--grey);display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:2mm}
  .qr span{font-size:7.5px;line-height:1.6;color:var(--ink)}
  .qr em{font-style:normal;font-size:6.5px;line-height:1.5;color:var(--grey);margin-top:1mm}
  .co{text-align:right;flex:1}
  .co .n{font-size:20px;font-weight:700;line-height:1.3}
  .co .l{font-size:9.5px;color:var(--grey);line-height:1.9;margin-top:var(--s4)}
  .title{text-align:center;margin:var(--s16) 0 var(--s12)}
  .title h1{margin:0;font-size:18px;font-weight:700;letter-spacing:.2px}
  .title .s{font-size:9.5px;color:var(--grey);margin-top:2px}
  .docrow{display:flex;justify-content:center;gap:var(--s24);font-size:10px;border-top:1px solid var(--ink);border-bottom:1px solid var(--ink);padding:6px 0;margin-bottom:var(--s16);flex-wrap:wrap}
  .docrow b{direction:ltr;unicode-bidi:embed;font-weight:700}
  .boxes{display:flex;gap:var(--s12);margin-bottom:var(--s16)}
  .box{flex:1;border:1px solid var(--thin)}
  .box .h{background:var(--head);border-bottom:1px solid var(--thin);padding:5px 8px;font-size:9.5px;font-weight:700}
  .box .c{padding:8px;font-size:9.5px;line-height:1.9}
  .box .c b{font-weight:600}
  table.items{width:100%;border-collapse:collapse;font-size:9.5px;border:1px solid var(--ink)}
  table.items th,table.items td{border:1px solid var(--thin);padding:6px 7px;text-align:right;vertical-align:top}
  table.items th{background:var(--head);font-weight:700;border-bottom:1px solid var(--ink)}
  table.items td.num,table.items th.num{text-align:left;direction:ltr;white-space:nowrap}
  table.items tr{page-break-inside:avoid}
  .lower{display:flex;gap:var(--s16);margin-top:var(--s12);align-items:flex-start}
  .words{flex:1;border:1px solid var(--thin);padding:8px;font-size:9.5px}
  .words .k{font-size:9px;color:var(--grey);margin-bottom:2px}
  table.tax{width:80mm;border-collapse:collapse;font-size:9.5px}
  table.tax td{border:1px solid var(--thin);padding:5px 8px}
  table.tax td:first-child{background:var(--head);font-weight:600}
  table.tax td:last-child{direction:ltr;text-align:left;white-space:nowrap}
  table.tax tr.t td{border-top:1px solid var(--ink);font-weight:700}
  .sign{display:flex;justify-content:space-between;gap:var(--s16);margin-top:var(--s24);page-break-inside:avoid}
  .sign .b{flex:1;text-align:center;font-size:9px;color:var(--grey)}
  .sign .b .l{border-top:1px solid var(--ink);height:14mm;margin-bottom:4px}
  .note{position:absolute;left:12mm;bottom:8mm;font-size:8px;color:#9aa2ad}
  .pg{position:absolute;right:12mm;bottom:8mm;font-size:8px;color:#9aa2ad}
  .ml{border-bottom:1px solid #e3e6ea;padding:8px 0}
  .ml-t{font-size:11px;font-weight:600;line-height:1.6}
  .ml-c{font-size:9px;color:#6b7280;font-weight:400}
  .ml-g{display:grid;grid-template-columns:1fr 1fr;gap:2px 10px;margin-top:4px;font-size:10px;color:#6b7280}
  .ml-g b{color:#14181d;font-weight:600}
  .m-only{display:none}
  @media (max-width:700px){
    table.items{display:none}
    .m-only{display:block}
    .sheet{width:auto;min-height:auto;margin:8px;padding:12px}
    .top{flex-direction:row-reverse;gap:8px}
    .qr{width:22mm;height:22mm}
    .co .n{font-size:16px}
    .docrow{justify-content:flex-start;gap:8px}
    .boxes{flex-direction:column}
    .lower{flex-direction:column}
    table.tax{width:100%}
    .sign{flex-direction:column;gap:12px}
    .note,.pg{position:static;margin-top:12px;display:inline-block}
  }
  @page{size:A4 portrait;margin:0}
  @media print{
    html,body{background:#fff!important}
    .sheet{margin:0;box-shadow:none;width:auto;min-height:auto;padding:12mm 12mm 16mm}
    .bar{display:none!important}
    body > *:not(.sheet){display:none!important}
  }`;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }
  var MISS = '<span style="color:#b3261e">غير محدد</span>';
  function txt(v) { return (v == null || String(v).trim() === "") ? MISS : esc(v); }
  function ltr(v) { return (v == null || String(v).trim() === "") ? MISS : '<span dir="ltr" style="unicode-bidi:embed">' + esc(v) + '</span>'; }

  function render(d, o) {
    o = o || {};
    var m = window.ROVEX_INV.money, co = d.company || {}, t = d.totals;
    var isSup = d.kind === "supplier";
    var kindLabel = isSup ? "فاتورة مورد" : "فاتورة عميل";
    var sellerAddress = o.sellerAddress != null ? o.sellerAddress : (isSup ? d.party.address : co.address);
    var buyerAddress = o.buyerAddress != null ? o.buyerAddress : (isSup ? co.address : d.party.address);
    var rows = (d.lines || []).map(function (l) {
      return '<tr>' +
        '<td>' + esc(l.n) + '</td>' +
        '<td>' + txt(l.description) + (l.item_code ? '<div style="font-size:8px;color:#5f6672">كود الصنف: ' + esc(l.item_code) + '</div>' : '') + '</td>' +
        '<td>' + txt(l.uom) + '</td>' +
        '<td class="num">' + (l.qty == null ? "—" : m(l.qty)) + '</td>' +
        '<td class="num">' + m(l.unit_price) + '</td>' +
        '<td class="num">' + m(l.discount) + '</td>' +
        '<td class="num">' + m(l.line_total) + '</td>' +
        '</tr>';
    }).join("");

    return '' +
    '<div class="top">' +
      '<div class="qr"><span>مكان رمز الاستجابة السريعة (QR)</span><em>يُملأ آليًا بعد الربط بمصلحة الضرائب</em></div>' +
      '<div class="co">' +
        '<div class="n">' + txt(co.legal_name) + '</div>' +
        '<div class="l">' + txt(co.address) + '</div>' +
        '<div class="l">السجل التجاري: ' + ltr(co.cr_number) + ' · الرقم الضريبي: ' + ltr(co.trn) + '</div>' +
      '</div>' +
    '</div>' +
    '<div class="title"><h1>فاتورة ضريبية</h1><div class="s">صادرة طبقًا لأحكام قانون الضريبة على القيمة المضافة ولائحته التنفيذية</div></div>' +
    '<div class="docrow">' +
      '<div>رقم الفاتورة: <b>' + txt(d.no) + '</b></div>' +
      '<div>تاريخ الإصدار: <b>' + txt(d.date) + '</b></div>' +
      '<div>النوع: <b>' + kindLabel + '</b></div>' +
      '<div>العملة: <b>EGP</b></div>' +
    '</div>' +
    '<div class="boxes">' +
      '<div class="box"><div class="h">بيانات البائع</div><div class="c">' +
        'الاسم: <b>' + txt(d.sellerName) + '</b><br>' +
        'الرقم الضريبي: ' + ltr(d.sellerTrn) + '<br>' +
        'العنوان: ' + txt(sellerAddress) +
      '</div></div>' +
      '<div class="box"><div class="h">بيانات المشتري</div><div class="c">' +
        'الاسم: <b>' + txt(d.buyerName) + '</b><br>' +
        'الرقم الضريبي: ' + ltr(d.buyerTrn) + (d.party && d.party.nat ? '<br>الرقم القومي: ' + ltr(d.party.nat) : '') + '<br>' +
        'العنوان: ' + txt(buyerAddress) +
      '</div></div>' +
    '</div>' +
    '<table class="items"><thead><tr>' +
      '<th style="width:26px">م</th><th>البيان</th><th style="width:50px">الوحدة</th>' +
      '<th class="num" style="width:50px">الكمية</th><th class="num" style="width:64px">سعر الوحدة</th>' +
      '<th class="num" style="width:54px">الخصم</th><th class="num" style="width:70px">الإجمالي</th>' +
    '</tr></thead><tbody>' + rows + '</tbody></table>' +
    '<div class="m-only">' + window.ROVEX_INV.mobileList(d) + '</div>' +
    '<div class="lower">' +
      '<div class="words"><div class="k">المبلغ بالحروف</div>' + esc(d.words) + '</div>' +
      '<table class="tax">' +
        '<tr><td>الوعاء الضريبي</td><td>' + m(t.net) + '</td></tr>' +
        '<tr><td>الخصم</td><td>' + m(t.discount) + '</td></tr>' +
        '<tr><td>ضريبة القيمة المضافة (' + (t.rate == null ? "غير محددة" : m(t.rate) + "%") + ')</td><td>' + m(t.tax) + '</td></tr>' +
        '<tr class="t"><td>إجمالي الفاتورة</td><td>' + m(t.grand) + '</td></tr>' +
      '</table>' +
    '</div>' +
    '<div style="flex:1"></div>' +
    '<div class="sign">' +
      '<div class="b"><div class="l"></div>توقيع البائع</div>' +
      '<div class="b"><div class="l"></div>توقيع المشتري</div>' +
    '</div>' +
    '<div class="note">' + (o.issued ? "فاتورة ضريبية مُصدَرة" : "نموذج للاعتماد — مش فاتورة ضريبية مُصدَرة") + '</div>' +
    '<div class="pg">صفحة 1 من 1</div>';
  }

  window.ROVEX_OFFICIAL = {
    CSS: CSS,
    render: render,
    mount: function (el, d, o) {
      if (!document.getElementById("rovex-official-css")) {
        var st = document.createElement("style");
        st.id = "rovex-official-css";
        st.textContent = CSS;
        document.head.appendChild(st);
      }
      el.innerHTML = render(d, o);
    }
  };
})();
