/* نسخة احتياطية عند الطلب — تجميع فقط، لا توليد.
   الخادم (api.backup_dump) يبني كل ملف بنفس الشيفرة التي تبني النسخة اليومية،
   وهنا نجمعها في zip واحد وننزّلها. لا يوجد مُولّد ثانٍ في المتصفح. */
(function () {
  "use strict";

  /* ---------- CRC32 و DEFLATE و ZIP ---------- */
  var CRC = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(u8) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  var enc = new TextEncoder();
  function utf8(s) { return enc.encode(s); }

  function deflateRaw(u8) {
    if (typeof CompressionStream === "undefined") return Promise.resolve(null);
    try {
      var cs = new CompressionStream("deflate-raw");
      var w = cs.writable.getWriter();
      w.write(u8); w.close();
      return new Response(cs.readable).arrayBuffer().then(function (buf) {
        var out = new Uint8Array(buf);
        return out.length < u8.length ? out : null;   // ضغط يكبّر الملف لا يُستخدم
      }, function () { return null; });
    } catch (e) { return Promise.resolve(null); }
  }

  function dosTime(d) {
    return {
      time: ((d.getHours() & 31) << 11) | ((d.getMinutes() & 63) << 5) | ((d.getSeconds() / 2) & 31),
      date: (((d.getFullYear() - 1980) & 127) << 9) | (((d.getMonth() + 1) & 15) << 5) | (d.getDate() & 31)
    };
  }

  /* entries: [{name, data:Uint8Array}] بالترتيب المطلوب داخل الملف */
  function makeZip(entries, when) {
    var t = dosTime(when || new Date());
    var chunks = [], central = [], offset = 0;
    var chain = Promise.resolve();

    entries.forEach(function (e) {
      chain = chain.then(function () {
        return deflateRaw(e.data).then(function (packed) {
          var nameBytes = utf8(e.name);
          var raw = e.data, crc = crc32(raw);
          var method = packed ? 8 : 0;
          var body = packed || raw;

          var lh = new Uint8Array(30 + nameBytes.length);
          var dv = new DataView(lh.buffer);
          dv.setUint32(0, 0x04034b50, true);
          dv.setUint16(4, 20, true);
          dv.setUint16(6, 0x0800, true);      // أسماء UTF-8
          dv.setUint16(8, method, true);
          dv.setUint16(10, t.time, true);
          dv.setUint16(12, t.date, true);
          dv.setUint32(14, crc, true);
          dv.setUint32(18, body.length, true);
          dv.setUint32(22, raw.length, true);
          dv.setUint16(26, nameBytes.length, true);
          dv.setUint16(28, 0, true);
          lh.set(nameBytes, 30);
          chunks.push(lh, body);

          var ch = new Uint8Array(46 + nameBytes.length);
          var cv = new DataView(ch.buffer);
          cv.setUint32(0, 0x02014b50, true);
          cv.setUint16(4, 20, true);
          cv.setUint16(6, 20, true);
          cv.setUint16(8, 0x0800, true);
          cv.setUint16(10, method, true);
          cv.setUint16(12, t.time, true);
          cv.setUint16(14, t.date, true);
          cv.setUint32(16, crc, true);
          cv.setUint32(20, body.length, true);
          cv.setUint32(24, raw.length, true);
          cv.setUint16(28, nameBytes.length, true);
          cv.setUint32(42, offset, true);
          ch.set(nameBytes, 46);
          central.push(ch);

          offset += lh.length + body.length;
        });
      });
    });

    return chain.then(function () {
      var centralSize = central.reduce(function (n, c) { return n + c.length; }, 0);
      var eocd = new Uint8Array(22);
      var ev = new DataView(eocd.buffer);
      ev.setUint32(0, 0x06054b50, true);
      ev.setUint16(8, entries.length, true);
      ev.setUint16(10, entries.length, true);
      ev.setUint32(12, centralSize, true);
      ev.setUint32(16, offset, true);

      var out = new Uint8Array(offset + centralSize + 22);
      var p = 0;
      chunks.concat(central).forEach(function (c) { out.set(c, p); p += c.length; });
      out.set(eocd, p);
      return out;
    });
  }

  /* ---------- قراءة رد الخادم ---------- */
  var REQUIRED = ["schema.sql", "data.sql", "counts.json", "README.txt", "PROOF.txt"];

  function b64ToBytes(b64) {
    var bin = atob(String(b64).replace(/\s+/g, ""));
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function memberValue(v) {
    if (v == null) return null;
    if (typeof v === "string") return utf8(v);
    if (v.base64 || v.content_base64) return b64ToBytes(v.base64 || v.content_base64);
    if (typeof v.text === "string") return utf8(v.text);
    if (typeof v.content === "string") return utf8(v.content);
    if (typeof v.data === "string") return utf8(v.data);
    return null;
  }

  /* يحوّل أي شكل معقول إلى {filename, entries}. يُرفض الرد الناقص بدل تنزيل نصف نسخة. */
  function assemble(resp) {
    if (!resp || typeof resp !== "object") throw new Error("وصل رد فارغ من الخادم.");
    var filename = resp.filename || resp.file_name || resp.name || "";
    var m = resp.members || resp.files || resp.entries;
    var entries = [];

    if (resp.base64 || resp.content_base64) {
      return { filename: filename || fallbackName(), zip: b64ToBytes(resp.base64 || resp.content_base64) };
    }
    if (resp.url) return { filename: filename || fallbackName(), url: resp.url };

    if (Array.isArray(m)) {
      if (m.length && typeof m[0] === "string") {
        return { filename: filename || fallbackName(), names: m.slice(), token: resp.token || resp.upload_id || null };
      }
      m.forEach(function (x) {
        var bytes = memberValue(x);
        if (x && x.name && bytes) entries.push({ name: x.name, data: bytes });
      });
    } else if (m && typeof m === "object") {
      Object.keys(m).forEach(function (k) {
        var bytes = memberValue(m[k]);
        if (bytes) entries.push({ name: k, data: bytes });
      });
    }

    if (!entries.length) {
      throw new Error("الرد لا يحتوي ملفات النسخة (members). أرسل لي شكل الرد كما وصل.");
    }
    checkComplete(entries);
    return { filename: filename || fallbackName(), entries: entries };
  }

  function checkComplete(entries) {
    var have = {};
    entries.forEach(function (e) { have[e.name] = true; });
    var missing = REQUIRED.filter(function (n) { return !have[n]; });
    if (missing.length) {
      throw new Error("النسخة ناقصة: لا يوجد " + missing.join("، ") + ". لم يُنزَّل أي ملف.");
    }
  }

  function fallbackName() {
    var d = new Date();
    var p = function (n) { return (n < 10 ? "0" : "") + n; };
    return "rovex-backup-" + d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + ".zip";
  }

  /* ---------- الجلب: رد واحد، أو ملف لكل نداء ---------- */
  function fetchMembers(onProgress) {
    return R("backup_dump", {}).then(function (resp) {
      var plan = assemble(resp);
      if (plan.entries || plan.zip || plan.url) return plan;
      /* أسماء فقط: نداء لكل عضو */
      var names = plan.names, out = [], i = 0;
      function step() {
        if (i >= names.length) { checkComplete(out); return { filename: plan.filename, entries: out }; }
        var name = names[i];
        if (onProgress) onProgress(i + 1, names.length, name);
        return R("backup_dump", { p_member: name, p_token: plan.token })
          .then(function (r) {
            var bytes = memberValue(r && (r.member || r));
            if (!bytes) throw new Error("ملف " + name + " رجع فارغًا.");
            out.push({ name: name, data: bytes });
            i++; return step();
          });
      }
      return step();
    });
  }

  /* ---------- الزرار ---------- */
  function download(btn, st) {
    btn.disabled = true;
    btn.textContent = "جارٍ إنشاء النسخة…";
    st.textContent = "يُبنى الملف على الخادم بنفس شيفرة النسخة اليومية. لا تغلق الصفحة حتى ينتهي.";
    var t0 = Date.now();
    return fetchMembers(function (i, n) {
      st.textContent = "جارٍ تجميع الملفات… " + i + " من " + n;
    }).then(function (plan) {
      if (plan.zip) return plan;
      if (plan.url) { window.location.href = plan.url; return plan; }
      st.textContent = "يُضغط الملف…";
      return makeZip(plan.entries).then(function (bytes) {
        var blob = new Blob([bytes], { type: "application/zip" });
        var url = URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = url; a.download = plan.filename; document.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 4000);
        return { filename: plan.filename, bytes: bytes.length, members: plan.entries.length };
      });
    }).then(function (r) {
      var secs = Math.round((Date.now() - t0) / 1000);
      if (!r || !r.bytes) { st.textContent = "تم فتح رابط التنزيل."; return; }
      var nd = new Date();
      var dstr = (nd.getDate() < 10 ? "0" : "") + nd.getDate() + "/" +
                 (nd.getMonth() < 9 ? "0" : "") + (nd.getMonth() + 1) + "/" + nd.getFullYear();
      st.textContent = "تم — نسخة بتاريخ " + dstr +
        "، حجم " + (r.bytes / 1048576).toFixed(1) + " ميجا · " + r.filename +
        " · " + r.members + " ملفًا في " + secs + " ثانية";
    }).catch(function (e) {
      var msg = String((e && e.message) || e);
      st.textContent = /Could not find the function|does not exist|schema cache/i.test(msg)
        ? "لم تُنشأ النسخة: خدمة النسخ الاحتياطي في الخادم لم تُفعّل بعد. لم يحدث شيء، ولا يوجد ملف نصف مكتمل."
        : "لم تُنشأ النسخة: " + msg;
    }).then(function () {
      btn.textContent = "نسخة احتياطية الآن";
      btn.disabled = false;
    });
  }

  window.ROVEX_BACKUP = {
    assemble: assemble, makeZip: makeZip, fetchMembers: fetchMembers, download: download, crc32: crc32
  };
})();
