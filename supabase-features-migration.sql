-- وِشاح: طبقة الميزات التعليمية الإضافية
-- ترحيل additive فقط: لا يحتوي DROP أو DELETE أو إعادة إنشاء لجداول قائمة.
-- راجعيه في Supabase SQL Editor قبل التنفيذ. لا تضعي service_role في المستودع.

create or replace function public.wishah_is_staff()
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce(public.wishah_my_role() in ('admin', 'teacher'), false)
$$;

create table if not exists public.wishah_achievements (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  title text not null,
  description text,
  icon text,
  points integer not null default 0 check (points >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.wishah_student_achievements (
  student_id uuid not null references public.profiles(id) on delete restrict,
  achievement_id uuid not null references public.wishah_achievements(id) on delete restrict,
  awarded_by uuid references public.profiles(id) on delete set null,
  note text,
  awarded_at timestamptz not null default now(),
  primary key (student_id, achievement_id)
);

create table if not exists public.wishah_portfolio_items (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete restrict,
  title text not null,
  description text,
  media_url text,
  category text not null default 'مشروع',
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.wishah_challenges (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  starts_on date not null,
  ends_on date not null,
  points integer not null default 0 check (points >= 0),
  created_by uuid references public.profiles(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);

create table if not exists public.wishah_challenge_submissions (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references public.wishah_challenges(id) on delete restrict,
  student_id uuid not null references public.profiles(id) on delete restrict,
  answer_text text,
  submission_url text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (challenge_id, student_id)
);

create table if not exists public.wishah_student_moods (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete restrict,
  mood_date date not null default current_date,
  mood text not null check (mood in ('happy','calm','tired','worried','sad')),
  private_note text,
  created_at timestamptz not null default now(),
  unique (student_id, mood_date)
);

create table if not exists public.wishah_suggestions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete restrict,
  title text not null,
  content text not null,
  status text not null default 'new' check (status in ('new','in_progress','resolved','archived')),
  response text,
  handled_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.wishah_certificates (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete restrict,
  title text not null,
  description text,
  certificate_url text,
  issued_by uuid references public.profiles(id) on delete set null,
  issued_at timestamptz not null default now()
);

create table if not exists public.wishah_lost_found (
  id uuid primary key default gen_random_uuid(),
  reported_by uuid not null references public.profiles(id) on delete restrict,
  kind text not null check (kind in ('lost','found')),
  title text not null,
  description text,
  location text,
  contact_hint text,
  status text not null default 'open' check (status in ('open','matched','closed')),
  created_at timestamptz not null default now()
);

alter table public.wishah_achievements enable row level security;
alter table public.wishah_student_achievements enable row level security;
alter table public.wishah_portfolio_items enable row level security;
alter table public.wishah_challenges enable row level security;
alter table public.wishah_challenge_submissions enable row level security;
alter table public.wishah_student_moods enable row level security;
alter table public.wishah_suggestions enable row level security;
alter table public.wishah_certificates enable row level security;
alter table public.wishah_lost_found enable row level security;

-- سياسات القراءة والكتابة الخاصة بالطالبة والطاقم. لا توجد قراءة عامة.
do $$ begin
  create policy wishah_achievement_member_read on public.wishah_achievements for select to authenticated using (true);
exception when duplicate_object then null; end $$;
do $$ begin
  create policy wishah_achievement_staff_write on public.wishah_achievements for all to authenticated using (public.wishah_is_staff()) with check (public.wishah_is_staff());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy wishah_student_achievement_self_read on public.wishah_student_achievements for select to authenticated using (student_id = auth.uid() or public.wishah_is_staff());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy wishah_student_achievement_staff_write on public.wishah_student_achievements for all to authenticated using (public.wishah_is_staff()) with check (public.wishah_is_staff());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy wishah_portfolio_self_read on public.wishah_portfolio_items for select to authenticated using (student_id = auth.uid() or public.wishah_is_staff());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy wishah_portfolio_self_insert on public.wishah_portfolio_items for insert to authenticated with check (student_id = auth.uid());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy wishah_portfolio_staff_write on public.wishah_portfolio_items for update using (public.wishah_is_staff()) with check (public.wishah_is_staff());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy wishah_challenge_member_read on public.wishah_challenges for select to authenticated using (true);
exception when duplicate_object then null; end $$;
do $$ begin
  create policy wishah_challenge_staff_write on public.wishah_challenges for all to authenticated using (public.wishah_is_staff()) with check (public.wishah_is_staff());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy wishah_submission_self_read on public.wishah_challenge_submissions for select to authenticated using (student_id = auth.uid() or public.wishah_is_staff());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy wishah_submission_self_insert on public.wishah_challenge_submissions for insert to authenticated with check (student_id = auth.uid());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy wishah_submission_staff_update on public.wishah_challenge_submissions for update using (public.wishah_is_staff()) with check (public.wishah_is_staff());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy wishah_mood_self_access on public.wishah_student_moods for all to authenticated using (student_id = auth.uid()) with check (student_id = auth.uid());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy wishah_mood_staff_read on public.wishah_student_moods for select to authenticated using (public.wishah_is_staff());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy wishah_suggestion_self_access on public.wishah_suggestions for select to authenticated using (student_id = auth.uid() or public.wishah_is_staff());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy wishah_suggestion_self_insert on public.wishah_suggestions for insert to authenticated with check (student_id = auth.uid());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy wishah_suggestion_staff_update on public.wishah_suggestions for update to authenticated using (public.wishah_is_staff()) with check (public.wishah_is_staff());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy wishah_certificate_self_read on public.wishah_certificates for select to authenticated using (student_id = auth.uid() or public.wishah_is_staff());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy wishah_certificate_staff_write on public.wishah_certificates for all to authenticated using (public.wishah_is_staff()) with check (public.wishah_is_staff());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy wishah_lost_found_member_read on public.wishah_lost_found for select to authenticated using (true);
exception when duplicate_object then null; end $$;
do $$ begin
  create policy wishah_lost_found_member_insert on public.wishah_lost_found for insert to authenticated with check (reported_by = auth.uid());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy wishah_lost_found_staff_update on public.wishah_lost_found for update to authenticated using (public.wishah_is_staff()) with check (public.wishah_is_staff());
exception when duplicate_object then null; end $$;

revoke all on function public.wishah_is_staff() from public;
grant execute on function public.wishah_is_staff() to authenticated;
