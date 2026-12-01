# وِشاح — مدرسة أم معبد الخزاعية

منصة مدرسية عربية باتجاه RTL، تعمل على GitHub Pages وتتصل بقاعدة Supabase الحالية. هذه النسخة تطور المشروع الموجود ولا تحذف `config.js` أو حسابات Auth أو الجداول والبيانات الحالية.

## الملفات المهمة

- `index.html`, `style.css`, `app.js`: تطبيق الواجهة والمصادقة والوحدات الأساسية.
- `config.js`: يحتوي على Supabase URL ومفتاح النشر العام فقط. لا تضعي فيه `service_role`.
- `supabase-migration.sql`: جداول إضافية محمية تبدأ بالبادئة `wishah_` للبيانات الخاصة بالواجبات والحضور والدرجات والنقاط والجدول.
- `supabase-student-login.sql`: جدول ربط غير تدميري لأسماء مستخدمات الطالبات بحسابات Auth الحالية.
- `supabase/functions/student-login/index.ts`: وظيفة دخول آمنة؛ لا تُشغّل إلا بعد نشرها في مشروع Supabase نفسه.
- `policies.sql`: سياسات RLS للجداول الحالية بعد إنشاء دوال الترحيل.
- `schema-reference.md`: ما تم تأكيده وما يجب مطابقته قبل تشغيل SQL.
- `plan.md` و`TODO.md`: خطة التنفيذ وحالة المتطلبات.

## تشغيل قاعدة البيانات بأمان

1. افتحي Supabase ثم SQL Editor.
2. راجعي `schema-reference.md`، خصوصًا نوع `profiles.id` ووجود `profiles.phone` و`profiles.photo_url`.
3. نفّذي `supabase-migration.sql` مرة واحدة. الملف additive ولا يحتوي على إسقاط جداول أو حذف بيانات.
4. بعد نجاحه نفّذي `policies.sql` مرة واحدة. أوامر حذف السياسات القديمة هنا تخص السياسات فقط، وليست جداول أو سجلات.
5. أنشئي حسابات اختبار منفصلة، وأضيفي لها سجلًا مطابقًا في `profiles` مع دور `admin` أو `teacher` أو `student`.
6. لا تشاركي مفتاح `service_role` ولا تضعيه في GitHub. يكفي مفتاح `anon` أو `publishable` في `config.js` مع RLS.

## تفعيل دخول الطالبات باسم المستخدم

هذا المسار لا يغيّر دخول الإدارة والمعلمات بالبريد الإلكتروني، ولا يعرض بريد الطالبة للمتصفح. بعد مراجعة `supabase-student-login.sql` نفّذيه من SQL Editor، ثم انشري وظيفة `supabase/functions/student-login/index.ts` في مشروع Supabase الحالي باستخدام Supabase CLI أو لوحة Functions. تعتمد الوظيفة على الأسرار المُدارة داخل Supabase (`SUPABASE_SERVICE_ROLE_KEY` و`SUPABASE_ANON_KEY`) ولا تضعي أيًا منها في المستودع.

بعد النشر، أضيفي اسم مستخدم فريدًا لكل طالبة في `wishah_student_usernames` مع `profile_id` المطابق لحساب Auth. القيد الفريد يمنع التكرار، وRLS لا يسمح بقراءة الجدول من الواجهة. إذا لم يُنفذ SQL أو لم تُنشر الوظيفة، سيبقى دخول البريد الحالي عاملاً وتظهر رسالة واضحة عند تجربة اسم مستخدم.

## النشر على GitHub Pages

من داخل مجلد المشروع:

```bash
git add index.html style.css app.js policies.sql supabase-migration.sql schema-reference.md README.md plan.md TODO.md
git commit -m "تطوير منصة وِشاح المدرسية"
git push origin main
```

في GitHub افتحي **Settings → Pages**، واختاري **Deploy from a branch** ثم الفرع `main` والمجلد `/ (root)`. بعد دقائق سيظهر الموقع في:

`https://tagreed000.github.io/wishah-school/`

## الاختبار قبل إدخال البيانات الحقيقية

اختبري الدخول بحساب طالبة وحساب معلمة وحساب إدارة. تحققي من أن الطالبة ترى ملفها وسجلها فقط، وأن تعديل الملف لا يغير الاسم أو الرقم أو الصف، وأن الإدارة تستطيع نشر وتعديل وحذف إعلان. بعد تشغيل الترحيل اختبري الواجب والحضور والدرجة والنقاط والجدول بحسابات اختبار، ثم احذري من استخدام بيانات اختبار على أنها بيانات حقيقية.

إذا رفض Supabase استعلامًا بسبب اسم عمود، لا تغيّري الاستعلام بالتخمين. قارني الخطأ مع المخطط الفعلي في SQL Editor وحدّثي `schema-reference.md` ثم الكود. جدول الإعلانات يستخدم `content` وليس `body`.
