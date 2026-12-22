// ROVY voice — صوت → نص (Gemini) → نفس منطق assistant-ask
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const GEMINI_KEY = Deno.env.get("GEMINI_KEY") ?? Deno.env.get("GEMINI_API_KEY") ?? "";
const MODELS = (Deno.env.get("GEMINI_MODEL") ?? "gemini-3.1-flash-lite").split(",").map((m) => m.trim()).filter(Boolean);
const ASK_URL = `${SUPABASE_URL}/functions/v1/assistant-ask`;
const MAX_BYTES = 8 * 1024 * 1024;

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

const TRANSCRIBE_SYSTEM = `أنت محوّل كلام مصري إلى نص، بتشتغل جوه نظام محاسبة عربي اسمه ROVEX.
المستخدم بيتكلم عامية مصرية بسرعة، وممكن يكون في مكان شغال فيه صوت.
حوّل اللي سمعه لنص عربي مكتوب زي ما اتقال، من غير شرح ومن غير ترجمة.
ثبّت أسماء الحاجات على مصطلحات النظام: متأخرات · مبيعات · تحصيل · مصروفات · خزينة · بنوك · شيكات · عملاء · موردين · كشف حساب · تقييم عميل · فاتورة · قيد يدوي · أرصدة.
لو الكلام مش مسموع أو مش عربي، رجّع نص فاضي.
ممنوع تخترع أرقام أو أسماء مش مسموعة.`;

const SCHEMA = {
  type: "OBJECT",
  properties: { transcript: { type: "STRING" }, heard: { type: "BOOLEAN" } },
  required: ["transcript", "heard"],
};

const SUPPORTED = ["audio/mp4", "audio/m4a", "audio/x-m4a", "audio/aac", "audio/webm", "audio/ogg", "audio/opus", "audio/wav", "audio/x-wav", "audio/mpeg", "audio/mp3"];
function normMime(m: string): string | null {
  const s = (m || "").toLowerCase().split(";")[0].trim();
  if (!s) return "audio/mp4"; /* لو مفيش Content-Type نفترض آيفون */
  if (s.includes("mp4") || s.includes("m4a") || s.includes("aac") || s.includes("x-m4a")) return "audio/mp4";
  if (s.includes("webm")) return "audio/webm";
  if (s.includes("ogg") || s.includes("opus")) return "audio/ogg";
  if (s.includes("wav")) return "audio/wav";
  if (s.includes("mpeg") || s.includes("mp3")) return "audio/mp3";
  return null; /* نوع مش مدعوم — نرجّع خطأ واضح */
}

function b64FromBytes(b: Uint8Array): string {
  let out = "";
  const chunk = 0x8000;
  for (let i = 0; i < b.length; i += chunk) out += String.fromCharCode(...b.subarray(i, i + chunk));
  return btoa(out);
}

/* Whisper على Groq — بند الخصوصية نفسه (Inputs = أي بيانات مرفوعة، والاتفاقية بتمنع التدريب) */
async function transcribeGroq(bytes: Uint8Array, mime: string) {
  const GROQ_KEY = Deno.env.get("GROQ_API_KEY") ?? "";
  if (!GROQ_KEY) return { transcript: "", error: "no_groq_key" };
  const model = Deno.env.get("GROQ_STT_MODEL") ?? "whisper-large-v3-turbo";
  const ext = mime.includes("mp4") ? "m4a" : mime.includes("webm") ? "webm" : mime.includes("ogg") ? "ogg" : mime.includes("wav") ? "wav" : "mp3";
  const fd = new FormData();
  fd.append("file", new Blob([bytes], { type: mime }), "audio." + ext);
  fd.append("model", model);
  fd.append("language", "ar");
  fd.append("response_format", "verbose_json");
  fd.append("temperature", "0");
  const r = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: "Bearer " + GROQ_KEY },
    body: fd,
    signal: AbortSignal.timeout(14000),
  }).catch(() => null);
  if (!r) return { transcript: "", error: "stt_timeout" };
  const txt = await r.text();
  if (!r.ok) return { transcript: "", error: "stt_" + r.status, detail: txt.slice(0, 200) };
  try {
    const j = JSON.parse(txt);
    const text = String(j.text ?? "").trim();
    /* Whisper بيخترع جمل على الصوت اللي مش كلام — نفلترها */
    const HALLU = ["ترجمة نانسي قنقر", "شكرا للمشاهدة", "شكراً للمشاهدة", "اشترك في القناة", "ترجمة نانسي", "موسيقى"];
    const segs = Array.isArray(j.segments) ? j.segments : [];
    const noSpeech = segs.length ? Math.max(...segs.map((x: any) => Number(x.no_speech_prob ?? 0))) : 0;
    const hallu = HALLU.some((h) => text.includes(h));
    if (!text || text.length < 2 || noSpeech > 0.6 || hallu) {
      return { transcript: "", model, error: "no_speech", detail: "no_speech_prob=" + noSpeech.toFixed(2) };
    }
    return { transcript: text, model };
  } catch { return { transcript: "", error: "stt_parse", detail: txt.slice(0, 200) }; }
}

