# نشر AuditNova مجاناً (Supabase + Cloudflare Workers)

هذا الدليل يُخرج المنصة من Lovable ويضعها على حساباتك الشخصية، بلا أي تكلفة:

| الجزء | الخدمة | الخطة المجانية |
| --- | --- | --- |
| قاعدة البيانات والحسابات | Supabase | مجانية، تتوقف بعد أسبوع بلا نشاط (الحل مضمّن أدناه) |
| تشغيل الموقع | Cloudflare Workers | 100 000 طلب في اليوم، ملفات ثابتة بلا حدود |
| الذكاء الاصطناعي | Google AI Studio (Gemini) | مفتاح مجاني |
| الكود والتحديث التلقائي | GitHub | مجاني |

النتيجة: `https://www.auditnova.workers.dev`، ويمكن ربط دومين خاص لاحقاً.

---

## 1. إنشاء قاعدة البيانات على Supabase

1. ادخل إلى <https://supabase.com> بإيميلك الشخصي، ثم **New project** باسم `auditnova`.
2. من **Project Settings > API** انسخ: `Project URL` و `publishable key` و `service_role key`.
3. على جهازك، داخل مجلد المشروع:

   ```bash
   npm ci
   npx supabase login
   npx supabase link --project-ref <PROJECT_ID>
   npx supabase db push
   ```

   الأمر الأخير يطبّق كل ملفات `supabase/migrations` (29 ملفاً) ويُنشئ كل الجداول.

   **بدون أوامر (أسهل):** في Supabase افتح **SQL Editor > New query**، الصق محتوى الملف
   `supabase/setup.sql` كاملاً، واضغط **Run**. يُنشئ نفس الجداول، ويُشغَّل مرة واحدة فقط على مشروع جديد فارغ.

4. في **Authentication > URL Configuration**:
   - Site URL: `https://www.auditnova.workers.dev`
   - Redirect URLs: أضف `https://www.auditnova.workers.dev/**` و `http://localhost:8080/**`
     (يغطي `/dashboard` بعد Google وتأكيد البريد، و `/reset-password` لرابط استرجاع كلمة المرور)
5. **طرق تسجيل الدخول** في **Authentication > Sign In / Providers**:

   | الطريقة | الحالة |
   | --- | --- |
   | Email (البريد وكلمة المرور، مع تأكيد البريد) | مفعّلة |
   | Google | فعّلها، وأدخل Client ID و Client Secret |
   | Apple وكل الطرق الأخرى | تبقى معطّلة (المنصة لا تستعملها) |

   لإنشاء مفاتيح Google: في Google Cloud Console أنشئ **OAuth client ID** من نوع **Web application**،
   وأضف في **Authorized redirect URIs** العنوان: `https://<PROJECT_ID>.supabase.co/auth/v1/callback`.

6. **البريد الإلكتروني (ضروري لاسترجاع كلمة المرور):** خادم البريد المدمج في Supabase لا يرسل
   إلا لأعضاء فريق المشروع، وبحد رسالتين في الساعة. لكي تصل رسائل التأكيد واسترجاع كلمة المرور
   لكل المستخدمين، فعّل **Authentication > Emails > SMTP Settings > Enable Custom SMTP**
   بخدمة لها خطة مجانية مثل Brevo أو Resend، ثم ارفع الحد في **Authentication > Rate Limits** عند الحاجة.

## 2. مفتاح الذكاء الاصطناعي

من <https://aistudio.google.com/apikey> أنشئ مفتاحاً مجانياً، واحتفظ به لـ `GEMINI_API_KEY`.

## 3. النشر على Cloudflare

1. أنشئ حساباً على <https://dash.cloudflare.com> بإيميلك الشخصي.
2. انسخ **Account ID** (يظهر في صفحة Workers & Pages).
3. أنشئ **API Token** من **My Profile > API Tokens > Create Token > Edit Cloudflare Workers**.
4. في مستودع GitHub: **Settings > Secrets and variables > Actions** أضف:

   | Secret | القيمة |
   | --- | --- |
   | `CLOUDFLARE_API_TOKEN` | التوكن من الخطوة 3 |
   | `CLOUDFLARE_ACCOUNT_ID` | من الخطوة 2 |
   | `VITE_SUPABASE_URL` | Project URL |
   | `VITE_SUPABASE_PUBLISHABLE_KEY` | publishable key |
   | `VITE_SUPABASE_PROJECT_ID` | معرّف المشروع |

5. ادفع أي تعديل إلى `main` (أو شغّل **Actions > Deploy to Cloudflare > Run workflow**): يُبنى الموقع ويُنشر تلقائياً.
6. بعد أول نشر، في Cloudflare: **Workers & Pages > www > Settings > Variables and Secrets** أضف (كـ Secret):

   | المتغير | القيمة |
   | --- | --- |
   | `SUPABASE_URL` | Project URL |
   | `SUPABASE_PUBLISHABLE_KEY` | publishable key |
   | `SUPABASE_SERVICE_ROLE_KEY` | service_role key |
   | `GEMINI_API_KEY` | مفتاح Gemini |
   | `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID` | اختياري: طلبات الاشتراك |
   | `TURN_KEY_ID` / `TURN_KEY_API_TOKEN` | اختياري: وصول الصوت في الغرف على الشبكات التي تمنع الاتصال المباشر. من **Realtime > TURN Server** أنشئ مفتاحاً |

## 4. منع توقف Supabase

الملف `.github/workflows/supabase-keepalive.yml` يرسل طلباً بسيطاً لقاعدة البيانات كل يوم،
فيبقى المشروع نشطاً. يعمل تلقائياً بمجرد إضافة `VITE_SUPABASE_URL` و `VITE_SUPABASE_PUBLISHABLE_KEY`.

## 5. دومين خاص (اختياري)

- مجاني: `www.auditnova.workers.dev`.
- دومين مدفوع (مثل `auditnova.com`، حوالي 10–15 دولار في السنة): بعد شرائه، أضفه في
  **Workers & Pages > www > Settings > Domains & Routes**، ثم حدّث Site URL في Supabase.

## التشغيل المحلي

```bash
cp .env.example .env      # ثم املأ القيم
npm ci
npm run dev               # http://localhost:8080
npm run typecheck         # فحص الأنواع
npm run preview:worker    # تجربة نسخة Cloudflare محلياً
```

## ملاحظات

- بيانات الحسابات القديمة موجودة في قاعدة Lovable Cloud ولا تنتقل تلقائياً؛ المنصة الجديدة تبدأ بقاعدة نظيفة.
- مجلد `src/routes/lovable/email` خاص ببريد Lovable ولا يُستعمل خارجها؛ رسائل التأكيد واستعادة كلمة السر يرسلها Supabase مباشرة.
