// مولّد الصفحات الثابتة الحقيقية لفصيح (إصلاح AdSense — ٢٠٢٦-١٢-١٥).
// يولّد من بيانات المنهج الفعلية (client/src/data*.ts + lesson.ts):
//   client/public/ads.txt
//   client/public/{about,privacy,terms,contact}.html
//   client/public/languages.html            (فهرس اللغات الثمانين)
//   client/public/languages/<id>.html       (دليل كل لغة — ٨٠ صفحة)
//   client/public/languages/<id>/<stage>.html (صفحة كل مستوى — ٥٦٠ صفحة)
//   client/public/sitemap.xml + robots.txt + site.css
//   client/public/blog.html + client/public/blog/<slug>.html (مقالات تحريرية أصلية)
// ويحدّث كتلة JSON-LD في client/index.html بين علامتي ADSENSE-JSONLD.
// محتوى المقالات وأوصاف اللغات الفريدة في scripts/content/*.json (جولة ٢٠٢٦-١٢-٢٦:
// ردًّا على رفض AdSense الثاني لسبب وحيد «محتوى منخفض القيمة»).
// التشغيل: bun run generate:static   (من جذر المستودع)
// لا يمسّ بيانات الدروس ولا منطق التطبيق؛ الصفحات وصف صادق للموقع الحقيقي.
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { ALL_LANGUAGES, STAGES, type Language, type Stage } from "../client/src/data";
import { vocabPool, grammarExplain } from "../client/src/lesson";
import articles1 from "./content/articles-1.json";
import articles2 from "./content/articles-2.json";
import articles3 from "./content/articles-3.json";
import profiles1 from "./content/profiles-1.json";
import profiles2 from "./content/profiles-2.json";

interface Article { slug: string; title: string; description: string; date: string; category: string; langs: string[]; bodyHtml: string }
interface LangProfile { intro: string; grammar: string; arabicSpeaker: string; tips: string[] }
const ARTICLES = [...articles1, ...articles2, ...articles3] as unknown as Article[];
const PROFILES = { ...profiles1, ...profiles2 } as unknown as Record<string, LangProfile>;
const articleBySlug = new Map(ARTICLES.map((a) => [a.slug, a]));

const BASE = "https://learnfaseeh.vercel.app";
const PUB = "pub-2954764639397704";
const EMAIL = "mohamedalsnusi22@gmail.com";
const LASTMOD = "2026-12-26";
const PUBLIC = join(import.meta.dir, "..", "client", "public");
const INDEX_HTML = join(import.meta.dir, "..", "client", "index.html");

const ADSENSE_SNIPPET = `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-${PUB}" crossorigin="anonymous"></script>`;

