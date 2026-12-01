# مرجع مخطط وِشاح

## مؤكد من المستودع وطلبات القراءة العامة

- `profiles`: الأعمدة المستخدمة حاليًا هي `id`, `full_name`, `role`, `student_number`, `birth_date`, `photo_url`, `phone`, `specialization`, `section`, `class_id`.
- `announcements`: `id`, `title`, `content`, `created_at`. يجب استخدام `content` وليس `body`.
- `weekly_schedules`: موجود، لكن أعمدته التفصيلية غير مكشوفة بالمفتاح العام. الكود القديم كان يقرأ `title`, `content`, `file_url`, و`schedule_data`، لذلك لا تُفترض أعمدة أخرى.
- `assignments`: موجود، لكن علاقته بالطالبة وأعمدته غير مؤكدة. لا يستخدمه الإصدار الآمن الجديد للبيانات الخاصة.
- `attendance`, `grades`, `subjects`, `classes`: ظهرت كجداول قابلة للقراءة العامة، لكن لم يمكن كشف مخطط الأعمدة.
- لم يظهر جدول باسم `teachers`.

## جداول جديدة يعرّفها الترحيل

ملف `supabase-migration.sql` ينشئ جداول تبدأ بالبادئة `wishah_` حتى لا يغير معنى الجداول الحالية. هذه الجداول لها مخطط محدد داخل الملف: `wishah_assignments`, `wishah_schedule_items`, `wishah_attendance`, `wishah_grades`, و`wishah_points_ledger`.

ملف `supabase-student-login.sql` يضيف جدول `wishah_student_usernames` فقط. يحتوي على `profile_id` و`username` فريد، ولا يقرأه المتصفح؛ وظيفة Edge المخصصة تستخدمه داخليًا لربط اسم المستخدم بحساب Auth دون كشف البريد الإلكتروني.

## قبل التشغيل

راجعي في Supabase SQL Editor أن `profiles.id` من نوع UUID وأن `profiles.role` يحتوي القيم `admin`, `teacher`, `student`، وأن عمودي `phone` و`photo_url` موجودان. إذا كان أحدهما غير موجود، لا تضيفيه عشوائيًا؛ عدّلي الترحيل بعد مطابقة المخطط الفعلي. نفّذي الترحيل أولًا ثم `policies.sql`، واختبري بحسابات غير حقيقية قبل إدخال بيانات الطالبات.
