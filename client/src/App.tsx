import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "./SafeAreaTopScrim";
import { supabase } from "./supabase";
import type { Session } from "@supabase/supabase-js";
import { api, type ApiResponse } from "./api";
import { ALL_LANGUAGES, STAGES, type Language, type Stage } from "./data";
import { getLessonContent, vocabPool, phrasePool, grammarExplain, lessonDisplayTitle } from "./lesson";

type State = ApiResponse<typeof api, "getState">;
type ProgressRow = State["progress"][number];

type LegalPage = "privacy" | "terms" | "about" | "contact";
type View =
  | { kind: "home" }
  | { kind: "language"; id: string }
  | { kind: "lesson"; id: string; stageId: string; lessonIndex: number }
  | { kind: "legal"; page: LegalPage }
  | { kind: "publish" };

// الدومين الحي الفعلي (كان faseeh.example — كان يكتب canonical خاطئًا بعد تحميل التطبيق)
const SITE_PLACEHOLDER = "https://learnfaseeh.vercel.app";
function normalizeDomain(input: string): string {
  const t = input.trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  return t ? `https://${t}` : SITE_PLACEHOLDER;
}
function downloadText(filename: string, content: string, mime = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function buildSitemap(base: string): string {
  const urls: string[] = [`${base}/`, `${base}/languages`];
  for (const p of ["privacy", "terms", "about", "contact"]) urls.push(`${base}/${p}`);
  for (const l of ALL_LANGUAGES) {
    urls.push(`${base}/languages/${l.id}`);
    for (const s of STAGES) urls.push(`${base}/languages/${l.id}/${s.id}`);
  }
  const body = urls.map((u, i) => `  <url><loc>${u}</loc><changefreq>${i === 0 ? "weekly" : "monthly"}</changefreq><priority>${i === 0 ? "1.0" : u.includes("/languages/") && u.split("/").length === 5 ? "0.8" : "0.5"}</priority></url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}
function buildRobots(base: string): string {
  return `User-agent: *\nAllow: /\n\nSitemap: ${base}/sitemap.xml\n`;
}
function buildManifest(): string {
  return JSON.stringify({ name: "فصيح — تعلّم ٨٠ لغة من الحروف حتى C2", short_name: "فصيح", description: "٢٤٠٨٠٠٠ درس تفاعلي صوتي في ٨٠ لغة، من التأسيس حتى C2 وفق CEFR.", lang: "ar", dir: "rtl", start_url: "/", scope: "/", display: "standalone", background_color: "#FFFBF0", theme_color: "#0B6B4F", icons: [{ src: "/favicon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }] }, null, 2);
}
function buildVercelJson(): string {
  // الصفحات الثابتة الحقيقية (about/privacy/terms/contact و languages/<id>[/<stage>])
  // تُقدَّم من نظام الملفات مع cleanUrls — لا rewrites لها حتى لا تعود قشرة SPA رقيقة.
  return JSON.stringify({ $schema: "https://openapi.vercel.sh/vercel.json", buildCommand: "bun run build", installCommand: "bun install", outputDirectory: "client/dist", cleanUrls: true, trailingSlash: false, rewrites: [{ source: "/publish", destination: "/index.html" }], headers: [{ source: "/(.*)", headers: [{ key: "X-Content-Type-Options", value: "nosniff" }, { key: "X-Frame-Options", value: "SAMEORIGIN" }, { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }] }, { source: "/ads.txt", headers: [{ key: "Content-Type", value: "text/plain; charset=utf-8" }] }, { source: "/sitemap.xml", headers: [{ key: "Content-Type", value: "application/xml; charset=utf-8" }] }, { source: "/robots.txt", headers: [{ key: "Content-Type", value: "text/plain; charset=utf-8" }] }] }, null, 2);
}
function buildEnvExample(base: string): string {
  return `# فصيح — انسخ إلى .env.local ولا ترفع القيم الحقيقية إلى GitHub\nVITE_SITE_URL=${base}\nNEXT_PUBLIC_SITE_URL=${base}\nNEXT_PUBLIC_SUPABASE_URL=\nNEXT_PUBLIC_SUPABASE_ANON_KEY=\nSUPABASE_SERVICE_ROLE_KEY=\nDATABASE_URL=\nNEXTAUTH_URL=${base}\nNEXTAUTH_SECRET=\nNEXT_PUBLIC_GOOGLE_SITE_VERIFICATION=\n`;
}
function buildReadme(base: string): string {
  return `# فصيح — دليل النشر على Vercel و Google\n\nالدومين الحالي: ${base} (استبدله بالدومين النهائي)\n\n## خطوات النشر\n1. أنشئ مستودع GitHub وارفع المشروع (git push).\n2. Vercel > Add New > Project > Import المستودع > Deploy (Build: bun run build — Output: client/dist).\n3. Vercel > Settings > Domains: أضف دومينك واتبع DNS.\n4. الدومين الحي الحالي learnfaseeh.vercel.app مضبوط في index.html و robots.txt و sitemap.xml والصفحات الثابتة؛ عند شراء دومين نهائي حدّثه فيها كلها (scripts/generate-static-content.ts يعيد توليد الصفحات الثابتة).\n5. قاعدة خارجية + تسجيل دخول: Supabase أو Vercel Postgres (انظر .env.example) — نسخة Muse وحدها لا تكفي على Vercel.\n6. Google Search Console: أضف الدومين، تحقق من الملكية، أرسل sitemap.xml.\n\n## أمان\nلا تشارك كلمة مرور أو كود تحقق مع أي شخص أو أداة. الربط يتم من صفحات Vercel/GitHub الرسمية وأنت مسجّل بنفسك.\n`;
}

/* ------------------------------ محرك النطق ------------------------------
   إصلاح الصوتيات: النسخة القديمة كانت تنشئ النطق بلا اختيار صوت فعلي،
   وتلغي أي نطق سابق ثم تنطق في نفس اللحظة — وهو ما يُسكت الصوت تمامًا
   على متصفحات الجوال وواجهات التطبيقات. المحرك الجديد:
   ١) يختار صوتًا حقيقيًا مطابقًا للغة (الأصوات تُحمَّل لا تزامنيًا).
   ٢) ينتظر لحظة بعد الإلغاء قبل النطق حتى لا يُلغى النطق الجديد نفسه.
   ٣) يبقي النطق حيًّا (resume) ويراقب بدء التشغيل ويعيد المحاولة عند
      إسقاط المتصفح للنطق بصمت.
   ٤) يعرض حالة الصوت للمستخدم بدل الفشل الصامت. */

type AudioStatus = "idle" | "speaking" | "unavailable";
type AudioListener = (s: AudioStatus) => void;
const audioListeners = new Set<AudioListener>();

function setAudioStatus(s: AudioStatus) {
  audioListeners.forEach((fn) => fn(s));
}

function onAudioStatus(fn: AudioListener): () => void {
  audioListeners.add(fn);
  return () => {
    audioListeners.delete(fn);
  };
}

function getSynth(): SpeechSynthesis | null {
  try {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
    return window.speechSynthesis;
  } catch {
    return null;
  }
}

let cachedVoices: SpeechSynthesisVoice[] = [];
let voicesHooked = false;

function refreshVoices() {
  const synth = getSynth();
  if (!synth) return;
  try {
    const v = synth.getVoices();
    if (v.length > 0) cachedVoices = v;
  } catch {
    /* تجاهل */
  }
}

function hookVoices() {
  const synth = getSynth();
  if (!synth || voicesHooked) return;
  voicesHooked = true;
  refreshVoices();
  try {
    synth.onvoiceschanged = refreshVoices;
  } catch {
    /* تجاهل */
  }
}

function pickVoice(lang: string): SpeechSynthesisVoice | undefined {
  hookVoices();
  refreshVoices();
  if (cachedVoices.length === 0) return undefined;
  const norm = (s: string) => s.toLowerCase().replace(/_/g, "-");
  const want = norm(lang);
  const primary = want.split("-")[0] ?? want;
  return (
    cachedVoices.find((v) => norm(v.lang) === want) ??
    cachedVoices.find((v) => (norm(v.lang).split("-")[0] ?? "") === primary)
  );
}

let speakTimer: number | undefined;
let speakGen = 0;

function clearSpeakTimer() {
  if (speakTimer !== undefined) {
    window.clearTimeout(speakTimer);
    speakTimer = undefined;
  }
}

function makeUtterance(
  text: string,
  lang: string,
  rate: number,
  gen: number,
  onDone: (failed: boolean) => void,
): SpeechSynthesisUtterance {
  const synth = getSynth();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  u.rate = rate;
  u.pitch = 1;
  const voice = pickVoice(lang);
  if (voice) u.voice = voice;
  let started = false;
  let finished = false;
  const finish = (failed: boolean) => {
    if (finished) return;
    finished = true;
    if (gen === speakGen) onDone(failed);
  };
  const done = () => finish(false);
  const fail = () => finish(true);
  u.onstart = () => {
    started = true;
  };
  u.onend = done;
  u.onerror = done;
  // حارس البدء: بعض المتصفحات تُسقط النطق بصمت فلا يبدأ أبدًا ولا يطلق
  // أي حدث. عندها نعيد المحاولة مرة واحدة بلا صوت محدد، وإن فشلت أيضًا
  // نُعلم المستخدم بدل الصمت.
  window.setTimeout(() => {
    if (gen !== speakGen || started || finished || !synth) return;
    if (synth.speaking || synth.pending) return;
    const retry = new SpeechSynthesisUtterance(text);
    retry.lang = lang;
    retry.rate = rate;
    let retryStarted = false;
    retry.onstart = () => {
      retryStarted = true;
    };
    retry.onend = done;
    retry.onerror = fail;
    try {
      synth.speak(retry);
      if (synth.paused) synth.resume();
    } catch {
      fail();
      return;
    }
    window.setTimeout(() => {
      if (gen !== speakGen || retryStarted || finished) return;
      if (!synth.speaking && !synth.pending) {
        fail();
      }
    }, 2500);
  }, 1800);
  return u;
}

function speak(text: string, lang: string, rate = 0.82) {
  const synth = getSynth();
  const clean = text.trim();
  if (!synth) {
    setAudioStatus("unavailable");
    return;
  }
  if (!clean) return;
  hookVoices();
  speakGen++;
  const gen = speakGen;
  clearSpeakTimer();
  try {
    synth.cancel();
  } catch {
    /* تجاهل */
  }
  setAudioStatus("speaking");
  // مهلة قصيرة بعد الإلغاء: النطق فور الإلغاء في نفس اللحظة يُلغى هو أيضًا
  // على Chrome وأندرويد، فلا يخرج أي صوت.
  speakTimer = window.setTimeout(() => {
    if (gen !== speakGen) return;
    try {
      synth.speak(
        makeUtterance(clean, lang, rate, gen, (failed) =>
          setAudioStatus(failed ? "unavailable" : "idle"),
        ),
      );
      if (synth.paused) synth.resume();
    } catch {
      setAudioStatus("unavailable");
    }
  }, 90);
}

function speakAll(texts: string[], lang: string, rate = 0.82) {
  const synth = getSynth();
  const list = texts.map((t) => t.trim()).filter((t) => t.length > 0);
  if (!synth) {
    setAudioStatus("unavailable");
    return;
  }
  if (list.length === 0) return;
  hookVoices();
  speakGen++;
  const gen = speakGen;
  clearSpeakTimer();
  try {
    synth.cancel();
  } catch {
    /* تجاهل */
  }
  setAudioStatus("speaking");
  let idx = 0;
  const next = () => {
    if (gen !== speakGen) return;
    if (idx >= list.length) {
      setAudioStatus("idle");
      return;
    }
    const text = list[idx] ?? "";
    idx++;
    try {
      synth.speak(
        makeUtterance(text, lang, rate, gen, (failed) => {
          if (failed) {
            setAudioStatus("unavailable");
            return;
          }
          next();
        }),
      );
      if (synth.paused) synth.resume();
    } catch {
      setAudioStatus("unavailable");
    }
  };
  speakTimer = window.setTimeout(next, 90);
}

function stopSpeak() {
  speakGen++;
  clearSpeakTimer();
  const synth = getSynth();
  if (synth) {
    try {
      synth.cancel();
    } catch {
      /* لا شيء */
    }
  }
  setAudioStatus("idle");
}

type SpeechRec = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function startListening(lang: string, onText: (t: string) => void, onFail: () => void) {
  const w = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!Ctor) {
    onFail();
    return;
  }
  try {
    const rec = new Ctor();
    rec.lang = lang;
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      const t = e.results[0]?.[0]?.transcript ?? "";
      if (t) onText(t);
    };
    rec.onerror = onFail;
    rec.start();
  } catch {
    onFail();
  }
}

function Logo({ size = 56 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="شعار فصيح">
      <rect x="2" y="2" width="60" height="60" rx="16" fill="#0B6B4F" />
      <text
        x="30"
        y="46"
        textAnchor="middle"
        fontSize="34"
        fontWeight="700"
        fill="#FFFBF0"
        fontFamily="Amiri, serif"
      >
        ف
      </text>
      <circle cx="41" cy="14" r="3.4" fill="#D97706" />
      <circle cx="50" cy="20" r="2.4" fill="#E4572E" />
      <circle cx="47" cy="9" r="1.8" fill="#FFFBF0" />
    </svg>
  );
}

const key = (lang: string, stage: string, idx: number) => `${lang}:${stage}:${idx}`;
const LESSONS_PER_STAGE = 4300;
const TOTAL_PER_LANG = STAGES.length * LESSONS_PER_STAGE;

function langProgress(progress: ProgressRow[], langId: string) {
  return progress.filter((r) => r.languageCode === langId).length;
}

function stageProgress(progress: ProgressRow[], langId: string, stageId: string) {
  return progress.filter((r) => r.languageCode === langId && r.stage === stageId).length;
}

