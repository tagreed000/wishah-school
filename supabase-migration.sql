-- وِشاح: ترحيل إضافي غير تدميري.
-- لا يحتوي هذا الملف على DROP أو DELETE أو إعادة إنشاء لجداول موجودة.
-- شغّليه من Supabase SQL Editor بعد مراجعة أسماء أعمدة profiles الحالية.

create or replace function public.wishah_my_role()
returns text language sql stable security definer set search_path = public
as $$ select role::text from public.profiles where id = auth.uid() limit 1 $$;

create or replace function public.wishah_is_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select coalesce(public.wishah_my_role() = 'admin', false) $$;

create table if not exists public.wishah_schedule_items (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete restrict,
  weekday smallint not null check (weekday between 1 and 5),
  period smallint not null check (period > 0),
  subject_name text not null,
  teacher_name text,
  created_at timestamptz not null default now()
);

create table if not exists public.wishah_assignments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete restrict,
  title text not null,
  description text,
  subject_name text,
  due_date date,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.wishah_attendance (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete restrict,
  attendance_date date not null,
  status text not null check (status in ('present','absent','late')),
  note text,
  recorded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique(student_id, attendance_date)
);

create table if not exists public.wishah_grades (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete restrict,
  assessment_name text not null,
  subject_name text,
  score numeric(7,2) not null check (score >= 0),
  max_score numeric(7,2) not null default 100 check (max_score > 0),
  recorded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.wishah_points_ledger (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete restrict,
  points integer not null check (points between -1000 and 1000),
  reason text not null check (length(trim(reason)) > 0),
  recorded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.wishah_schedule_items enable row level security;
alter table public.wishah_assignments enable row level security;
alter table public.wishah_attendance enable row level security;
alter table public.wishah_grades enable row level security;
alter table public.wishah_points_ledger enable row level security;

-- القراءة الخاصة بالطالبة، والإدارة الكاملة. لا توجد سياسة عامة تكشف سجلات الطالبات.
do $$ begin
  create policy wishah_assignment_student_read on public.wishah_assignments for select to authenticated using (student_id = auth.uid() or public.wishah_is_admin());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy wishah_assignment_admin_write on public.wishah_assignments for all to authenticated using (public.wishah_is_admin()) with check (public.wishah_is_admin());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy wishah_schedule_student_read on public.wishah_schedule_items for select to authenticated using (student_id = auth.uid() or public.wishah_is_admin());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy wishah_schedule_admin_write on public.wishah_schedule_items for all to authenticated using (public.wishah_is_admin()) with check (public.wishah_is_admin());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy wishah_attendance_student_read on public.wishah_attendance for select to authenticated using (student_id = auth.uid() or public.wishah_is_admin());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy wishah_attendance_admin_write on public.wishah_attendance for all to authenticated using (public.wishah_is_admin()) with check (public.wishah_is_admin());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy wishah_grades_student_read on public.wishah_grades for select to authenticated using (student_id = auth.uid() or public.wishah_is_admin());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy wishah_grades_admin_write on public.wishah_grades for all to authenticated using (public.wishah_is_admin()) with check (public.wishah_is_admin());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy wishah_points_student_read on public.wishah_points_ledger for select to authenticated using (student_id = auth.uid() or public.wishah_is_admin());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy wishah_points_admin_write on public.wishah_points_ledger for all to authenticated using (public.wishah_is_admin()) with check (public.wishah_is_admin());
exception when duplicate_object then null; end $$;

create or replace function public.wishah_update_my_profile(p_phone text, p_photo_url text)
returns public.profiles language plpgsql security definer set search_path = public
as $$
declare result public.profiles;
begin
  if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
  update public.profiles set phone = nullif(trim(p_phone), ''), photo_url = nullif(trim(p_photo_url), '') where id = auth.uid() returning * into result;
  return result;
end $$;

create or replace function public.wishah_my_points_balance()
returns integer language sql stable security definer set search_path = public
as $$ select coalesce(sum(points),0)::integer from public.wishah_points_ledger where student_id = auth.uid() $$;

create or replace function public.wishah_points_leaderboard()
returns table(student_id uuid, display_name text, total_points integer)
language sql stable security definer set search_path = public
as $$
  select p.id, p.full_name, coalesce(sum(l.points),0)::integer
  from public.profiles p join public.wishah_points_ledger l on l.student_id = p.id
  where p.role = 'student'
  group by p.id, p.full_name
  order by coalesce(sum(l.points),0) desc, p.full_name asc
  limit 20
$$;

revoke all on function public.wishah_update_my_profile(text,text) from public;
grant execute on function public.wishah_update_my_profile(text,text) to authenticated;
grant execute on function public.wishah_my_points_balance() to authenticated;
grant execute on function public.wishah_points_leaderboard() to authenticated;

-- تحققي من وجود RLS على الجداول القديمة قبل إضافة سياسات جديدة لها.
-- announcements يجب أن يستخدم العمود content، لا body.