function esc(s: string): string {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
function jsonLd(obj: unknown): string {
  return `<script type="application/ld+json">${JSON.stringify(obj).replaceAll("<", "\\u003c")}</script>`;
}
const arNum = (n: number) => n.toLocaleString("ar-EG");

const NAV = `<header class="site-header">
  <a class="brand" href="/">فصيح <span>Faseeh</span></a>
  <nav aria-label="التنقل الرئيسي">
    <a href="/">الرئيسية والدروس</a>
    <a href="/languages">كل اللغات</a>
    <a href="/blog">مدونة فصيح</a>
    <a href="/about">من نحن</a>
    <a href="/privacy">سياسة الخصوصية</a>
    <a href="/terms">الشروط والأحكام</a>
    <a href="/contact">تواصل معنا</a>
  </nav>
</header>`;

const FOOTER = `<footer class="site-footer">
  <p><strong>فصيح</strong> — منصّة عربية لتعلّم ٨٠ لغة من الحروف حتى C2 وفق الإطار الأوروبي CEFR، بإجمالي ٢٤٠٨٠٠٠ درس تفاعلي.</p>
  <nav aria-label="روابط تذييل الصفحة">
    <a href="/">ابدأ التعلّم</a> · <a href="/languages">أدلة اللغات</a> · <a href="/blog">مدونة فصيح</a> · <a href="/about">من نحن</a> ·
    <a href="/privacy">سياسة الخصوصية</a> · <a href="/terms">الشروط والأحكام</a> · <a href="/contact">تواصل معنا</a>
  </nav>
  <p class="muted">أعداد المتحدثين أرقام تقريبية منشورة لأغراض تعليمية. المحتوى تعليمي ولا يمنح شهادة رسمية من جهة خارجية.</p>
</footer>`;

interface PageOpts {
  title: string;
  description: string;
  path: string; // e.g. /about or /languages/en
  body: string;
  extraLd?: unknown[];
}

function page(o: PageOpts): string {
  const url = BASE + o.path;
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="color-scheme" content="light dark" />
<meta name="theme-color" content="#0B6B4F" />
<title>${esc(o.title)}</title>
<meta name="description" content="${esc(o.description)}" />
<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />
<link rel="canonical" href="${url}" />
<meta property="og:type" content="article" />
<meta property="og:site_name" content="فصيح" />
<meta property="og:title" content="${esc(o.title)}" />
<meta property="og:description" content="${esc(o.description)}" />
<meta property="og:url" content="${url}" />
<meta property="og:image" content="${BASE}/og-image.svg" />
<meta property="og:locale" content="ar_EG" />
<meta name="twitter:card" content="summary_large_image" />
<link rel="icon" type="image/svg+xml" href="/favicon.svg" />
<link rel="stylesheet" href="/site.css" />
<!-- AdSense: publisher ca-${PUB} (site verification, keep in <head>) -->
${ADSENSE_SNIPPET}
${(o.extraLd ?? []).map(jsonLd).join("\n")}
</head>
<body>
${NAV}
<main>
${o.body}
</main>
${FOOTER}
</body>
</html>
`;
}

function breadcrumb(items: { name: string; path: string }[]): unknown {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.name,
      item: BASE + it.path,
    })),
  };
}

function faqLd(qa: { q: string; a: string }[]): unknown {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: qa.map((x) => ({
      "@type": "Question",
      name: x.q,
      acceptedAnswer: { "@type": "Answer", text: x.a },
    })),
  };
}

function faqHtml(qa: { q: string; a: string }[]): string {
  return `<section aria-label="أسئلة شائعة"><h2>أسئلة شائعة</h2>${qa
    .map((x) => `<details><summary>${esc(x.q)}</summary><p>${esc(x.a)}</p></details>`)
    .join("\n")}</section>`;
}

function vocabTable(words: { word: string; translit: string; ar: string }[], lang: Language): string {
  const dir = lang.rtl ? "rtl" : "ltr";
  return `<div class="table-wrap"><table>
<thead><tr><th>الكلمة</th><th>النطق التقريبي</th><th>المعنى بالعربية</th></tr></thead>
<tbody>${words
    .map(
      (w) =>
        `<tr><td dir="${dir}" lang="${esc(lang.speech)}"><strong>${esc(w.word)}</strong></td><td>${esc(w.translit)}</td><td>${esc(w.ar)}</td></tr>`,
    )
    .join("\n")}</tbody></table></div>`;
}

function phraseTable(lang: Language): string {
  const dir = lang.rtl ? "rtl" : "ltr";
  return `<div class="table-wrap"><table>
<thead><tr><th>العبارة</th><th>النطق التقريبي</th><th>المعنى بالعربية</th></tr></thead>
<tbody>${lang.phrases
    .map(
      (p) =>
        `<tr><td dir="${dir}" lang="${esc(lang.speech)}"><strong>${esc(p.text)}</strong></td><td>${esc(p.translit)}</td><td>${esc(p.ar)}</td></tr>`,
    )
    .join("\n")}</tbody></table></div>`;
}

const SITE_CSS = `/* فصيح — أنماط الصفحات الثابتة (أدلة اللغات والصفحات التعريفية والقانونية) */
:root{--accent:#0B6B4F;--accent-soft:#e6f4ee;--bg:#fffbf0;--surface:#fff;--text:#1c2420;--muted:#5b6a62;--border:#e3ddd0}
@media (prefers-color-scheme:dark){:root{--bg:#101613;--surface:#18201b;--text:#eef4f0;--muted:#a7b8ae;--border:#2a352e;--accent-soft:#14352a}}
*{box-sizing:border-box}
body{margin:0;font-family:system-ui,"Segoe UI",Tahoma,Arial,sans-serif;background:var(--bg);color:var(--text);line-height:1.9}
a{color:var(--accent)}
.site-header{position:sticky;top:0;background:var(--surface);border-bottom:1px solid var(--border);padding:.6rem 1rem;display:flex;flex-wrap:wrap;gap:.5rem 1.2rem;align-items:center;z-index:10}
.brand{font-size:1.5rem;font-weight:900;color:var(--accent);text-decoration:none}
.brand span{font-size:.85rem;color:var(--muted);font-weight:700}
.site-header nav{display:flex;flex-wrap:wrap;gap:.2rem 1rem}
.site-header nav a{color:var(--text);text-decoration:none;font-weight:700;font-size:.95rem}
.site-header nav a:hover{color:var(--accent)}
main{max-width:880px;margin:0 auto;padding:1.2rem 1rem 3rem}
h1{font-size:2rem;line-height:1.4;margin:.4rem 0}
h2{font-size:1.4rem;color:var(--accent);margin:2rem 0 .6rem}
h3{font-size:1.1rem;margin:1.4rem 0 .4rem}
.lead{font-size:1.12rem}
.muted{color:var(--muted)}
.crumbs{font-size:.9rem;color:var(--muted)}
.cta{display:inline-block;background:var(--accent);color:#fff!important;text-decoration:none;font-weight:900;padding:.8rem 1.6rem;border-radius:999px;margin:.8rem 0}
.cta:hover{opacity:.92}
.facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:.7rem;margin:1rem 0}
.fact{background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:.7rem .9rem}
.fact b{display:block;color:var(--accent);font-size:.85rem}
.table-wrap{overflow-x:auto;background:var(--surface);border:1px solid var(--border);border-radius:14px;margin:.8rem 0}
table{border-collapse:collapse;width:100%;min-width:480px}
th,td{padding:.5rem .8rem;border-bottom:1px solid var(--border);text-align:right;vertical-align:top}
th{background:var(--accent-soft);color:var(--accent)}
details{background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:.6rem 1rem;margin:.5rem 0}
summary{font-weight:800;cursor:pointer}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:.8rem;margin:1rem 0}
.card{display:block;background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:.9rem 1rem;text-decoration:none;color:var(--text)}
.card:hover{border-color:var(--accent)}
.card b{color:var(--accent)}
.card .meta{color:var(--muted);font-size:.9rem}
.site-footer{border-top:1px solid var(--border);background:var(--surface);padding:1.4rem 1rem;text-align:center}
.site-footer nav{margin:.5rem 0}
.byline{color:var(--muted);font-size:.95rem;border-bottom:1px solid var(--border);padding-bottom:.8rem;margin-bottom:1.2rem}
article p{margin:.9rem 0}
article ul,article ol{padding-inline-start:1.4rem}
.tag{display:inline-block;background:var(--accent-soft);color:var(--accent);border-radius:999px;padding:.1rem .8rem;font-size:.85rem;font-weight:800}
`;

// ---------------------------------------------------------------- الصفحات التعريفية والقانونية
function legalPages(): { file: string; html: string }[] {
  const updated = `<p class="muted">آخر تحديث: ١٥ ديسمبر ٢٠٢٦.</p>`;
  const updatedNew = `<p class="muted">آخر تحديث: ٢٦ ديسمبر ٢٠٢٦.</p>`;
  const about = page({
    title: "من نحن — عن فصيح | تعلّم ٨٠ لغة من الحروف حتى C2",
    description:
      "فصيح منصّة عربية لتعلّم ٨٠ لغة من الحرف الأول حتى الإتقان C2 وفق الإطار الأوروبي CEFR: ٢٤٠٨٠٠٠ درس تفاعلي، شرح كامل بالعربية، أبجديات ونطق وقواعد واختبارات.",
    path: "/about",
    extraLd: [
      breadcrumb([
        { name: "فصيح", path: "/" },
        { name: "من نحن", path: "/about" },
      ]),
      {
        "@context": "https://schema.org",
        "@type": "AboutPage",
        name: "من نحن — عن فصيح",
        url: `${BASE}/about`,
        inLanguage: "ar",
        about: { "@type": "Organization", name: "فصيح", url: `${BASE}/` },
      },
    ],
    body: `<p class="crumbs"><a href="/">فصيح</a> ← من نحن</p>
<h1>من نحن — عن فصيح</h1>
${updatedNew}
<p class="lead">فصيح منصّة عربية وُلدت من فكرة بسيطة: أن يتعلّم الناطق بالعربية أيَّ لغة كبرى في العالم بمسار واحد واضح، من أول حرف حتى الإتقان، دون تشتّت بين تطبيقات ومصادر متفرقة. الشرح كله بالعربية، والمحتوى باللغة التي تتعلّمها، مع نطق فوري من متصفحك.</p>
<a class="cta" href="/">ابدأ التعلّم مجانًا</a>
<h2>ماذا يقدّم فصيح؟</h2>
<p>يقدّم فصيح <strong>٨٠ لغة</strong> مرتّبة بعناية من الإنجليزية إلى السواحيلية، ولكل لغة مسار كامل من <strong>٣٠١٠٠ درس</strong>: ٤٣٠٠ درس في كل مستوى من المستويات السبعة (التأسيس والحروف، ثم A1 وA2 وB1 وB2 وC1 وC2 وفق الإطار الأوروبي المرجعي المشترك للغات CEFR) — بإجمالي <strong>٢٤٠٨٠٠٠ درس</strong> على المنصّة كلها.</p>
<p>كل درس يجمع عناصر متكاملة لا مهارة واحدة معزولة: مفردات جديدة ببطاقات ونطق، عبارات حقيقية من الحياة اليومية، بطاقات قواعد مفصّلة (٣٤٤٠ نقطة قواعد في كل مستوى)، تدريب استماع ونطق، حوار، تمارين فراغات وترتيب كلمات وإملاء، نص قراءة بأسئلة فهم، لمحة ثقافة وسياق، واختبارًا موسّعًا ومهام تحدّث وكتابة. تقدّمك محفوظ لكل لغة على حدة، مع نقاط خبرة XP وسلسلة أيام تعلّم تحفّزك على الاستمرار.</p>
<h2>منهجنا في التعليم</h2>
<p>نبني المسار على الإطار الأوروبي CEFR، ونبدأ دائمًا من الأبجدية والأصوات قبل أي قاعدة، لأن من لا يقرأ الحروف لا يستطيع أن يبني عليها. بعد التأسيس تتدرج المستويات من العبارات اليومية البسيطة في A1 إلى النقاش والكتابة الأكاديمية في C1 وC2. لكل لغة بنك مفردات حقيقي يضم آلاف الكلمات المترجمة إلى العربية، تُقدَّم تدريجيًا عبر المسار كله بحيث تظهر كلمات جديدة حتى في المستويات المتقدمة، مع مراجعة متباعدة لما سبق تعلّمه حتى لا يُنسى.</p>
<p>نؤمن أن الاستمرارية أهم من الحماس المؤقت: عشرون دقيقة يوميًا بانتظام تبني لغة حقيقية خلال أشهر، بينما جلسات طويلة متقطعة تتبخر. لذلك صُمّم كل درس ليكون قصيرًا قابلًا للإنهاء في جلسة واحدة، وليتركك دائمًا تعرف خطوتك التالية بالضبط.</p>
<h2>لماذا ٨٠ لغة؟</h2>
<p>لأن طموح المتعلّم لا يقف عند لغة واحدة: طالبٌ يحتاج الألمانية للدراسة الجامعية، وموظّف يحتاج الإنجليزية للعمل، ومسافر يحتاج الإسبانية أو التركية، وباحث يحتاج الفرنسية أو الروسية، ومهتم بالثقافة يحتاج اليابانية أو الكورية. في فصيح تنتقل بين هذه اللغات كلها بالطريقة نفسها والوضوح نفسه، دون أن تعيد تعلّم كيفية استخدام تطبيق جديد كل مرة. تصفّح <a href="/languages">أدلة اللغات الثمانين</a> لترى لكل لغة عدد متحدثيها ومنطقتها وصعوبتها ونظام كتابتها وخطتها كاملة.</p>
<h2>لمن فصيح؟</h2>
<ul>
<li><strong>المبتدئ تمامًا</strong> الذي لا يعرف حرفًا واحدًا من اللغة: يبدأ من التأسيس والأبجدية التفاعلية.</li>
<li><strong>الطالب والموظّف</strong> الذي يحتاج لغة للدراسة أو العمل ويريد مسارًا منظمًا بمستويات CEFR واضحة.</li>
<li><strong>المسافر والمقيم بالخارج</strong> الذي يحتاج عبارات الحياة اليومية والتعامل بثقة.</li>
<li><strong>المتقدم</strong> الذي يريد صقل قواعده ومفرداته حتى مستوى الإتقان C2.</li>
</ul>
<h2>قيمنا وصدقنا في الأرقام</h2>
<p>الوضوح قبل الزخرفة، والصدق قبل التسويق: أعداد المتحدثين المعروضة عندنا أرقام تقريبية منشورة وموسومة بذلك، وساعات الوصول إلى B2 تقديرات إرشادية تختلف من متعلم لآخر، ولا ندّعي منح شهادات رسمية لا نمنحها — فصيح يبني مهارتك الحقيقية، وشهادات الكفاءة الدولية تصدرها جهاتها المعتمدة. المحتوى التعليمي يُراجَع ويُحدَّث باستمرار، وإن وجدت خطأ في كلمة أو ترجمة فنرحّب بتصحيحك عبر <a href="/contact">صفحة التواصل</a>، فتصحيحات المتعلمين جزء من تطوير المنصّة.</p>
<h2>مدونة فصيح ونهجنا التحريري</h2>
<p>إلى جانب الدروس التفاعلية، ننشر في <a href="/blog">مدونة فصيح</a> مقالات تحريرية أصلية بالعربية عن كيفية تعلّم اللغات فعلًا: التكرار المتباعد، تثبيت المفردات، تحسين النطق والاستماع، تجاوز الخوف من التحدث، اختيار اللغة المناسبة، وبناء روتين دراسة يومي واقعي. كل مقال مكتوب خصيصًا للناطق بالعربية، بأمثلة من صعوباته الحقيقية — كالأصوات غير الموجودة في العربية أو أنظمة الكتابة المختلفة — لا ترجمة آلية لمحتوى أجنبي ولا نصوص مكررة بين الصفحات.</p>
<p>نهجنا التحريري واضح: معلومة عملية قابلة للتطبيق اليوم، دون وعود مبالغ فيها بطلاقة في أسبوعين، ودون أرقام مختلقة. حين نذكر تقديرًا (كساعات الوصول إلى مستوى B2 أو أعداد المتحدثين) نوسمه بأنه تقريبي. ونراجع المحتوى ونحدّثه دوريًا، ونرحّب بتصحيحات القرّاء والناطقين الأصليين عبر <a href="/contact">صفحة التواصل</a>، فكل تصحيح يصلنا يُراجَع ويُدمج في التحديثات.</p>
<h2>ابدأ الآن</h2>
<p>اختر لغتك من <a href="/languages">قائمة اللغات</a> واقرأ دليلها، ثم ابدأ درسك الأول مباشرة من <a href="/">الصفحة الرئيسية</a>. لا حاجة لحساب للبدء؛ تقدّمك يُحفظ على جهازك، ويمكنك تسجيل الدخول ببريدك لمزامنة تقدّمك بين أجهزتك.</p>`,
  });

  const privacy = page({
    title: "سياسة الخصوصية | فصيح",
    description:
      "سياسة خصوصية فصيح: ما البيانات التي نجمعها (تقدّم التعلّم والبريد عند تسجيل الدخول)، ملفات الارتباط وإعلانات Google AdSense وكيفية إيقاف الإعلانات المخصصة، وحقوقك في الحذف والتحكم.",
    path: "/privacy",
    extraLd: [
      breadcrumb([
        { name: "فصيح", path: "/" },
        { name: "سياسة الخصوصية", path: "/privacy" },
      ]),
    ],
    body: `<p class="crumbs"><a href="/">فصيح</a> ← سياسة الخصوصية</p>
<h1>سياسة الخصوصية</h1>
${updated}
<p class="lead">توضّح هذه السياسة ما يجمعه موقع فصيح (learnfaseeh.vercel.app) ولماذا، وكيف يمكنك التحكم فيه، بما في ذلك ملفات ارتباط الإعلانات من Google. باستخدامك الموقع فأنت توافق على هذه السياسة.</p>
<h2>١. ما البيانات التي نجمعها؟</h2>
<p>نجمع فقط ما يلزم لتشغيل التعلّم وحفظ تقدّمك:</p>
<ul>
<li><strong>بيانات التقدّم التعليمي:</strong> الدروس التي أكملتها في كل لغة ومستوى، واللغات المفضلة والمسجّلة، ونقاط الخبرة XP وسلسلة أيام التعلّم. تُحفظ أولًا على جهازك في التخزين المحلي للمتصفح (localStorage).</li>
<li><strong>بيانات الحساب (اختيارية):</strong> إن اخترت تسجيل الدخول لمزامنة تقدّمك بين أجهزتك، نجمع بريدك الإلكتروني الذي ترسل إليه رابط الدخول، ونحفظ نسخة من تقدّمك مرتبطة بحسابك لدى مزوّد قاعدة البيانات والمصادقة (Supabase). لا نطلب كلمة مرور أبدًا؛ الدخول يتم برابط يُرسل إلى بريدك.</li>
<li><strong>بيانات تقنية أساسية:</strong> مزوّد الاستضافة (Vercel) قد يسجّل بيانات تقنية معتادة مثل عنوان IP ونوع المتصفح ووقت الطلب لأغراض الأمان وتشغيل الموقع، وفق سياساته.</li>
</ul>
<p>لا نطلب اسمك الحقيقي أو رقم هاتفك أو بيانات دفع، ولا نبيع بياناتك لأي جهة.</p>
<h2>٢. الصوت والميكروفون</h2>
<p>نطق الكلمات والعبارات يعمل بتقنية Web Speech داخل متصفحك. تدريب النطق بالميكروفون لا يبدأ إلا بضغطك زر الميكروفون بنفسك، ولا نسجّل صوتك ولا نخزّنه على خوادمنا. تعرّف الكلام — إن توفّر في متصفحك — يتم عبر متصفحك ونظام جهازك وفق سياساتهما.</p>
<h2>٣. ملفات الارتباط والتخزين المحلي</h2>
<p>يستخدم فصيح التخزين المحلي في متصفحك لحفظ تقدّمك وتفضيلاتك على جهازك. كما قد تُستخدم ملفات ارتباط (Cookies) ضرورية لتشغيل الموقع وحفظ جلسة تسجيل الدخول عند استخدامها.</p>
<h2>٤. الإعلانات وملفات ارتباط Google AdSense</h2>
<p>يعرض فصيح إعلانات من <strong>Google AdSense</strong> لدعم استمرار الموقع مجانًا للمتعلمين. في هذا السياق:</p>
<ul>
<li>تستخدم Google، بصفتها مورّدًا خارجيًا، ملفات ارتباط لعرض الإعلانات على هذا الموقع بناءً على زياراتك السابقة لهذا الموقع أو لمواقع أخرى على الإنترنت، بما في ذلك ملف ارتباط <strong>DoubleClick</strong> الذي يمكّن Google وشركاءها من عرض إعلانات مخصصة لك.</li>
<li>قد تستخدم جهات إعلانية خارجية أخرى (مورّدو إعلانات وشبكات إعلانية) ملفات ارتباط وتقنيات مشابهة لقياس فعالية الإعلانات وعرض إعلانات مناسبة لاهتماماتك.</li>
<li>لا تصل هذه الجهات إلى تقدّمك التعليمي أو بريدك الإلكتروني من خلالنا؛ بيانات الإعلانات تُجمع وتُدار وفق سياسات Google وشركائها.</li>
</ul>
<h3>كيف توقف الإعلانات المخصصة؟</h3>
<ul>
<li>يمكنك إيقاف الإعلانات المخصصة من Google عبر <a href="https://adssettings.google.com" rel="noopener" target="_blank">إعدادات إعلانات Google</a>.</li>
<li>يمكنك إيقاف ملفات ارتباط المورّدين الخارجيين للإعلانات المخصصة عبر <a href="https://www.aboutads.info/choices/" rel="noopener" target="_blank">صفحة اختيارات المستهلك (aboutads.info)</a> أو <a href="https://www.youronlinechoices.eu/" rel="noopener" target="_blank">Your Online Choices</a> للمستخدمين في أوروبا.</li>
<li>يمكنك أيضًا حظر ملفات الارتباط أو حذفها من إعدادات متصفحك؛ قد يؤثر ذلك في حفظ تقدّمك المحلي وتسجيل الدخول، لكنه لا يمنعك من قراءة أدلة اللغات.</li>
</ul>
<p>لمزيد من التفاصيل عن كيفية استخدام Google للبيانات عند استخدامك مواقع شركائها، راجع <a href="https://policies.google.com/technologies/partner-sites" rel="noopener" target="_blank">سياسة Google بهذا الشأن</a>.</p>
<h2>٥. مشاركة البيانات ومزوّدو الخدمة</h2>
<p>لا نشارك تقدّمك التعليمي مع أطراف ثالثة إلا مزوّدي الخدمة اللازمين تقنيًا لتشغيل الموقع: الاستضافة (Vercel)، وقاعدة البيانات والمصادقة عند تسجيل الدخول (Supabase)، وخدمة الإعلانات (Google AdSense) بالحدود الموضحة أعلاه. كل مزوّد يعالج البيانات وفق سياسة الخصوصية الخاصة به.</p>
<h2>٦. حقوقك والتحكم في بياناتك</h2>
<ul>
<li>يمكنك إعادة تعلّم أي لغة من الصفر داخل الموقع، فيُحذف تقدّمها.</li>
<li>يمكنك مسح بيانات الموقع من متصفحك لحذف التقدّم المحلي المحفوظ على جهازك.</li>
<li>لطلب حذف حسابك وبياناتك المزامَنة نهائيًا، راسلنا على <a href="mailto:${EMAIL}">${EMAIL}</a> من البريد نفسه المسجّل به، وسننفّذ الحذف خلال ٣٠ يومًا كحد أقصى.</li>
<li>لك أن تطلب معرفة ما نحتفظ به عنك أو تصحيحه عبر البريد نفسه.</li>
</ul>
<h2>٧. الأطفال</h2>
<p>محتوى فصيح تعليمي آمن، لكن إنشاء حساب بمزامنة سحابية مخصص لمن بلغ ١٣ عامًا فأكثر أو بموافقة ولي الأمر وفق قانون بلده. لا نجمع عن قصد بيانات شخصية من أطفال دون هذا السن.</p>
<h2>٨. روابط لمواقع أخرى</h2>
<p>قد يحتوي الموقع على روابط لمواقع خارجية (مثل صفحات إعدادات إعلانات Google). لسنا مسؤولين عن سياسات الخصوصية لتلك المواقع، وننصحك بقراءتها.</p>
<h2>٩. التعديلات على هذه السياسة</h2>
<p>قد نحدّث هذه السياسة عند إضافة مزايا أو تغيّر الخدمات. سنغيّر تاريخ «آخر تحديث» أعلى الصفحة، والتعديلات الجوهرية تُعلن داخل الموقع قبل سريانها.</p>
<h2>١٠. التواصل بشأن الخصوصية</h2>
<p>لأي سؤال عن هذه السياسة أو بياناتك، راسلنا على <a href="mailto:${EMAIL}">${EMAIL}</a> أو عبر <a href="/contact">صفحة التواصل</a>.</p>`,
  });

  const terms = page({
    title: "الشروط والأحكام | فصيح",
    description:
      "شروط استخدام فصيح: طبيعة الخدمة التعليمية المجانية، حسابك ومسؤوليتك، الاستخدام المقبول، الملكية الفكرية، الإعلانات، حدود المسؤولية، وتعديل الشروط.",
    path: "/terms",
    extraLd: [
      breadcrumb([
        { name: "فصيح", path: "/" },
        { name: "الشروط والأحكام", path: "/terms" },
      ]),
    ],
    body: `<p class="crumbs"><a href="/">فصيح</a> ← الشروط والأحكام</p>
<h1>الشروط والأحكام</h1>
${updated}
<p class="lead">باستخدامك موقع فصيح (learnfaseeh.vercel.app) فأنت توافق على هذه الشروط. إن لم توافق عليها، فضلًا توقّف عن استخدام الموقع.</p>
<h2>١. الخدمة</h2>
<p>فصيح منصّة تعليم لغات مجانية تقدّم مناهج منظمة وفق الإطار الأوروبي المرجعي المشترك للغات CEFR، من التأسيس والحروف حتى الإتقان C2، في ٨٠ لغة، بدروس تفاعلية وصوتيات تعمل عبر متصفحك. المحتوى تعليمي لبناء مهارتك اللغوية، ولا يمنح شهادة رسمية معتمدة من جهة خارجية، ولا يغني عن اختبارات الكفاءة الدولية التي تصدرها جهاتها.</p>
<h2>٢. حسابك ومسؤوليتك</h2>
<p>يمكنك استخدام الدروس دون حساب، ويُحفظ تقدّمك عندئذ على جهازك. إن اخترت تسجيل الدخول ببريدك لمزامنة تقدّمك بين الأجهزة، فأنت مسؤول عن الحفاظ على أمان بريدك وروابط الدخول المرسلة إليه، وعن كل نشاط يتم عبر حسابك. لن يطلب منك فريق فصيح كلمة مرور أو كود تحقق أبدًا؛ لا تشاركهما مع أي شخص.</p>
<h2>٣. الاستخدام المقبول</h2>
<ul>
<li>لا تستخدم الموقع لأي غرض غير قانوني أو بما ينتهك حقوق غيرك.</li>
<li>لا تحاول تعطيل الخدمة أو إثقالها أو تجاوز حمايتها.</li>
<li>لا تستخرج محتوى المناهج آليًا بكميات كبيرة لإعادة نشره أو بيعه كمنتج منافس.</li>
<li>لا تنتحل هوية غيرك ولا تقدّم بيانات مضللة عند التواصل معنا.</li>
</ul>
<h2>٤. الملكية الفكرية</h2>
<p>مناهج فصيح وتنظيمه وشعاره وتصميمه ونصوصه التعريفية ملك لأصحابه. مفردات اللغات وعباراتها اليومية حقائق لغوية عامة لا يملكها أحد. يمكنك استخدام ما تتعلّمه بحرية كاملة في حياتك ودراستك وعملك، ومشاركة روابط صفحات الموقع مع غيرك.</p>
<h2>٥. الإعلانات</h2>
<p>قد يعرض الموقع إعلانات من Google AdSense وشركائها لدعم استمراره مجانًا. تعاملك مع أي إعلان أو جهة معلنة يكون بينك وبين تلك الجهة، ولسنا طرفًا في أي عملية شراء تتم عبر إعلان. تفاصيل ملفات ارتباط الإعلانات وكيفية إيقاف الإعلانات المخصصة موضحة في <a href="/privacy">سياسة الخصوصية</a>.</p>
<h2>٦. توفّر الخدمة ودقّة المحتوى</h2>
<p>نبذل جهدًا معقولًا لدقّة المحتوى واستمرار الخدمة وتحديث المناهج، لكننا لا نضمن خلوّ المحتوى من كل خطأ: النطق الآلي يعتمد على أصوات جهازك ومتصفحك وقد يختلف عن النطق البشري، وأعداد المتحدثين وساعات التعلم أرقام تقريبية إرشادية، والترجمات قد تحتاج مراجعة ناطقين أصليين في بعض اللغات. إن وجدت خطأ، أبلغنا عبر <a href="/contact">صفحة التواصل</a> وسنصحّحه. قد تتوقف الخدمة مؤقتًا للصيانة أو لأسباب خارجة عن إرادتنا.</p>
<h2>٧. حدود المسؤولية</h2>
<p>تُقدَّم الخدمة «كما هي» دون ضمانات من أي نوع. لا نتحمّل مسؤولية أضرار غير مباشرة أو تبعية ناتجة عن استخدام الموقع أو انقطاعه أو الاعتماد على محتواه، في حدود ما يسمح به القانون المعمول به.</p>
<h2>٨. إنهاء الاستخدام</h2>
<p>قد نوقف حسابًا يخالف هذه الشروط مخالفة جوهرية. يمكنك في أي وقت التوقف عن الاستخدام وطلب حذف حسابك وبياناتك وفق <a href="/privacy">سياسة الخصوصية</a>.</p>
<h2>٩. تعديل الشروط</h2>
<p>قد نعدّل هذه الشروط عند تطوير الخدمة، مع تحديث تاريخ «آخر تحديث» أعلى الصفحة. استمرارك في الاستخدام بعد التعديل يعني موافقتك على الشروط المعدّلة.</p>
<h2>١٠. التواصل</h2>
<p>لأي سؤال عن هذه الشروط، راسلنا على <a href="mailto:${EMAIL}">${EMAIL}</a> أو عبر <a href="/contact">صفحة التواصل</a>.</p>`,
  });

  const contact = page({
    title: "تواصل معنا | فصيح",
    description:
      "تواصل مع فريق فصيح: بريد الدعم، تصحيح محتوى، مشاكل الصوت، طلبات الخصوصية وحذف البيانات، واقتراحات اللغات والميزات.",
    path: "/contact",
    extraLd: [
      breadcrumb([
        { name: "فصيح", path: "/" },
        { name: "تواصل معنا", path: "/contact" },
      ]),
      {
        "@context": "https://schema.org",
        "@type": "ContactPage",
        name: "تواصل معنا — فصيح",
        url: `${BASE}/contact`,
        inLanguage: "ar",
      },
    ],
    body: `<p class="crumbs"><a href="/">فصيح</a> ← تواصل معنا</p>
<h1>تواصل معنا</h1>
${updatedNew}
<p class="lead">سؤال عن درس؟ اقتراح لغة أو تصحيح كلمة؟ مشكلة في الصوت أو تسجيل الدخول؟ يسعدنا سماعك. راسلنا على البريد التالي وسنرد عليك في أقرب وقت ممكن:</p>
<p><a class="cta" href="mailto:${EMAIL}">${EMAIL}</a></p>
<h2>كيف تكتب رسالة تساعدنا على مساعدتك بسرعة؟</h2>
<ul>
<li><strong>تصحيح محتوى:</strong> اذكر اللغة والمستوى ورقم الدرس إن أمكن، والكلمة أو العبارة كما تظهر، والصواب الذي تقترحه. تصحيحات المتعلمين والناطقين الأصليين مرحّب بها جدًا وتدخل في تحديثات المناهج.</li>
<li><strong>مشكلة في الصوت:</strong> اذكر اللغة والدرس ونوع الجهاز والمتصفح، وما حدث بالضبط عند ضغط زر الصوت.</li>
<li><strong>مشكلة في تسجيل الدخول أو المزامنة:</strong> اذكر البريد الذي سجّلت به (دون أي كلمة مرور أو كود — لن نطلبهما أبدًا) ووقت حدوث المشكلة.</li>
<li><strong>تصحيح مقال في المدونة أو اقتراح موضوع:</strong> اذكر عنوان المقال من <a href="/blog">مدونة فصيح</a> والفقرة المقصودة، أو الموضوع الذي تتمنى أن نكتب عنه.</li>
<li><strong>اقتراح لغة أو ميزة:</strong> اشرح ما تحتاجه ولماذا، فاقتراحات المتعلمين توجّه أولويات التطوير.</li>
</ul>
<h2>قبل أن تراسلنا عن الصوت</h2>
<p>تأكد أن صوت الجهاز غير مكتوم، وجرّب متصفح Chrome أو Safari، واضغط أي زر صوت بعد لمس الشاشة مرة واحدة على الأقل، فالمتصفحات تشترط تفاعلًا أولًا قبل تشغيل الصوت. بعض اللغات قد لا يتوفر لها صوت نطق على جهازك؛ عندها يعرض الموقع تنبيهًا بذلك وتظل البطاقات والترجمات متاحة للدراسة.</p>
<h2>طلبات الخصوصية وحذف البيانات</h2>
<p>لطلب حذف حسابك وبياناتك المزامَنة، راسلنا على <a href="mailto:${EMAIL}">${EMAIL}</a> من البريد نفسه المسجّل به في فصيح، واكتب في العنوان «طلب حذف بيانات». سننفّذ الحذف خلال ٣٠ يومًا كحد أقصى وفق <a href="/privacy">سياسة الخصوصية</a>.</p>
<h2>روابط سريعة</h2>
<ul>
<li><a href="/">الصفحة الرئيسية وبدء الدروس</a></li>
<li><a href="/languages">أدلة اللغات الثمانين</a></li>
<li><a href="/blog">مدونة فصيح — مقالات تعلّم اللغات</a></li>
<li><a href="/about">من نحن — عن فصيح</a></li>
<li><a href="/privacy">سياسة الخصوصية</a></li>
<li><a href="/terms">الشروط والأحكام</a></li>
</ul>`,
  });

  return [
    { file: "about.html", html: about },
    { file: "privacy.html", html: privacy },
    { file: "terms.html", html: terms },
    { file: "contact.html", html: contact },
  ];
}

// ---------------------------------------------------------------- أدلة اللغات والمستويات
function stageVocabSlice(lang: Language, stageIdx: number, take: number) {
  const pool = vocabPool(lang);
  // تقريب موضع بدء تقديم مفردات هذا المستوى في بنك اللغة (انظر vocabIntroAt في lesson.ts)
  const g = stageIdx * 4300;
  const frac = stageIdx === 0 ? 0 : Math.min(0.97, Math.pow(Math.max(0, (g - 4300) / 25790), 1 / 1.15));
  const start = Math.floor(frac * pool.length);
  return { words: pool.slice(start, start + take), total: pool.length };
}

// مقالات مقترحة لكل دليل لغة: مخصصة لبعض اللغات، وتدوير عام لبقيتها حتى لا تتطابق الصفحات
const GUIDE_ARTICLES: Record<string, string[]> = {
  en: ["arabic-speakers-english-mistakes", "pronunciation-guide", "listening-skills"],
  zh: ["pronunciation-guide", "vocabulary-retention", "reading-to-learn"],
  yue: ["pronunciation-guide", "listening-skills", "vocabulary-retention"],
  ja: ["reading-to-learn", "vocabulary-retention", "learn-language-from-zero"],
  ko: ["pronunciation-guide", "speaking-confidence", "daily-study-routine"],
  vi: ["pronunciation-guide", "listening-skills", "spaced-repetition"],
  th: ["pronunciation-guide", "reading-to-learn", "learn-language-from-zero"],
  ar: ["choose-language-to-learn", "cefr-levels-explained", "grammar-vs-conversation"],
  de: ["grammar-vs-conversation", "vocabulary-retention", "cefr-levels-explained"],
  ru: ["grammar-vs-conversation", "pronunciation-guide", "spaced-repetition"],
  fr: ["pronunciation-guide", "listening-skills", "arabic-speakers-english-mistakes"],
  es: ["speaking-confidence", "daily-study-routine", "choose-language-to-learn"],
  tr: ["grammar-vs-conversation", "vocabulary-retention", "speaking-confidence"],
  fa: ["reading-to-learn", "vocabulary-retention", "choose-language-to-learn"],
  ur: ["reading-to-learn", "listening-skills", "daily-study-routine"],
  sw: ["learn-language-from-zero", "speaking-confidence", "choose-language-to-learn"],
  pcm: ["speaking-confidence", "listening-skills", "choose-language-to-learn"],
  ht: ["learn-language-from-zero", "speaking-confidence", "daily-study-routine"],
};
const ROTATING_ARTICLES = ["learn-language-from-zero", "spaced-repetition", "daily-study-routine", "vocabulary-retention", "speaking-confidence", "cefr-levels-explained", "grammar-vs-conversation", "listening-skills", "reading-to-learn", "choose-language-to-learn", "pronunciation-guide"];
function articlesForGuide(lang: Language, idx: number): Article[] {
  const slugs = GUIDE_ARTICLES[lang.id] ?? [0, 3, 7].map((o) => ROTATING_ARTICLES[(idx + o) % ROTATING_ARTICLES.length]!);
  return slugs.map((sl) => articleBySlug.get(sl)).filter((a): a is Article => !!a);
}
function profileHtml(lang: Language): string {
  const pr = PROFILES[lang.id];
  if (!pr) return "";
  const paras = pr.intro.split(/\n\n+/).map((t) => `<p>${esc(t.trim())}</p>`).join("\n");
  return `<h2>عن ${esc(lang.nameAr)}: أين تُتكلَّم وكيف تُكتب؟</h2>
${paras}
<h2>أبرز سمات قواعد ${esc(lang.nameAr)}</h2>
<p>${esc(pr.grammar)}</p>
<h2>${esc(lang.nameAr)} من منظور الناطق بالعربية</h2>
<p>${esc(pr.arabicSpeaker)}</p>
<h2>نصائح عملية لتعلم ${esc(lang.nameAr)}</h2>
<ul>${pr.tips.map((t) => `<li>${esc(t)}</li>`).join("\n")}</ul>`;
}
function guidePage(lang: Language, idx: number): string {
  const pool = vocabPool(lang);
  const prev = ALL_LANGUAGES[idx - 1];
  const next = ALL_LANGUAGES[idx + 1];
  const related = ALL_LANGUAGES.filter((l) => l.id !== lang.id && l.family === lang.family).slice(0, 4);
  const qa = [
    {
      q: `هل تعلّم ${lang.nameAr} صعب على الناطق بالعربية؟`,
      a: `درجة صعوبتها في فصيح «${lang.difficulty}»، والتقدير الإرشادي للوصول إلى مستوى B2 نحو ${lang.hoursToB2} من الدراسة المنتظمة. يبدأ المسار من أبجدية ${lang.script} والأصوات قبل القواعد، والشرح كله بالعربية، فلا تحتاج أي معرفة سابقة.`,
    },
    {
      q: `كم درسًا في مسار ${lang.nameAr} على فصيح؟`,
      a: `٣٠١٠٠ درس: ٤٣٠٠ درس في كل مستوى من المستويات السبعة (التأسيس، A1، A2، B1، B2، C1، C2)، مع ٣٤٤٠ نقطة قواعد في كل مستوى وبنك مفردات يضم ${arNum(pool.length)} كلمة مترجمة إلى العربية.`,
    },
    {
      q: `هل الشرح بالعربية أم بلغة وسيطة؟`,
      a: `الشرح كله بالعربية: معاني الكلمات والعبارات وبطاقات القواعد والتعليمات. المحتوى نفسه (${lang.native}) يظهر مع نطق تقريبي ونطق صوتي من متصفحك.`,
    },
    {
      q: `هل أحتاج حسابًا للبدء؟`,
      a: `لا. ابدأ مباشرة ويُحفظ تقدّمك على جهازك. إن أردت مزامنة تقدّمك بين الهاتف والحاسوب، سجّل الدخول ببريدك من الصفحة الرئيسية وسيصلك رابط دخول دون كلمة مرور.`,
    },
    {
      q: `هل يمنح فصيح شهادة بعد إنهاء ${lang.nameAr}؟`,
      a: `لا يمنح فصيح شهادة رسمية من جهة خارجية؛ هدفه بناء مهارتك الحقيقية بمستويات CEFR واضحة تستطيع قياس تقدّمك بها والاستعداد لاختبارات الكفاءة الدولية إن رغبت.`,
    },
  ];
  const alphaRows = lang.alphabet
    .map(
      (c) =>
        `<tr><td dir="${lang.rtl ? "rtl" : "ltr"}" lang="${esc(lang.speech)}"><strong>${esc(c.char)}</strong></td><td>${esc(c.name)}</td><td>${esc(c.sound)}</td><td dir="${lang.rtl ? "rtl" : "ltr"}" lang="${esc(lang.speech)}">${esc(c.example)}</td><td>${esc(c.exampleAr)}</td></tr>`,
    )
    .join("\n");
  const stageRows = STAGES.map(
    (s) =>
      `<tr><td><a href="/languages/${lang.id}/${s.id}"><strong>${esc(s.label)} — ${esc(s.titleAr)}</strong></a></td><td>${esc(s.canDo)}</td><td>${esc(s.vocabTarget)}</td><td>٤٣٠٠ درس</td></tr>`,
  ).join("\n");
  const grammarHighlights = STAGES.slice(0, 4)
    .map((s) => {
      const rule = s.grammar[0]!;
      return `<h3>${esc(s.label)}: ${esc(rule)}</h3><p>${esc(grammarExplain(rule))}</p>`;
    })
    .join("\n");
  return page({
    title: `تعلّم ${lang.nameAr} (${lang.english}) من الصفر حتى C2 | فصيح`,
    description: `دليل تعلّم ${lang.nameAr} بالعربية: ${lang.speakers} متحدث، ${lang.region}، أبجدية ${lang.script}، ٣٠١٠٠ درس تفاعلي من الحروف حتى C2 مع مفردات وعبارات وقواعد ونطق.`,
    path: `/languages/${lang.id}`,
    extraLd: [
      breadcrumb([
        { name: "فصيح", path: "/" },
        { name: "اللغات", path: "/languages" },
        { name: lang.nameAr, path: `/languages/${lang.id}` },
      ]),
      {
        "@context": "https://schema.org",
        "@type": "Course",
        name: `تعلّم ${lang.nameAr} من الصفر حتى C2`,
        description: `مسار ${lang.nameAr} الكامل على فصيح: ٣٠١٠٠ درس في سبعة مستويات من التأسيس والحروف حتى الإتقان C2، شرح بالعربية ونطق صوتي.`,
        url: `${BASE}/languages/${lang.id}`,
        inLanguage: "ar",
        provider: { "@type": "Organization", name: "فصيح", url: `${BASE}/` },
        hasCourseInstance: STAGES.map((s) => ({
          "@type": "CourseInstance",
          name: `${lang.nameAr} — ${s.label}: ${s.titleAr}`,
          courseMode: "online",
          url: `${BASE}/languages/${lang.id}/${s.id}`,
        })),
      },
      faqLd(qa),
    ],
    body: `<p class="crumbs"><a href="/">فصيح</a> ← <a href="/languages">اللغات</a> ← ${esc(lang.nameAr)}</p>
<h1>${esc(lang.flag)} تعلّم ${esc(lang.nameAr)} (${esc(lang.english)}) من الصفر حتى C2</h1>
<p class="lead">${esc(lang.nameAr)} (${esc(lang.native)}) لغة ${esc(lang.family)} يتحدث بها نحو ${esc(lang.speakers)} شخص، وتنتشر في ${esc(lang.region)}. في فصيح تتعلّمها من أول حرف في أبجدية ${esc(lang.script)} حتى مستوى الإتقان C2، بشرح كامل بالعربية ودروس قصيرة تفاعلية تجمع المفردات والعبارات والقواعد والاستماع والنطق والقراءة والكتابة.</p>
<a class="cta" href="/?lang=${lang.id}">ابدأ دروس ${esc(lang.nameAr)} الآن</a>
<div class="facts">
  <div class="fact"><b>عدد المتحدثين (تقريبي)</b>${esc(lang.speakers)}</div>
  <div class="fact"><b>المنطقة</b>${esc(lang.region)}</div>
  <div class="fact"><b>نظام الكتابة</b>${esc(lang.script)}</div>
  <div class="fact"><b>العائلة اللغوية</b>${esc(lang.family)}</div>
  <div class="fact"><b>درجة الصعوبة</b>${esc(lang.difficulty)}</div>
  <div class="fact"><b>ساعات تقديرية حتى B2</b>${esc(lang.hoursToB2)}</div>
  <div class="fact"><b>دروس المسار</b>٣٠١٠٠ درس</div>
  <div class="fact"><b>بنك المفردات</b>${arNum(pool.length)} كلمة</div>
</div>
${profileHtml(lang)}
<h2>كيف يبني فصيح مسار ${esc(lang.nameAr)}؟</h2>
<p>المسار واحد متسلسل لا دروس متفرقة: تبدأ بمستوى التأسيس حيث تتقن الحروف والأصوات وكتابة اسمك وكلماتك الأولى، ثم تتدرج عبر مستويات الإطار الأوروبي CEFR من A1 إلى C2. كل مستوى فيه ٤٣٠٠ درس و٣٤٤٠ نقطة قواعد، وكل درس يقدّم مادة جديدة محددة له وحده — كلمات وعبارات ونقطة قواعد لم تدرسها من قبل — مع مراجعة متباعدة لما سبق حتى يترسّخ. بنك مفردات ${esc(lang.nameAr)} في فصيح يضم ${arNum(pool.length)} كلمة مترجمة إلى العربية تُقدَّم تدريجيًا عبر المسار كله، فتظهر كلمات جديدة حتى في B2 وC1 وC2.</p>
<p>درجة صعوبة ${esc(lang.nameAr)} للناطق بالعربية «${esc(lang.difficulty)}»، والتقدير الإرشادي للوصول إلى B2 نحو ${esc(lang.hoursToB2)} من الدراسة المنتظمة؛ بعشرين دقيقة يوميًا يتحول هذا التقدير إلى خطة واقعية على مدى أشهر. الأهم من السرعة هو الانتظام: درس قصير كل يوم أفضل من جلسة طويلة كل شهر.</p>
<h2>${esc(lang.alphabetTitle)}</h2>
<p>${esc(lang.alphabetNote)}</p>
<p>هذه حروف ${esc(lang.nameAr)} كما يقدّمها مستوى التأسيس، مع اسم كل حرف وصوته ومثال عليه ومعناه بالعربية. في الدروس التفاعلية تسمع نطق كل حرف وكلمة وتتدرّب على قراءتها وكتابتها:</p>
<div class="table-wrap"><table>
<thead><tr><th>الحرف</th><th>اسمه</th><th>صوته</th><th>مثال</th><th>معنى المثال</th></tr></thead>
<tbody>${alphaRows}</tbody></table></div>
<h2>أول كلماتك في ${esc(lang.nameAr)}</h2>
<p>عيّنة من أوائل كلمات بنك مفردات ${esc(lang.nameAr)} كما تظهر في بداية المسار، مع النطق التقريبي والمعنى بالعربية:</p>
${vocabTable(pool.slice(0, 24), lang)}
<h2>عبارات أساسية ستحتاجها من اليوم الأول</h2>
${phraseTable(lang)}
<h2>مستويات المسار السبعة</h2>
<p>اضغط أي مستوى لقراءة دليله المفصّل: ماذا ستستطيع أن تفعل بعده، وموضوعاته، وقواعده الأساسية، وعيّنة من مفرداته.</p>
<div class="table-wrap"><table>
<thead><tr><th>المستوى</th><th>ماذا ستستطيع أن تفعل؟</th><th>هدف المفردات</th><th>الدروس</th></tr></thead>
<tbody>${stageRows}</tbody></table></div>
<h2>لمحات من قواعد ${esc(lang.nameAr)}</h2>
<p>في كل مستوى ٣٤٤٠ نقطة قواعد مرتّبة منهجيًا من الأساس إلى الإتقان. هذه أول نقطة قواعد في المستويات الأربعة الأولى كما يشرحها فصيح بالعربية:</p>
${grammarHighlights}
<h2>خطة دراسة عملية</h2>
<ul>
<li><strong>يوميًا:</strong> درس واحد على الأقل (نحو ٢٠ دقيقة)، وابدأ دائمًا بمراجعة كلمات الأمس قبل المادة الجديدة.</li>
<li><strong>أسبوعيًا:</strong> خصّص جلسة للاستماع والنطق بصوت مرتفع، فالقراءة الصامتة وحدها لا تبني طلاقة.</li>
<li><strong>شهريًا:</strong> راجع هدف المستوى الذي أنت فيه من جدول المستويات أعلاه، واختبر نفسك بمهام «ماذا أستطيع أن أفعل؟» المذكورة فيه.</li>
<li><strong>دائمًا:</strong> اكتب جملًا من عندك بكل كلمة جديدة، فالإنتاج هو ما يحوّل المعرفة إلى مهارة.</li>
</ul>
${faqHtml(qa)}
<p><a class="cta" href="/?lang=${lang.id}">ابدأ دروس ${esc(lang.nameAr)} الآن</a></p>
<h2>من مدونة فصيح: مقالات تساعدك في تعلم ${esc(lang.nameAr)}</h2>
<ul>${articlesForGuide(lang, idx).map((a) => `<li><a href="/blog/${a.slug}">${esc(a.title)}</a></li>`).join("\n")}</ul>
<p><a href="/blog">كل مقالات مدونة فصيح</a></p>
<nav aria-label="لغات أخرى">
${prev ? `<p>اللغة السابقة في قائمة فصيح: <a href="/languages/${prev.id}">${esc(prev.flag)} ${esc(prev.nameAr)}</a></p>` : ""}
${next ? `<p>اللغة التالية في قائمة فصيح: <a href="/languages/${next.id}">${esc(next.flag)} ${esc(next.nameAr)}</a></p>` : ""}
${related.length ? `<p>لغات من العائلة نفسها (${esc(lang.family)}): ${related.map((l) => `<a href="/languages/${l.id}">${esc(l.flag)} ${esc(l.nameAr)}</a>`).join(" · ")}</p>` : ""}
<p><a href="/languages">تصفّح أدلة اللغات الثمانين كلها</a></p>
</nav>`,
  });
}

function stagePage(lang: Language, stage: Stage, stageIdx: number): string {
  const { words, total } = stageVocabSlice(lang, stageIdx, 18);
  const baseThemes = stage.themes.slice(0, 10);
  const baseGrammar = stage.grammar.slice(0, 8);
  const prevStage = STAGES[stageIdx - 1];
  const nextStage = STAGES[stageIdx + 1];
  const qa = [
    {
      q: `ماذا سأستطيع أن أفعل بعد مستوى ${stage.label} في ${lang.nameAr}؟`,
      a: stage.canDo,
    },
    {
      q: `كم درسًا في مستوى ${stage.label}؟`,
      a: `٤٣٠٠ درس، ضمن مسار ${lang.nameAr} الكامل البالغ ٣٠١٠٠ درس، ومعها ٣٤٤٠ نقطة قواعد في هذا المستوى وحده وهدف مفردات قدره ${stage.vocabTarget}.`,
    },
    {
      q: `هل يجب إنهاء المستوى السابق قبل ${stage.label}؟`,
      a:
        stageIdx === 0
          ? `لا، مستوى التأسيس هو البداية المطلقة: الحروف والأصوات والكلمات الأولى، ولا يحتاج أي معرفة سابقة بـ${lang.nameAr}.`
          : `المسار متسلسل ومبني على ما قبله، فننصح بإنهاء ${prevStage!.label} أولًا. إن كانت لديك خبرة سابقة بـ${lang.nameAr} جرّب دروسًا من هذا المستوى، فإن وجدتها سهلة تمامًا تقدّم، وإن تعثرت عودة قصيرة للمستوى السابق تثبّت أساسك.`,
    },
    {
      q: `كيف أذاكر مستوى ${stage.label} بفعالية؟`,
      a: `درس واحد يوميًا بانتظام، مع نطق كل كلمة وعبارة بصوت مرتفع، وكتابة جمل من عندك بنقطة قواعد الدرس، ومراجعة كلمات الدروس السابقة قبل المادة الجديدة. الاستمرارية اليومية أهم من طول الجلسة.`,
    },
  ];
  return page({
    title: `${lang.nameAr} — مستوى ${stage.label} (${stage.titleAr}) | فصيح`,
    description: `دليل مستوى ${stage.label} (${stage.titleAr}) في ${lang.nameAr} على فصيح: ${stage.canDo} ٤٣٠٠ درس، موضوعات المستوى وقواعده الأساسية وعيّنة مفردات حقيقية.`,
    path: `/languages/${lang.id}/${stage.id}`,
    extraLd: [
      breadcrumb([
        { name: "فصيح", path: "/" },
        { name: "اللغات", path: "/languages" },
        { name: lang.nameAr, path: `/languages/${lang.id}` },
        { name: `${stage.label} — ${stage.titleAr}`, path: `/languages/${lang.id}/${stage.id}` },
      ]),
      {
        "@context": "https://schema.org",
        "@type": "Course",
        name: `${lang.nameAr} — مستوى ${stage.label}: ${stage.titleAr}`,
        description: stage.canDo,
        url: `${BASE}/languages/${lang.id}/${stage.id}`,
        inLanguage: "ar",
        provider: { "@type": "Organization", name: "فصيح", url: `${BASE}/` },
      },
      faqLd(qa),
    ],
    body: `<p class="crumbs"><a href="/">فصيح</a> ← <a href="/languages">اللغات</a> ← <a href="/languages/${lang.id}">${esc(lang.nameAr)}</a> ← ${esc(stage.label)}</p>
<h1>${esc(lang.flag)} ${esc(lang.nameAr)} — مستوى ${esc(stage.label)}: ${esc(stage.titleAr)}</h1>
<p class="lead">${esc(stage.canDo)} هذا هو وعد مستوى ${esc(stage.label)} في مسار ${esc(lang.nameAr)} على فصيح، ويتحقق عبر ٤٣٠٠ درس قصير متسلسل و٣٤٤٠ نقطة قواعد وهدف مفردات قدره ${esc(stage.vocabTarget)}، بشرح كامل بالعربية.</p>
<a class="cta" href="/?lang=${lang.id}">ابدأ ${esc(lang.nameAr)} من التطبيق</a>
<div class="facts">
  <div class="fact"><b>اللغة</b>${esc(lang.nameAr)} (${esc(lang.native)})</div>
  <div class="fact"><b>المستوى</b>${esc(stage.label)} — ${esc(stage.titleAr)}</div>
  <div class="fact"><b>دروس المستوى</b>٤٣٠٠ درس</div>
  <div class="fact"><b>نقاط قواعد المستوى</b>٣٤٤٠ نقطة</div>
  <div class="fact"><b>هدف المفردات</b>${esc(stage.vocabTarget)}</div>
  <div class="fact"><b>بنك مفردات اللغة</b>${arNum(total)} كلمة</div>
</div>
<h2>موضوعات مستوى ${esc(stage.label)} الأساسية</h2>
<p>يدور مستوى ${esc(stage.label)} حول عشرة موضوعات أساسية، يتفرع عن كل منها دروس تعمّق في المفردات والقواعد والاستماع والمحادثة والقراءة والكتابة والنطق والثقافة والمراجعة، حتى تكتمل دروس المستوى الأربعة آلاف وثلاثمائة:</p>
<ul>${baseThemes.map((t) => `<li>${esc(t)}</li>`).join("\n")}</ul>
<h2>قواعد مستوى ${esc(stage.label)} الأساسية</h2>
<p>ثماني قواعد أساسية يقوم عليها المستوى، تتفرع عنها توسّعات وتدريبات واختبارات حتى تبلغ نقاط قواعد المستوى ٣٤٤٠ نقطة. هذه القواعد الثماني مع شرح أول ثلاث منها كما يعرضها فصيح:</p>
<ul>${baseGrammar.map((g) => `<li><strong>${esc(g)}</strong></li>`).join("\n")}</ul>
${baseGrammar
  .slice(0, 3)
  .map((g) => `<h3>${esc(g)}</h3><p>${esc(grammarExplain(g))}</p>`)
  .join("\n")}
<h2>عيّنة من مفردات ${esc(lang.nameAr)} في هذا المستوى</h2>
<p>كلمات حقيقية من بنك مفردات ${esc(lang.nameAr)} (${arNum(total)} كلمة) من الجزء الذي يُقدَّم حول مستوى ${esc(stage.label)}، مع النطق التقريبي والمعنى بالعربية. في الدروس تسمع نطق كل كلمة وتتدرّب عليها ببطاقات وتمارين:</p>
${vocabTable(words, lang)}
<h2>عبارات ستستخدمها</h2>
${phraseTable(lang)}
<h2>كيف تدرس هذا المستوى؟</h2>
<ul>
<li>أنهِ درسًا واحدًا على الأقل يوميًا، ولا تنتقل لدرس جديد قبل نطق كلمات الدرس الحالي وعباراته بصوت مرتفع.</li>
<li>اكتب بيدك جملتين من عندك بنقطة قواعد كل درس؛ الكتابة تثبّت ما تقرأه العين.</li>
<li>راجع كلمات الدروس السابقة التي يعيدها كل درس في قسم المراجعة المتباعدة، فهي مصممة لتوقيت نسيانك المتوقع.</li>
<li>في نهاية كل موضوع من الموضوعات العشرة أعلاه، اختبر نفسك: هل تستطيع الحديث عنه دقيقة كاملة بـ${esc(lang.nameAr)}؟</li>
</ul>
${faqHtml(qa)}
<p><a class="cta" href="/?lang=${lang.id}">ابدأ ${esc(lang.nameAr)} من التطبيق</a></p>
<nav aria-label="مستويات أخرى">
<p><a href="/languages/${lang.id}">دليل ${esc(lang.nameAr)} الكامل من الحروف حتى C2</a></p>
${prevStage ? `<p>المستوى السابق: <a href="/languages/${lang.id}/${prevStage.id}">${esc(prevStage.label)} — ${esc(prevStage.titleAr)}</a></p>` : ""}
${nextStage ? `<p>المستوى التالي: <a href="/languages/${lang.id}/${nextStage.id}">${esc(nextStage.label)} — ${esc(nextStage.titleAr)}</a></p>` : `<p>هذا آخر مستويات المسار. <a href="/languages">اختر لغة جديدة</a> وابدأ رحلة أخرى.</p>`}
</nav>`,
  });
}

function hubPage(): string {
  const cards = ALL_LANGUAGES.map(
    (l, i) =>
      `<a class="card" href="/languages/${l.id}"><b>${arNum(i + 1)}. ${esc(l.flag)} ${esc(l.nameAr)}</b> (${esc(l.english)})<br><span class="meta">${esc(l.speakers)} متحدث · ${esc(l.region)} · الصعوبة: ${esc(l.difficulty)} · الكتابة: ${esc(l.script)}</span></a>`,
  ).join("\n");
  return page({
    title: "كل اللغات — أدلة تعلّم ٨٠ لغة من الحروف حتى C2 | فصيح",
    description:
      "أدلة فصيح للغات الثمانين: لكل لغة عدد متحدثيها ومنطقتها وصعوبتها وأبجديتها ومستوياتها السبعة من التأسيس حتى C2، مع عيّنات مفردات وعبارات حقيقية وروابط بدء الدروس.",
    path: "/languages",
    extraLd: [
      breadcrumb([
        { name: "فصيح", path: "/" },
        { name: "اللغات", path: "/languages" },
      ]),
      {
        "@context": "https://schema.org",
        "@type": "ItemList",
        name: "لغات فصيح الثمانون",
        numberOfItems: ALL_LANGUAGES.length,
        itemListElement: ALL_LANGUAGES.map((l, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: `تعلّم ${l.nameAr}`,
          url: `${BASE}/languages/${l.id}`,
        })),
      },
    ],
    body: `<p class="crumbs"><a href="/">فصيح</a> ← اللغات</p>
<h1>تعلّم ٨٠ لغة من الحروف حتى C2</h1>
<p class="lead">هذه لغات فصيح الثمانون بترتيبها في المنصّة، من الإنجليزية إلى السواحيلية. لكل لغة مسار كامل من ٣٠١٠٠ درس في سبعة مستويات (التأسيس، A1، A2، B1، B2، C1، C2) وبنك مفردات بآلاف الكلمات المترجمة إلى العربية. اضغط أي لغة لقراءة دليلها الكامل: متحدثوها ومنطقتها وصعوبتها وأبجديتها وأول كلماتها وعباراتها ومستوياتها.</p>
<div class="cards">
${cards}
</div>
<h2>كيف تختار لغتك؟</h2>
<p>اختر بحسب هدفك لا بحسب شهرة اللغة فقط: للعمل والدراسة العالمية تتصدر الإنجليزية، ولأوروبا الألمانية والفرنسية والإسبانية، ولآسيا الصينية واليابانية والكورية، وللمنطقة العربية التركية والفارسية والأردية. إن كنت مترددًا بين لغتين، ابدأ بالأسهل عليك من حيث نظام الكتابة والصعوبة المذكورة في بطاقة كل لغة، فإنهاء مسار واحد يبني عادة تعلّم تنفعك في كل لغة بعدها. تقدّمك محفوظ لكل لغة على حدة، فتستطيع تعلّم لغتين بالتوازي دون أن يضيع تقدّم أيٍّ منهما.</p>
<h2>من مدونة فصيح</h2>
<p>مقالات تحريرية أصلية بالعربية عن كيفية تعلّم اللغات بذكاء، كتبها فريق فصيح للناطق بالعربية:</p>
<ul>${ARTICLES.slice(0, 4).map((a) => `<li><a href="/blog/${a.slug}">${esc(a.title)}</a></li>`).join("\n")}</ul>
<p><a href="/blog">تصفّح كل مقالات مدونة فصيح</a></p>
<p><a class="cta" href="/">ابدأ التعلّم من الصفحة الرئيسية</a></p>`,
  });
}

// ---------------------------------------------------------------- مدونة فصيح
function blogIndexPage(): string {
  const cards = ARTICLES.map(
    (a) => `<a class="card" href="/blog/${a.slug}"><span class="tag">${esc(a.category)}</span><br><b>${esc(a.title)}</b><br><span class="meta">${esc(a.description)}</span></a>`,
  ).join("\n");
  return page({
    title: "مدونة فصيح — مقالات تعلّم اللغات بالعربية | فصيح",
    description: "مقالات تحريرية أصلية بالعربية عن تعلّم اللغات: التكرار المتباعد، تثبيت المفردات، النطق والاستماع، التحدث بثقة، اختيار لغتك، ومستويات CEFR من A1 إلى C2.",
    path: "/blog",
    extraLd: [
      breadcrumb([{ name: "فصيح", path: "/" }, { name: "مدونة فصيح", path: "/blog" }]),
      {
        "@context": "https://schema.org", "@type": "Blog", name: "مدونة فصيح", url: `${BASE}/blog`, inLanguage: "ar",
        publisher: { "@type": "Organization", name: "فصيح", url: `${BASE}/` },
        blogPost: ARTICLES.map((a) => ({ "@type": "BlogPosting", headline: a.title, url: `${BASE}/blog/${a.slug}`, datePublished: a.date })),
      },
    ],
    body: `<p class="crumbs"><a href="/">فصيح</a> ← مدونة فصيح</p>
<h1>مدونة فصيح: كيف تتعلم لغة فعلًا؟</h1>
<p class="lead">دروس فصيح تبني لغتك درسًا بعد درس، وهذه المقالات تبني طريقة تعلّمك نفسها. كل مقال هنا مكتوب أصلًا بالعربية للناطق بها، بأمثلة من صعوباته الحقيقية، ويربطك بأدلة اللغات والدروس التي تطبّق فيها ما قرأته.</p>
<div class="cards">
${cards}
</div>
<p>جديد على تعلّم اللغات؟ ابدأ بمقال <a href="/blog/learn-language-from-zero">كيف تتعلم لغة جديدة من الصفر</a>، ثم اختر لغتك من <a href="/languages">أدلة اللغات الثمانين</a> وابدأ درسك الأول من <a href="/">الصفحة الرئيسية</a>.</p>`,
  });
}

function articlePage(a: Article, idx: number): string {
  const related = ARTICLES.filter((x) => x.slug !== a.slug && x.category === a.category)
    .concat(ARTICLES.filter((x) => x.slug !== a.slug && x.category !== a.category))
    .slice(0, 3);
  const langLinks = a.langs
    .map((id) => ALL_LANGUAGES.find((l) => l.id === id))
    .filter((l): l is Language => !!l);
  const dateAr = new Date(a.date + "T12:00:00Z").toLocaleDateString("ar-EG", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return page({
    title: `${a.title} | مدونة فصيح`,
    description: a.description,
    path: `/blog/${a.slug}`,
    extraLd: [
      breadcrumb([{ name: "فصيح", path: "/" }, { name: "مدونة فصيح", path: "/blog" }, { name: a.title, path: `/blog/${a.slug}` }]),
      {
        "@context": "https://schema.org", "@type": "Article", headline: a.title, description: a.description,
        url: `${BASE}/blog/${a.slug}`, mainEntityOfPage: `${BASE}/blog/${a.slug}`, inLanguage: "ar",
        datePublished: a.date, dateModified: a.date, articleSection: a.category,
        author: { "@type": "Organization", name: "فريق فصيح", url: `${BASE}/about` },
        publisher: { "@type": "Organization", name: "فصيح", url: `${BASE}/`, logo: { "@type": "ImageObject", url: `${BASE}/favicon.svg` } },
        image: `${BASE}/og-image.svg`,
      },
    ],
    body: `<p class="crumbs"><a href="/">فصيح</a> ← <a href="/blog">مدونة فصيح</a> ← ${esc(a.category)}</p>
<article>
<h1>${esc(a.title)}</h1>
<p class="byline">بقلم فريق فصيح · نُشر في ${esc(dateAr)} · <span class="tag">${esc(a.category)}</span></p>
${a.bodyHtml}
</article>
${langLinks.length ? `<h2>طبّق ما قرأته</h2>
<p>ابدأ أو أكمل تعلّمك في: ${langLinks.map((l) => `<a href="/languages/${l.id}">${esc(l.flag)} ${esc(l.nameAr)}</a>`).join(" · ")}، أو تصفّح <a href="/languages">أدلة اللغات الثمانين</a> وابدأ من <a href="/">الصفحة الرئيسية</a>.</p>` : ""}
<h2>اقرأ أيضًا من مدونة فصيح</h2>
<ul>${related.map((r) => `<li><a href="/blog/${r.slug}">${esc(r.title)}</a></li>`).join("\n")}</ul>
<p><a href="/blog">كل مقالات مدونة فصيح</a> · <a href="/about">عن فصيح ونهجنا التحريري</a></p>`,
  });
}

// ---------------------------------------------------------------- التوليد
async function write(rel: string, content: string): Promise<number> {
  const path = join(PUBLIC, rel);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, content, "utf8");
  return Buffer.byteLength(content, "utf8");
}

async function main() {
  let files = 0;
  let bytes = 0;
  const add = async (rel: string, content: string) => {
    bytes += await write(rel, content);
    files++;
  };

  await add("ads.txt", `google.com, ${PUB}, DIRECT, f08c47fec0942fa0\n`);
  await add("site.css", SITE_CSS);
  for (const p of legalPages()) await add(p.file, p.html);
  await add("languages.html", hubPage());
  await add("blog.html", blogIndexPage());
  for (const [i, a] of ARTICLES.entries()) await add(join("blog", `${a.slug}.html`), articlePage(a, i));

  const urls: { loc: string; freq: string; pri: string }[] = [
    { loc: `${BASE}/`, freq: "weekly", pri: "1.0" },
    { loc: `${BASE}/languages`, freq: "weekly", pri: "0.9" },
    { loc: `${BASE}/about`, freq: "monthly", pri: "0.6" },
    { loc: `${BASE}/privacy`, freq: "monthly", pri: "0.4" },
    { loc: `${BASE}/terms`, freq: "monthly", pri: "0.4" },
    { loc: `${BASE}/contact`, freq: "monthly", pri: "0.5" },
    { loc: `${BASE}/blog`, freq: "weekly", pri: "0.8" },
    ...ARTICLES.map((a) => ({ loc: `${BASE}/blog/${a.slug}`, freq: "monthly", pri: "0.7" })),
  ];
  for (const [i, lang] of ALL_LANGUAGES.entries()) {
    await add(join("languages", `${lang.id}.html`), guidePage(lang, i));
    urls.push({ loc: `${BASE}/languages/${lang.id}`, freq: "weekly", pri: "0.8" });
    for (const [si, stage] of STAGES.entries()) {
      await add(join("languages", lang.id, `${stage.id}.html`), stagePage(lang, stage, si));
      urls.push({ loc: `${BASE}/languages/${lang.id}/${stage.id}`, freq: "monthly", pri: "0.6" });
    }
  }

  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map(
      (u) =>
        `  <url><loc>${u.loc}</loc><lastmod>${LASTMOD}</lastmod><changefreq>${u.freq}</changefreq><priority>${u.pri}</priority></url>`,
    )
    .join("\n")}\n</urlset>\n`;
  await add("sitemap.xml", sitemap);
  await add(
    "robots.txt",
    `User-agent: *\nAllow: /\nDisallow: /publish\n\nSitemap: ${BASE}/sitemap.xml\n`,
  );

  // JSON-LD الصفحة الرئيسية: WebSite + Organization + WebApplication + ItemList (٨٠ لغة) + Course
  const graph = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${BASE}/#website`,
        url: `${BASE}/`,
        name: "فصيح",
        alternateName: "Faseeh",
        description: "منصّة عربية لتعلّم ٨٠ لغة من الحروف حتى C2 — ٢٤٠٨٠٠٠ درس تفاعلي.",
        inLanguage: "ar",
        publisher: { "@id": `${BASE}/#org` },
      },
      {
        "@type": "Blog",
        "@id": `${BASE}/blog#blog`,
        url: `${BASE}/blog`,
        name: "مدونة فصيح",
        description: "مقالات تحريرية أصلية بالعربية عن تعلّم اللغات: التكرار المتباعد، المفردات، النطق، الاستماع، ومستويات CEFR.",
        inLanguage: "ar",
        publisher: { "@id": `${BASE}/#org` },
      },
      {
        "@type": "Organization",
        "@id": `${BASE}/#org`,
        name: "فصيح",
        url: `${BASE}/`,
        logo: `${BASE}/favicon.svg`,
        description: "منصّة تعليم لغات بالعربية وفق الإطار الأوروبي CEFR.",
        email: EMAIL,
        contactPoint: { "@type": "ContactPoint", email: EMAIL, contactType: "customer support", availableLanguage: ["ar"] },
      },
      {
        "@type": "WebApplication",
        name: "فصيح",
        url: `${BASE}/`,
        applicationCategory: "EducationalApplication",
        operatingSystem: "Any",
        inLanguage: "ar",
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        featureList: "٨٠ لغة, ٢٤٠٨٠٠٠ درس, نطق صوتي, قواعد CEFR من التأسيس حتى C2",
      },
      {
        "@type": "Course",
        name: "تعلّم ٨٠ لغة من الحروف حتى C2 على فصيح",
        description:
          "مناهج كاملة في ٨٠ لغة، لكل لغة ٣٠١٠٠ درس في سبعة مستويات من التأسيس والحروف حتى الإتقان C2، شرح بالعربية ومفردات وعبارات وقواعد واستماع ونطق وقراءة وكتابة.",
        url: `${BASE}/languages`,
        inLanguage: "ar",
        provider: { "@id": `${BASE}/#org` },
        hasCourseInstance: STAGES.map((s) => ({
          "@type": "CourseInstance",
          name: `${s.label} — ${s.titleAr}`,
          courseMode: "online",
        })),
      },
      {
        "@type": "ItemList",
        name: "لغات فصيح الثمانون",
        numberOfItems: ALL_LANGUAGES.length,
        itemListElement: ALL_LANGUAGES.map((l, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: `تعلّم ${l.nameAr} (${l.english})`,
          url: `${BASE}/languages/${l.id}`,
        })),
      },
    ],
  };
  const block = `<!-- ADSENSE-JSONLD-START (يولّده scripts/generate-static-content.ts — لا تحذفه في أي مزامنة) -->\n    <script type="application/ld+json">\n    ${JSON.stringify(graph, null, 2).replaceAll("<", "\\u003c").split("\n").join("\n    ")}\n    </script>\n    <!-- ADSENSE-JSONLD-END -->`;
  let index = await readFile(INDEX_HTML, "utf8");
  const startMarker = "<!-- ADSENSE-JSONLD-START";
  const endMarker = "<!-- ADSENSE-JSONLD-END -->";
  if (index.includes(startMarker) && index.includes(endMarker)) {
    const a = index.indexOf(startMarker);
    const b = index.indexOf(endMarker) + endMarker.length;
    index = index.slice(0, a) + block + index.slice(b);
  } else {
    // استبدال كتلة JSON-LD القديمة (تعليق Structured Data حتى نهاية script) بالكتلة الجديدة
    const re = /<!-- Structured Data:[^>]*-->\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/;
    if (!re.test(index)) throw new Error("لم أجد كتلة JSON-LD في index.html");
    index = index.replace(re, block);
  }
  await writeFile(INDEX_HTML, index, "utf8");

  console.log(`generated ${files} files, ${(bytes / 1024 / 1024).toFixed(2)} MB, sitemap urls: ${urls.length}`);
}

await main();
