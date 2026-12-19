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

  /* ---------- MD5: التحقق من كل عضو قبل وضعه في الملف ---------- */
  function md5hex(u8) {
    var sh = [7,12,17,22,7,12,17,22,7,12,17,22,7,12,17,22,
              5,9,14,20,5,9,14,20,5,9,14,20,5,9,14,20,
              4,11,16,23,4,11,16,23,4,11,16,23,4,11,16,23,
              6,10,15,21,6,10,15,21,6,10,15,21,6,10,15,21];
    var K = new Uint32Array(64);
    for (var i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296);
    function add(a, b) { return (a + b) & 0xFFFFFFFF; }
    var len = u8.length;
    var padded = new Uint8Array((((len + 8) >> 6) + 1) * 64);
    padded.set(u8);
    padded[len] = 0x80;
    var dv = new DataView(padded.buffer);
    var bits = len * 8;
    dv.setUint32(padded.length - 8, bits >>> 0, true);
    dv.setUint32(padded.length - 4, Math.floor(bits / 4294967296), true);
    var a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
    for (var off = 0; off < padded.length; off += 64) {
      var M = new Uint32Array(16);
      for (var j = 0; j < 16; j++) M[j] = dv.getUint32(off + j * 4, true);
      var A = a0, B = b0, C = c0, D = d0;
      for (var r = 0; r < 64; r++) {
        var F, g;
        if (r < 16) { F = (B & C) | (~B & D); g = r; }
        else if (r < 32) { F = (D & B) | (~D & C); g = (5 * r + 1) % 16; }
        else if (r < 48) { F = B ^ C ^ D; g = (3 * r + 5) % 16; }
        else { F = C ^ (B | ~D); g = (7 * r) % 16; }
        var tmp = D; D = C; C = B;
        var x = add(add(A, F), add(K[r], M[g]));
        B = add(B, ((x << sh[r]) | (x >>> (32 - sh[r]))));
        A = tmp;
      }
      a0 = add(a0, A); b0 = add(b0, B); c0 = add(c0, C); d0 = add(d0, D);
    }
    function hex(n) {
      var out = "";
      for (var i = 0; i < 4; i++) out += ((n >>> (i * 8)) & 0xFF).toString(16).padStart(2, "0");
      return out;
    }
    return hex(a0) + hex(b0) + hex(c0) + hex(d0);
  }

  /* ---------- نداء الخادم ----------
     لا نستخدم R المشترك: مهلة الرد فيه ١٥ ثانية، وdata.sql وحده يقاس ١٤ ثانية على الخادم،
     فكان سيرفض النسخة عند أول ملف كبير. هنا مهلة لكل ملف على حدة. */
  function token() {
    try {
      var s = JSON.parse(localStorage.getItem("nizam_session") || "null");
      return s && (s.access_token || s.token);
    } catch (e) { return null; }
  }
  function call(fn, args, ms) {
    var n = window.NIZAM || {};
    var tok = token() || n.anonKey;
    var ctl = (typeof AbortController !== "undefined") ? new AbortController() : null;
    var timer = null;
    if (ctl) timer = setTimeout(function () { ctl.abort(); }, ms || 120000);
    var p = fetch(n.url + "/rest/v1/rpc/" + fn, {
      method: "POST",
      signal: ctl ? ctl.signal : undefined,
      headers: {
        "apikey": n.anonKey,
        "Authorization": "Bearer " + tok,
        "Content-Type": "application/json",
        "Accept-Profile": "api",
        "Content-Profile": "api"
      },
      body: JSON.stringify(args || {})
    }).then(function (res) {
      if (timer) clearTimeout(timer);
      return res.text().then(function (txt) {
        var data = null;
        try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = txt; }
        if (!res.ok) {
          var m = (data && (data.message || data.hint || data.details)) || txt || ("HTTP " + res.status);
          throw new Error(String(m).slice(0, 300));
        }
        return data;
      });
    }, function (e) {
      if (timer) clearTimeout(timer);
      if (e && e.name === "AbortError") throw new Error("انتهت المهلة قبل وصول الرد من الخادم.");
      throw e;
    });
    return p;
  }

  /* ---------- قراءة قائمة الأعضاء ---------- */
  var REQUIRED = ["schema.sql", "data.sql", "counts.json", "README.txt", "PROOF.txt"];

  function normaliseList(resp) {
    var arr = Array.isArray(resp) ? resp
      : (resp && (resp.members || resp.files || resp.entries)) || null;
    if (!arr || !arr.length) throw new Error("قائمة ملفات النسخة لم تصل من الخادم.");
    return arr.map(function (x) {
      if (typeof x === "string") return { name: x, size: null, hash: null };
      return {
        name: x.name || x.member || x.path || "",
        size: (x.size != null) ? x.size : ((x.bytes != null) ? x.bytes : null),
        hash: x.hash || x.md5 || null,
        joined: !!(x.joined || x.is_joined),
        partCount: x.parts || x.part_count || null
      };
    }).filter(function (x) { return !!x.name; });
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

  function withRetry(fn, tries) {
    var left = tries || 2;
    function attempt() {
      return fn().catch(function (e) {
        var msg = String((e && e.message) || e);
        left--;
        if (left <= 0 || !/timeout|مهلة|57014|HTTP 5/i.test(msg)) throw e;
        return new Promise(function (r) { setTimeout(r, 1200); }).then(attempt);
      });
    }
    return attempt();
  }

  /* ---------- الجلب: قائمة، ثم عضو عضو، مع تحقق md5 لكل جزء ----------
     الأعضاء الكبيرة تصل أجزاءً باسم member.partN. نجمعها بالترتيب الرقمي ونضعها في
     الملف باسم العضو نفسه، ونتحقق من كل جزء بحجمه وبصمته قبل أن نضمّه. */
  function groupParts(list) {
    var order = [], byBase = {}, whole = {};
    list.forEach(function (m) {
      /* صف مجمّع: السيرفر ينشر فيه بصمة العضو كاملًا. لا يُنزَّل، بل يُستخدم للتحقق. */
      if (m.joined) { whole[m.name] = m; return; }
      var mm = /^(.*)\.part(\d+)$/.exec(m.name);
      var base = mm ? mm[1] : m.name;
      var part = mm ? Number(mm[2]) : 1;
      if (!byBase[base]) { byBase[base] = []; order.push(base); }
      byBase[base].push({ m: m, part: part });
    });
    return order.map(function (base) {
      var parts = byBase[base].sort(function (a, b) { return a.part - b.part; });
      return { name: base, parts: parts, whole: whole[base] || null };
    });
  }

  function joinBytes(chunks) {
    var total = 0, i;
    for (i = 0; i < chunks.length; i++) total += chunks[i].length;
    var out = new Uint8Array(total), at = 0;
    for (i = 0; i < chunks.length; i++) { out.set(chunks[i], at); at += chunks[i].length; }
    return out;
  }

  function fetchMembers(onProgress) {
    return withRetry(function () { return call("backup_member_list", {}, 90000); }, 3).then(function (resp) {
      var groups = groupParts(normaliseList(resp));
      var out = [], gi = 0, pi = 0, totalBytes = 0;
      if (onProgress) onProgress(0, groups.length, "");
      function step() {
        if (gi >= groups.length) {
          checkComplete(out);
          return { filename: fallbackName(), entries: out, bytes: totalBytes };
        }
        var g = groups[gi];
        if (pi >= g.parts.length) {
          gi++; pi = 0;
          return step();
        }
        var m = g.parts[pi].m;
        var label = g.parts.length > 1
          ? g.name + " (part " + (pi + 1) + " of " + g.parts.length + ")"
          : g.name;
        if (onProgress) onProgress(gi + 1, groups.length, label);
        return call("backup_member", { p_name: m.name }, 180000).then(function (r) {
          var text = (r && typeof r === "object" && typeof r.text === "string") ? r.text : r;
          if (typeof text !== "string") throw new Error("الملف " + m.name + " رجع بشكL غير متوقع.");
          var bytes = utf8(text);
          if (m.size != null && bytes.length !== m.size) {
            throw new Error("حجم " + m.name + " وصل " + bytes.length + " بايت بدل " + m.size + ". لم يُنزَّل شيء.");
          }
          if (m.hash) {
            var got = md5hex(bytes);
            if (got !== String(m.hash).toLowerCase()) {
              throw new Error("ملف " + m.name + " وصل تالفًا (md5 مختلف). لم يُنزَّل شيء.");
            }
          }
          (g.bytes = g.bytes || []).push(bytes);
          pi++;
          if (pi >= g.parts.length) {
            var whole = joinBytes(g.bytes);
            /* تحقق على العضو كاملًا من صف السيرفر المجمّع، لا من حسابنا وحده.
               الخادم يعيد بناء العضو الكبير أحيانًا وقت القراءة، فيصل صف مجمّع مؤقت ناقص.
               عند الاختلاف نعيد قراءة القائمة وحدها (رخيصة) ونقارن بالبايتات التي عندنا. */
            function checkWhole(row) {
              if (!row) return true;
              if (row.size != null && whole.length !== row.size) return false;
              if (row.hash) return md5hex(whole) === String(row.hash).toLowerCase();
              return true;
            }
            if (!checkWhole(g.whole)) {
              var triesLeft = 2;
              function recheck() {
                if (triesLeft-- <= 0) return Promise.reject(new Error(
                  "العضو " + g.name + " بعد التجميع " + whole.length + " بايت، والخادم يعلن حجمًا آخر. لم يُنزَّل شيء."));
                return call("backup_member_list", {}, 90000).then(function (fresh) {
                  var fr = groupParts(normaliseList(fresh)).filter(function (x) { return x.name === g.name; })[0];
                  if (checkWhole(fr && fr.whole)) return true;
                  return new Promise(function (r) { setTimeout(r, 2500); }).then(recheck);
                });
              }
              return recheck().then(function () {
                totalBytes += whole.length;
                out.push({ name: g.name, data: whole, hash: (g.whole && g.whole.hash) || null, parts: g.parts.length });
                return step();
              });
            }
            totalBytes += whole.length;
            out.push({ name: g.name, data: whole, hash: g.whole ? g.whole.hash : null, parts: g.parts.length });
          }
          return step();
        });
      }
      return step();
    });
  }

  /* ---------- الزرار ---------- */
  function download(btn, st) {
    btn.disabled = true;
    btn.textContent = "جارٍ إنشاء النسخة…";
    st.textContent = "جارٍ قراءة قائمة الملفات من الخادم… قد تأخذ عشر ثوانٍ.";
    var t0 = Date.now(), total = 0;
    return fetchMembers(function (i, n, name) {
      total = n;
      st.textContent = i === 0
        ? "جارٍ قراءة قائمة الملفات… " + n + " ملفًا."
        : "جارٍ تجميع الملفات… " + i + " من " + n + (name ? " — " + name : "");
    }).then(function (plan) {
      st.textContent = "يُضغط الملف… " + plan.entries.length + " ملفًا، " + (plan.bytes / 1048576).toFixed(1) + " ميجا خام.";
      return makeZip(plan.entries).then(function (bytes) {
        var blob = new Blob([bytes], { type: "application/zip" });
        var url = URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = url; a.download = plan.filename; document.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 4000);
        return { filename: plan.filename, bytes: bytes.length, members: plan.entries.length, zip: bytes };
      });
    }).then(function (r) {
      var secs = Math.round((Date.now() - t0) / 1000);
      var nd = new Date();
      var dstr = (nd.getDate() < 10 ? "0" : "") + nd.getDate() + "/" +
                 (nd.getMonth() < 9 ? "0" : "") + (nd.getMonth() + 1) + "/" + nd.getFullYear();
      st.textContent = "تم — نسخة بتاريخ " + dstr +
        "، حجم " + (r.bytes / 1048576).toFixed(1) + " ميجا · " + r.filename +
        " · " + r.members + " ملفًا في " + secs + " ثانية";
      window.__ROVEX_LAST_BACKUP = r;
      return r;
    }).catch(function (e) {
      var msg = String((e && e.message) || e);
      st.textContent = /Could not find the function|does not exist|schema cache|PGRST202/i.test(msg)
        ? "لم تُنشأ النسخة: خدمة النسخ الاحتياطي في الخادم لم تُفعّل بعد. لم يحدث شيء، ولا يوجد ملف نصف مكتمل."
        : "لم تُنشأ النسخة: " + msg;
      throw e;
    }).then(function (r) {
      btn.textContent = "نسخة احتياطية الآن";
      btn.disabled = false;
      return r;
    }, function (e) {
      btn.textContent = "نسخة احتياطية الآن";
      btn.disabled = false;
      throw e;
    });
  }

  window.ROVEX_BACKUP = {
    makeZip: makeZip, fetchMembers: fetchMembers, download: download,
    crc32: crc32, md5hex: md5hex, normaliseList: normaliseList, groupParts: groupParts, joinBytes: joinBytes
  };
})();
