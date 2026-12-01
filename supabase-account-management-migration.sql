-- وِشاح: نظام الحسابات المركزي
-- ترحيل additive فقط: لا يسقط جداول ولا يحذف حسابات أو بيانات قائمة.
-- يجب مراجعته ثم تشغيله في Supabase SQL Editor قبل نشر وظائف Edge.

create table if not exists public.wishah_account_directory (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  username text not null unique,
  account_role text not null check (account_role in ('admin','teacher','student','staff')),
  account_status text not null default 'active' check (account_status in ('active','suspended')),
  must_change_password boolean not null default true,
  permissions jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles(id) on delete restrict,
  temp_password_issued_at timestamptz,
  last_password_changed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint wishah_account_username_format check (username ~ '^[A-Za-z0-9_\-ء-ي.]{3,32}$')
);

create unique index if not exists wishah_account_directory_username_lower_idx
  on public.wishah_account_directory (lower(username));
create index if not exists wishah_account_directory_role_status_idx
  on public.wishah_account_directory (account_role, account_status);

create or replace function public.wishah_my_account_role()
returns text language sql stable security definer set search_path = public
as $$ select account_role from public.wishah_account_directory where profile_id = auth.uid() and account_status = 'active' limit 1 $$;

create or replace function public.wishah_has_account_permission(permission_name text)
returns boolean language sql stable security definer set search_path = public
as $$
  select coalesce(
    public.wishah_my_account_role() = 'admin'
    or exists (
      select 1 from public.wishah_account_directory
      where profile_id = auth.uid() and account_status = 'active' and permissions ? permission_name
    ), false
  )
$$;

alter table public.wishah_account_directory enable row level security;

do $$ begin
  create policy wishah_account_directory_self_read on public.wishah_account_directory
    for select to authenticated using (profile_id = auth.uid());
exception when duplicate_object then null; end $$;

-- الإدارة المركزية تتم عبر account-admin Edge Function بمفتاح الخدمة داخل Supabase.
-- لا توجد سياسة إدراج أو تعديل للمتصفح، ولا تُحفظ كلمات المرور في هذا الجدول.

-- حماية إضافية: لا يمكن إنشاء/ترقية صف بصلاحية admin من خلال سياسات المتصفح.
revoke all on public.wishah_account_directory from anon, authenticated;
grant select on public.wishah_account_directory to authenticated;
revoke all on function public.wishah_my_account_role() from public;
revoke all on function public.wishah_has_account_permission(text) from public;
grant execute on function public.wishah_my_account_role() to authenticated;
grant execute on function public.wishah_has_account_permission(text) to authenticated;

-- تثبيت حساب المديرة الرئيسي الموجود مسبقًا يتم يدويًا بعد المراجعة:
-- insert into ... select ... where profiles.role = 'admin' ...
-- لا تنفذي هذا التعليق كبيانات تلقائية قبل تحديد الحساب الرئيسي الصحيح.
