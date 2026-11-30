# فصيح — دليل النشر على Vercel و Google

## ما هو جاهز داخل هذا المشروع
- SEO كامل في `client/index.html`: title/description/keywords/robots/canonical/Open Graph/Twitter Card + JSON-LD (WebSite + Organization + WebApplication) + noscript.
- `client/public/robots.txt` و `client/public/sitemap.xml` (٨٠ لغة × ٧ مستويات + الصفحات القانونية) و `manifest.webmanifest` و `favicon.svg` و `og-image.svg`.
- صفحات داخل التطبيق: سياسة الخصوصية، الشروط والأحكام، من نحن، تواصل معنا، وشاشة «الجاهزية للنشر» التي تولّد كل الملفات للتنزيل وتتبّع قائمة التحقق.
- `vercel.json` في جذر المشروع: rewrites لمسارات اللغات والصفحات القانونية + هيدرز أمان.

## ما يحتاج حساباتك أنت (لا يستطيع أي مساعد الدخول بدلًا منك)
لا تشارك كلمة المرور أبدًا. اربط الحسابات من لوحاتها الرسمية بنفسك:

1. **GitHub**: أنشئ مستودعًا جديدًا (Private أو Public) وارفع هذا المشروع:
   ```bash
   git init && git add . && git commit -m "Faseeh — publish-ready"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/faseeh.git
   git push -u origin main
   ```
2. **Vercel**: من vercel.com → Add New → Project → Import المستودع → Framework: Vite (أو Other) → Build Command: `bun run build` / Output: `client/dist` → Deploy.
3. **الدومين**: Vercel → Settings → Domains → أضف الدومين الذي اشتريته (مثل faseeh.com) واتبع تعليمات DNS عند مسجّل الدومين. بعد الربط استبدل `faseeh.example` في `index.html` و `robots.txt` و `sitemap.xml` و `manifest` بالدومين الحقيقي (شاشة الجاهزية للنشر تولّدها لك بالدومين الجديد بضغطة واحدة).
4. **قاعدة البيانات وتسجيل الدخول**: نسخة Muse تحفظ التقدّم داخل Muse. على Vercel تحتاج قاعدة خارجية: أنشئ مشروع Supabase (أو Vercel Postgres/Neon)، انسخ المفاتيح إلى Vercel → Settings → Environment Variables (انظر `.env.example`)، وبدّل طبقة الحفظ من Muse DB إلى Supabase مع Auth (Email/Google).
5. **Google Search Console**: search.google.com/search-console → أضف الدومين → تحقق بالـ DNS أو بكود `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` → أرسل `sitemap.xml` من قسم Sitemaps.
6. **التحقق النهائي**: افتح الموقع على جوالك، جرّب صوت أول درس، وجرّب حفظ التقدّم بعد تسجيل الدخول، ثم أعد إرسال sitemap.

## ملاحظة أمان
أي شخص يطلب كلمة مرور حساباتك أو كود تحقق لإكمال النشر — توقّف. الربط الصحيح يتم من صفحات Vercel/GitHub الرسمية وأنت مسجّل الدخول بنفسك.
