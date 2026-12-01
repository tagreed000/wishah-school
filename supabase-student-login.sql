-- وِشاح: أسماء مستخدمات الطالبات
-- ترحيل إضافي غير تدميري: لا يحذف جداول أو سجلات أو حسابات Auth.
-- راجعيه قبل التنفيذ في Supabase SQL Editor.

create table if not exists public.wishah_student_usernames (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  username text not null unique,
  created_at timestamptz not null default now(),
  constraint wishah_student_username_format check (
    username ~ '^[A-Za-z0-9_가-힣ء-ي][A-Za-z0-9_\-가-힣ء-ي.]{2,31}$'
  )
);

create index if not exists wishah_student_usernames_username_lower_idx
  on public.wishah_student_usernames (lower(username));

alter table public.wishah_student_usernames enable row level security;

-- لا توجد سياسة قراءة عامة؛ وظيفة Edge تستخدم مفتاح الخدمة داخل Supabase فقط.
-- لا تضعي service_role في config.js أو GitHub.
