-- سياسات الجداول الحالية. هذه الأوامر لا تحذف جداول أو حسابات أو بيانات.
-- نفذيها بعد التأكد من أن RLS مفعّل على الجداول المذكورة.

alter table public.profiles enable row level security;
alter table public.announcements enable row level security;
alter table public.weekly_schedules enable row level security;
alter table public.assignments enable row level security;

drop policy if exists "Admin read all profiles" on public.profiles;
drop policy if exists "Signed-in read announcements" on public.announcements;
drop policy if exists "Admin insert announcements" on public.announcements;
drop policy if exists "Admin update announcements" on public.announcements;
drop policy if exists "Admin delete announcements" on public.announcements;
drop policy if exists "Signed-in read schedules" on public.weekly_schedules;
drop policy if exists "Admin insert schedules" on public.weekly_schedules;
drop policy if exists "Admin update schedules" on public.weekly_schedules;
drop policy if exists "Admin delete schedules" on public.weekly_schedules;
drop policy if exists "Signed-in read assignments" on public.assignments;
drop policy if exists "Admin insert assignments" on public.assignments;
drop policy if exists "Admin update assignments" on public.assignments;
drop policy if exists "Admin delete assignments" on public.assignments;

-- كل مستخدمة ترى ملفها فقط. الإدارة ترى الملفات لإدارة المدرسة.
create policy "Wishah self read profile" on public.profiles for select to authenticated using (id = auth.uid() or (select public.wishah_is_admin()));
create policy "Wishah admin update profiles" on public.profiles for update to authenticated using ((select public.wishah_is_admin())) with check ((select public.wishah_is_admin()));

-- الإعلانات العامة للعضوات المسجلات، والإدارة وحدها تنشئ وتعدل وتحذف.
create policy "Wishah members read announcements" on public.announcements for select to authenticated using (true);
create policy "Wishah admin insert announcements" on public.announcements for insert to authenticated with check ((select public.wishah_is_admin()));
create policy "Wishah admin update announcements" on public.announcements for update to authenticated using ((select public.wishah_is_admin())) with check ((select public.wishah_is_admin()));
create policy "Wishah admin delete announcements" on public.announcements for delete to authenticated using ((select public.wishah_is_admin()));

-- الجدول العام لا يحتوي بيانات شخصية في النسخة الحالية؛ الإدارة تديره.
create policy "Wishah members read schedules" on public.weekly_schedules for select to authenticated using (true);
create policy "Wishah admin insert schedules" on public.weekly_schedules for insert to authenticated with check ((select public.wishah_is_admin()));
create policy "Wishah admin update schedules" on public.weekly_schedules for update to authenticated using ((select public.wishah_is_admin())) with check ((select public.wishah_is_admin()));
create policy "Wishah admin delete schedules" on public.weekly_schedules for delete to authenticated using ((select public.wishah_is_admin()));

-- لا نمنح قراءة للجدول القديم assignments لأنه لا نعرف علاقته بالطالبة.
-- استخدمي public.wishah_assignments من supabase-migration.sql للواجبات الخاصة.