function computeStreak(progress: ProgressRow[]): number {
  const days = new Set(
    progress.map((r) => {
      const d = new Date(r.completedAt);
      return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    }),
  );
  let streak = 0;
  const cursor = new Date();
  const fmt = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  if (!days.has(fmt(cursor))) cursor.setDate(cursor.getDate() - 1);
  while (days.has(fmt(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/* ------------------------------ تسجيل الدخول والمزامنة ------------------------------
   Supabase Auth (رابط دخول بالبريد) + مزامنة التقدّم بين الأجهزة.
   يُحفَظ التقدّم محليًا دائمًا (localStorage)؛ وعند تسجيل الدخول يُزامَن أيضًا
   مع جدول user_progress في Supabase (انظر api.ts و SUPABASE-SYNC-NOTES.md).
   أُعيد تطبيق هذا المكوّن بعد كل نسخ لـ App.tsx من الأرتيفكت. */
function AuthBox({ session }: { session: Session | null }) {
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const sendLink = async () => {
    const addr = email.trim();
    if (!addr || !addr.includes("@")) { setErr("اكتب بريدًا إلكترونيًا صحيحًا."); return; }
    setSending(true); setErr(null); setSent(null);
    const { error } = await supabase.auth.signInWithOtp({
      email: addr,
      options: { emailRedirectTo: window.location.origin },
    });
    setSending(false);
    if (error) setErr("تعذّر إرسال الرابط، حاول مرة أخرى.");
    else setSent("تم إرسال رابط الدخول إلى بريدك.");
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-3 lg:max-w-5xl">
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
        {session ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate text-sm font-bold">{session.user.email}</div>
              <div className="text-xs font-medium text-[var(--dim)]">تقدّمك يتزامن بين أجهزتك</div>
            </div>
            <button
              type="button"
              onClick={() => supabase.auth.signOut()}
              className="rounded-full border border-[var(--border)] px-3 py-1.5 text-xs font-bold"
            >
              تسجيل الخروج
            </button>
          </div>
        ) : (
          <div>
            <div className="text-sm font-bold">سجّل دخولك ليُحفَظ تقدّمك على كل أجهزتك</div>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
              <input
                type="email"
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") void sendLink(); }}
                placeholder="بريدك الإلكتروني"
                aria-label="البريد الإلكتروني"
                className="min-w-0 flex-1 rounded-full border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={() => void sendLink()}
                disabled={sending}
                className="rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
              >
                {sending ? "جارٍ الإرسال…" : "أرسل رابط الدخول"}
              </button>
            </div>
            {sent && <div className="mt-2 text-xs font-bold text-[var(--accent)]">{sent}</div>}
            {err && <div className="mt-2 text-xs font-bold text-[#b91c1c]">{err}</div>}
          </div>
        )}
      </div>
    </div>
  );
}

export function App() {
  const queryClient = useQueryClient();
  // روابط أدلة اللغات الثابتة تفتح التطبيق على اللغة نفسها: /?lang=en
  const [view, setView] = useState<View>(() => {
    try {
      const id = new URLSearchParams(window.location.search).get("lang");
      if (id && ALL_LANGUAGES.some((l) => l.id === id)) return { kind: "language", id };
    } catch { /* تجاهل */ }
    return { kind: "home" };
  });
  const [tab, setTab] = useState<"home" | "mine" | "progress">("home");
  const [notice, setNotice] = useState<string | null>(null);
  const [audio, setAudio] = useState<AudioStatus>("idle");
  const [session, setSession] = useState<Session | null>(null);

  // جلسة Supabase: عند تسجيل الدخول/الخروج أعد تحميل التقدّم وادمجه مع السحابة
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      void queryClient.invalidateQueries({ queryKey: ["state"] });
    });
    return () => listener.subscription.unsubscribe();
  }, [queryClient]);

  // تهيئة أصوات النطق مبكرًا (تُحمَّل لا تزامنيًا في أغلب المتصفحات)
  // وتجهيزها عند أول لمسة حتى يعمل أول زر صوت يضغطه المتعلم.
  useEffect(() => {
    const off = onAudioStatus((s) => setAudio(s));
    hookVoices();
    const warm = () => hookVoices();
    window.addEventListener("pointerdown", warm);
    return () => {
      off();
      window.removeEventListener("pointerdown", warm);
    };
  }, []);

  const stateQ = useQuery({ queryKey: ["state"], queryFn: () => api.getState({}) });
  const state: State = stateQ.data ?? { progress: [], favorites: [], enrolled: [] };
  const completed = useMemo(
    () => new Set(state.progress.map((r) => key(r.languageCode, r.stage, r.lessonIndex))),
    [state.progress],
  );
  const xp = state.progress.length * 10;
  const streak = useMemo(() => computeStreak(state.progress), [state.progress]);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });
  const onErr = () => setNotice("حدث خطأ أثناء الحفظ، حاول مرة أخرى.");

  const toggleLessonM = useMutation({
    mutationFn: async (args: { languageCode: string; stage: string; lessonIndex: number }) =>
      await api.toggleLesson(args),
    onSuccess: invalidate,
    onError: onErr,
  });
  const toggleFavM = useMutation({
    mutationFn: async (languageCode: string) => await api.toggleFavorite({ languageCode }),
    onSuccess: invalidate,
    onError: onErr,
  });
  const enrollM = useMutation({
    mutationFn: async (languageCode: string) => await api.enroll({ languageCode }),
    onSuccess: invalidate,
    onError: onErr,
  });
  const resetM = useMutation({
    mutationFn: async (languageCode: string) => await api.resetLanguageProgress({ languageCode }),
    onSuccess: invalidate,
    onError: onErr,
  });

  const openLanguage = (id: string) => {
    setView({ kind: "language", id });
    window.scrollTo({ top: 0 });
  };
  const openLegal = (page: LegalPage) => { setView({ kind: "legal", page }); window.scrollTo({ top: 0 }); };
  const openPublish = () => { setView({ kind: "publish" }); window.scrollTo({ top: 0 }); };

  // SEO ديناميكي: عنوان ووصف و canonical و OG لكل شاشة (يُفهرس عند النشر كـ SPA مع prerender اختياري)
  useEffect(() => {
    const setMeta = (name: string, content: string, prop = false) => {
      const sel = prop ? `meta[property="${name}"]` : `meta[name="${name}"]`;
      let el = document.head.querySelector<HTMLMetaElement>(sel);
      if (!el) { el = document.createElement("meta"); if (prop) el.setAttribute("property", name); else el.setAttribute("name", name); document.head.appendChild(el); }
      el.setAttribute("content", content);
    };
    let title = "فصيح | تعلّم ٨٠ لغة من الحروف حتى C2 — ٢٤٠٨٠٠٠ درس تفاعلي";
    let desc = "فصيح — منصّة عربية لتعلّم أشهر ٨٠ لغة من الحرف الأول حتى C2 وفق CEFR. ٢٤٠٨٠٠٠ درس تفاعلي صوتي.";
    let path = "/";
    if (view.kind === "language") {
      const l = ALL_LANGUAGES.find((x) => x.id === view.id);
      if (l) { title = `تعلّم ${l.nameAr} (${l.english}) من الصفر حتى C2 | فصيح`; desc = `تعلّم ${l.nameAr} من الحروف حتى C2: ٣٠١٠٠ درس تفاعلي صوتي، أبجدية ${l.script}، قواعد CEFR كاملة وشرح بالعربية. ${l.speakers} متحدث — ${l.region}.`; path = `/languages/${l.id}`; }
    } else if (view.kind === "lesson") {
      const l = ALL_LANGUAGES.find((x) => x.id === view.id); const s = STAGES.find((x) => x.id === view.stageId);
      if (l && s) { title = `${l.nameAr} — ${s.label} الدرس ${view.lessonIndex + 1}: ${lessonDisplayTitle(l, s, view.lessonIndex)} | فصيح`; desc = `درس ${l.nameAr} مستوى ${s.label} (${s.titleAr}): مفردات وعبارات وقواعد واستماع ونطق تفاعلي بالعربية.`; path = `/languages/${l.id}/${s.id}`; }
    } else if (view.kind === "legal") {
      const titles: Record<LegalPage, string> = { privacy: "سياسة الخصوصية | فصيح", terms: "الشروط والأحكام | فصيح", about: "من نحن | فصيح", contact: "تواصل معنا | فصيح" };
      title = titles[view.page]; desc = title + " — فصيح منصّة تعلّم ٨٠ لغة من الحروف حتى C2."; path = `/${view.page}`;
    } else if (view.kind === "publish") { title = "الجاهزية للنشر على Vercel و Google | فصيح"; desc = "قائمة تحقق النشر، ملفات SEO للتنزيل، وخطوات Vercel و Search Console لفصيح."; path = "/publish"; }
    document.title = title;
    setMeta("description", desc);
    setMeta("og:title", title, true); setMeta("og:description", desc, true);
    setMeta("twitter:title", title); setMeta("twitter:description", desc);
    let canon = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canon) { canon = document.createElement("link"); canon.setAttribute("rel", "canonical"); document.head.appendChild(canon); }
    canon.setAttribute("href", `${SITE_PLACEHOLDER}${path}`);
    // JSON-LD ديناميكي لصفحات اللغات
    const old = document.getElementById("fsyh-dynamic-jsonld"); if (old) old.remove();
    if (view.kind === "language") {
      const l = ALL_LANGUAGES.find((x) => x.id === view.id);
      if (l) {
        const sc = document.createElement("script"); sc.id = "fsyh-dynamic-jsonld"; sc.type = "application/ld+json";
        sc.textContent = JSON.stringify({ "@context": "https://schema.org", "@type": "Course", name: `تعلّم ${l.nameAr} من الصفر حتى C2`, description: desc, provider: { "@type": "Organization", name: "فصيح" }, inLanguage: "ar", hasCourseInstance: STAGES.map((s) => ({ "@type": "CourseInstance", name: `${s.label} — ${s.titleAr}`, courseMode: "online" })) });
        document.head.appendChild(sc);
      }
    }
  }, [view]);

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]" dir="rtl" lang="ar">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <AuthBox session={session} />

      {view.kind === "home" && (
        <HomeView
          tab={tab}
          state={state}
          completed={completed}
          xp={xp}
          streak={streak}
          loading={stateQ.isPending}
          onOpen={openLanguage}
          onToggleFav={(id) => toggleFavM.mutate(id)}
          onOpenLegal={openLegal}
          onOpenPublish={openPublish}
        />
      )}

      {view.kind === "legal" && (
        <LegalView page={view.page} onBack={() => setView({ kind: "home" })} onOpenLegal={openLegal} />
      )}

      {view.kind === "publish" && (
        <PublishView state={state} onBack={() => setView({ kind: "home" })} onOpenLegal={openLegal} />
      )}

      {view.kind === "language" && (
        <LanguageView
          lang={ALL_LANGUAGES.find((l) => l.id === view.id) ?? ALL_LANGUAGES[0]!}
          state={state}
          completed={completed}
          onBack={() => setView({ kind: "home" })}
          onToggleFav={(id) => toggleFavM.mutate(id)}
          onEnroll={(id) => enrollM.mutate(id)}
          onReset={(id) => resetM.mutate(id)}
          onOpenLesson={(stageId, lessonIndex) =>
            setView({ kind: "lesson", id: view.id, stageId, lessonIndex })
          }
        />
      )}

      {view.kind === "lesson" && (
        <LessonView
          lang={ALL_LANGUAGES.find((l) => l.id === view.id) ?? ALL_LANGUAGES[0]!}
          stage={STAGES.find((s) => s.id === view.stageId) ?? STAGES[0]!}
          lessonIndex={view.lessonIndex}
          isCompleted={completed.has(key(view.id, view.stageId, view.lessonIndex))}
          onBack={() => setView({ kind: "language", id: view.id })}
          onToggleComplete={() =>
            toggleLessonM.mutate({
              languageCode: view.id,
              stage: view.stageId,
              lessonIndex: view.lessonIndex,
            })
          }
        />
      )}

      {view.kind === "home" && (
        <nav
          aria-label="التنقل الرئيسي"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--surface)] pb-safe"
        >
          <div className="mx-auto grid max-w-xl grid-cols-3">
            {(
              [
                { id: "home", label: "الرئيسية", icon: "🏠" },
                { id: "mine", label: "لغاتي", icon: "📚" },
                { id: "progress", label: "تقدّمي", icon: "🏆" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                aria-label={t.label}
                aria-current={tab === t.id}
                onClick={() => setTab(t.id)}
                className={`flex flex-col items-center gap-0.5 py-2.5 text-xs font-bold ${
                  tab === t.id ? "text-[var(--accent)]" : "text-[var(--dim)]"
                }`}
              >
                <span className="text-xl" aria-hidden>{t.icon}</span>
                {t.label}
              </button>
            ))}
          </div>
        </nav>
      )}

      {audio === "speaking" && (
        <div
          role="status"
          className="fixed inset-x-4 bottom-24 z-50 mx-auto flex max-w-md items-center justify-center gap-3 rounded-xl bg-[var(--accent)] px-4 py-3 text-center text-sm font-bold text-white shadow-lg"
        >
          <span>🔊 جارٍ تشغيل الصوت الآن…</span>
          <button
            type="button"
            aria-label="إيقاف الصوت الجاري"
            className="rounded-full bg-white/20 px-3 py-1 underline"
            onClick={stopSpeak}
          >
            ⏹ إيقاف
          </button>
        </div>
      )}

      {audio === "unavailable" && (
        <div
          role="alert"
          className="fixed inset-x-4 bottom-24 z-50 mx-auto max-w-md rounded-xl bg-[#7f1d1d] px-4 py-3 text-center text-sm font-bold text-white shadow-lg"
        >
          تعذّر تشغيل الصوت على هذا الجهاز أو المتصفح. تأكد أن صوت الجهاز غير
          مكتوم، أو جرّب فتح فصيح في متصفح Chrome أو Safari.
          <button
            type="button"
            aria-label="إغلاق تنبيه الصوت"
            className="mr-3 underline"
            onClick={() => setAudio("idle")}
          >
            حسنًا
          </button>
        </div>
      )}

      {notice && (
        <div className="fixed inset-x-4 bottom-24 z-50 mx-auto max-w-md rounded-xl bg-[#7f1d1d] px-4 py-3 text-center text-sm font-bold text-white shadow-lg">
          {notice}
          <button type="button" aria-label="إغلاق التنبيه" className="mr-3 underline" onClick={() => setNotice(null)}>
            حسنًا
          </button>
        </div>
      )}
    </div>
  );
}

/* ------------------------------ الصفحة الرئيسية ------------------------------ */

