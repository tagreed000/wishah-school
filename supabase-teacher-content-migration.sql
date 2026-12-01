-- وِشاح: محتوى المعلمات وإجابات الطالبات
-- ترحيل additive: ينشئ الجداول والسياسات فقط، ولا يحذف بيانات.
-- هذه النسخة لا تستخدم $$ ولا إنشاء دوال، لتكون آمنة للنسخ من الهاتف.

create table if not exists public.wishah_learning_content (
  id uuid primary key default gen_random_uuid(),
  content_type text not null check (content_type in ('summary','quiz','flashcards','mindmap','game','assignment','challenge')),
  title text not null,
  body text,
  subject_name text,
  lesson_name text,
  payload jsonb not null default '{}'::jsonb,
  created_by uuid not null references public.profiles(id) on delete restrict,
  target_student_id uuid references public.profiles(id) on delete restrict,
  is_published boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.wishah_learning_responses (
  id uuid primary key default gen_random_uuid(),
  content_id uuid not null references public.wishah_learning_content(id) on delete restrict,
  student_id uuid not null references public.profiles(id) on delete restrict,
  response jsonb not null default '{}'::jsonb,
  score numeric(7,2),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(content_id, student_id)
);

alter table public.wishah_learning_content enable row level security;
alter table public.wishah_learning_responses enable row level security;

drop policy if exists wishah_learning_content_student_read on public.wishah_learning_content;
create policy wishah_learning_content_student_read
on public.wishah_learning_content
for select to authenticated
using (
  is_published = true
  and (target_student_id is null or target_student_id = auth.uid())
);

drop policy if exists wishah_learning_content_staff_all on public.wishah_learning_content;
create policy wishah_learning_content_staff_all
on public.wishah_learning_content
for all to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role in ('admin', 'teacher')
  )
)
with check (
  exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and (p.role = 'admin' or (p.role = 'teacher' and created_by = auth.uid()))
  )
);

drop policy if exists wishah_learning_response_student_access on public.wishah_learning_responses;
create policy wishah_learning_response_student_access
on public.wishah_learning_responses
for all to authenticated
using (
  student_id = auth.uid()
  and exists (
    select 1 from public.wishah_learning_content c
    where c.id = content_id
      and c.is_published = true
      and (c.target_student_id is null or c.target_student_id = auth.uid())
  )
)
with check (
  student_id = auth.uid()
  and exists (
    select 1 from public.wishah_learning_content c
    where c.id = content_id
      and c.is_published = true
      and (c.target_student_id is null or c.target_student_id = auth.uid())
  )
);

drop policy if exists wishah_learning_response_staff_read on public.wishah_learning_responses;
create policy wishah_learning_response_staff_read
on public.wishah_learning_responses
for select to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role in ('admin', 'teacher')
  )
);