async function transcribe(data: string, mime: string) {
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: TRANSCRIBE_SYSTEM }] },
    contents: [{ role: "user", parts: [
      { text: "حوّل الصوت ده لنص. الرد JSON فيه transcript و heard." },
      { inline_data: { mime_type: mime, data } },
    ] }],
    generationConfig: { temperature: 0, maxOutputTokens: 256, responseMimeType: "application/json", responseSchema: SCHEMA, thinkingConfig: { thinkingBudget: 0 } },
  });
  let lastErr = "";
  const started = Date.now();
  const BUDGET = 22000; /* كل المحاولات مع بعض */
  for (let round = 0; round < 2; round++) {
    for (const model of MODELS) {
      const left = BUDGET - (Date.now() - started);
      if (left < 2500) break;
      try {
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_KEY },
          body,
          signal: AbortSignal.timeout(Math.min(9000, left)),
        });
        const t = await r.text();
        if (!r.ok) { lastErr = `${r.status}:${t.slice(0, 160)}`; if (r.status === 429 || r.status >= 500) continue; break; }
        const j = JSON.parse(t);
        const raw = j?.candidates?.[0]?.content?.parts?.map((p: any) => p?.text ?? "").join("") ?? "";
        const parsed = JSON.parse(raw || "{}");
        const transcript = String(parsed.transcript ?? "").trim();
        if (transcript) return { transcript, model, heard: parsed.heard !== false, attempts: round + 1 };
        lastErr = "empty_transcript";
      } catch (e) { lastErr = String((e as Error)?.message ?? e); }
    }
  }
  return { transcript: "", error: "transcribe_failed", detail: lastErr };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false, error: "POST only" }, 405);
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return json({ ok: false, transcript: "", error: "محتاج تسجيل دخول" }, 401);

  /* الصوت متوقف مؤقتًا: مفيش صوت خام يطلع لجوجل على الخطة المجانية */
  if (Deno.env.get("VOICE_ENABLED") !== "true") {
    return json({ ok: false, transcript: "", code: "voice_paused",
      error: "الصوت متوقف مؤقتًا لحد ما نفعّل الخطة المدفوعة — اكتب دلوقتي",
      hint: "اكتب سؤالك في نفس المكان، كل حاجة تانية شغالة زي ما هي." }, 503);
  }

  let audio = "";
  let mime = "audio/mp4";
  let history: unknown = [];
  let screen: unknown = null;
  let company: unknown = null;
  let typed = "";

  const ctype = (req.headers.get("Content-Type") ?? "").toLowerCase();
  try {
    if (ctype.startsWith("multipart/form-data")) {
      /* الويدجت غالبًا بيبعت FormData */
      const fd = await req.formData();
      let f: any = fd.get("audio") ?? fd.get("file") ?? fd.get("voice") ?? fd.get("blob") ?? fd.get("recording") ?? null;
      if (!f) { for (const [, v] of fd.entries()) { if (typeof v !== "string") { f = v; break; } } }
      if (f && typeof f !== "string") {
        const buf = new Uint8Array(await f.arrayBuffer());
        if (!buf.length) return json({ ok: false, transcript: "", code: "empty_audio", error: "ملف الصوت فاضي (0 بايت)" }, 400);
        if (buf.length > MAX_BYTES) return json({ ok: false, transcript: "", error: "الملف أكبر من المسموح" }, 413);
        const nm = normMime(String(f.type || fd.get("mime") || "audio/mp4"));
        if (!nm) return json({ ok: false, transcript: "", error: "نوع الصوت مش مدعوم: " + String(f.type || ""), code: "unsupported_audio_type", supported: SUPPORTED }, 415);
        audio = b64FromBytes(buf);
        mime = nm;
      }
      const h = fd.get("history"); if (typeof h === "string" && h) { try { history = JSON.parse(h); } catch { history = []; } }
      const sc = fd.get("screen"); if (typeof sc === "string" && sc) { try { screen = JSON.parse(sc); } catch { screen = sc; } }
      const co = fd.get("company"); if (typeof co === "string" && co) { try { company = JSON.parse(co); } catch { company = co; } }
      const tx = fd.get("text") ?? fd.get("question"); if (typeof tx === "string") typed = tx.trim();
      if (!audio && !typed) return json({ ok: false, transcript: "", error: "مفيش صوت في الطلب" }, 400);
    } else if (ctype.startsWith("audio/") || ctype.includes("octet-stream")) {
      const buf = new Uint8Array(await req.arrayBuffer());
      if (!buf.length) return json({ ok: false, transcript: "", code: "empty_audio", error: "ملف الصوت فاضي (0 بايت)" }, 400);
      if (buf.length > MAX_BYTES) return json({ ok: false, transcript: "", error: "الملف أكبر من المسموح" }, 413);
      const nm = normMime(ctype);
      if (!nm) return json({ ok: false, transcript: "", error: "نوع الصوت مش مدعوم: " + ctype, code: "unsupported_audio_type", supported: SUPPORTED }, 415);
      audio = b64FromBytes(buf);
      mime = nm;
    } else {
      const b: any = await req.json().catch(() => ({}));
      audio = String(b.audio ?? b.audio_base64 ?? b.data ?? "").replace(/^data:[^;]+;base64,/, "");
      const nmj = normMime(String(b.mime ?? b.mime_type ?? (audio ? "audio/mp4" : "")));
      if (!nmj) return json({ ok: false, transcript: "", error: "نوع الصوت مش مدعوم: " + String(b.mime ?? b.mime_type), code: "unsupported_audio_type", supported: SUPPORTED }, 415);
      mime = nmj;
      history = Array.isArray(b.history) ? b.history.slice(-12) : [];
      screen = b.screen ?? null;
      company = b.company ?? null;
      typed = String(b.text ?? b.question ?? "").trim();
      if (!audio && !typed) return json({ ok: false, transcript: "", error: "مفيش صوت في الطلب" }, 400);
      if (audio.length > MAX_BYTES * 1.4) return json({ ok: false, transcript: "", error: "الملف أكبر من المسموح" }, 413);
    }
  } catch {
    return json({ ok: false, transcript: "", error: "مقدرتش أقرا الصوت" }, 400);
  }

  const t0 = Date.now();
  const rid = crypto.randomUUID().slice(0, 8);
  /* مسار نصّي (اختبار/بديل لو المايك مش متاح) — نفس مسار assistant-ask */
  const trStart = Date.now();
  const useGroqStt = (Deno.env.get("STT_PROVIDER") ?? "groq").toLowerCase() === "groq";
  const bytes = audio ? Uint8Array.from(atob(audio), (c) => c.charCodeAt(0)) : new Uint8Array(0);
  const tr = typed ? { transcript: typed, model: "text", heard: true }
    : useGroqStt ? await transcribeGroq(bytes, mime) : await transcribe(audio, mime);
  const transcribe_ms = Date.now() - trStart;
  if (!tr.transcript) {
    return json({ ok: false, rid, transcript: "", heard: false, code: "transcribe_failed", error: "مسمعتش، جرّب تاني", detail: tr.detail ?? null, timings: { transcribe_ms }, audio_bytes: Math.round(audio.length * 0.75), mime, ms: Date.now() - t0 }, 422);
  }

  const today = new Date().toISOString().slice(0, 10);
  const askRes = await fetch(ASK_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: auth, apikey: Deno.env.get("SUPABASE_ANON_KEY") ?? "" },
    body: JSON.stringify({ question: tr.transcript, today, history, screen, company, via: "voice" }),
    signal: AbortSignal.timeout(20000),
  }).catch(() => null);

  if (!askRes) {
    return json({ ok: false, transcript: tr.transcript, heard: true, model: tr.model, code: "answer_timeout", error: "الرد اتأخر، جرّب تاني", rid, timings: { transcribe_ms }, ms: Date.now() - t0 }, 504);
  }
  const askText = await askRes.text().catch(() => "");
  let ask: any = null;
  try { ask = JSON.parse(askText); } catch { ask = null; }
  if (!askRes.ok) {
    /* منرجّعش كل خطأ كأنه «اتأخر» — بنقول اللي حصل بالظبط */
    const st = askRes.status;
    const code = st === 401 || st === 403 ? "unauthorized" : st >= 500 ? "ask_failed" : "ask_rejected";
    const msg = code === "unauthorized"
      ? "الجلسة انتهت — سجّل دخول تاني"
      : (ask?.error || ask?.message || "الطلب ما وصلش للرد (كود " + st + ")");
    return json({ ok: false, transcript: tr.transcript, heard: true, model: tr.model, code, upstream_status: st, error: msg, detail: askText.slice(0, 300), rid, timings: { transcribe_ms }, ms: Date.now() - t0 }, st === 401 || st === 403 ? 401 : 502);
  }
  if (!ask) {
    return json({ ok: false, transcript: tr.transcript, heard: true, model: tr.model, code: "bad_reply", error: "الرد رجع مش مقروء", detail: askText.slice(0, 300), ms: Date.now() - t0 }, 502);
  }
  return json({ ok: true, rid, transcript: tr.transcript, heard: true, model: tr.model,
    timings: { transcribe_ms, ask_ms: Date.now() - t0 - transcribe_ms }, audio_bytes: Math.round(audio.length * 0.75), mime,
    ms: Date.now() - t0, reply: ask });
});