function HomeView(props: {
  tab: "home" | "mine" | "progress";
  state: State;
  completed: Set<string>;
  xp: number;
  streak: number;
  loading: boolean;
  onOpen: (id: string) => void;
  onToggleFav: (id: string) => void;
  onOpenLegal: (p: LegalPage) => void;
  onOpenPublish: () => void;
}) {
  const { tab, state, xp, streak } = props;
  const [query, setQuery] = useState("");
  const [diff, setDiff] = useState<string>("الكل");

  if (tab === "progress") return <ProgressView state={state} xp={xp} streak={streak} onOpen={props.onOpen} />;

  const mine = ALL_LANGUAGES.filter(
    (l) => state.enrolled.includes(l.id) || state.favorites.includes(l.id) || langProgress(state.progress, l.id) > 0,
  );
  const list = (tab === "mine" ? mine : ALL_LANGUAGES).filter((l) => {
    const q = query.trim();
    const matchesQ = !q || l.nameAr.includes(q) || l.english.toLowerCase().includes(q.toLowerCase()) || l.native.includes(q);
    const matchesD = diff === "الكل" || l.difficulty === diff;
    return matchesQ && matchesD;
  });
  const started = ALL_LANGUAGES.filter((l) => langProgress(state.progress, l.id) > 0);

  return (
    <main className="mx-auto w-full max-w-3xl px-4 lg:max-w-5xl pb-28">
      {/* الترويسة والشعار */}
      <header className="pt-6 pb-2 text-center">
        <div className="flex justify-center">
          <Logo size={72} />
        </div>
        <h1 className="font-script mt-2 text-5xl font-bold text-[var(--accent)]">فصيح</h1>
        <p className="mt-2 text-base font-medium text-[var(--dim)]">
          تعلّم أشهر ٨٠ لغة في العالم — من الحرف الأول حتى الإتقان C2
        </p>
        {/* مسار المستويات */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5" aria-label="مسار المستويات من الحروف إلى C2">
          {STAGES.map((s, i) => (
            <span key={s.id} className="flex items-center gap-1.5">
              <span
                className={`rounded-full px-3 py-1 text-xs font-black ${
                  i === 0
                    ? "bg-[var(--amber)] text-white"
                    : i === STAGES.length - 1
                      ? "bg-[var(--coral)] text-white"
                      : "bg-[var(--accent)] text-white"
                }`}
              >
                {s.label}
              </span>
              {i < STAGES.length - 1 && <span aria-hidden className="text-[var(--dim)]">←</span>}
            </span>
          ))}
        </div>
      </header>

      {/* شريط الإنجاز */}
      <section aria-label="إنجازك" className="mt-4 grid grid-cols-3 gap-2">
        {[
          { n: `${xp}`, t: "نقطة خبرة XP" },
          { n: `${streak} ${streak === 1 ? "يوم" : "أيام"}`, t: "سلسلة التعلم 🔥" },
          { n: `${state.progress.length}`, t: "درس مكتمل" },
        ].map((s) => (
          <div key={s.t} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-2 py-3 text-center">
            <div className="text-xl font-black text-[var(--accent)]">{s.n}</div>
            <div className="text-xs font-medium text-[var(--dim)]">{s.t}</div>
          </div>
        ))}
      </section>

      {/* أكمل من حيث توقفت */}
      {tab === "home" && started.length > 0 && (
        <section aria-label="أكمل تعلمك" className="mt-6">
          <h2 className="text-lg font-black">أكمل من حيث توقفت</h2>
          <div className="mt-2 space-y-2">
            {started.map((l) => {
              const done = langProgress(state.progress, l.id);
              return (
                <button
                  key={l.id}
                  type="button"
                  aria-label={`أكمل تعلم ${l.nameAr}`}
                  onClick={() => props.onOpen(l.id)}
                  className="flex w-full items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 text-right"
                >
                  <span className="text-3xl" aria-hidden>{l.flag}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-black">{l.nameAr}</span>
                    <span className="mt-1 block h-2 overflow-hidden rounded-full bg-[var(--surface2)]">
                      <span className="block h-full rounded-full bg-[var(--accent)]" style={{ width: `${Math.round((done / TOTAL_PER_LANG) * 100)}%` }} />
                    </span>
                  </span>
                  <span className="text-sm font-bold text-[var(--accent)]">{done}/{TOTAL_PER_LANG} درسًا</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* البحث والتصفية */}
      <section aria-label="ابحث عن لغة" className="mt-6">
        <h2 className="text-lg font-black">{tab === "mine" ? "لغاتي" : "اختر لغتك وابدأ"}</h2>
        <label htmlFor="lang-search" className="sr-only">ابحث عن لغة</label>
        <input
          id="lang-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ابحث: إسبانية، Japanese، 日本語…"
          className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-base"
        />
        <div className="mt-2 flex gap-2" role="group" aria-label="تصفية بحسب الصعوبة">
          {["الكل", "سهلة", "متوسطة", "صعبة"].map((d) => (
            <button
              key={d}
              type="button"
              aria-label={`صعوبة: ${d}`}
              aria-pressed={diff === d}
              onClick={() => setDiff(d)}
              className={`rounded-full px-4 py-1.5 text-sm font-bold ${
                diff === d ? "bg-[var(--accent)] text-white" : "border border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"
              }`}
            >
              {d}
            </button>
          ))}
        </div>
      </section>

      {/* شبكة اللغات */}
      {props.loading ? (
        <p className="py-10 text-center text-[var(--dim)]">جارٍ التحميل…</p>
      ) : list.length === 0 ? (
        <p className="py-10 text-center text-[var(--dim)]">
          {tab === "mine" ? "لم تبدأ أي لغة بعد — اختر لغتك الأولى من الرئيسية وابدأ أول درس." : "لا توجد لغة مطابقة لبحثك."}
        </p>
      ) : (
        <section aria-label="قائمة اللغات" className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {list.map((l) => {
            const done = langProgress(state.progress, l.id);
            const fav = state.favorites.includes(l.id);
            return (
              <article key={l.id} className="relative rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                <button
                  type="button"
                  aria-label={`${fav ? "إزالة" : "إضافة"} ${l.nameAr} ${fav ? "من" : "إلى"} المفضلة`}
                  onClick={() => props.onToggleFav(l.id)}
                  className="absolute left-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface2)] text-lg"
                >
                  <span aria-hidden>{fav ? "❤️" : "🤍"}</span>
                </button>
                <button type="button" aria-label={`افتح صفحة تعلم ${l.nameAr}`} onClick={() => props.onOpen(l.id)} className="block w-full text-right">
                  <div className="flex items-start gap-3">
                    <span className="text-4xl" aria-hidden>{l.flag}</span>
                    <span>
                      <span className="block text-lg font-black">{l.nameAr}</span>
                      <span className="block text-sm text-[var(--dim)]">{l.english} • {l.speakers} متحدث</span>
                    </span>
                  </div>
                  <div dir={l.rtl ? "rtl" : "ltr"} className="font-script mt-3 truncate text-3xl font-bold text-[var(--accent)]">
                    {l.native}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5 text-xs font-bold">
                    <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-[var(--accent)]">{l.script}</span>
                    <span className="rounded-full bg-[var(--surface2)] px-2.5 py-1">{l.difficulty} للناطق بالعربية</span>
                    <span className="rounded-full bg-[var(--surface2)] px-2.5 py-1">{l.region}</span>
                  </div>
                  {done > 0 && (
                    <div className="mt-3">
                      <div className="flex justify-between text-xs font-bold text-[var(--dim)]">
                        <span>تقدّمك</span>
                        <span>{Math.round((done / TOTAL_PER_LANG) * 100)}٪</span>
                      </div>
                      <div className="mt-1 h-2 overflow-hidden rounded-full bg-[var(--surface2)]">
                        <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${(done / TOTAL_PER_LANG) * 100}%` }} />
                      </div>
                    </div>
                  )}
                </button>
              </article>
            );
          })}
        </section>
      )}

      <footer className="mt-8 pb-2 text-center text-xs text-[var(--dim)]">
        <p>٨٠ لغة × ٣٠١٠٠ درس = ٢٤٠٨٠٠٠ درس صوتي تفاعلي، و٣٤٤٠ نقطة قواعد في كل مستوى، وبنك مفردات موسّع لكل لغة تُختار منه مفردات وعبارات وقواعد كل درس على حدة. المنهج مبني على الإطار الأوروبي المرجعي CEFR — من التأسيس والحروف حتى C2.</p>
        <nav aria-label="روابط الموقع والصفحات القانونية" className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <button type="button" aria-label="من نحن — عن فصيح" onClick={() => props.onOpenLegal("about")} className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-bold text-[var(--text)]">من نحن</button>
          <button type="button" aria-label="سياسة الخصوصية" onClick={() => props.onOpenLegal("privacy")} className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-bold text-[var(--text)]">سياسة الخصوصية</button>
          <button type="button" aria-label="الشروط والأحكام" onClick={() => props.onOpenLegal("terms")} className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-bold text-[var(--text)]">الشروط والأحكام</button>
          <button type="button" aria-label="تواصل معنا" onClick={() => props.onOpenLegal("contact")} className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-bold text-[var(--text)]">تواصل معنا</button>
          <button type="button" aria-label="الجاهزية للنشر على Vercel و Google" onClick={() => props.onOpenPublish()} className="rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-black text-white">🚀 الجاهزية للنشر</button>
        </nav>
        <nav aria-label="صفحات الموقع المكتوبة" className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm font-bold">
          <a href="/languages" className="text-[var(--accent)] underline">أدلة اللغات الثمانين</a>
          <a href="/blog" className="text-[var(--accent)] underline">مدونة فصيح</a>
          <a href="/about" className="text-[var(--accent)] underline">من نحن</a>
          <a href="/privacy" className="text-[var(--accent)] underline">سياسة الخصوصية</a>
          <a href="/terms" className="text-[var(--accent)] underline">الشروط والأحكام</a>
          <a href="/contact" className="text-[var(--accent)] underline">تواصل معنا</a>
        </nav>
        <p className="mt-3">فصيح © {new Date().getFullYear()} — تعلّم لغة واحدة كل يوم، خطوة بخطوة.</p>
      </footer>
    </main>
  );
}

/* ------------------------------ صفحة التقدم ------------------------------ */

function ProgressView(props: { state: State; xp: number; streak: number; onOpen: (id: string) => void }) {
  const { state, xp, streak } = props;
  const totalPossible = ALL_LANGUAGES.length * TOTAL_PER_LANG;
  return (
    <main className="mx-auto w-full max-w-3xl px-4 lg:max-w-5xl pb-28 pt-6">
      <h2 className="text-2xl font-black">تقدّمي</h2>
      <section aria-label="ملخص التقدم" className="mt-4 grid grid-cols-3 gap-2">
        {[
          { n: `${xp}`, t: "نقطة خبرة" },
          { n: `${streak}`, t: "أيام متتالية 🔥" },
          { n: `${Math.round((state.progress.length / totalPossible) * 1000) / 10}٪`, t: "من كل المناهج" },
        ].map((s) => (
          <div key={s.t} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-2 py-3 text-center">
            <div className="text-xl font-black text-[var(--accent)]">{s.n}</div>
            <div className="text-xs font-medium text-[var(--dim)]">{s.t}</div>
          </div>
        ))}
      </section>

      <section aria-label="التقدم بحسب المستوى" className="mt-6">
        <h3 className="text-lg font-black">تقدّمك في كل مستوى</h3>
        <div className="mt-2 space-y-2">
          {STAGES.map((s) => {
            const done = state.progress.filter((r) => r.stage === s.id).length;
            const total = ALL_LANGUAGES.length * LESSONS_PER_STAGE;
            return (
              <div key={s.id} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
                <div className="flex items-center justify-between">
                  <span className="font-black">{s.label} — {s.titleAr}</span>
                  <span className="text-sm font-bold text-[var(--dim)]">{done} درس</span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--surface2)]">
                  <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section aria-label="التقدم بحسب اللغة" className="mt-6">
        <h3 className="text-lg font-black">لغات بدأتها</h3>
        {ALL_LANGUAGES.filter((l) => langProgress(state.progress, l.id) > 0).length === 0 ? (
          <p className="mt-2 text-[var(--dim)]">لا توجد دروس مكتملة بعد. ابدأ أول درس من صفحة أي لغة.</p>
        ) : (
          <div className="mt-2 space-y-2">
            {ALL_LANGUAGES.filter((l) => langProgress(state.progress, l.id) > 0).map((l) => {
              const done = langProgress(state.progress, l.id);
              return (
                <button
                  key={l.id}
                  type="button"
                  aria-label={`افتح ${l.nameAr} — أكملت ${done} من ${TOTAL_PER_LANG} درسًا`}
                  onClick={() => props.onOpen(l.id)}
                  className="flex w-full items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 text-right"
                >
                  <span className="text-3xl" aria-hidden>{l.flag}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-black">{l.nameAr}</span>
                    <span className="mt-1 block h-2 overflow-hidden rounded-full bg-[var(--surface2)]">
                      <span className="block h-full rounded-full bg-[var(--accent)]" style={{ width: `${(done / TOTAL_PER_LANG) * 100}%` }} />
                    </span>
                  </span>
                  <span className="text-sm font-bold text-[var(--accent)]">{done}/{TOTAL_PER_LANG}</span>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}

/* ------------------------------ صفحة اللغة ------------------------------ */

function LanguageView(props: {
  lang: Language;
  state: State;
  completed: Set<string>;
  onBack: () => void;
  onToggleFav: (id: string) => void;
  onEnroll: (id: string) => void;
  onReset: (id: string) => void;
  onOpenLesson: (stageId: string, lessonIndex: number) => void;
}) {
  const { lang, state } = props;
  const [openStage, setOpenStage] = useState<string>("foundation");
  const [picked, setPicked] = useState<number | null>(null);
  const done = langProgress(state.progress, lang.id);
  const fav = state.favorites.includes(lang.id);
  const enrolled = state.enrolled.includes(lang.id);
  const pickedChar = picked != null ? lang.alphabet[picked] : undefined;

  return (
    <main className="mx-auto w-full max-w-3xl px-4 lg:max-w-5xl pb-16">
      <div className="sticky top-0 z-30 -mx-4 bg-[var(--bg)] px-4 pb-2 pt-safe">
        <button type="button" aria-label="العودة إلى قائمة اللغات" onClick={props.onBack} className="mt-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-1.5 text-sm font-bold">
          → كل اللغات
        </button>
      </div>

      <header className="mt-2 text-center">
        <div className="text-6xl" aria-hidden>{lang.flag}</div>
        <h2 className="mt-1 text-3xl font-black">{lang.nameAr}</h2>
        <div dir={lang.rtl ? "rtl" : "ltr"} className="font-script mt-1 text-4xl font-bold text-[var(--accent)]">{lang.native}</div>
        <p className="mt-1 text-sm font-medium text-[var(--dim)]">{lang.english} — {lang.region}</p>
      </header>

      <section aria-label="معلومات اللغة" className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { t: "المتحدثون", v: lang.speakers },
          { t: "الخط", v: lang.script },
          { t: "العائلة", v: lang.family },
          { t: "حتى B2 تقريبًا", v: lang.hoursToB2 },
        ].map((m) => (
          <div key={m.t} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 text-center">
            <div className="text-sm font-black">{m.v}</div>
            <div className="text-xs text-[var(--dim)]">{m.t}</div>
          </div>
        ))}
      </section>

      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          aria-label={enrolled ? `أنت مسجّل في ${lang.nameAr}` : `سجّل في مسار ${lang.nameAr}`}
          onClick={() => props.onEnroll(lang.id)}
          className="rounded-full bg-[var(--accent)] px-5 py-2 text-sm font-black text-white"
        >
          {enrolled ? "✓ مسجّلة في لغاتي" : "ابدأ مسار هذه اللغة"}
        </button>
        <button
          type="button"
          aria-label={`${fav ? "إزالة" : "إضافة"} ${lang.nameAr} ${fav ? "من" : "إلى"} المفضلة`}
          onClick={() => props.onToggleFav(lang.id)}
          className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-5 py-2 text-sm font-black"
        >
          {fav ? "❤️ في المفضلة" : "🤍 أضف للمفضلة"}
        </button>
        {done > 0 && (
          <button
            type="button"
            aria-label={`إعادة تعلم ${lang.nameAr} من الصفر وحذف التقدم`}
            onClick={() => props.onReset(lang.id)}
            className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-5 py-2 text-sm font-black text-[var(--coral)]"
          >
            إعادة من الصفر
          </button>
        )}
      </div>

      <div className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
        <div className="flex justify-between text-sm font-black">
          <span>تقدّمك في {lang.nameAr}</span>
          <span className="text-[var(--accent)]">{done} من {TOTAL_PER_LANG} درسًا — {Math.round((done / TOTAL_PER_LANG) * 100)}٪</span>
        </div>
        <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-[var(--surface2)]">
          <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${(done / TOTAL_PER_LANG) * 100}%` }} />
        </div>
      </div>

      {/* الأبجدية التفاعلية */}
      <section aria-label="الأبجدية التفاعلية" className="mt-8">
        <h3 className="text-xl font-black">{lang.alphabetTitle}</h3>
        <p className="mt-1 text-sm leading-6 text-[var(--dim)]">{lang.alphabetNote}</p>
        <p className="mt-1 text-sm font-bold text-[var(--accent)]">اضغط أي حرف لسماع نطقه ورؤية مثاله.</p>
        <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8" dir={lang.rtl ? "rtl" : "ltr"}>
          {lang.alphabet.map((c, i) => (
            <button
              key={`${c.char}-${i}`}
              type="button"
              aria-label={`الحرف ${c.char} — ${c.name}`}
              aria-pressed={picked === i}
              onClick={() => {
                setPicked(i);
                speak(c.example || c.char, lang.speech);
              }}
              className={`rounded-xl border p-2 text-center ${
                picked === i ? "border-[var(--accent)] bg-[var(--accent-soft)]" : "border-[var(--border)] bg-[var(--surface)]"
              }`}
            >
              <span className="font-script block text-2xl font-bold leading-8">{c.char}</span>
              <span className="block truncate text-[11px] font-bold text-[var(--dim)]">{c.name}</span>
            </button>
          ))}
        </div>
        {pickedChar && (
          <div className="pop-in mt-3 rounded-2xl border border-[var(--accent)] bg-[var(--accent-soft)] p-4" dir="rtl">
            <div className="flex items-center justify-between gap-3">
              <div>
                <span className="font-script text-4xl font-bold" dir={lang.rtl ? "rtl" : "ltr"}>{pickedChar.char}</span>
                <span className="mr-3 font-black">{pickedChar.name}</span>
                <span className="text-sm text-[var(--dim)]">— يُنطق: {pickedChar.sound}</span>
              </div>
              <button
                type="button"
                aria-label={`اسمع نطق ${pickedChar.example || pickedChar.char}`}
                onClick={() => speak(pickedChar.example || pickedChar.char, lang.speech)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-xl text-white"
              >
                🔊
              </button>
            </div>
            {pickedChar.example && (
              <p className="mt-2 text-sm">
                مثال: <b dir={lang.rtl ? "rtl" : "ltr"}>{pickedChar.example}</b>
                {pickedChar.exampleAr && <span className="text-[var(--dim)]"> — {pickedChar.exampleAr}</span>}
              </p>
            )}
          </div>
        )}
      </section>

      {/* مسار CEFR */}
      <section aria-label="مسار المستويات" className="mt-8">
        <h3 className="text-xl font-black">مسارك من الحروف إلى C2</h3>
        <div className="mt-3 space-y-3">
          {STAGES.map((s, si) => {
            const sDone = stageProgress(state.progress, lang.id, s.id);
            const open = openStage === s.id;
            return (
              <div key={s.id} className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
                <button
                  type="button"
                  aria-label={`${open ? "طي" : "فتح"} مستوى ${s.label} ${s.titleAr} — أكملت ${sDone} من ${LESSONS_PER_STAGE} دروس`}
                  aria-expanded={open}
                  onClick={() => setOpenStage(open ? "" : s.id)}
                  className="flex w-full items-center gap-3 p-4 text-right"
                >
                  <span
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-black text-white ${
                      sDone === LESSONS_PER_STAGE ? "bg-[var(--amber)]" : si === 0 ? "bg-[var(--amber)]" : "bg-[var(--accent)]"
                    }`}
                  >
                    {sDone === LESSONS_PER_STAGE ? "✓" : s.label === "التأسيس" ? "أ ب" : s.label}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-black">{s.label} — {s.titleAr}</span>
                    <span className="block text-xs font-bold text-[var(--dim)]">{sDone}/{LESSONS_PER_STAGE} دروس • هدف المفردات: {s.vocabTarget}</span>
                  </span>
                  <span aria-hidden className="text-[var(--dim)]">{open ? "▲" : "▼"}</span>
                </button>
                {open && (
                  <div className="border-t border-[var(--border)] px-4 py-3">
                    <p className="text-sm leading-6"><b>بنهاية هذا المستوى تستطيع:</b> {s.canDo}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {s.grammar.map((g) => (
                        <span key={g} className="rounded-full bg-[var(--surface2)] px-2.5 py-1 text-xs font-bold">{g}</span>
                      ))}
                    </div>
                    <div className="mt-3 space-y-2">
                      {s.themes.map((_theme, li) => {
                        const isDone = props.completed.has(key(lang.id, s.id, li));
                        const displayTitle = lessonDisplayTitle(lang, s, li);
                        return (
                          <button
                            key={li}
                            type="button"
                            aria-label={`الدرس ${li + 1} في ${s.label}: ${displayTitle}${isDone ? " — مكتمل" : ""}`}
                            onClick={() => props.onOpenLesson(s.id, li)}
                            className="flex w-full items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 text-right"
                          >
                            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-black ${isDone ? "bg-[var(--accent)] text-white" : "bg-[var(--surface2)]"}`}>
                              {isDone ? "✓" : li + 1}
                            </span>
                            <span className="flex-1 font-bold">{displayTitle}</span>
                            <span className="text-xs font-black text-[var(--accent)]">{isDone ? "راجع الدرس" : "ابدأ"}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
}

/* ------------------------------ صفحة الدرس ------------------------------ */

function LessonView(props: {
  lang: Language;
  stage: Stage;
  lessonIndex: number;
  isCompleted: boolean;
  onBack: () => void;
  onToggleComplete: () => void;
}) {
  const { lang, stage, lessonIndex } = props;
  const theme = stage.themes[lessonIndex] ?? stage.themes[0] ?? "";
  const displayTheme = lessonDisplayTitle(lang, stage, lessonIndex);
  const [flipped, setFlipped] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [showResult, setShowResult] = useState(false);

  // نوع تركيز الدرس: الدروس العشرة الأولى أساسية، وما بعدها دروس تعمّق تخصصية
  const FOCUS = [
    { title: "درس أساسي شامل", desc: "الدرس الكامل: مفردات وعبارات وقواعد واستماع واختبار — أكمل كل الأقسام بالترتيب." },
    { title: "مختبر المفردات", desc: "تركيز هذا الدرس: إتقان المفردات بعمق — بطاقات، إملاء سمعي، أكمل الفراغ، ومطابقة سريعة حتى تثبت الكلمات." },
    { title: "قواعد تطبيقية", desc: "تركيز هذا الدرس: القواعد خطوة بخطوة — ادرس بطاقات القواعد المفصّلة وطبّق كل قاعدة على عبارات الدرس بصوت عالٍ." },
    { title: "استماع مكثّف", desc: "تركيز هذا الدرس: الأذن أولًا — أعد قسمَي فهم الاستماع والإملاء ثلاث مرات، مرة بالنطق البطيء ومرتين بالعادي." },
    { title: "محادثة حيّة", desc: "تركيز هذا الدرس: الحوار — مثّل الحوار الكامل بصوتين، ثم أعد تمثيله وحدك، ثم تدرّب على النطق بالميكروفون." },
    { title: "قراءة وفهم", desc: "تركيز هذا الدرس: القراءة — اقرأ نص القراءة ثلاث مرات (صامتة، جهرية، مسجّلة بالنطق) وأجب عن أسئلة الفهم." },
    { title: "كتابة موجّهة", desc: "تركيز هذا الدرس: الكتابة — نفّذ كل مهام الكتابة في نهاية الدرس، واستخدم ترتيب الكلمات وأكمل الفراغ كتدريب تحضيري." },
    { title: "نطق وإلقاء", desc: "تركيز هذا الدرس: النطق — تقنية الظلّ الصوتي: استمع وكرّر فورًا بعد الصوت في كل العبارات، ثم اختبر نفسك بالميكروفون." },
    { title: "ثقافة وسياق", desc: "تركيز هذا الدرس: الثقافة — اقرأ قسم الثقافة والآداب، ولاحظ الفروق الاجتماعية في استخدام العبارات، ثم ناقشها في مهام التحدث." },
    { title: "مراجعة واختبار إتقان", desc: "تركيز هذا الدرس: المراجعة الشاملة — راجع كل البطاقات، وأعد الاختبار الكامل حتى تحقق العلامة الكاملة قبل الانتقال." },
  ];
  const focusIdx = lessonIndex < 10 ? 0 : ((lessonIndex - 10) % 9) + 1;
  const focus = FOCUS[focusIdx] ?? FOCUS[0]!;

  const isFoundation = stage.id === "foundation";
  // محتوى الدرس من المنهج المتسلسل: كلمات وعبارات ونقطة قواعد تُقدَّم في هذا الدرس
  // لأول مرة في المسار، مع مراجعة متباعدة لما قُدّم في الدروس السابقة فقط.
  const content = useMemo(() => getLessonContent(lang, stage, lessonIndex), [lang, stage, lessonIndex]);
  const chunk = content.alphaChunk;
  const vocabSet = content.vocab;
  const lessonPhrases = content.phrases;
  const newVocabWords = useMemo(() => new Set(content.newVocab.map((w) => w.word)), [content]);
  const newPhraseTexts = useMemo(() => new Set(content.newPhrases.map((p) => p.text)), [content]);

  const [slow, setSlow] = useState(false);
  const [heard, setHeard] = useState<string | null>(null);
  const [listenMsg, setListenMsg] = useState<string | null>(null);
  const rate = slow ? 0.55 : 0.85;

  // اختبار موسّع من مفردات وعبارات هذا الدرس نفسه، وخياراته من بنك اللغة الكامل
  const quiz = useMemo(() => {
    const makeQ = (prompt: string, translit: string, correctAr: string, pool: string[], seed: number) => {
      const correctIdx = pool.findIndex((x) => x === correctAr);
      const options = [0, 1, 2, 3].map((k) => pool[(correctIdx + k) % pool.length]!);
      const correctPos = seed % 4;
      const shuffled = [...options];
      const [c] = shuffled.splice(0, 1);
      shuffled.splice(correctPos, 0, c!);
      return { word: { word: prompt, translit }, options: shuffled, correctPos };
    };
    const vPool = vocabPool(lang).map((x) => x.ar);
    const pPool = phrasePool(lang).map((x) => x.ar);
    const vQs = vocabSet.slice(0, 8).map((w, qi) => makeQ(w.word, w.translit, w.ar, vPool, qi * 7 + lessonIndex));
    const pQs = lessonPhrases.map((ph, qi) => makeQ(ph.text, ph.translit, ph.ar, pPool, qi * 5 + lessonIndex + 2));
    return [...vQs, ...pQs];
  }, [lang, vocabSet, lessonPhrases, lessonIndex]);

  // قواعد هذا الدرس: ١٠ نقاط مختارة له وحده من نقاط المستوى الثمانين
  const grammarCards = content.grammar;
  const score = quiz.reduce((acc, q, qi) => acc + (answers[qi] === q.correctPos ? 1 : 0), 0);
  const allAnswered = quiz.every((_, qi) => answers[qi] != null);

  return (
    <main className="mx-auto w-full max-w-3xl px-4 lg:max-w-5xl pb-16">
      <div className="sticky top-0 z-30 -mx-4 bg-[var(--bg)] px-4 pb-2 pt-safe">
        <button type="button" aria-label={`العودة إلى صفحة ${lang.nameAr}`} onClick={props.onBack} className="mt-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-1.5 text-sm font-bold">
          → {lang.flag} {lang.nameAr}
        </button>
      </div>

      <header className="mt-2">
        <span className="rounded-full bg-[var(--accent)] px-3 py-1 text-xs font-black text-white">
          {stage.label} — {stage.titleAr}
        </span>
        <h2 className="mt-2 text-2xl font-black">الدرس {lessonIndex + 1}: {displayTheme}</h2>
        <p className="mt-1 text-sm leading-6 text-[var(--dim)]">{stage.canDo}</p>
      </header>

      {/* تركيز الدرس وأهدافه */}
      <section aria-label="تركيز الدرس وأهدافه" className="mt-4 rounded-2xl border border-[var(--accent)] bg-[var(--accent-soft)] p-4">
        <h3 className="text-base font-black text-[var(--accent)]">🎯 تركيز هذا الدرس: {focus.title}</h3>
        <p className="mt-1 text-sm leading-6">{focus.desc}</p>
        <ul className="mt-2 grid gap-1 text-sm leading-6 sm:grid-cols-2">
          {[
            isFoundation
              ? "تعرّف على حروف هذا الدرس بالترتيب الأبجدي ونطقها الصحيح ومثال كل حرف"
              : content.newVocab.length > 0
                ? `تعلّم ${content.newVocab.length} كلمات جديدة تُقدَّم لأول مرة في هذا الدرس: ${content.newVocab.map((w) => w.ar).join("، ")}`
                : `رسّخ مفرداتك بالتطبيق: تعلّمت حتى الآن ${content.learnedVocabCount} من ${content.totalVocab} كلمة في بنك ${lang.nameAr}`,
            `استخدم عبارات «${theme.split(":").pop()?.trim()}» في مواقف حقيقية`,
            `${content.grammarIsNew ? "تعلّم نقطة القواعد الجديدة في تسلسل المستوى" : "أتقن بعمق نقطة القواعد"}: «${grammarCards[0] ?? ""}»${grammarCards.length > 1 ? ` — وراجع ${grammarCards.length - 1} نقاط سابقة لها` : ""}`,
            "استمع وأعد النطق بتقنية الظلّ الصوتي حتى الطلاقة",
            "أكمل تدريبات الفراغات وترتيب الكلمات والإملاء والترجمة",
            "اقرأ نص القراءة وأجب عن أسئلة الفهم والاستنتاج",
            "مثّل الحوار الكامل بصوت عالٍ بدورين",
            "اكتب فقرة قصيرة مستخدمًا مفردات وعبارات الدرس",
            "اجتز الاختبار الموسّع (مفردات + عبارات) بعلامة كاملة",
            "راجع ملخص الدرس ونفّذ الواجب قبل الانتقال للدرس التالي",
          ].map((g) => (
            <li key={g}>✓ {g}</li>
          ))}
        </ul>
      </section>

      {/* شريط الصوتيات */}
      <section aria-label="أدوات الاستماع والنطق" className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
        <h3 className="text-base font-black">🎧 صوتيات الدرس</h3>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" aria-label="استمع إلى كل عبارات الدرس بالترتيب" onClick={() => speakAll(lessonPhrases.map((x) => x.text), lang.speech, rate)} className="rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-black text-white">▶ استمع لكل العبارات</button>
          <button type="button" aria-label="استمع إلى كل مفردات الدرس بالترتيب" onClick={() => speakAll(vocabSet.map((x) => x.word), lang.speech, rate)} className="rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-black text-white">▶ استمع لكل المفردات</button>
          <button type="button" aria-label={slow ? "إيقاف النطق البطيء" : "تفعيل النطق البطيء للتدريب"} aria-pressed={slow} onClick={() => setSlow(!slow)} className={`rounded-full px-4 py-2 text-sm font-black ${slow ? "bg-[var(--amber)] text-white" : "border border-[var(--border)] bg-[var(--bg)]"}`}>{slow ? "🐢 النطق البطيء مفعّل" : "🐢 نطق بطيء للتدريب"}</button>
          <button type="button" aria-label="إيقاف الصوت" onClick={stopSpeak} className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-4 py-2 text-sm font-black">⏹ إيقاف الصوت</button>
        </div>
        <div className="mt-3 border-t border-[var(--border)] pt-3">
          <p className="text-sm font-bold">🎙️ تدرّب على النطق: اضغط الميكروفون وكرّر عبارة «{lessonPhrases[0]?.ar}» بصوت عالٍ:</p>
          <p className="font-script mt-1 text-lg font-bold" dir={lang.rtl ? "rtl" : "ltr"}>{lessonPhrases[0]?.text}</p>
          <button type="button" aria-label="ابدأ تسجيل نطقك ومقارنته بالعبارة" onClick={() => { setListenMsg("جارٍ الاستماع… تكلّم الآن"); startListening(lang.speech, (t) => { setHeard(t); setListenMsg(null); }, () => setListenMsg("التعرف على الصوت غير متاح في هذا المتصفح — استمع وكرّر بصوت عالٍ بدلًا من ذلك.")); }} className="mt-2 rounded-full bg-[var(--coral)] px-5 py-2 text-sm font-black text-white">🎙️ انطق أنت الآن</button>
          {listenMsg && <p className="mt-2 text-sm font-bold text-[var(--dim)]" role="status">{listenMsg}</p>}
          {heard && (
            <div className="pop-in mt-2 rounded-xl bg-[var(--accent-soft)] p-3" role="status">
              <p className="text-sm">سمعناك تقول: <b dir={lang.rtl ? "rtl" : "ltr"}>{heard}</b></p>
              <p className="mt-1 text-sm font-bold text-[var(--accent)]">{heard.trim().toLowerCase().replace(/[؟?.!،,]/g, "") === (lessonPhrases[0]?.text ?? "").trim().toLowerCase().replace(/[؟?.!،,]/g, "") ? "🎉 نطق مطابق! أحسنت." : "قارن بما سمعته واستمع مرة أخرى ثم أعد المحاولة — الاستماع المتكرر يبني النطق."}</p>
              <button type="button" aria-label="اسمع النطق الصحيح للعبارة مرة أخرى" onClick={() => speak(lessonPhrases[0]?.text ?? "", lang.speech, rate)} className="mt-2 rounded-full border border-[var(--accent)] px-4 py-1 text-sm font-black text-[var(--accent)]">🔊 اسمع النطق الصحيح</button>
            </div>
          )}
        </div>
      </section>

      {isFoundation ? (
        <section aria-label="حروف هذا الدرس" className="mt-6">
          <h3 className="text-lg font-black">حروف هذا الدرس — اضغط الحرف لسماعه</h3>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4" dir={lang.rtl ? "rtl" : "ltr"}>
            {chunk.map((c, i) => (
              <button
                key={`${c.char}-${i}`}
                type="button"
                aria-label={`اسمع الحرف ${c.char} — ${c.name} — مثال ${c.example || c.char}`}
                onClick={() => speak(c.example || c.char, lang.speech)}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-center"
              >
                <span className="font-script block text-4xl font-bold text-[var(--accent)]">{c.char}</span>
                <span className="mt-1 block text-sm font-black" dir="rtl">{c.name} • {c.sound}</span>
                {c.example && (
                  <span className="mt-1 block text-sm text-[var(--dim)]">
                    <b>{c.example}</b>{c.exampleAr ? ` — ${c.exampleAr}` : ""}
                  </span>
                )}
                <span className="mt-1 block text-base" aria-hidden>🔊</span>
              </button>
            ))}
          </div>
        </section>
      ) : (
        <section aria-label="بطاقات المفردات" className="mt-6">
          <h3 className="text-lg font-black">مفردات الدرس — اضغط البطاقة لقلبها</h3>
          <p className="mt-1 text-sm leading-6 text-[var(--dim)]">
            {content.newVocab.length > 0
              ? "البطاقات المعلّمة بـ«جديدة» تُقدَّم في هذا الدرس لأول مرة في مسارك كله، وبقية البطاقات مراجعة متباعدة لكلمات تعلّمتها في دروس سابقة. "
              : "لا كلمات جديدة في هذا الدرس — إنه درس تطبيق وترسيخ: كل البطاقات مراجعة متباعدة لكلمات تعلّمتها من قبل. "}
            تعلّمت حتى هذا الدرس {content.learnedVocabCount} من {content.totalVocab} كلمة في بنك {lang.nameAr}؛ كل كلمة تُقدَّم مرة واحدة في موضعها من المسار ثم تُراجَع بانتظام.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {vocabSet.map((w, i) => (
              <div key={`${w.word}-${i}`} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
                <span className={`mb-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-black ${newVocabWords.has(w.word) ? "bg-[var(--accent)] text-white" : "bg-[var(--surface2)] text-[var(--dim)]"}`}>
                  {newVocabWords.has(w.word) ? "جديدة" : "مراجعة"}
                </span>
                <button
                  type="button"
                  aria-label={`بطاقة كلمة ${w.word} — ${flipped === i ? `المعنى: ${w.ar}` : "اضغط لإظهار المعنى"}`}
                  onClick={() => setFlipped(flipped === i ? null : i)}
                  className="block w-full text-center"
                >
                  {flipped === i ? (
                    <span className="flip-in block py-3 text-xl font-black text-[var(--accent)]">{w.ar}</span>
                  ) : (
                    <>
                      <span className="font-script block text-2xl font-bold" dir={lang.rtl ? "rtl" : "ltr"}>{w.word}</span>
                      <span className="mt-0.5 block text-xs font-bold text-[var(--dim)]">{w.translit}</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  aria-label={`اسمع نطق كلمة ${w.word}`}
                  onClick={() => speak(w.word, lang.speech, rate)}
                  className="mx-auto mt-1 flex h-9 w-9 items-center justify-center rounded-full bg-[var(--accent-soft)]"
                >
                  🔊
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      <section aria-label="عبارات مفيدة" className="mt-6">
        <h3 className="text-lg font-black">عبارات تستعملها فعلًا</h3>
        <p className="mt-1 text-sm leading-6 text-[var(--dim)]">هذه أحدث عبارات وصلت إليها في مسارك حتى هذا الدرس، بالترتيب الذي تعلّمتها به — المعلّمة بـ«جديدة» تُقدَّم اليوم لأول مرة. تعلّمت حتى الآن {content.learnedPhraseCount} من {content.totalPhrases} عبارة.</p>
        <div className="mt-2 space-y-2">
          {lessonPhrases.map((ph, i) => (
            <div key={i} className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
              <div className="min-w-0 flex-1">
                <div className="font-script text-lg font-bold leading-7" dir={lang.rtl ? "rtl" : "ltr"}>{ph.text}</div>
                <div className="text-xs font-bold text-[var(--dim)]">{ph.translit}</div>
                <div className="text-sm">{ph.ar}{newPhraseTexts.has(ph.text) && <span className="mr-2 inline-block rounded-full bg-[var(--accent)] px-2 py-0.5 text-[11px] font-black text-white">جديدة</span>}</div>
              </div>
              <button
                type="button"
                aria-label={`اسمع العبارة: ${ph.ar}`}
                onClick={() => speak(ph.text, lang.speech, rate)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-lg text-white"
              >
                🔊
              </button>
            </div>
          ))}
        </div>
      </section>

      <section aria-label="قواعد هذا الدرس بالتفصيل" className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h3 className="text-lg font-black">قواعد {stage.label} بالتفصيل — نقطة جديدة ثم مراجعة</h3>
        <p className="mt-1 text-sm leading-6 text-[var(--dim)]">نقاط قواعد {stage.label} المئة والستون مرتّبة في تسلسل منهجي ثابت: كل درس يعلّم النقطة التالية في التسلسل بعمق (البطاقة الأولى)، ثم يراجع النقاط التي قبلها. هدف مفردات المستوى: {stage.vocabTarget}.</p>
        <div className="mt-3 space-y-3">
          {grammarCards.map((g, gi) => {
            const example = lessonPhrases[gi % lessonPhrases.length]!;
            const vocabEx = vocabSet.length > 0 ? vocabSet[gi % vocabSet.length] : undefined;
            const kind = g.includes(" — ") ? g.split(" — ")[1]! : "قاعدة أساسية";
            const guide =
              kind === "قاعدة أساسية"
                ? `هذه قاعدة أساسية في مستوى ${stage.label}: ابنِ فهمك لها من المثال التطبيقي بالأسفل — حدّد أجزاء الجملة، ولاحظ أين تقع القاعدة فيها، ثم صِف القاعدة بكلماتك قبل الانتقال للبطاقة التالية.`
                : kind.includes("شرح مفصّل")
                  ? "شرح من الصفر: اقرأ اسم القاعدة، ثم فكّك المثال التطبيقي كلمة كلمة وحدّد موضع القاعدة فيه، وقارن ترتيب الكلمات بترتيبها في العربية، ثم لخّص القاعدة في سطر واحد من عندك."
                  : kind.includes("تكوين جمل")
                    ? `تدريب تكوين: كوّن ٥ جمل صحيحة بهذه القاعدة مستخدمًا كلمات هذا الدرس${vocabEx ? ` (ابدأ بـ«${vocabEx.word}»)` : ""}، واقرأ كل جملة بصوت عالٍ مرتين قبل كتابة التي بعدها.`
                    : kind.includes("تحويل الجمل")
                      ? "تدريب تحويل: خذ المثال التطبيقي وحوّله ثلاث مرات: إلى نفي، ثم إلى سؤال، ثم إلى زمن/صيغة أخرى تعلّمتها في هذا المستوى، وقل كل تحويل بصوت عالٍ قبل كتابته."
                      : kind.includes("أخطاء شائعة")
                        ? `تنبيه أخطاء: أكثر خطأ يقع فيه الناطق بالعربية هنا هو نقل ترتيب الجملة العربية كما هو إلى ${lang.nameAr}. قارن المثال الصحيح بالأسفل بترجمتك الحرفية الأولى، وحدّد الفرق بنفسك، ثم أعد نطق المثال بعد الصوت لا قبله.`
                        : kind.includes("مقارنة وروابط")
                          ? "ربط ومقارنة: اربط هذه النقطة بما سبقها في المستوى نفسه: ما الذي يتشابه؟ وما الذي يختلف؟ اكتب جملتين متقابلتين تُظهران الفرق، مستخدمًا عبارة من عبارات الدرس في إحداهما."
                          : kind.includes("الحوار")
                            ? "استخدام حي: هذه النقطة تظهر في الكلام اليومي أكثر من الكتابة. مثّل بها حوارًا قصيرًا مع نفسك بصوتين، وأدخل عبارة الدرس التطبيقية في الحوار كما هي أولًا، ثم غيّر كلماتها مع الحفاظ على القاعدة."
                            : kind.includes("الكتابة الرسمية")
                              ? "استخدام كتابي: في النصوص الرسمية تُستخدم هذه النقطة بدقة أكبر. اكتب فقرة رسمية قصيرة (٤ جمل) توظّفها، ثم اقرأها بصوت النطق النموذجي وقارن إيقاعك به."
                              : kind.includes("اختبار سريع")
                                ? `اختبار سريع: دون أن تنظر إلى المثال، أجب: كيف تُبنى هذه القاعدة؟ ومتى تُستخدم؟ ثم افتح المثال وتحقق، وإن أخطأت فأعد قراءة اسم القاعدة وحاول من جديد قبل الانتقال.`
                                : "إتقان ومراجعة تراكمية: هذه بطاقة ترسيخ — اجمع فيها كل ما تعلّمته عن هذه القاعدة في البطاقات السابقة: مثال من الدرس، وجملة من عندك، وخطأ تتجنّبه، ثم علّمها بصوت عالٍ كأنك تشرحها لصديق.";
            return (
              <article key={g} className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3">
                <h4 className="font-black text-[var(--accent)]">{gi + 1}. {g}</h4>
                <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-black ${gi === 0 ? "bg-[var(--accent)] text-white" : "bg-[var(--surface2)] text-[var(--dim)]"}`}>
                  {gi === 0 ? (content.grammarIsNew ? "⭐ نقطة جديدة في هذا الدرس — تُدرَّس لأول مرة" : "⭐ نقطة إتقان — مرور ثانٍ أعمق على نقطة سبق تدريسها") : "مراجعة لما سبق"}
                </span>
                <p className="mt-1 text-sm leading-6"><b>الشرح:</b> {grammarExplain(g)}</p>
                <p className="mt-1 text-sm leading-6"><b>{kind === "قاعدة أساسية" ? "مدخل القاعدة:" : "كيف تتدرب عليها:"}</b> {guide}</p>
                <p className="mt-1 text-sm leading-6"><b>مثال تطبيقي:</b> <span className="font-script font-bold" dir={lang.rtl ? "rtl" : "ltr"}>{example.text}</span> — {example.ar}.{vocabEx && <> وكلمة مفتاحية: <span className="font-script font-bold" dir={lang.rtl ? "rtl" : "ltr"}>{vocabEx.word}</span> ({vocabEx.ar}).</>}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button type="button" aria-label={`اسمع المثال التطبيقي للقاعدة ${gi + 1}`} onClick={() => speak(example.text, lang.speech, rate)} className="rounded-full bg-[var(--accent)] px-4 py-1.5 text-sm font-black text-white">🔊 اسمع المثال</button>
                  {vocabEx && <button type="button" aria-label={`اسمع الكلمة المفتاحية للقاعدة ${gi + 1}`} onClick={() => speak(vocabEx.word, lang.speech, rate)} className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-1.5 text-sm font-black">🔊 اسمع الكلمة</button>}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* فهم الاستماع */}
      <section aria-label="تدريب فهم الاستماع" className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h3 className="text-lg font-black">👂 فهم الاستماع — استمع ثم ترجم</h3>
        <p className="mt-1 text-sm leading-6 text-[var(--dim)]">استمع لكل عبارة دون قراءتها أولًا، وحاول فهم معناها، ثم اضغط «أظهر الترجمة» للتحقق. كرّر بالنطق البطيء عند الحاجة.</p>
        <div className="mt-3 space-y-2">
          {lessonPhrases.map((ph, i) => (
            <ListeningRow key={i} index={i} lang={lang} text={ph.text} ar={ph.ar} rate={rate} />
          ))}
        </div>
      </section>

      {/* حوار كامل */}
      <section aria-label="حوار كامل من عبارات الدرس" className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h3 className="text-lg font-black">💬 حوار كامل — مثّله بصوتين</h3>
        <p className="mt-1 text-sm leading-6 text-[var(--dim)]">عبارات الدرس مرتّبة كحوار طبيعي بين شخصين. استمع للحوار كاملًا، ثم مثّل الدورين بصوت عالٍ، ثم بدّل الأدوار.</p>
        <button type="button" aria-label="استمع إلى الحوار كاملًا بالترتيب" onClick={() => speakAll(lessonPhrases.map((x) => x.text), lang.speech, rate)} className="mt-2 rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-black text-white">▶ استمع للحوار كاملًا</button>
        <div className="mt-3 space-y-2">
          {lessonPhrases.map((ph, i) => (
            <div key={i} className={`flex items-start gap-3 rounded-xl border border-[var(--border)] p-3 ${i % 2 === 0 ? "bg-[var(--accent-soft)]" : "bg-[var(--bg)]"}`}>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-sm font-black text-white" aria-hidden>{i % 2 === 0 ? "أ" : "ب"}</span>
              <div className="min-w-0 flex-1">
                <div className="font-script text-lg font-bold leading-7" dir={lang.rtl ? "rtl" : "ltr"}>{ph.text}</div>
                <div className="text-xs font-bold text-[var(--dim)]">{ph.translit}</div>
                <div className="text-sm">{ph.ar}</div>
              </div>
              <button type="button" aria-label={`اسمع جملة الحوار رقم ${i + 1}`} onClick={() => speak(ph.text, lang.speech, rate)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface)] text-base">🔊</button>
            </div>
          ))}
        </div>
      </section>

      {/* أكمل الفراغ */}
      <section aria-label="تدريب أكمل الفراغ" className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h3 className="text-lg font-black">✏️ أكمل الفراغ — الكلمة الناقصة</h3>
        <p className="mt-1 text-sm leading-6 text-[var(--dim)]">في كل عبارة حُذفت أهم كلمة. خمّنها بصوت عالٍ أولًا، واستمع للعبارة إن احتجت تلميحًا، ثم أظهر الإجابة للتحقق.</p>
        <div className="mt-3 space-y-2">
          {lessonPhrases.map((ph, i) => (
            <BlankRow key={i} index={i} lang={lang} text={ph.text} ar={ph.ar} rate={rate} />
          ))}
        </div>
      </section>

      {/* ترتيب الكلمات */}
      <section aria-label="تدريب ترتيب الكلمات" className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h3 className="text-lg font-black">🔀 رتّب الكلمات لتكوين الجملة</h3>
        <p className="mt-1 text-sm leading-6 text-[var(--dim)]">كلمات كل جملة معروضة مبعثرة. رتّبها في دفترك أو بصوت عالٍ، ثم أظهر الجملة الصحيحة واستمع إليها.</p>
        <div className="mt-3 space-y-2">
          {lessonPhrases.map((ph, i) => (
            <OrderRow key={i} index={i} lang={lang} text={ph.text} ar={ph.ar} rate={rate} />
          ))}
        </div>
      </section>

      {/* إملاء وترجمة عكسية */}
      <section aria-label="تدريب الإملاء والترجمة العكسية" className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h3 className="text-lg font-black">🎧✍️ إملاء سمعي وترجمة عكسية</h3>
        <p className="mt-1 text-sm leading-6 text-[var(--dim)]">للإملاء: استمع واكتب ما سمعته ثم قارن. وللترجمة العكسية: اقرأ المعنى العربي وقل العبارة بـ{lang.nameAr} قبل إظهارها.</p>
        <div className="mt-3 space-y-2">
          {lessonPhrases.map((ph, i) => (
            <ProduceRow key={i} index={i} lang={lang} text={ph.text} translit={ph.translit} ar={ph.ar} rate={rate} />
          ))}
        </div>
      </section>

      {/* قراءة وفهم */}
      <section aria-label="نص القراءة وأسئلة الفهم" className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h3 className="text-lg font-black">📖 نص القراءة وأسئلة الفهم</h3>
        <p className="mt-1 text-sm leading-6 text-[var(--dim)]">اقرأ النص (عبارات الدرس في سياق واحد) ثلاث مرات: صامتة لفهم المعنى العام، ثم جهرية للطلاقة، ثم مع الصوت للمطابقة.</p>
        <div className="font-script mt-3 rounded-xl bg-[var(--surface2)] p-4 text-lg font-bold leading-9" dir={lang.rtl ? "rtl" : "ltr"}>
          {lessonPhrases.map((x) => x.text).join(" ")}
        </div>
        <button type="button" aria-label="استمع إلى نص القراءة كاملًا" onClick={() => speakAll(lessonPhrases.map((x) => x.text), lang.speech, rate)} className="mt-2 rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-black text-white">▶ استمع للنص كاملًا</button>
        <div className="mt-3 space-y-2">
          {lessonPhrases.slice(0, 4).map((ph, i) => (
            <div key={i} className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3">
              <p className="text-sm font-bold">س{i + 1}: ما معنى هذه الجملة من النص: «<span dir={lang.rtl ? "rtl" : "ltr"}>{ph.text}</span>»؟ وما الكلمة المفتاحية فيها؟</p>
              <p className="mt-1 text-sm text-[var(--dim)]">الإجابة النموذجية: {ph.ar} — وراجع بطاقات المفردات لتحديد الكلمة المفتاحية بنفسك ثم قارن بصوت العبارة.</p>
            </div>
          ))}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3">
            <p className="text-sm font-bold">س أخير (استنتاج): لو سمعت هذا النص في {lang.region}، ما المواقف اليومية التي قد يحدث فيها؟ اذكر موقفين على الأقل واربط كل موقف بعبارة من النص.</p>
          </div>
        </div>
      </section>

      {/* ثقافة وسياق */}
      <section aria-label="ثقافة وسياق اللغة" className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h3 className="text-lg font-black">🌍 {lang.nameAr} في سياقها الثقافي</h3>
        <ul className="mt-2 list-inside space-y-1.5 text-sm leading-6">
          <li>• تُتحدث {lang.nameAr} في {lang.region}، ويبلغ عدد متحدثيها {lang.speakers} متحدث تقريبًا.</li>
          <li>• تُكتب بـ{lang.script} وتنتمي إلى عائلة اللغات {lang.family}؛ لاحظ كيف ينعكس ذلك على ترتيب الجملة والمفردات المشتركة.</li>
          <li>• صعوبتها للناطق بالعربية: {lang.difficulty}، والوصول إلى B2 يحتاج تقريبًا {lang.hoursToB2} من الدراسة المنتظمة.</li>
          <li>• عبارات التحية والشكر في هذا الدرس هي مفتاح القبول الاجتماعي: ابدأ بها دائمًا قبل أي طلب.</li>
          <li>• عند طلب شيء، خفّف الطلب بصيغ الأدب التي تعلّمتها في عبارات الدرس بدل الأمر المباشر.</li>
          <li>• الاستماع اليومي (أخبار، أغانٍ، مسلسلات) بـ{lang.nameAr} ولو ١٠ دقائق يبني أذنك للهجات الحقيقية خارج الدرس.</li>
          <li>• دوّن كل تعبير اصطلاحي جديد تصادفه في دفترك مع مثال من عندك، وراجعه في دروس المراجعة.</li>
          <li>• قارن نطقك بنطق الصوت في هذا الدرس سطرًا بسطر؛ الفروق الصغيرة في الأصوات تصنع فهمًا أوسع لدى المستمع.</li>
        </ul>
      </section>

      {/* الاختبار */}
      <section aria-label="اختبار سريع" className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h3 className="text-lg font-black">الاختبار الموسّع — ما معنى الكلمة والعبارة؟ ({quiz.length} سؤالًا)</h3>
        <div className="mt-3 space-y-4">
          {quiz.map((q, qi) => (
            <fieldset key={qi}>
              <legend className="font-script text-xl font-bold" dir={lang.rtl ? "rtl" : "ltr"}>
                {qi + 1}. {q.word.word} <span className="text-sm text-[var(--dim)]">({q.word.translit})</span>
              </legend>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {q.options.map((opt, oi) => {
                  const chosen = answers[qi] === oi;
                  const reveal = showResult;
                  return (
                    <button
                      key={oi}
                      type="button"
                      aria-label={`السؤال ${qi + 1} — الخيار: ${opt}`}
                      aria-pressed={chosen}
                      onClick={() => setAnswers((prev) => ({ ...prev, [qi]: oi }))}
                      className={`rounded-xl border px-3 py-2 text-sm font-bold ${
                        reveal && oi === q.correctPos
                          ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                          : reveal && chosen
                            ? "border-[var(--coral)] bg-[#fdeee8] text-[var(--coral)]"
                            : chosen
                              ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                              : "border-[var(--border)] bg-[var(--bg)]"
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>
        {!showResult ? (
          <button
            type="button"
            aria-label="إظهار نتيجة الاختبار"
            disabled={!allAnswered}
            onClick={() => setShowResult(true)}
            className="mt-4 w-full rounded-xl bg-[var(--accent)] py-2.5 font-black text-white disabled:opacity-40"
          >
            {allAnswered ? "اعرض النتيجة" : "أجب عن كل الأسئلة أولًا"}
          </button>
        ) : (
          <div className="pop-in mt-4 rounded-xl bg-[var(--accent-soft)] p-3 text-center" role="status">
            <span className="text-lg font-black text-[var(--accent)]">
              نتيجتك: {score} من {quiz.length} {score === quiz.length ? "— ممتاز! 🎉" : score >= 2 ? "— أحسنت، واصل!" : "— راجع البطاقات وحاول مجددًا"}
            </span>
            <button type="button" aria-label="إعادة الاختبار" onClick={() => { setAnswers({}); setShowResult(false); }} className="mx-auto mt-2 block rounded-full border border-[var(--accent)] px-4 py-1 text-sm font-black text-[var(--accent)]">
              إعادة المحاولة
            </button>
          </div>
        )}
      </section>

      {/* مهام تحدث وكتابة وملخص وواجب */}
      <section aria-label="مهام التحدث والكتابة" className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h3 className="text-lg font-black">🗣️✍️ مهام تحدّث وكتابة — إنتاج حر</h3>
        <div className="mt-2 space-y-2 text-sm leading-6">
          <p><b>تحدّث ١:</b> قدّم نفسك وموضوع «{theme.split(":").pop()?.trim()}» في دقيقة كاملة دون توقف، مستخدمًا عبارتين على الأقل من الدرس.</p>
          <p><b>تحدّث ٢:</b> سجّل صوتك بالميكروفون أعلاه لكل عبارة، وقارن نطقك بالصوت النموذجي حتى تتطابق الإيقاعات.</p>
          <p><b>تحدّث ٣:</b> اشرح لصديق متخيَّل — بـ{lang.nameAr} — ماذا تعلّمت في هذا الدرس، بجمل من عندك لا من النص.</p>
          <p><b>كتابة ١:</b> اكتب ٥ جمل جديدة تستخدم فيها ٥ كلمات مختلفة من بطاقات المفردات.</p>
          <p><b>كتابة ٢:</b> اكتب حوارًا قصيرًا (٦ سطور) بين شخصين يدور حول «{theme.split(":").pop()?.trim()}».</p>
          <p><b>كتابة ٣:</b> اكتب فقرة (٨٠ كلمة على الأقل) عن يومك مستخدمًا أزمنة وروابط هذا المستوى، ثم اقرأها بصوت عالٍ وصحّح نطقك بالصوت.</p>
          <p><b>كتابة ٤:</b> ترجم عبارات الدرس العربية إلى {lang.nameAr} من ذاكرتك، ثم قارن بالنصوص الأصلية وصحّح الفروق.</p>
          <p><b>كتابة ٥:</b> لخّص الدرس في ٣ سطور بـ{lang.nameAr}: أهم كلمة، وأهم قاعدة، وأهم عبارة — ولماذا اخترتها.</p>
        </div>
      </section>

      <section aria-label="ملخص الدرس والواجب" className="mt-6 rounded-2xl border border-[var(--accent)] bg-[var(--accent-soft)] p-4">
        <h3 className="text-lg font-black text-[var(--accent)]">📌 ملخص الدرس وواجبه</h3>
        <ul className="mt-2 list-inside space-y-1.5 text-sm leading-6">
          <li>• {isFoundation
            ? <>تدرّبت على حروف هذا الدرس بالترتيب الأبجدي ونطقها الصحيح، وعلى {lessonPhrases.length} عبارة في حوار واستماع وإملاء وترجمة عكسية — تعلّمت حتى الآن {content.learnedPhraseCount} من {content.totalPhrases} عبارة، وتبدأ كلماتك الأولى مع مستوى A1.</>
            : <>{content.newVocab.length > 0 ? `تعلّمت ${content.newVocab.length} كلمات جديدة لأول مرة` : "رسّخت كلمات تعلّمتها في دروس سابقة"} وراجعت {content.reviewVocab.length} كلمة، وتدرّبت على {lessonPhrases.length} عبارة في حوار واستماع وإملاء وترجمة عكسية — مجموع ما تعلّمته حتى الآن {content.learnedVocabCount} من {content.totalVocab} كلمة و{content.learnedPhraseCount} من {content.totalPhrases} عبارة.</>}</li>
          <li>• درست نقطة القواعد «{grammarCards[0] ?? ""}» بعمق{grammarCards.length > 1 ? ` وراجعت ${grammarCards.length - 1} نقاط سابقة لها` : ""} ضمن تسلسل منهجي من ٣٤٤٠ نقطة في مستوى {stage.label}.</li>
          <li>• بنهاية المستوى كاملًا تستطيع: {stage.canDo}</li>
          <li>• <b>الواجب:</b> قبل الدرس التالي، أعد الاختبار حتى العلامة الكاملة، واستمع للحوار مرة صباحًا ومرة مساءً، واكتب جملة واحدة جديدة كل ساعة يقظة.</li>
          <li>• <b>قاعدة ذهبية:</b> ٢٠ دقيقة يوميًا بتركيز كامل أفضل من ٣ ساعات مرة أسبوعيًا — الاستمرارية تبني اللغة.</li>
        </ul>
      </section>

      <button
        type="button"
        aria-label={props.isCompleted ? "إلغاء إكمال هذا الدرس" : "تحديد هذا الدرس كمكتمل وكسب ١٠ نقاط"}
        onClick={props.onToggleComplete}
        className={`mt-6 w-full rounded-2xl py-3.5 text-lg font-black text-white ${props.isCompleted ? "bg-[var(--amber)]" : "bg-[var(--accent)]"}`}
      >
        {props.isCompleted ? "✓ الدرس مكتمل — اضغط للإلغاء" : "أكملت هذا الدرس ✓ (+١٠ XP)"}
      </button>
    </main>
  );
}


function BlankRow(props: { index: number; lang: Language; text: string; ar: string; rate: number }) {
  const [shown, setShown] = useState(false);
  const { lang, text, ar, rate } = props;
  const words = text.split(/\s+/).filter(Boolean);
  let blankIdx = 0;
  words.forEach((w, i) => { if (w.length > (words[blankIdx]?.length ?? 0)) blankIdx = i; });
  const blanked = words.map((w, i) => (i === blankIdx ? "ــــــــ" : w)).join(" ");
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3">
      <div className="flex items-center gap-3">
        <button type="button" aria-label={`اسمع العبارة ناقصة الكلمة رقم ${props.index + 1} كتلميح`} onClick={() => speak(text, lang.speech, rate)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-base text-white">🔊</button>
        <div className="min-w-0 flex-1">
          <div className="font-script text-lg font-bold leading-7" dir={lang.rtl ? "rtl" : "ltr"}>{shown ? text : blanked}</div>
          <div className="text-sm">{ar}</div>
          {shown && <div className="text-sm font-bold text-[var(--accent)]">الكلمة الناقصة: <span dir={lang.rtl ? "rtl" : "ltr"}>{words[blankIdx]}</span></div>}
        </div>
        <button type="button" aria-label={shown ? `إخفاء الكلمة الناقصة ${props.index + 1}` : `إظهار الكلمة الناقصة ${props.index + 1}`} onClick={() => setShown(!shown)} className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-black">{shown ? "إخفاء" : "أظهر الكلمة"}</button>
      </div>
    </div>
  );
}

function OrderRow(props: { index: number; lang: Language; text: string; ar: string; rate: number }) {
  const [shown, setShown] = useState(false);
  const { lang, text, ar, rate } = props;
  const words = text.split(/\s+/).filter(Boolean);
  const shuffled = words.length > 2 ? [...words].reverse() : [...words].reverse();
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3">
      <div className="flex flex-wrap gap-1.5" dir={lang.rtl ? "rtl" : "ltr"} aria-label={`كلمات مبعثرة للجملة ${props.index + 1}`}>
        {shuffled.map((w, i) => (
          <span key={i} className="font-script rounded-lg bg-[var(--surface2)] px-2.5 py-1 text-base font-bold">{w}</span>
        ))}
      </div>
      <div className="mt-1 text-sm">{ar}</div>
      {shown && (
        <div className="pop-in mt-2 flex items-center gap-2">
          <span className="font-script text-lg font-bold text-[var(--accent)]" dir={lang.rtl ? "rtl" : "ltr"}>{text}</span>
          <button type="button" aria-label={`اسمع الجملة الصحيحة رقم ${props.index + 1}`} onClick={() => speak(text, lang.speech, rate)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-sm text-white">🔊</button>
        </div>
      )}
      <button type="button" aria-label={shown ? `إخفاء الجملة الصحيحة ${props.index + 1}` : `إظهار الجملة الصحيحة ${props.index + 1}`} onClick={() => setShown(!shown)} className="mt-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-black">{shown ? "إخفاء" : "أظهر الجملة الصحيحة"}</button>
    </div>
  );
}

function ProduceRow(props: { index: number; lang: Language; text: string; translit: string; ar: string; rate: number }) {
  const [shown, setShown] = useState(false);
  const { lang, text, translit, ar, rate } = props;
  return (
    <div className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3">
      <button type="button" aria-label={`اسمع للإملاء العبارة رقم ${props.index + 1}`} onClick={() => speak(text, lang.speech, rate)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-base text-white">🔊</button>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-bold">{ar}</div>
        {shown ? (
          <>
            <div className="font-script text-lg font-bold leading-7" dir={lang.rtl ? "rtl" : "ltr"}>{text}</div>
            <div className="text-xs font-bold text-[var(--dim)]">{translit}</div>
          </>
        ) : (
          <div className="text-xs font-bold text-[var(--dim)]">اكتب ما تسمعه / قل الترجمة بصوت عالٍ، ثم أظهر النص للمقارنة</div>
        )}
      </div>
      <button type="button" aria-label={shown ? `إخفاء نص العبارة ${props.index + 1}` : `إظهار نص العبارة ${props.index + 1}`} onClick={() => setShown(!shown)} className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-black">{shown ? "إخفاء" : "أظهر النص"}</button>
    </div>
  );
}

function ListeningRow(props: { index: number; lang: Language; text: string; ar: string; rate: number }) {
  const [shown, setShown] = useState(false);
  const { lang, text, ar, rate } = props;
  return (
    <div className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3">
      <button type="button" aria-label={`استمع إلى العبارة رقم ${props.index + 1} دون رؤية نصها`} onClick={() => speak(text, lang.speech, rate)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-lg text-white">🔊</button>
      <div className="min-w-0 flex-1">
        {shown ? (
          <>
            <div className="font-script text-base font-bold leading-6" dir={lang.rtl ? "rtl" : "ltr"}>{text}</div>
            <div className="text-sm">{ar}</div>
          </>
        ) : (
          <span className="text-sm font-bold text-[var(--dim)]">عبارة {props.index + 1} — استمع أولًا ثم أظهر الترجمة</span>
        )}
      </div>
      <button type="button" aria-label={shown ? `إخفاء ترجمة العبارة ${props.index + 1}` : `إظهار ترجمة العبارة ${props.index + 1}`} onClick={() => setShown(!shown)} className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-black">{shown ? "إخفاء" : "أظهر الترجمة"}</button>
    </div>
  );
}
/* ------------------------------ الصفحات القانونية ومن نحن وتواصل ------------------------------ */

const LEGAL_CONTENT: Record<LegalPage, { title: string; intro: string; sections: { h: string; p: string }[] }> = {
  privacy: {
    title: "سياسة الخصوصية",
    intro: "آخر تحديث: نوفمبر ٢٠٢٦. توضّح هذه السياسة ما يجمعه فصيح ولماذا، وكيف يمكنك التحكم فيه. باستخدامك فصيح فأنت توافق على هذه السياسة.",
    sections: [
      { h: "١. ما البيانات التي نجمعها؟", p: "نحفظ فقط ما يلزم للتعلّم: الدروس التي أكملتها، اللغات المفضلة والمسجّلة، ونقاط XP وسلسلة أيام التعلّم. لا نطلب اسمًا أو بريدًا داخل نسخة Muse الحالية. عند النشر العام مع تسجيل الدخول سنحفظ البريد واسم العرض الذي تزوّدنا به لإنشاء الحساب فقط." },
      { h: "٢. الصوت والميكروفون", p: "النطق يعمل بتقنية Web Speech في متصفحك. تدريب النطق بالميكروفون لا يبدأ إلا بضغطك زر الميكروفون، ولا نسجّل صوتك ولا نخزّنه على خوادمنا. تعرّف الكلام — إن توفّر — يتم عبر متصفحك/نظام جهازك وفق سياساته." },
      { h: "٣. ملفات الارتباط والتخزين المحلي", p: "نستخدم التخزين المحلي لحفظ تفضيلات مثل الدومين الذي كتبته في شاشة النشر وقائمة التحقق. عند النشر العام قد تُستخدم ملفات ارتباط ضرورية لتسجيل الدخول وحفظ الجلسة، وأدوات تحليل مجهّلة (مثل Google Analytics) فقط بعد إعدادها من مالك الموقع." },
      { h: "٤. مشاركة البيانات", p: "لا نبيع بياناتك. لا نشارك تقدّمك التعليمي مع أطراف ثالثة إلا مزوّدي الخدمة اللازمين لتشغيل الموقع (الاستضافة وقاعدة البيانات وتسجيل الدخول) وبقدر ما يلزم تقنيًا." },
      { h: "٥. حقوقك", p: "يمكنك في أي وقت إعادة تعلّم أي لغة من الصفر (يحذف تقدّمها)، وطلب حذف حسابك وبياناتك بالتواصل معنا من صفحة «تواصل معنا». عند الحذف تُزال بيانات التقدّم والحساب نهائيًا خلال ٣٠ يومًا كحد أقصى." },
      { h: "٦. الأطفال", p: "فصيح تعليمي وآمن المحتوى، لكن إنشاء حساب عند النشر العام يكون لمن بلغ ١٣ عامًا فأكثر أو بموافقة ولي الأمر وفق قانون بلده." },
      { h: "٧. التعديلات", p: "قد نحدّث هذه السياسة عند إضافة مزايا (مثل تسجيل الدخول). سنغيّر تاريخ «آخر تحديث» أعلى الصفحة، والتعديلات الجوهرية تُعلن داخل الموقع قبل سريانها." },
    ],
  },
  terms: {
    title: "الشروط والأحكام",
    intro: "آخر تحديث: نوفمبر ٢٠٢٦. باستخدامك فصيح فأنت توافق على هذه الشروط. إن لم توافق، فضلًا توقّف عن الاستخدام.",
    sections: [
      { h: "١. الخدمة", p: "فصيح منصّة تعليم لغات تقدّم مناهج منظمة وفق الإطار الأوروبي CEFR من التأسيس حتى C2 في ٨٠ لغة، بدروس تفاعلية وصوتيات عبر متصفحك. المحتوى تعليمي ولا يمنح شهادة رسمية معتمدة من جهة خارجية." },
      { h: "٢. حسابك ومسؤوليتك", p: "عند توفّر تسجيل الدخول أنت مسؤول عن سرية بيانات دخولك وعن كل نشاط يتم عبر حسابك. لا تشارك كلمة المرور مع أي شخص — فريق فصيح لن يطلبها منك أبدًا." },
      { h: "٣. الاستخدام المقبول", p: "لا تستخدم الموقع لأي غرض غير قانوني، ولا تحاول تعطيل الخدمة أو استخراج المحتوى آليًا بكميات كبيرة لإعادة بيعه، ولا تنتحل هوية غيرك." },
      { h: "٤. الملكية الفكرية", p: "مناهج فصيح وتنظيمه وشعاره وتصميمه ملك لأصحابه. مفردات اللغات وعباراتها اليومية حقائق لغوية عامة. يمكنك استخدام ما تتعلّمه بحرية في حياتك ودراستك وعملك." },
      { h: "٥. توفّر الخدمة ودقّة المحتوى", p: "نبذل جهدًا معقولًا لدقّة المحتوى واستمرار الخدمة، لكن النطق الآلي يعتمد على أصوات جهازك ومتصفحك وقد يختلف عن النطق البشري، وأعداد المتحدثين أرقام تقريبية منشورة لأغراض تعليمية." },
      { h: "٦. حدود المسؤولية", p: "تُقدَّم الخدمة «كما هي». لا نتحمّل مسؤولية أضرار غير مباشرة ناتجة عن الاستخدام أو انقطاعه، في حدود ما يسمح به القانون." },
      { h: "٧. إنهاء الاستخدام والتعديل", p: "قد نوقف حسابًا يخالف هذه الشروط، وقد نعدّل الشروط مع تحديث التاريخ أعلى الصفحة. استمرارك بعد التعديل يعني موافقتك عليه." },
    ],
  },
  about: {
    title: "من نحن — عن فصيح",
    intro: "فصيح منصّة عربية وُلدت من فكرة بسيطة: أن يتعلّم الناطق بالعربية أي لغة كبرى في العالم بمسار واحد واضح، من أول حرف حتى الإتقان، دون تشتّت بين تطبيقات ومصادر متفرقة.",
    sections: [
      { h: "ماذا يقدّم فصيح؟", p: "٨٠ لغة بترتيب مدروس من الإنجليزية إلى السواحيلية، لكل لغة ٣٠١٠٠ درس: ٤٣٠٠ درس في كل مستوى من المستويات السبعة (التأسيس والحروف، A1، A2، B1، B2، C1، C2) — بإجمالي ٢٤٠٨٠٠٠ درس. كل درس يجمع مفردات وبطاقات، عبارات حقيقية، ١٠ بطاقات قواعد مفصّلة من أصل ٣٤٤٠ نقطة في المستوى، استماعًا ونطقًا، حوارًا، فراغات وترتيب كلمات وإملاءً، قراءة بأسئلة فهم، وثقافة وسياقًا، واختبارًا موسّعًا ومهام تحدّث وكتابة." },
      { h: "منهجنا", p: "نبني المسار على الإطار الأوروبي المرجعي المشترك للغات CEFR، ونبدأ من الأبجدية والأصوات قبل أي قاعدة. لكل درس محتوى يُختار له وحده من بنك مفردات وعبارات اللغة الكامل، فلا يتطابق درسان. الشرح كله بالعربية، والمحتوى باللغة الهدف مع نطق فوري بأصوات جهازك." },
      { h: "لماذا ٨٠ لغة؟", p: "لأن طموح المتعلّم لا يقف عند لغة واحدة: طالبٌ يحتاج الألمانية للدراسة، وموظّف يحتاج الإنجليزية للعمل، ومسافر يحتاج الإسبانية، وقارئ يحتاج الفرنسية. في فصيح تنتقل بينها كلها بنفس الطريقة ونفس الوضوح، وتقدّمك محفوظ لكل لغة على حدة." },
      { h: "قيمنا", p: "الوضوح قبل الزخرفة، والاستمرارية قبل الحماس المؤقت (٢٠ دقيقة يوميًا تبني لغة)، والصدق في الأرقام: أعداد المتحدثين عندنا تقريبية وموسومة بذلك، ولا ندّعي شهادات لا نمنحها." },
    ],
  },
  contact: {
    title: "تواصل معنا",
    intro: "سؤال عن درس؟ اقتراح لغة أو تصحيح؟ مشكلة في الصوت؟ اكتب لنا من النموذج بالأسفل — يُحفظ طلبك هنا ويمكنك نسخه وإرساله، وسنضيف بريدًا رسميًا للدعم عند إطلاق الدومين النهائي.",
    sections: [
      { h: "قبل أن تراسلنا عن الصوت", p: "تأكد أن صوت الجهاز غير مكتوم، وجرّب Chrome أو Safari، واضغط أي زر صوت بعد لمس الشاشة مرة واحدة (المتصفحات تشترط تفاعلًا أولًا). إن استمرت المشكلة اذكر في رسالتك: اللغة، الدرس، نوع الجهاز والمتصفح." },
      { h: "طلبات الخصوصية والحذف", p: "لطلب حذف حسابك أو بياناتك اختر موضوع «خصوصية وحذف بيانات» في النموذج، وسنتعامل مع الطلب خلال ٣٠ يومًا كحد أقصى عند توفّر الحسابات العامة." },
    ],
  },
};

function LegalView(props: { page: LegalPage; onBack: () => void; onOpenLegal: (p: LegalPage) => void }) {
  const c = LEGAL_CONTENT[props.page];
  const [name, setName] = useState("");
  const [topic, setTopic] = useState("سؤال عام");
  const [msg, setMsg] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [formErr, setFormErr] = useState<string | null>(null);
  return (
    <main className="mx-auto w-full max-w-3xl px-4 lg:max-w-5xl pb-16">
      <div className="sticky top-0 z-30 -mx-4 bg-[var(--bg)] px-4 pb-2 pt-safe">
        <button type="button" aria-label="العودة إلى الصفحة الرئيسية" onClick={props.onBack} className="mt-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-1.5 text-sm font-bold">→ الرئيسية</button>
      </div>
      <article>
        <h2 className="mt-2 text-3xl font-black">{c.title}</h2>
        <p className="mt-2 leading-7 text-[var(--dim)]">{c.intro}</p>
        {c.sections.map((s) => (
          <section key={s.h} className="mt-5">
            <h3 className="text-lg font-black text-[var(--accent)]">{s.h}</h3>
            <p className="mt-1 leading-8">{s.p}</p>
          </section>
        ))}
      </article>
      {props.page === "contact" && (
        <section aria-label="نموذج التواصل" className="mt-8 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <h3 className="text-lg font-black">✉️ نموذج التواصل</h3>
          <label htmlFor="ct-name" className="mt-3 block text-sm font-bold">الاسم</label>
          <input id="ct-name" aria-label="اسمك" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2" placeholder="اسمك" />
          <label htmlFor="ct-topic" className="mt-3 block text-sm font-bold">الموضوع</label>
          <select id="ct-topic" aria-label="موضوع الرسالة" value={topic} onChange={(e) => setTopic(e.target.value)} className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2">
            {["سؤال عام", "مشكلة في الصوت", "تصحيح محتوى", "اقتراح لغة أو ميزة", "خصوصية وحذف بيانات", "شراكة أو أعمال"].map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <label htmlFor="ct-msg" className="mt-3 block text-sm font-bold">رسالتك</label>
          <textarea id="ct-msg" aria-label="نص رسالتك" value={msg} onChange={(e) => setMsg(e.target.value)} maxLength={2000} rows={5} className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2" placeholder="اكتب رسالتك هنا…" />
          {formErr && <p role="alert" className="mt-2 text-sm font-bold text-[var(--coral)]">{formErr}</p>}
          <button type="button" aria-label="حفظ الرسالة وتجهيزها للإرسال" onClick={() => { if (!msg.trim()) { setFormErr("اكتب رسالتك أولًا قبل الحفظ."); return; } setFormErr(null); const text = `الموضوع: ${topic}\nالاسم: ${name || "—"}\n\n${msg}`; try { localStorage.setItem("fsyh-contact-draft", text); } catch { /* تجاهل */ } setSent(text); }} className="mt-3 w-full rounded-xl bg-[var(--accent)] py-2.5 font-black text-white">حفظ الرسالة</button>
          {sent && (
            <div className="pop-in mt-3 rounded-xl bg-[var(--accent-soft)] p-3" role="status">
              <p className="text-sm font-bold">✓ حُفظت رسالتك على هذا الجهاز. انسخها وأرسلها إلينا عند إعلان بريد الدعم الرسمي مع الدومين النهائي:</p>
              <pre className="mt-2 whitespace-pre-wrap rounded-lg bg-[var(--surface)] p-3 text-sm leading-6">{sent}</pre>
              <button type="button" aria-label="نسخ نص الرسالة" onClick={() => { try { void navigator.clipboard?.writeText(sent); } catch { /* تجاهل */ } }} className="mt-2 rounded-full border border-[var(--accent)] px-4 py-1.5 text-sm font-black text-[var(--accent)]">نسخ الرسالة</button>
            </div>
          )}
        </section>
      )}
      <nav aria-label="صفحات أخرى" className="mt-8 flex flex-wrap gap-2">
        {(Object.keys(LEGAL_CONTENT) as LegalPage[]).filter((p) => p !== props.page).map((p) => (
          <button key={p} type="button" aria-label={`افتح ${LEGAL_CONTENT[p].title}`} onClick={() => props.onOpenLegal(p)} className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-bold">{LEGAL_CONTENT[p].title}</button>
        ))}
      </nav>
    </main>
  );
}

/* ------------------------------ شاشة الجاهزية للنشر ------------------------------ */

const CHECKLIST: { id: string; label: string; detail: string; auto?: boolean }[] = [
  { id: "seo", label: "SEO الأساسي (عناوين ووصف و OG و JSON-LD)", detail: "تم داخل index.html + تحديث ديناميكي لكل لغة ودرس", auto: true },
  { id: "sitemap", label: "sitemap.xml و robots.txt", detail: "تم — ٨٠ لغة × ٧ مستويات + الصفحات القانونية، قابلان لإعادة التوليد بالدومين الجديد", auto: true },
  { id: "legal", label: "الصفحات القانونية ومن نحن وتواصل", detail: "تم — خصوصية وشروط ومن نحن وتواصل معنا داخل التطبيق", auto: true },
  { id: "pwa", label: "أيقونة و manifest و og-image", detail: "تم — favicon.svg و manifest.webmanifest و og-image.svg", auto: true },
  { id: "verceljson", label: "إعدادات Vercel (rewrites وهيدرز)", detail: "تم — vercel.json جاهز للتنزيل والرفع", auto: true },
  { id: "github", label: "إنشاء مستودع GitHub ورفع الكود", detail: "خطوة حسابك: github.com → New repository → ارفع المشروع (git push)" },
  { id: "vercel", label: "استيراد المشروع في Vercel والنشر", detail: "خطوة حسابك: vercel.com → Add New → Project → Import → Deploy" },
  { id: "domain", label: "شراء دومين وربطه في Vercel", detail: "خطوة حسابك: Vercel → Settings → Domains + ضبط DNS عند مسجّل الدومين" },
  { id: "db", label: "قاعدة بيانات خارجية + تسجيل دخول", detail: "Supabase أو Vercel Postgres — نسخة Muse وحدها لا تكفي على Vercel (انظر .env.example)" },
  { id: "gsc", label: "Google Search Console وإرسال sitemap", detail: "خطوة حسابك: أضف الدومين، تحقق من الملكية، أرسل sitemap.xml" },
  { id: "audio", label: "تأكيد الصوت على جهازك الحقيقي", detail: "جرّب الإنجليزية — الدرس ١: حرف A ثم «اسمع المثال»" },
];

function PublishView(props: { state: State; onBack: () => void; onOpenLegal: (p: LegalPage) => void }) {
  const [domain, setDomain] = useState(() => { try { return localStorage.getItem("fsyh-domain") ?? ""; } catch { return ""; } });
  const [checks, setChecks] = useState<Record<string, boolean>>(() => { try { return JSON.parse(localStorage.getItem("fsyh-checks") ?? "{}") as Record<string, boolean>; } catch { return {}; } });
  const base = normalizeDomain(domain);
  const toggleCheck = (id: string, v: boolean) => { const next = { ...checks, [id]: v }; setChecks(next); try { localStorage.setItem("fsyh-checks", JSON.stringify(next)); } catch { /* تجاهل */ } };
  const doneCount = CHECKLIST.filter((c) => c.auto || checks[c.id]).length;
  const progressCsv = ["language,stage,lesson,completed_at", ...props.state.progress.map((r) => `${r.languageCode},${r.stage},${r.lessonIndex + 1},${r.completedAt}`)].join("\n");
  return (
    <main className="mx-auto w-full max-w-3xl px-4 lg:max-w-5xl pb-16">
      <div className="sticky top-0 z-30 -mx-4 bg-[var(--bg)] px-4 pb-2 pt-safe">
        <button type="button" aria-label="العودة إلى الصفحة الرئيسية" onClick={props.onBack} className="mt-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-1.5 text-sm font-bold">→ الرئيسية</button>
      </div>
      <h2 className="mt-2 text-3xl font-black">🚀 الجاهزية للنشر على Vercel و Google</h2>
      <p className="mt-2 leading-7 text-[var(--dim)]">كل ما يمكن تجهيزه داخل فصيح نفسه صار جاهزًا هنا. الخطوات التي تحتاج حساباتك (GitHub و Vercel والدومين) لا يستطيع أي مساعد تنفيذها بدلًا منك — ولا تشارك كلمة مرورك أو كود تحققك مع أي أحد أبدًا؛ الربط يتم من الصفحات الرسمية وأنت مسجّل الدخول بنفسك.</p>

      <section aria-label="ملخص الجاهزية" className="mt-4 grid grid-cols-3 gap-2">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 text-center"><div className="text-xl font-black text-[var(--accent)]">{doneCount}/{CHECKLIST.length}</div><div className="text-xs font-bold text-[var(--dim)]">بندًا جاهزًا</div></div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 text-center"><div className="text-xl font-black text-[var(--accent)]">٨٠ لغة</div><div className="text-xs font-bold text-[var(--dim)]">في sitemap</div></div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 text-center"><div className="text-xl font-black text-[var(--accent)]">٥٦٥</div><div className="text-xs font-bold text-[var(--dim)]">رابطًا في sitemap</div></div>
      </section>

      <section aria-label="دومينك النهائي" className="mt-6 rounded-2xl border border-[var(--accent)] bg-[var(--accent-soft)] p-4">
        <h3 className="text-lg font-black">🌐 دومينك النهائي</h3>
        <p className="mt-1 text-sm leading-6">اكتب الدومين الذي تريد النشر عليه (مثل faseeh.com) — ستتولّد كل الملفات بالأسفل به، ويُحفظ على جهازك.</p>
        <label htmlFor="pub-domain" className="sr-only">الدومين النهائي للموقع</label>
        <input id="pub-domain" aria-label="الدومين النهائي للموقع" dir="ltr" value={domain} onChange={(e) => { setDomain(e.target.value); try { localStorage.setItem("fsyh-domain", e.target.value); } catch { /* تجاهل */ } }} placeholder="faseeh.com" className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-left" />
        <p className="mt-2 text-sm font-bold" dir="ltr">{base}/</p>
      </section>

      <section aria-label="معاينة ظهور فصيح في جوجل" className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h3 className="text-lg font-black">🔎 هكذا سيظهر فصيح في نتائج Google</h3>
        <div className="mt-3 rounded-xl border border-[var(--border)] bg-white p-4" dir="rtl">
          <div className="flex items-center gap-2 text-sm text-[#202124]"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#0B6B4F] font-bold text-white">ف</span><span>فصيح</span><span className="text-xs text-[#5f6368]" dir="ltr">{base}</span></div>
          <div className="mt-1 text-xl leading-7 text-[#1a0dab]">فصيح | تعلّم ٨٠ لغة من الحروف حتى C2 — ٢٤٠٨٠٠٠ درس تفاعلي</div>
          <p className="mt-0.5 text-sm leading-6 text-[#4d5156]">فصيح — منصّة عربية لتعلّم أشهر ٨٠ لغة في العالم من الحرف الأول حتى الإتقان C2 وفق الإطار الأوروبي CEFR. ٢٤٠٨٠٠٠ درس تفاعلي صوتي، ٣٤٤٠ نقطة قواعد في كل مستوى.</p>
        </div>
        <p className="mt-2 text-xs leading-5 text-[var(--dim)]">معاينة تقريبية لشكل النتيجة — النصوص نفسها مضبوطة في وسوم الصفحة وبيانات JSON-LD.</p>
      </section>

      <section aria-label="قائمة تحقق النشر" className="mt-6">
        <h3 className="text-lg font-black">✅ قائمة التحقق</h3>
        <div className="mt-2 space-y-2">
          {CHECKLIST.map((c) => {
            const done = c.auto || !!checks[c.id];
            return (
              <div key={c.id} className="flex items-start gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
                {c.auto ? <span aria-label="مكتمل تلقائيًا" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] font-black text-white">✓</span> : (
                  <input type="checkbox" aria-label={`إتمام بند: ${c.label}`} checked={!!checks[c.id]} onChange={(e) => toggleCheck(c.id, e.target.checked)} className="mt-1 h-6 w-6 shrink-0 accent-[#0B6B4F]" />
                )}
                <span className="min-w-0 flex-1"><span className={`block font-black ${done ? "text-[var(--accent)]" : ""}`}>{c.label}</span><span className="block text-sm leading-6 text-[var(--dim)]">{c.detail}</span></span>
              </div>
            );
          })}
        </div>
      </section>

      <section aria-label="تنزيل ملفات النشر" className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h3 className="text-lg font-black">⬇️ ملفات النشر — تنزيل فوري بالدومين أعلاه</h3>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <button type="button" aria-label="تنزيل sitemap.xml" onClick={() => downloadText("sitemap.xml", buildSitemap(base), "application/xml;charset=utf-8")} className="rounded-xl bg-[var(--accent)] px-4 py-2.5 font-black text-white">sitemap.xml (٨٠ لغة)</button>
          <button type="button" aria-label="تنزيل robots.txt" onClick={() => downloadText("robots.txt", buildRobots(base))} className="rounded-xl bg-[var(--accent)] px-4 py-2.5 font-black text-white">robots.txt</button>
          <button type="button" aria-label="تنزيل manifest.webmanifest" onClick={() => downloadText("manifest.webmanifest", buildManifest(), "application/json;charset=utf-8")} className="rounded-xl bg-[var(--accent)] px-4 py-2.5 font-black text-white">manifest.webmanifest</button>
          <button type="button" aria-label="تنزيل vercel.json" onClick={() => downloadText("vercel.json", buildVercelJson(), "application/json;charset=utf-8")} className="rounded-xl bg-[var(--accent)] px-4 py-2.5 font-black text-white">vercel.json</button>
          <button type="button" aria-label="تنزيل نموذج متغيرات البيئة" onClick={() => downloadText(".env.example", buildEnvExample(base))} className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-2.5 font-black">.env.example</button>
          <button type="button" aria-label="تنزيل دليل النشر" onClick={() => downloadText("README-VERCEL.md", buildReadme(base), "text/markdown;charset=utf-8")} className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-2.5 font-black">دليل النشر README</button>
          <button type="button" aria-label="تصدير كتالوج اللغات كاملًا بصيغة JSON" onClick={() => downloadText("faseeh-catalog.json", JSON.stringify({ exportedAt: new Date().toISOString(), site: base, languages: ALL_LANGUAGES, stages: STAGES }, null, 2), "application/json;charset=utf-8")} className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-2.5 font-black">تصدير الكتالوج JSON (٨٠ لغة)</button>
          <button type="button" aria-label="تصدير تقدمك التعليمي بصيغة CSV" onClick={() => downloadText("faseeh-progress.csv", progressCsv, "text/csv;charset=utf-8")} className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-2.5 font-black">تصدير تقدّمك CSV ({props.state.progress.length} درسًا)</button>
          <button type="button" aria-label="تصدير تقدمك والمفضلة بصيغة JSON" onClick={() => downloadText("faseeh-progress.json", JSON.stringify(props.state, null, 2), "application/json;charset=utf-8")} className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-2.5 font-black">تصدير تقدّمك JSON</button>
        </div>
        <p className="mt-2 text-xs leading-5 text-[var(--dim)]">ضع sitemap.xml و robots.txt و manifest في مجلد public، و vercel.json و .env.example في جذر المشروع عند الرفع إلى GitHub.</p>
      </section>

      <section aria-label="خطوات النشر على Vercel خطوة بخطوة" className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h3 className="text-lg font-black">🪜 خطوات Vercel و Google بالترتيب</h3>
        <ol className="mt-2 list-inside space-y-2 text-sm leading-7">
          <li><b>١. GitHub:</b> أنشئ مستودعًا جديدًا، وارفع المشروع المُصدَّر (أو انسخ الملفات التي نزّلتها هنا إلى مشروع Vite). لا ترفع أي كلمات مرور أو مفاتيح حقيقية.</li>
          <li><b>٢. Vercel:</b> سجّل دخولك بنفسك في vercel.com ← Add New ← Project ← اختر المستودع ← Deploy. أمر البناء: bun run build — مجلد الإخراج: client/dist.</li>
          <li><b>٣. الدومين:</b> Settings ← Domains ← أضف {domain || "دومينك"} واتبع تعليمات DNS، ثم عُد هنا ونزّل sitemap و robots من جديد (سيحملان الدومين الصحيح تلقائيًا).</li>
          <li><b>٤. قاعدة البيانات والدخول:</b> أنشئ مشروع Supabase، ضع مفاتيحه في Vercel ← Settings ← Environment Variables (القالب في .env.example)، وفعّل Auth بالبريد أو Google.</li>
          <li><b>٥. Search Console:</b> أضف الدومين، تحقّق من الملكية عبر DNS، ثم Sitemaps ← أرسل: {base}/sitemap.xml</li>
          <li><b>٦. تحقّق أخير:</b> افتح الموقع من جوالك، جرّب صوت أول درس، وسجّل دخولك وأكمل درسًا وتأكد أنه محفوظ بعد إعادة الفتح.</li>
        </ol>
        <div className="mt-3 rounded-xl bg-[#fef3c7] p-3 text-sm font-bold leading-6 text-[#92400e]">⚠️ تنبيه أمان: لن يطلب منك فصيح أو أي مساعد ذكاء اصطناعي كلمة مرور GitHub أو Vercel أو كود تحقق. أي صفحة تطلبها خارج vercel.com و github.com الرسميين — أغلقها فورًا.</div>
      </section>

      <nav aria-label="الصفحات القانونية" className="mt-6 flex flex-wrap gap-2">
        {(Object.keys(LEGAL_CONTENT) as LegalPage[]).map((p) => (
          <button key={p} type="button" aria-label={`افتح ${LEGAL_CONTENT[p].title}`} onClick={() => props.onOpenLegal(p)} className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-bold">{LEGAL_CONTENT[p].title}</button>
        ))}
      </nav>
    </main>
  );
}
