# فصيح — دليل النشر على Vercel و Google

نسخة مستقلة ثابتة (static) من فصيح — بلا سيرفر وبلا اعتماد على Muse.
الكود الأصلي كان مربوطًا بـ Muse runtime؛ هذه النسخة تبني الكلاينت فقط
بـ Bun، وتحفظ تقدّم المتعلم (الدروس المكتملة، المفضلات، اللغات المسجلة،
الـ XP والـ streak) في متصفحه نفسه عبر `localStorage`.

## ما هو جاهز داخل هذا المشروع
- SEO كامل في `client/index.html`: title/description/keywords/robots/canonical/Open Graph/Twitter Card + JSON-LD (WebSite + Organization + WebApplication) + noscript — كلها على الدومين `https://learnfaseeh.vercel.app`.
- `client/public/robots.txt` و `client/public/sitemap.xml` (٨٠ لغة × ٧ مستويات + الصفحات القانونية) و `manifest.webmanifest` و `favicon.svg` و `og-image.svg`.
- صفحات داخل التطبيق: سياسة الخصوصية، الشروط والأحكام، من نحن، تواصل معنا، وشاشة «الجاهزية للنشر» التي تولّد كل الملفات للتنزيل وتتبّع قائمة التحقق.
- `vercel.json` في جذر المشروع: `buildCommand: bun run build` و `outputDirectory: client/dist` + rewrites لمسارات اللغات والصفحات القانونية + هيدرز أمان.
- `server/` و `drizzle/` موجودان هنا كمرجع فقط (نسخة Muse الأصلية بقاعدة SQLite) — لا يدخلان في الـ build ولا يُنشر السيرفر على Vercel.

## النشر على Vercel (خطوة واحدة من لوحة Vercel)
1. من vercel.com → Add New → Project → Import المستودع `mohamedalsnusi22-lab/learnfaseeh` → Deploy. إعدادات البناء موجودة في `vercel.json` (Build: `bun run build` — Output: `client/dist`) فلا حاجة لتغييرها.
2. بعد النشر يفتح الموقع على `https://learnfaseeh.vercel.app`.

## الدومين
- الدومين الحالي المجاني: `learnfaseeh.vercel.app`.
- لو اشتريت دومين لاحقًا: Vercel → Settings → Domains → أضف الدومين واتبع تعليمات DNS عند مسجّل الدومين. بعد الربط استبدل `learnfaseeh.vercel.app` في `index.html` و `robots.txt` و `sitemap.xml` بالدومين الجديد (شاشة الجاهزية للنشر تولّدها لك بالدومين الجديد بضغطة واحدة).

## حفظ التقدّم وتسجيل الدخول
- هذه النسخة تحفظ التقدّم في متصفح كل متعلم (localStorage) — يعمل فورًا بلا أي إعداد، لكن التقدّم لا ينتقل بين الأجهزة.
- لو أردت مزامنة بين الأجهزة + تسجيل دخول: أنشئ مشروع Supabase (أو Vercel Postgres/Neon)، انسخ المفاتيح إلى Vercel → Settings → Environment Variables (انظر `.env.example`)، وبدّل طبقة الحفظ في `client/src/api.ts` إلى Supabase مع Auth (Email/Google).

## Google Search Console
search.google.com/search-console → أضف الدومين → تحقق بالـ DNS أو بكود `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` → أرسل `sitemap.xml` من قسم Sitemaps.

## التحقق النهائي
افتح الموقع على جوالك، جرّب صوت أول درس، وعلّم درسًا كمكتمل ثم أعد التحميل وتأكد أن التقدّم محفوظ، ثم أعد إرسال sitemap.

## ملاحظة أمان
أي شخص يطلب كلمة مرور حساباتك أو كود تحقق لإكمال النشر — توقّف. الربط الصحيح يتم من صفحات Vercel/GitHub الرسمية وأنت مسجّل الدخول بنفسك.
