-- وِشاح: محتوى المعلمات وإجابات الطالبات
-- ترحيل additive فقط: لا يسقط جداول ولا يحذف بيانات.
-- هذه النسخة لا تستخدم $$ حتى لا تتحول إلى وسم عند النسخ من الهاتف.

create or replace function public.wishah_my_role()
returns text
language sql
stable
security definer
set search_path = public
as 'select role::text from public.profiles where id = auth.uid() limit 1';

create or replace function public.wishah_is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as 'select coalesce(public.wishah_my_role() in (''admin'', ''teacher''), false)';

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
using (is_published = true and (target_student_id is null or target_student_id = auth.uid()));

drop policy if exists wishah_learning_content_staff_all on public.wishah_learning_content;
create policy wishah_learning_content_staff_all
on public.wishah_learning_content
for all to authenticated
using (public.wishah_is_staff())
with check (public.wishah_my_role() = 'admin' or (public.wishah_is_staff() and created_by = auth.uid()));

drop policy if exists wishah_learning_response_student_access on public.wishah_learning_responses;
create policy wishah_learning_response_student_access
on public.wishah_learning_responses
for all to authenticated
using (
  student_id = auth.uid()
  and exists (
    select 1 from public.wishah_learning_content c
    where c.id = content_id and c.is_published = true
      and (c.target_student_id is null or c.target_student_id = auth.uid())
  )
)
with check (
  student_id = auth.uid()
  and exists (
    select 1 from public.wishah_learning_content c
    where c.id = content_id and c.is_published = true
      and (c.target_student_id is null or c.target_student_id = auth.uid())
  )
);

drop policy if exists wishah_learning_response_staff_read on public.wishah_learning_responses;
create policy wishah_learning_response_staff_read
on public.wishah_learning_responses
for select to authenticated
using (public.wishah_is_staff());

revoke all on function public.wishah_my_role() from public;
grant execute on function public.wishah_my_role() to authenticated;
revoke all on function public.wishah_is_staff() from public;
grant execute on function public.wishah_is_staff() to authenticated;
