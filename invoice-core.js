/* نواة بيانات الفاتورة — مشتركة بين أشكال الطباعة التلاتة.
   بتقرا من رابط مشاركة (#d=) أو من localStorage، وبتحسب الإجماليات والتفقيط في الكود. */
(function () {
  var LS = "rovex_invoice_preview_v1";

  function fromHash() {
    try {
      var h = location.hash || "";
      if (h.indexOf("#d=") !== 0) return null;
      var bin = atob(h.slice(3));
      var pct = Array.prototype.map.call(bin, function (c) { return "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2); }).join("");
      return JSON.parse(decodeURIComponent(pct));
    } catch (e) { return null; }
  }

  function fromStore() {
    try { return JSON.parse(localStorage.getItem(LS) || "null"); } catch (e) { return null; }
  }

  var DEFAULT = {
    company: { legal_name: "", address: "", cr_number: "", trn: "", tax_rate: null, prices_include_tax: false, phone: "", email: "" },
    party: { kind: "customer", name: "", trn: "", nat: "", address: "" },
    no: "", date: "",
    lines: []
  };

  function num(x) { return (x == null || x === "" || isNaN(Number(x))) ? null : Number(x); }

  function money(n) {
    if (n == null || isNaN(Number(n))) return "—";
    return Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function tafqeet(amount) {
    var n = Math.floor(Math.abs(Number(amount) || 0));
    var fils = Math.round((Math.abs(Number(amount) || 0) - n) * 100);
    var ones = ["", "واحد", "اثنان", "ثلاثة", "أربعة", "خمسة", "ستة", "سبعة", "ثمانية", "تسعة",
      "عشرة", "أحد عشر", "اثنا عشر", "ثلاثة عشر", "أربعة عشر", "خمسة عشر", "ستة عشر", "سبعة عشر", "ثمانية عشر", "تسعة عشر"];
    var tens = ["", "", "عشرون", "ثلاثون", "أربعون", "خمسون", "ستون", "سبعون", "ثمانون", "تسعون"];
    var hundreds = ["", "مائة", "مائتان", "ثلاثمائة", "أربعمائة", "خمسمائة", "ستمائة", "سبعمائة", "ثمانمائة", "تسعمائة"];
    function under1000(x) {
      var h = Math.floor(x / 100), r = x % 100, out = [];
      if (h) out.push(hundreds[h]);
      if (r) {
        if (r < 20) out.push(ones[r]);
        else { var t = Math.floor(r / 10), u = r % 10; out.push(u ? ones[u] + " و" + tens[t] : tens[t]); }
      }
      return out.join(" و");
    }
    function group(x, name) {
      if (!x) return "";
      if (x === 1) return name === "ألف" ? "ألف" : (name === "مليون" ? "مليون" : "");
      if (x === 2) return name === "ألف" ? "ألفان" : (name === "مليون" ? "مليونان" : "");
      if (x <= 10) return under1000(x) + " " + (name === "ألف" ? "آلاف" : (name === "مليون" ? "ملايين" : ""));
      return under1000(x) + " " + name;
    }
    var millions = Math.floor(n / 1000000), thousands = Math.floor((n % 1000000) / 1000), rest = n % 1000;
    var parts = [];
    if (millions) parts.push(group(millions, "مليون"));
    if (thousands) parts.push(group(thousands, "ألف"));
    if (rest) parts.push(under1000(rest));
    var s = parts.length ? parts.join(" و") : "صفر";
    s += " جنيهًا مصريًا";
    if (fils) s += " و" + under1000(fils) + " قرشًا";
    return s + " لا غير";
  }

  function build(raw) {
    var st = raw || DEFAULT;
    var co = st.company || {};
    var party = st.party || {};
    var kind = party.kind === "supplier" ? "supplier" : "customer";
    var lines = (st.lines || []).map(function (l, i) {
      var qty = num(l.qty), price = num(l.unit_price), disc = num(l.discount) || 0;
      var total = num(l.line_total) != null ? num(l.line_total) : ((qty || 0) * (price || 0) - disc);
      return {
        n: l.line_no || i + 1, description: l.description || "", item_code: l.item_code || "",
        uom: l.uom || "", qty: qty, unit_price: price, discount: disc,
        tax_rate: num(l.tax_rate) != null ? num(l.tax_rate) : num(co.tax_rate),
        line_total: total
      };
    });
    var gross = lines.reduce(function (a, l) { return a + ((l.qty || 0) * (l.unit_price || 0)); }, 0);
    var discount = lines.reduce(function (a, l) { return a + (l.discount || 0); }, 0);
    var net = gross - discount;
    var rate = num(co.tax_rate);
    var tax = rate == null ? null : net * rate / 100;
    var grand = net + (tax || 0);
    var d = st.date || "";
    var m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(d);
    var iso = m ? m[3] + "-" + m[2] + "-" + m[1] : null;
    var dd = iso ? iso.split("-").reverse().join("/") : (d || "");

    return {
      kind: kind, company: co, party: party, lines: lines,
      no: st.no || "", date: dd, iso: iso,
      totals: { gross: gross, discount: discount, net: net, rate: rate, tax: tax, grand: grand },
      words: tafqeet(grand),
      buyerName: kind === "supplier" ? (co.legal_name || "") : (party.name || ""),
      buyerTrn: kind === "supplier" ? (co.trn || "") : (party.trn || ""),
      sellerName: kind === "supplier" ? (party.name || "") : (co.legal_name || ""),
      sellerTrn: kind === "supplier" ? (party.trn || "") : (co.trn || "")
    };
  }



  function mobileTotals(d) {
    var m = money, t = d.totals;
    var rows = [
      ["الإجمالي قبل الضريبة", m(t.gross)],
      ["الخصم", m(t.discount)],
      ["الضريبة (" + (t.rate == null ? "غير محددة" : m(t.rate) + "%") + ")", m(t.tax)],
      ["المستحق", m(t.grand)]
    ];
    return '<div class="mt-box">' + rows.map(function (r, i) {
      return '<div class="mt-row' + (i === rows.length - 1 ? " mt-due" : "") + '"><span>' + r[0] + '</span><b dir="ltr">' + r[1] + '</b></div>';
    }).join("") + '</div>';
  }

  function mobileList(d) {
    var m = money;
    return (d.lines || []).map(function (l) {
      return '<div class="ml">' +
        '<div class="ml-t">' + l.n + '. ' + (l.description || "") + (l.item_code ? ' <span class="ml-c">' + l.item_code + '</span>' : '') + '</div>' +
        '<div class="ml-g">' +
          '<span>الكمية <b dir="ltr">' + (l.qty == null ? "—" : m(l.qty)) + '</b></span>' +
          '<span>السعر <b dir="ltr">' + m(l.unit_price) + '</b></span>' +
          '<span>الخصم <b dir="ltr">' + m(l.discount) + '</b></span>' +
          '<span>الإجمالي <b dir="ltr">' + m(l.line_total) + '</b></span>' +
        '</div></div>';
    }).join("");
  }

  window.ROVEX_INV = {
    load: function () { return build(fromHash() || fromStore() || DEFAULT); },
    build: build,
    money: money,
    mobileList: mobileList,
    mobileTotals: mobileTotals,
    tafqeet: tafqeet,
    hasData: function () { return !!(fromHash() || fromStore()); }
  };
})();
